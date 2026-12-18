'use strict'
const {parentPort}=require('node:worker_threads')
const fs=require('node:fs'),path=require('node:path')
const {start}=require(process.env.FLYCRAFT_FAST==='1'?'../cuda/fast.cjs':'../cuda/bridge.cjs')
const {simulate}=require('../src/headless.cjs')
const {cloneWorld,outcome,CAPACITY,TARGET}=require('../src/clone-world.cjs')
const {windowSize}=require('../src/monitor.cjs')
let gpu
async function execute({spec,profile,root,fingerprint,seconds,benchmark,scheduler}){
 const label='world-'+String(spec.id).padStart(4,'0')
 const events=path.join(root,label+'.jsonl')
 const log=benchmark?()=>{}:e=>fs.appendFileSync(events,JSON.stringify(e)+'\n')
 const block=Math.ceil(spec.id/windowSize)
 if(!benchmark)fs.writeFileSync(events,JSON.stringify({event:'setup',world:spec.id,profile,block,fingerprint,scheduler,hash:spec.hash,seed:spec.seed})+'\n')
 const {pop,summary}=cloneWorld(spec,log)
 const sim=await simulate(gpu,pop,spec.seed,profile)
 const begin=performance.now()
 let liveAt15=null
 for(let tick=1;;tick++){
  await sim.step()
  for(const e of sim.drain())log({event:'field',...e})
  for(const e of sim.workEvents())log(e)
  if(tick%20&&summary().maxGen<TARGET)continue
  const stats=sim.stats(),line=summary(),living=sim.bodies().filter(p=>p.body.hp>0)
  if(tick>=300&&liveAt15===null)liveAt15=living.length
  const status=outcome(line,living,stats,seconds)
  const row={id:spec.id,profile,block,fingerprint,scheduler,liveAt15:liveAt15??living.length,hash:spec.hash,origin:spec.origin,seed:spec.seed,...stats,...line,status,wallSeconds:+((performance.now()-begin)/1000).toFixed(2)}
  const e=row.economy
  if(!Number.isFinite(e.totalEnergy)||e.lowTicks>e.personTicks||e.workingTicks>e.personTicks||e.finished+e.invalid+e.interrupted>e.started||Object.values(e.spent).some(v=>!Number.isFinite(v)||v<0))throw Error('Invalid accounting in world '+spec.id)
  if(tick%100===0||status!=='running')log({event:'sample',tick,live:stats.live,eggs:stats.eggs,contact:stats.longestContact,conceptions:stats.conceptions,food:stats.food,economy:stats.economy})
  if(status!=='running'){
   log({event:'end',...row})
   return row
  }
  if(!benchmark){
   if(fs.existsSync(path.join(root,'pause')))return {...row,status:'paused'}
   parentPort.postMessage({type:'sample',row})
  }
 }
}
parentPort.on('message',async m=>{
 try{
  if(m.type==='init'){gpu=await start(CAPACITY,false,true);parentPort.postMessage({type:'ready',device:gpu.name})}
  else if(m.type==='stop'){gpu?.close();parentPort.close()}
  else parentPort.postMessage({type:'done',row:await execute(m)})
 }catch(err){parentPort.postMessage({type:'error',error:err.stack})}
})
