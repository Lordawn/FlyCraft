const {start,data}=require('../cuda/bridge.cjs'),{brain}=require('../web/brain.js'),assert=require('node:assert/strict')
async function test(batch){
 const gpu=await start(batch)
 try{
  const seed=18301
  const cpu=await brain({seed,buffer:data()})
  await gpu.reset(seed)
  const times=[]
  let spikes=0
  for(let i=0;i<250;i++){
   const input=Array.from({length:batch},(_,j)=>({left:.15,right:.4,light:1,floor:.55,scent:.31,volatile:.21,eye:Array.from({length:864},(_,k)=>(k+i)%256),touch:Array(8).fill(.3),mechanics:Array(6).fill(.12),warm:.2,cool:.2,humidity:.6,water:.1,thirst:.6,pain:.08,gut:.2,bitter:.05,taste:(i+j)%30<3?1:0,hunger:.4,contact:(i+j)%55<7?1:0,load:(i+j)%47<9?1:0,fatigue:.15}))
   const t=performance.now(),out=await gpu.run(input)
   if(i>=50)times.push(performance.now()-t)
   spikes+=out[0].activity
   assert.deepEqual(out[0],cpu(input[0]),'tick '+i)
   if(batch>1&&i===4)assert.notDeepEqual(out[1],out[0])
  }
  times.sort((a,b)=>a-b)
  console.log(gpu.name,{batch,steps:250,spikes,meanMs:times.reduce((x,y)=>x+y)/times.length,p95:times[189]})
 } finally {gpu.close()}
}
test(1).then(()=>test(32)).then(()=>test(100)).catch(e=>{console.error(e);process.exitCode=1})
