'use strict'
const route=process.argv[4],engine=route==='staged'?'staged':'general'
const local=require('module').createRequire(require.resolve('../'+engine+'/runner.cjs'))
const continuation=require('../continuation.cjs'),{plan}=continuation.nextCourse(route,Number(process.argv[5]))
process.env[engine==='general'?'FLY_GENERAL_INDEXED':'FLY_STAGED_INDEXED']='1'
const {prepare,saveMaps,version}=local('./prepare.cjs')
const {native:execute,cfgFor,shaSet}=local('./runner.cjs')
const {heldSeed}=local('./plan.cjs')
const {saveBank,loadBank}=require('../weight-bank.cjs')
const {json,bytes,hash}=require('../format.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{once}=require('events')
let link,waiting
async function native(data,cfg,w,job,progress){
 const z=await execute(data,cfg,w,{...job,keepHistory:true,resident:job.frozen?null:link},progress)
 z.stats.rules='collect-drop-pickup-v1'
 for(const k of ['dig','ore','stone','wood','chop','harvest']){
  assert.equal(z.stats.actions[k],0)
  if(z.totals)assert.equal(z.totals[k].credit+z.totals[k].started+z.totals[k].intent,0)
 }
 assert.equal(z.stats.handMeals>=z.stats.meatMeals,true)
 z.stats.fullSenses.version=engine==='staged'?'staged-1':'general-1'
 return z
}


async function worker(){
 process.once('disconnect',()=>{link?.socket.destroy();process.exit(0)})
 const dir=process.argv[2],world=process.argv[3],cfg=cfgFor(world,JSON.parse(fs.readFileSync(path.join(dir,'batch.json'))).mapSeed),d=path.join(dir,world)
 const put=(file,v)=>json(path.join(d,file+'.json'),v)
 const progress=(phase,job={},details={})=>put('progress',{world,phase,round:job.round,scene:job.name,level:job.level,cpu:process.cpuUsage(),rss:process.memoryUsage.rss(),...details,time:new Date().toISOString()})
 const data=await prepare(cfg),initial=shaSet(data.g.initial),maps=data.manifest.maps.map(m=>m.sha256)
 const state=path.join(d,'state.json')
 assert.ok(fs.existsSync(state),'Continuation requires a complete prior bank')
 let current,weights,committed
 {
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d,'maps/manifest.json'))),data.manifest)
  const m=JSON.parse(fs.readFileSync(state))
  data.structure=m.structure
  assert.equal(data.structure.round,m.round);assert(m.round>=plan.base&&m.round<=plan.rounds)
  weights=loadBank(d,m,cfg.count,data.e);current=m.round
  assert.deepEqual(m.initial,initial);assert.deepEqual(m.maps,maps);assert.equal(m.version,version)
  const prior=JSON.parse(fs.readFileSync(path.join(d,'round-'+current+'.json')))
  assert.deepEqual(shaSet(weights),prior.hashes);committed=prior.hashes;assert.equal(hash(Buffer.from(JSON.stringify(data.structure))),prior.structureHash)
 }
 progress('ready',{round:current});process.send({ready:current})
 process.on('message',async job=>{
  try{
   if(job.end){progress(job.paused?'paused':'complete',{round:current});process.disconnect();return}
   if(job.listen){
    const server=require('net').createServer()
    waiting=once(server,'connection').then(([socket])=>{server.close();return {socket,iterator:socket[Symbol.asyncIterator](),audit:false}})
    server.listen(job.listen,()=>process.send({listening:true}));return
   }
   if(job.connect){link=await waiting;process.send({connected:true});return}
   if(job.release){
    const closed=once(link.socket,'close')
    link.socket.end(bytes(new Uint32Array(8)));await closed;link=null;process.send({released:true});return
   }
   const r=job.round
   if(r>current){
    assert.equal(r,current+1);progress('training',job,{progress:0})
    const start=performance.now(),prior=committed
    const z=await native(data,cfg,weights,job,p=>progress('training',job,p))
    const saveStart=performance.now()
    progress('saving',job)
    weights=z.weights
    const m=await require("../weight-bank.cjs").saveParallel(d,r,weights),hashes=m.slots.map(x=>x.sha256)
    // Both the resident download and independent bank writer hash every byte.
    assert.deepEqual(hashes,link.hashes)
    committed=hashes
    const structureHash=hash(Buffer.from(JSON.stringify(data.structure)))
    const structureStats=data.structure.flies.reduce((v,f)=>({total:v.total+f.edges.length,grown:v.grown+f.stats.grown,pruned:v.pruned+f.stats.pruned}),{total:0,grown:0,pruned:0})
    const grip={picked:z.individual.filter(f=>f.carry.completed>0).length,cycles:z.individual.filter(f=>f.place.completed>0).length,held:z.stats.actions.carry-z.stats.actions.place}
    put('funnel-'+r,z.individual)
    put('round-'+r,{...job,rules:z.stats.rules,coverage:continuation.coverage(z.individual),prior,hashes,structureHash,structureStats,grip,profile:{...z.profile,saveMs:performance.now()-saveStart},waterInfo:z.waterInfo,stats:z.stats,funnel:z.totals,inputHash:z.inputHash,wallMs:performance.now()-start})
    put('state',{...m,structure:data.structure,initial,round:r,maps,version});current=r
   }
   assert.equal(current,r)
   if(job.evaluate&&r%plan.stage===0){
    progress('checkpoint',job)
    const stageDir=path.join(d,'stage-'+r)
    if(!fs.existsSync(path.join(stageDir,'manifest.json')))local('./stage.cjs').stage(d,r,data.g,weights,maps)
    put('stage-'+r+'/structure',data.structure)
    for(const rep of r===plan.rounds?[0,1,2]:[0]){
     const tag=rep?'final-'+rep:'eval-'+r
     if(fs.existsSync(path.join(d,tag+'.json')))continue
     const held={round:r,scene:0,level:1,variant:0,name:'free',frozen:true,paired:false,seed:heldSeed(cfg.offset,rep),seconds:plan.test}
     const result={seed:held.seed,round:r}
     for(const [side,set] of [['baseline',data.g.initial],['after',weights]]){
      progress('frozen',held,{side,rep})
      const ev=await native(data,cfg,set,held,p=>progress('frozen',held,{side,rep,...p}))
      result[side]=ev.stats
     }
     put(tag,result)
    }
   }
   if(job.evaluate&&r%100===0)await local('./field.cjs').deploy({d,r,cfg,world,data,weights,native,progress,shaSet})
   progress('waiting',job);process.send({round:r})
  }catch(e){console.error(e);process.exit(1)}
 })
}
if(require.main===module)worker().catch(e=>{console.error(e);process.exit(1)})
