'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process'),{once}=require('node:events')
const {bytes,hash}=require('../format.cjs')
const io=require('../readout.cjs')
const {sceneInput}=require('../course/scene.cjs')
const root=path.resolve(__dirname,'../..')

const {prepare,saveMaps,version}=require('./prepare.cjs')
const {json}=require('../format.cjs')
const {saveBank,loadBank}=require('../weight-bank.cjs')
const {plan,heldSeed}=require('./plan.cjs')
const cfgFor=(w,seed='c'.repeat(64))=>({seed,count:32,offset:'AB'.indexOf(w)*32})
const names=['none',...io.names.map(k=>io.actionNames[k]??k),'contact','mating','hatch','death','matingStep']
const columns='output intent opportunity ready both started interrupted invalid completed credit injury exhausted killed denied'.split(' ')

function shaSet(w){const cache=new Map();return w.map(x=>{if(!cache.has(x))cache.set(x,hash(bytes(x)));return cache.get(x)})}
function funnel(data,flow,spikes,count,cancelled){
 const {g}=data,n=g.port.length
 const totals={},individual=[]
 for(let i=0;i<count;i++){
  const row={}
  for(let c=1;c<names.length;c++){
   const k=names[c],tot=totals[k]??={},out=row[k]={}
   for(const [j,key] of columns.entries())out[key]=flow.readUInt32LE(((48*i+c)*columns.length+j)*4)
   if(c<=42){
    const sources=new Set()
    let post=0
    for(const v of g.individual[i][io.names[c-1]]){
     post+=spikes.readUInt32LE((i*n+v)*4)
     for(let p=g.incoming[v];p<g.incoming[v+1];p++)if(g.initial[i][p])sources.add(g.src[p])
    }
    assert.equal(post,out.output)
    out.upstream=0;out.sources=sources.size
    for(const u of sources)out.upstream+=spikes.readUInt32LE((i*n+u)*4)
   }
   assert.ok(out.ready<=out.opportunity&&out.both<=out.ready&&out.both<=out.intent)
   out.cancelled=cancelled[48*i+c];assert.equal(out.interrupted,out.injury+out.exhausted+out.killed+out.cancelled)
   for(const [field,v] of Object.entries(out))tot[field]=(tot[field]||0)+v
  }
  individual.push(row)
 }
 return {totals,individual}
}
let activeEngine
async function native(data,cfg,w,job,progress=()=>{},test=false){
 const {g,e,words,fixed,parts}=data,q=cfg.count
 if(job.field)assert.ok(job.frozen&&!job.scene&&!job.paired&&!job.waterRevision)
 const input=sceneInput(q,job.scene===8&&job.level===5?{...job,scene:0}:job),learning=!job.frozen
 const header=Uint32Array.of(q,e,words,job.seed,fixed,1,+learning,job.seconds*20,1,1,job.recent?0x80000040:64,+job.paired,job.scene,job.level,job.variant,job.females??0xaaaaaaaa)
 const sampler=test?null:require('./sample.cjs').createSampler(job.field?32:q,{...job,cudaVision:true,bodySeeds:data.manifest.slotSeeds})
 const connection=job.resident
 if(connection)assert.ok(!test&&!job.field&&connection.audit===!!job.audit)
 const proc=connection?{stdin:connection.socket,stdout:connection.socket}:spawn(path.join(__dirname,'indexed.exe'),test?['--test']:job.field?[job.fixture?'--field-fixture':'--field']:[],{cwd:root,env:{...process.env,...(job.audit?{FLY_R14_AUDIT:'1'}:{})},stdio:['pipe','pipe','inherit'],windowsHide:true})
 activeEngine=proc
 const output=connection?connection.iterator:proc.stdout[Symbol.asyncIterator](),exit=connection?Promise.resolve(['resident disconnected']):once(proc,'close')
 if(!connection)proc.stdin.on('error',err=>{if(err.code!=='EPIPE')console.error(err)})
 let tail=Buffer.alloc(0)
 async function pull(){
  const next=await output.next()
  if(next.done)throw Error('GPU pipe closed '+(await exit)[0])
  tail=next.value
 }
 async function line(){
  let s=''
  for(;;){
   if(!tail.length)await pull()
   const k=tail.indexOf(10)
   if(k>=0){s+=tail.toString('utf8',0,k);tail=tail.subarray(k+1);return s}
   s+=tail.toString();tail=Buffer.alloc(0)
  }
 }
 async function fill(buf){
  let n=0
  while(n<buf.length){
   if(!tail.length)await pull()
   const m=Math.min(buf.length-n,tail.length)
   tail.copy(buf,n,0,m);tail=tail.subarray(m);n+=m
  }
  return buf
 }
 try{
  if(connection?.started){
   assert.equal(connection.manifest,data.manifest)
   assert.ok(job.seconds<=connection.capacity&&learning===connection.learning)
   assert.deepEqual(shaSet(w),connection.hashes)
   proc.stdin.write(bytes(Uint32Array.of(job.seconds*20,job.seed,+job.paired,job.scene,job.level,job.variant,+learning,job.females??0xaaaaaaaa)))
   proc.stdin.write(bytes(input))
  }else{
   for(const a of [header,...parts,...w,input])proc.stdin.write(bytes(a))
   if(connection)Object.assign(connection,{started:true,capacity:job.seconds,learning,manifest:data.manifest})
  }
  const structure=require('../structure.cjs')
  const wiring=w===data.g.initial&&job.frozen?null:data.structure
  proc.stdin.write(structure.pack(wiring,q))
  if(job.recent){
   assert(learning&&job.recent instanceof Uint32Array&&job.recent.length===48*q)
   proc.stdin.write(bytes(job.recent))
  }
  const ready=await line()
  if(test){assert.equal(ready,'GPU rules passed');assert.equal((await exit)[0],0);return}
  assert.equal(ready,'READY')
  proc.stdin.write(Buffer.from([1,0,0,0]))
  function packet(a){proc.stdin.write(bytes(Uint32Array.of(a.length)));proc.stdin.write(bytes(a))}
  packet(sampler.fixedTable)
  let frames=new Float64Array(0),s,encodeMs=0,packetBytes=0
  for(;;){
   s=JSON.parse(await line())
   if(s.frame){
    if(s.frame!==sampler.tick+1||!Number.isSafeInteger(s.length)||s.length<1||s.length>200000)throw Error('Bad frame')
    if(frames.length<s.length)frames=new Float64Array(s.length);const frame=job.audit?new Float64Array(s.length):frames.subarray(0,s.length);await fill(bytes(frame))
    const start=performance.now(),data=sampler.encode(frame)
    encodeMs+=performance.now()-start;packetBytes+=data.byteLength
    // Prefix and payload share storage until the next frame acknowledges consumption.
    assert.equal(data.byteOffset,8)
    const wire=Buffer.from(data.buffer,4,data.byteLength+4)
    wire.writeUInt32LE(data.length);proc.stdin.write(wire)
    // A pipe write must finish before the packet storage is reused; the next frame depends on this packet.
    if(job.audit){
     const rates=new Float64Array((job.field?32:q)*1440);await fill(bytes(rates))
     const digest=await fill(Buffer.alloc(16));job.onFrame?.(s.frame,rates,frame,digest)
    }
    continue
   }
   if(!s.progress)break
   progress(s)
  }
  if(!connection)proc.stdin.end();assert.equal(sampler.tick,s.ticks);s.fullSenses=sampler.summary();if(!job.field||s.alive||s.pendingEggs)assert.equal(s.ticks,job.seconds*20)
  s.fullSenses.activePorts=s.activeInputs.flatMap((x,i)=>x?[i]:[])
  const profile={...s.profile,encodeMs,packetBytes};delete s.activeInputs;delete s.profile
  const flow=job.field?null:await fill(Buffer.alloc(q*48*columns.length*4))
  const spikes=job.field?null:await fill(Buffer.alloc(q*g.port.length*4))
  if(learning){
   const times=await fill(Buffer.alloc(q*g.port.length*4))
   const buds=await fill(Buffer.alloc(q*structure.cap*24))
   data.structure=structure.advance(data,wiring,spikes,times,buds,job.round,job.seconds)
  }
  const next=[]
  for(let i=0;i<q;i++){
   const v=connection?new Float64Array(new SharedArrayBuffer(8*e)):new Float64Array(e)
   await fill(bytes(v))
   if(!learning)assert.ok(bytes(w[i]).equals(bytes(v)),'Frozen weight drift')
   if(connection&&learning&&job.onSlot)job.onSlot(i,v)
   next.push(v)
  }
  if(connection){
   assert.equal(await line(),'NEXT');assert.equal(tail.length,0)
   connection.hashes=shaSet(next)
  }else assert.equal((await exit)[0],0)
  assert.equal(s.kcByGroup.reduce((a,b)=>a+b,0),s.kcTransmissions)
  assert.equal(s.heldEaten.reduce((x,y)=>x+y,0),s.handMeals)
  assert.ok(s.pickedFood.reduce((x,y)=>x+y,0)<=s.actions[18])
    const results=['none','sawBoard','splitRod','makeChisel','carveTable','removeTable','pickPackage','pickFacility','pickSurface','placeSurface','dropPackage','charge','stoke','ignite','removeBlock','erectPost','dismantleFacility','unload','assemble','toggle','makeGate','sow','pour','fill','irrigate','pickLoose','placeBlock','installFacility','store','withdraw','harvestRaw','removePost','dropLoose']
  const dict=v=>Object.fromEntries(results.map((name,i)=>[name,v[i]]))
  s.operations=dict(s.operations)
  s.opByFly=Array.from({length:job.field?32:q},(_,i)=>dict(s.opByFly.slice(40*i,40*i+40)))
  assert.equal(s.gathered.reduce((v,x)=>v+x,0),s.operations.harvestRaw)
  assert.equal(Object.values(s.operations).reduce((n,v)=>n+v,0),[7,13,18,19,20,21,30].reduce((n,i)=>n+s.actions[i],0))
  s.products=Object.fromEntries(Object.entries({15:'stoneAxe',16:'stonePick',17:'copperAxe',18:'copperPick',26:'kiln',27:'bucket',28:'chest',29:'fence'}).map(([i,name])=>[name,s.products[i]]))
  const cols=['frames','segments','ready','intentInRange','readyIntent','chosen','starts','resumes','stops','conflicts','lostContact','invalid','finished','zeroScale','gainE7','credited','scaleE4','timeouts','weightWrites']
  const rowNames={...results,39:'attack',55:'makeStoneAxe',56:'makeStonePick',57:'makeCopperAxe',58:'makeCopperPick',66:'makeKiln',67:'makeBucket',68:'makeChest',69:'makeFence',86:'dig',93:'gatherFoodOrMeat',94:'chop',95:'wood',96:'stone',97:'ore',116:'harvest'}
  const stride=128*cols.length
  const chains=['pickupMeal','pickupProcess','processPickup','toolCarve','seedHarvest','fillIrrigate','materialAssembly','assemblyPickup','conceiveLay']
  s.chains=Array.from({length:job.field?32:q},(_,i)=>Object.fromEntries(chains.map((k,j)=>[k,s.opMetrics[i*stride+127*cols.length+j]])))
  assert.equal(s.opMetrics.length,(job.field?32:q)*stride)
  s.detailByFly=Array.from({length:s.opMetrics.length/stride},(_,i)=>{
   const row={}
   for(let j=0;j<126;j++){
    const start=i*stride+j*cols.length,part=s.opMetrics.slice(start,start+cols.length)
    if(!part.some(Boolean))continue
    assert(rowNames[j]&&j>0,'Unknown physical operation '+j)
    const rec=Object.fromEntries(cols.map((c,h)=>[c,part[h]]))
    assert(rec.segments<=rec.frames&&rec.readyIntent<=rec.ready&&rec.credited<=rec.finished&&rec.zeroScale+rec.credited<=rec.finished)
    row[rowNames[j]]=rec
   }
   return row
  })
  delete s.opMetrics
  const detail=s.detailByFly.flatMap(x=>Object.values(x))
  assert.equal(detail.reduce((n,x)=>n+x.finished,0),s.actions[4]-s.blockedHits+Object.values(s.operations).reduce((x,y)=>x+y,0))
  s.intentNames=require('../hj2d/roles.cjs').intent

  s.gathered=Object.fromEntries([6,13,14,15,16,17,36].map(i=>[names[i],s.gathered[i]]))
  s.actions=Object.fromEntries(s.actions.map((v,i)=>[names[i],v]))
  if(job.field){
   s.fullSenses.version='V7-R14'
   require('./field.cjs').validate(s,q)
   return {stats:s,inputHash:hash(bytes(input))}
  }
  const {totals,individual}=funnel(data,flow,spikes,q,s.cancelled)
  assert.equal(totals.drink.intent+totals.drink.credit+totals.drink.completed,0)
  assert.equal(s.meals,s.actions.eat)
  assert.equal(s.meals,totals.eat.completed)
  assert.ok(totals.eat.credit<=s.mealRewards&&s.mealRewards<=s.meals)
  if(job.scene===9){
   assert.equal(s.revived+s.negatives+s.meals+s.matings,0)
   assert.equal(s.positives,totals.carry.credit+totals.place.credit)
   for(const [key,v] of Object.entries(totals))if(!['carry','place'].includes(key))assert.equal(v.credit+v.completed,0,key)
   for(const fly of individual)assert.ok([0,1].includes(fly.carry.completed-fly.place.completed))
  }
  if(job.scene===8&&job.level===1)assert.equal(s.flight,0)
  assert.equal(s.revived,s.actions.death)
  assert.equal(s.revived,s.deaths.reduce((a,b)=>a+b))
  assert.equal(s.matings*2,s.actions.mating)
  assert.equal(s.contacts*2,s.actions.contact);assert.equal(s.trials*2,s.actions.matingStep);assert.ok(s.contacts<=s.trials)
  assert.equal(s.laid,s.actions.lay)
  assert.ok(s.injected+s.matings>=s.laid+s.lost&&s.laid>=s.hatched)
  assert.ok(Math.abs(s.fuel-s.healed*.1)<1e-5)
  assert.equal(s.blockedHits,job.paired?s.actions.hit:0)
  assert.equal(Object.values(totals).reduce((a,v)=>a+v.credit,0),s.positives+s.negatives)
  if(job.paired){assert.equal(s.flight,0);assert.equal(s.deaths[1],0)}
  if(!learning)assert.equal(s.updates,0)
  return {profile,stats:s,totals,individual,weights:next,waterInfo:input.waterInfo,inputHash:hash(bytes(input))}
 }finally{if(!connection&&proc.exitCode===null)proc.kill();activeEngine=null}
}

module.exports={names,native,prepare,saveMaps,cfgFor,version,shaSet}
