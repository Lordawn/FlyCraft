const test=require('node:test'),assert=require('node:assert/strict')
const c=require('../training/continuation.cjs')
for(const route of ['general','staged','explore'])test(route+' complete curriculum',()=>{
 const {plan,pick}=c.nextCourse(route,300),h=Array.from({length:300},()=>({scene:-1}))
 const scenes=Array(12).fill(0)
 for(let round=301;round<=400;round++){
  const [job]=pick([h],round)
  assert.equal(job.seconds,240);assert.ok(job.name);assert.equal(job.females.toString(2).split('1').length,17)
  scenes[job.scene]++
  h.push({...job,stats:{actions:new Proxy({},{get:()=>0}),pickedFood:[0],heldEaten:[0],deaths:[0,0,1],revived:1,matings:0,hatched:0,laid:0},coverage:{eat:0,combat:0}})
 }
 if(route==='explore')assert.deepEqual([scenes[11],scenes[10],scenes[0]],[40,20,20])
 if(route==='staged')assert.equal(scenes[9],100)
 if(route==='general')assert.deepEqual(scenes.slice(0,9),plan.targets)
 assert.throws(()=>pick([h],401))
})
