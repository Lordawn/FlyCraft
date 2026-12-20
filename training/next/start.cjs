'use strict'
const {fork}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const route=process.argv[2],continuation=require('../continuation.cjs')
const engine=route==='staged'?'staged':'general'
const local=require('module').createRequire(require.resolve('../'+engine+'/runner.cjs'))
const {plan,pick}=continuation.nextCourse(route,process.argv.includes('--fourth')?300:process.argv.includes('--third')?200:100),{json,hash}=require('../format.cjs')
const root=path.resolve(__dirname,'../..')
const resume=process.argv.includes('--resume'),source=path.join(__dirname,'..',engine)
const name=route+'-trio-0'+(plan.rounds/100),dir=path.join(root,'runs/training',name)
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f+'.json')))
const letters=['A'],workers=[],now=()=>new Date().toISOString()
const list=fs.readdirSync(source).filter(f=>/\.(cjs|cpp|cu|h|exe|ptx|cmd|js)$/.test(f))
for(const f of ['web/brain.js','web/senses.js','web/vendor/three.min.js','data/annotations/neurons.csv.gz','training/weight-bank.cjs','training/format.cjs','training/pairing.cjs','training/social.cjs','training/course/funnel.h','src/genetics/genome.cjs','src/genetics/rates.json','web/habitat.js','web/world.js','web/labor.js','web/locomotion.js','web/population.js','web/workshop.js','data/connectome.bin.gz','training/eco/seed.cjs','training/course/scene.cjs','training/course/waters.cjs','training/readout.cjs','scripts/memory-links.cjs','scripts/assignment.cjs','scripts/acoustics.cjs','src/genetics/voice-range.cjs','data/annotations/Supplemental_file1_neuron_annotations.tsv','training/config/wiring.json'])list.push('../../'+f)

list.push('../transfer.cjs','../continuation.cjs','../next/start.cjs','../next/live.cjs','../general/plan.cjs','index.hpp','stream.hpp','../trio.cjs','../structure.cjs')
const files=Object.fromEntries(list.sort().map(f=>[f,hash(fs.readFileSync(path.join(source,f)))]))
let batch,host,exitHost
const save=()=>json(path.join(dir,'batch.json'),batch)
function spawnWorker(w){
 const log=fs.openSync(path.join(dir,w+'.log'),'a')
 const child=fork(path.join(__dirname,'live.cjs'),[dir,w,route,plan.base],{cwd:root,windowsHide:true,stdio:['ignore',log,log,'ipc']})
 fs.closeSync(log);workers.push(child)
 batch.pids[w]=child.pid;save()
 return child
}
function ask(p,job){
 return new Promise((resolve,reject)=>{
  if(!p.connected||p.exitCode!==null)return reject(Error('Worker no longer connected '+p.pid))
  const clear=()=>{p.off('message',ok);p.off('error',fail);p.off('exit',ended)}
  function ok(v){clear();resolve(v)}
  function fail(e){clear();reject(e)}
  function ended(code){fail(Error('Worker '+p.pid+' exited '+code))}
  p.once('message',ok);p.once('error',fail);p.once('exit',ended)
  if(job)p.send(job)
 })
}
async function main(){
 if(resume){
  const b=read('batch')
  assert.ok(['paused','failed','running','original','starting'].includes(b.state))
  try{process.kill(b.pid,0);throw Error('Controller still running')}catch(e){if(e.code!=='ESRCH')throw e}
  assert.deepEqual(b.plan,plan)
  assert.deepEqual(b.files,files)
  assert.ok(!fs.existsSync(path.join(dir,'pause')))
  batch={...b,pid:process.pid,pids:{},state:'starting',resumed:now(),resumes:(b.resumes||0)+1,finished:null,error:null}
 }else{
  const parent=continuation.preflight(path.dirname(dir),route,plan.base)
  fs.mkdirSync(path.dirname(dir),{recursive:true});fs.mkdirSync(dir)
  for(const w of letters)fs.mkdirSync(path.join(dir,w))
  batch={name,plan,neurons:134178,noiseHalfRange:.01,structure:require('../structure.cjs').policy,engine:'indexed-resident',keepHistory:true,coupling:local('./maps.cjs').couplingRule,deployment:local('./field.cjs').spec,memoryRule:{standard:[.25,.05],enhanced:[.30,.075],groups:local('./maps.cjs').enhanced},mapSeed:parent.b.mapSeed,files,sensory:engine==='staged'?'staged-1':'general-1',reproduction:'progressive-open-step',classification:'official-only',voice:'preserve-original-no-extra-mutual-inhibition',waterRevision:engine==='staged'?null:{from:plan.base+1,version:1},started:now(),state:'starting',completed:plan.base,pid:process.pid,pids:{},fresh:false}
  continuation.inherit(batch,dir,parent)
 }
 save()
 const ready=await Promise.all(letters.map(w=>ask(spawnWorker(w))))
 for(const v of ready)assert.ok(v.ready===batch.completed||v.ready===batch.completed+1)
 const initial=letters.flatMap(w=>read(w+'/initial').maps)
 assert.equal(initial.length,32);assert.equal(new Set(initial).size,32)
 const history=[continuation.history(dir,batch)]
 const prepared=letters.map(w=>read(w+'/maps/manifest'))
 const digestSets=['input','readout','memory'].map(()=>new Set())
 let retained=0,added=0,affected=0
 for(const [i,w] of letters.entries())for(const item of prepared[i].maps){
  const payload=require('zlib').gunzipSync(fs.readFileSync(path.join(dir,w,'maps',item.slot+'.json.gz')))
  assert.equal(hash(payload),item.sha256)
  const a=JSON.parse(payload)
  for(const [k,t] of ['input','readout','memory'].entries())digestSets[k].add(hash(Buffer.from(JSON.stringify(a[t]))))
  assert.equal(a.outputCandidates,1276);assert.equal(item.inputs,3092);assert.equal(item.kc,1440)
  assert.equal(Object.keys(a.input).length,1254);assert.equal(Object.keys(a.readout).length,44);assert.equal(Object.keys(a.memory).length,45);assert.equal(a.memory.sweet.fan.length,4)
  assert.equal(new Set([...Object.values(a.input).flat(),...Object.values(a.readout).flat(),...Object.values(a.memory).flatMap(t=>t.targets)]).size,item.inputs+item.outputs+item.kc)
  retained+=item.naturalVoiceInhibition;added+=item.addedVoiceInhibition;affected+=Number(item.naturalVoiceInhibition>0)
 }
 assert.ok(digestSets.every(s=>s.size===32));assert.equal(added,0)
 batch.verified={independent:digestSets.map(s=>s.size),retained,affected,added}
 batch.state='running';save()
 const request=jobs=>Promise.all(workers.map((p,i)=>ask(p,jobs[i])))
 async function open(){
  const prefix='\\\\.\\pipe\\flycraft-live-'+require('crypto').randomBytes(16).toString('hex')+'-'
  await request(letters.map((_,i)=>({listen:prefix+i})))
  host=require('child_process').spawn(path.join(source,'indexed.exe'),['--resident',prefix,'1'],{cwd:root,windowsHide:true,stdio:['ignore','inherit','inherit']})
  exitHost=require('events').once(host,'close')
  batch.gpuPid=host.pid;save()
  await Promise.race([request(letters.map(()=>({connect:true}))),exitHost.then(([code])=>{if(code!==0)throw Error('CUDA host '+code)})])
 }
 async function release(){
  if(!host)return
  await request(letters.map(()=>({release:true})))
  assert.equal((await exitHost)[0],0);host=null;batch.gpuPid=null;save()
 }
 const partial=ready.some(v=>v.ready>batch.completed)
 const first=batch.completed+1
 for(let round=batch.completed+1;round<=plan.rounds;round++){
  if(fs.existsSync(path.join(dir,'pause'))){batch.state='paused';break}
  const jobs=pick(history,round)
  if(batch.waterRevision&&round>=batch.waterRevision.from&&!(route==='explore'&&(jobs[0].scene===0||jobs[0].scene>=10)))for(const job of jobs)job.waterRevision=batch.waterRevision.version
  batch.current=jobs;batch.trainEnded=null;batch.roundStarted=now();save()
  console.log(batch.roundStarted,round,jobs.map(v=>v.name+'-'+v.level))
  if(!host&&!(partial&&round===first))await open()
  const replies=await request(jobs)
  batch.trainEnded=now();save()
  if(round%plan.stage===0){
   await release()
   await request(jobs.map(job=>({...job,evaluate:true})))
  }
  for(const [i,w] of letters.entries()){
   assert.equal(replies[i].round,round)
   const row=read(w+'/round-'+round)
   assert.deepEqual(row.prior,round===1?read(w+'/initial').initial:history[i].at(-1).hashes)
   assert.equal(row.seed,jobs[i].seed)
   history[i].push(row)
  }
  batch.completed=round;batch.updated=now();save()
 }
 await release()
 const codes=await Promise.all(workers.map(w=>new Promise(resolve=>{if(!w.connected||w.exitCode!==null)return resolve(1);w.once('exit',resolve);w.send({end:true,paused:batch.state==='paused'})})))
 assert.ok(codes.every(x=>x===0))
 if(batch.state!=='paused')batch.state='finished'
 batch.finished=now();save()
}
main().catch(e=>{
 if(host&&host.exitCode===null)host.kill()
 console.error(e)
 if(batch){batch.error=e.stack;batch.state='failed';batch.finished=now();save()}
 for(const p of workers)if(p.connected)p.disconnect()
 process.exitCode=1
})
