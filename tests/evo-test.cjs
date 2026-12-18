const {start}=require('../cuda/bridge.cjs'),assert=require('node:assert/strict')
const {Lineage}=require('../src/genetics/lineage.cjs')
const phenotypes=new Lineage(4,1).advance([true,true,true,true],0).phenotypes
const s={left:.14,right:.26,light:1,floor:.4,scent:.2,volatile:.01,taste:.07,hunger:.5,contact:.03,load:.1,fatigue:.2,eye:Array(864).fill(120)}
async function main(){
 const g=await start(4,false,true)
 try{
 const run=()=>g.run([s,s,s,s],phenotypes)
 let first,plastic
 for(const frozen of [false,true]){
  await g.reset(314,frozen)
  const totals=[0,0,0,0],log=[]
  const times=[]
  for(let i=0;i<220;i++){
   const t=performance.now()
   const results=await run(),{activity,motor,syn}=results[0]
   times.push(performance.now()-t)
   if(!i&&!frozen)first=results
   log.push([activity,...motor])
   if(i%50===19)console.log(i,activity,motor.map(m=>m.toFixed(2)).join(' '),syn)
   for(const a of results)for(const [k,name] of ['plus','minus','inhibitory','rewired'].entries())totals[k]+=a.syn[name]
   if(frozen)assert.ok(results.every(a=>a.syn.changed===0&&a.syn.stable===0))
   else if(i===219)assert.ok(results.every(a=>a.syn.changed&&a.syn.stable))
  }
  console.log({frozen,totals,mean:times.reduce((a,b)=>a+b)/times.length,p95:times.sort((a,b)=>a-b)[208]})
  if(frozen){assert.ok(totals.every(x=>x===0));assert.notDeepEqual(log,plastic)}
  else{assert.ok(totals.every(x=>x>0));plastic=log}
 }
 await g.reset(314)
 assert.deepEqual(await run(),first)
 for(let i=0;i<19;i++)await run()
 await g.rebirth(1)
 const [a,b]=await run()
 assert.ok(a.syn.changed&&!b.syn.changed)
 console.log('Reset, bounds, fixed control and independent births passed')
 }finally{g.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
