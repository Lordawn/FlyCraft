const test=require('node:test'),assert=require('assert/strict')
const {measure}=require('../scripts/behavior-distribution.cjs')
test('mean includes 31 inactive individuals',()=>{
 const v=measure([64,...Array(31).fill(0)],4)
 assert.deepEqual([v.total,v.mean,v.perRound,v.covered,v.median,v.top5],[64,2,.5,1,0,1])
 assert.equal(measure(Array(32).fill(0),3).mean,0)
 assert.equal(measure(Array(32).fill(0),0).perRound,null)
})
test('independent groups have 32 entries in every period; never pool across routes',()=>{
 const {collect}=require('../scripts/behavior-distribution.cjs')
 const build=start=>collect({first:1,completed:0,ids:Array.from({length:32},(_,i)=>i+start),rows:[]})
 const g=build(0),s=build(32),data={groups:{general:{current:g,all:g},staged:{current:s}}}
 for(const r of Object.values(data.groups))for(const window of Object.values(r))for(const a of Object.values(window.metrics))for(const m of Object.values(a)){
  assert.equal(m.values.length,32)
  assert.deepEqual(measure(m.values,window.rounds),m)
 }
 const [a,b]=Object.values(data.groups)
 assert.equal(a.current.first,1);assert.equal(a.all.first,1);assert.equal(b.current.first,1)
 assert.equal(new Set([...a.current.ids,...b.current.ids]).size,64)
})
