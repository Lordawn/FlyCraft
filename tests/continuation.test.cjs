const test=require('node:test'),assert=require('assert/strict')
const {nextCourse,explore,coverage}=require('../training/continuation.cjs')
const {routes,mask}=require('../training/trio.cjs')
const stats={actions:new Proxy({},{get:()=>0}),deaths:[0,1,8,1,0,0],revived:10,meals:0,matings:0,hatched:0,laid:0}
const blank={scene:0,level:1,stats,coverage:{eat:0,hit:0,combat:0}}
for(const route of routes)test('second hundred '+route,()=>{
 const {plan,pick}=nextCourse(route)
 assert.equal(plan.base,100);assert.equal(plan.rounds,200)
 const h=Array.from({length:100},(_,i)=>({...blank,round:i+1}))
 for(let i=101;i<=200;i++){
  const [j]=pick([h],i)
  assert.equal(j.round,i);assert.equal(j.seconds,240);assert.equal(j.females,mask(route,i))
  assert.equal(j.females.toString(2).split('1').length,17)
  assert.equal(j.paired,j.scene===5&&j.level<=2)
  if(route==='explore'&&j.scene===7)assert(j.level>=2)
  h.push({...blank,...j})
 }
 const counts=plan.names.map((_,i)=>h.slice(100).filter(x=>x.scene===i).length)
 if(route==='explore')assert.deepEqual(counts,[25,5,3,2,2,11,2,25,25])
 else assert.deepEqual(counts,plan.targets)
 assert.throws(()=>pick([h],201))
})
test('transfer controls difficulty, never rewards event spam',()=>{
 const a=[{...blank,round:100}]
 assert.equal(explore(a,101).level,1)
 const b=[{...blank,round:99,scene:8,coverage:{eat:10}},{...blank,round:100,coverage:{eat:10,combat:12}}]
 assert.equal(explore(b,101).level,3)
 const row={};for(const k of ['eat','hit','defend','mating','sow','harvest'])row[k]={completed:100}
 assert.equal(coverage([row]).combat,1)
})
