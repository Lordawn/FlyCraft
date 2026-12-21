const test=require('node:test'),assert=require('assert/strict')
const {mask,routes,course}=require('../training/trio.cjs')
test('Three independent balanced deterministic sex schedules and course budgets',()=>{
 const seen=new Set()
 for(const k of routes){
  const {plan,pick}=course(k),h=[]
  for(let round=1;round<=100;round++){
   const [x]=pick([h],round)
   assert.equal(x.females,mask(k,round))
   assert.equal(x.females.toString(2).replaceAll('0','').length,16)
   seen.add(x.females)
   if(k==='explore'&&round%4===0)assert.equal(x.scene,0)
   h.push({...x,goals:Array(9).fill({ok:[],ready:[]}),stats:{actions:new Proxy({},{get:()=>0}),meals:0,matings:0,hatched:0,laid:0}})
  }
  if(plan.targets)assert.deepEqual(plan.names.map((_,j)=>h.filter(x=>x.scene===j).length),plan.targets)
 }
 assert.equal(seen.size,300)
})
test('Paired training honors shuffled sexes even when slot zero is female',()=>{
 const {sceneInput}=require('../training/course/scene.cjs')
 const females=0xffff,job={females,seed:907,scene:5,level:1,variant:0}
 const p=sceneInput(32,job).slice(88+6*4096+300)
 for(let f=0;f<16;f++){
  const hits=[]
  for(let m=16;m<32;m++)if(Math.hypot(p[4*f]-p[4*m],p[4*f+1]-p[4*m+1])<1)hits.push(m)
  assert.equal(hits.length,1)
 }
})
test('32 slots include inactive brains',()=>{
 const a=require('../scripts/behavior-distribution.cjs').measure([32,...Array(31).fill(0)],1)
 assert.equal(a.mean,1);assert.equal(a.median,0)
})
