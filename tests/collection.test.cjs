const test=require('node:test'),assert=require('node:assert/strict'),{world}=require('../src/headless.cjs')
function fixture(){
 const sim=world(19,1),e=sim.environment,w=sim.workbench
 const c=[...e.cells.values()].find(c=>[0,1,-1,100,-100,101,99,-101,-99].every(d=>e.clearSite(e.cells.get(c.x*100+c.z+d))))
 assert(c);e.position(c.x,c.z,0)
 let tick=0
 const advance=n=>{for(let i=0;i<n;i++){e.time(++tick/20);w.workTick({direct:{collect:1}})}}
 const run=k=>w.work({direct:{[k]:1}})
 return {e,w,c,run,advance,pack:e.kit()}
}
for(const [k,steps,count] of [['food',7,1],['farm',7,5],['meat',7,1],['soil',15,1],['stone',32,1],['ore',44,1],['wood',26,1],['dirt',15,1]]){
 test(k+' collection drops and separate pickup takes only one',()=>{
  const {e,w,c,run,advance,pack}=fixture()
  const type=k==='farm'?'food':k==='soil'?'dirt':k
  if(type==='food'){e.fruit(c.x,c.z,k==='farm');e.fruits.at(-1).userData.portions=count}
  else if(type==='meat')e.depositMeat(c.x,c.z)
  else if(k!=='soil')assert(e.deposit(c,type))
  for(const key of ['dig','stone','wood','chop','ore','harvest'])assert.equal(run(key),false)
  assert(run('collect'));assert.equal(pack.job.steps,steps);assert.equal(pack.job.type,'collect')
  advance(steps-1);assert.equal(e.nearGoods(type).length,0)
  advance(1);assert(!e.heldKind());assert.equal(e.nearGoods(type)[0].n,count)
  if(type==='food')assert(!e.fruits.some(f=>f.position.x===c.x&&f.position.z===c.z))
  if(k!=='soil'&&!['food','meat'].includes(type))assert(!c.node)
  advance(6);assert(run('carry'));advance(8);assert(!e.heldKind());advance(1)
  assert.equal(e.heldKind(),type);assert.equal(e.nearGoods(type)[0]?.n||0,count-1)
  assert.equal(w.economy.tasks.collect.finished,1);assert.equal(w.economy.tasks.carry.finished,1)
 })
}
test('chop yields three loose timber, never an automatic pickup',()=>{
 const sim=world(19,1),e=sim.environment,w=sim.workbench,t=e.trees.find(t=>e.cells.get(t.x*100+t.z)&&!e.cells.get(t.x*100+t.z).node)
 e.position(t.x,t.z,0)
 assert(w.work({direct:{collect:1}}));assert.equal(e.kit().job.source,'chop')
 for(let i=1;i<=48;i++){e.time(i/20);w.workTick({direct:{collect:1}})}
 assert(!e.heldKind());assert(!e.trees.includes(t));assert.equal(e.nearGoods('wood')[0].n,3)
})
