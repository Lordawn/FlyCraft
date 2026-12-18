const fs=require('fs'),assert=require('node:assert/strict')
const read=p=>fs.readFileSync(p,'utf8')
const make=new Function(read('web/wiring.js')+';'+read('web/brain.js')+';return brain')()
const decode=new Function('clamp','min',read('web/locomotion.js')+';return decode')((v,a,b)=>Math.max(a,Math.min(v,b)),Math.min)
async function test(disconnect){
 let seed=19
 const tick=await make({disconnect,random:()=>((seed=seed*16807%2147483647)/2147483647)})
 const counts={}
 let sensory=0
 for(let i=0;i<650;i++){
  const p=Math.floor(i/50)
  const s=tick({left:p===0||p===7,right:p===1||p===8,light:p===2||p===11||p===12,floor:p===3||p===11||p===12,scent:.3,volatile:.5,taste:p===4,hunger:.5,contact:p===5,load:p===6||p===7||p===8,fatigue:.1,eye:Array(864).fill(120),touch:Array(8).fill(p>8?0:.2),mechanics:Array(6).fill(.1),warm:.22,humidity:.3,water:.15,thirst:.22,gut:.4,pain:.1,bitter:.1})
  const h=decode(s.motor).hinge
  counts.open=(counts.open||0)+Number(h>0);counts.close=(counts.close||0)+Number(h<0)
  sensory+=s.activity
  for(const [k,v] of Object.entries(decode(s.motor)))counts[k]=(counts[k]||0)+Number(!!v)
 }
 console.log({disconnect,sensory,counts})
 assert.ok(sensory>0)
 assert.ok(Object.values(counts).every(n=>disconnect?n===0:n>0))
}
test(false).then(()=>test(true))
