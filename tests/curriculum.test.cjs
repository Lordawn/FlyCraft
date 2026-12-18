'use strict'
const assert=require('node:assert/strict'),test=require('node:test')
const {nextCourse}=require('../training/continuation.cjs')
const {routes,course}=require('../training/trio.cjs')
const {transferCourse}=require('../training/transfer.cjs')
for(const k of routes)test(k+' full curriculum',()=>{
 const h=[]
 for(const base of [0,100,200]){
  const {plan,pick}=base?nextCourse(k,base):course(k)
  assert.equal(plan.rounds,base+100)
  const counts=Array(plan.names.length).fill(0)
  for(let r=base+1;r<=plan.rounds;r++){
   const [job]=pick([h],r)
   assert.equal(job.seconds,240)
   assert.equal(job.females.toString(2).split('1').length,17)
   assert(job.name&&plan.titles[job.scene])
   counts[job.scene]++
   h.push({...job,coverage:{eat:1,combat:2},stats:{meals:1,mealRewards:1,revived:3,deaths:[0,1,2],laid:0,hatched:0,matings:0,actions:new Proxy({},{get:()=>0})}})
  }
  if(plan.targets)assert.deepEqual(counts,plan.targets)
  if(k==='explore'&&base===200)assert.deepEqual(counts,[20,4,2,2,2,8,2,0,20,0,40])
  assert.throws(()=>pick([h],plan.rounds+1))
 }
})
test('transfer pressure tracks individual coverage',()=>{
 const rows=n=>Array.from({length:8},(_,i)=>({round:201+i,scene:i%2?10:0,transfer:{tier:2},coverage:{eat:n,combat:3},stats:{revived:50,deaths:[0,20,30]}}))
 assert.equal(transferCourse(rows(5),211).level,3)
 assert.equal(transferCourse(rows(0),211).level,1)
})
