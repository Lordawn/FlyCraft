'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {world}=require('../src/headless.cjs')
const create=()=>world(19,1)
function advance(sim,a,b){
 for(let i=a;i<=b;i++){
  sim.environment.time(i/20)
  const j=sim.environment.kit().job
  sim.workbench.workTick(j?{direct:{[j.command]:1}}:{})
 }
}
test('crafting charges each step and commits exactly once',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,bag=e.kit()
 bag.stone=1;e.leaveGoods('stone',3)
 assert.ok(w.work({build:true,variant:0}))
 assert.equal(bag.job.steps,60)
 assert.equal(w.work({build:true,variant:0}),false)
 advance(sim,1,59)
 assert.equal(bag.stone,1);assert.equal(e.nearGoods('stone')[0].n,3);assert.equal(bag.tool,null)
 assert.ok(Math.abs(w.energy()-60.2)<1e-8)
 advance(sim,60,70)
 assert.equal(bag.tool.kind,'kiln');assert.equal(bag.stone,0)
 assert.ok(Math.abs(w.energy()-60)<1e-8)
 assert.equal(w.economy.finished,1)
})
test('underfunded tasks and strikes are blocked; injury charges only elapsed work',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,bag=e.kit()
 bag.wood=1;e.leaveGoods('wood');w.stamina(1)
 assert.equal(w.work({build:true,variant:1}),false)
 w.strike()
 assert.equal(w.energy(),1)
 e.time(1);w.stamina(30)
 assert.ok(w.work({build:true,variant:1}))
 advance(sim,21,32)
 w.injury(.2);advance(sim,33,60)
 assert.equal(bag.tool,null);assert.equal(bag.wood,1);assert.equal(e.nearGoods('wood')[0].n,1)
 assert.equal(w.economy.interrupted,1)
 assert.ok(Math.abs(w.energy()-27.5)<1e-8)
})
test('ignition precedes kiln processing and consumes a single fuel unit',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,bag=e.kit()
 const c=[...e.cells.values()].find(e.clearSite)
 bag.tool=w.container('kiln');assert.ok(w.install(c))
 e.position(c.x,c.z,0)
 e.leaveGoods('ore');bag.wood=1
 assert.ok(w.work({use:true,variant:1}))
 assert.equal(bag.job.type,'ignite')
 advance(sim,1,29)
 assert.equal(bag.wood,1);assert.equal(c.station.t.job,null)
 advance(sim,30,30)
 assert.equal(bag.ore,0);assert.equal(bag.wood,0)
 assert.equal(c.station.t.job.end,7.5)
 assert.ok(Math.abs(w.energy()-66)<1e-8)
 e.time(7.45);w.processWorld();assert.equal(c.station.t.product,null)
 e.time(7.5);w.processWorld();assert.equal(c.station.t.product,'copper')
})
test('lost ore does not redirect a mining job or create duplicate resources',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,bag=e.kit()
 const c=[...e.cells.values()].find(c=>c.node?.kind==='ore')
 e.position(c.x,c.z,0);assert.ok(w.work({direct:{collect:1}}))
 assert.equal(bag.job.type,'collect');assert.equal(bag.job.source,'ore')
 advance(sim,1,22);c.node=null;advance(sim,23,44)
 assert.equal(bag.ore,0);assert.equal(w.economy.invalid,1)
 assert.ok(Math.abs(w.energy()-62)<1e-8)
})
test('all costs have an integral, positive step count and finite energy',()=>{
 const {rules}=create()
 for(const [s,c] of Object.values(rules.costs)){
  assert.ok(Number.isInteger(s*20)&&s>0&&Number.isFinite(c)&&c>0)
 }
})


test('portable pot holds its contents across pickup, irrigation and placement',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,hand=e.kit()
 const c=[...e.cells.values()].find(t=>e.clearSite(t)&&e.available(t)&&!t.wet)
 const site=[...e.cells.values()].find(t=>e.clearSite(t)&&t!==c)
 const pot=w.container('pot');pot.store.water=1
 hand.tool=pot;assert.ok(w.install(site))
 e.position(site.x,site.z,0)
 assert.ok(w.work({direct:{carry:1}}))
 advance(sim,1,16)
 assert.equal(hand.tool,pot);assert.equal(pot.store.water,1)
 e.position(c.x,c.z,0)
 // A crop planted by a different fly.
 hand.tool=null;e.seed(1);assert.ok(e.sow(c));hand.tool=pot
 assert.ok(w.work({direct:{irrigate:1}}))
 advance(sim,17,27)
 assert.equal(pot.store.water,0);assert.equal(hand.tool,pot)
 advance(sim,28,40)
 assert.equal(w.work({direct:{irrigate:1}}),false)
 assert.ok(w.install(site));assert.equal(site.station.t.store.water,0)
 assert.equal(hand.tool,null)
})
test('pottery and buckets can be moved loaded and holding anything blocks pickup',()=>{
 for(const kind of ['pot','bucket','chest']){
  const sim=create(),e=sim.environment,w=sim.workbench,hand=e.kit()
  const site=[...e.cells.values()].find(e.clearSite)
  const t=w.container(kind);t.store[kind==='bucket'?'water':'seed']=2
  hand.tool=t;assert.ok(w.install(site));e.position(site.x,site.z,0)
  hand.stone=1;assert.equal(w.work({direct:{carry:1}}),false)
  hand.stone=0;assert.equal(w.work({direct:{carry:1}}),kind!=='chest')
  advance(sim,1,16)
  if(kind==='pot')assert.equal(hand.tool.store.seed,2)
  else if(kind==='bucket')assert.equal(hand.tool.store.water,2)
  else assert.equal(site.station.t,t)
 }
})
test('water can fill the held pot at a source, with no overflow or mixing',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,hand=e.kit()
 const shore=[...e.cells.values()].find(c=>c.height===0)
 assert.ok(shore);e.position(shore.x,shore.z,0)
 const pot=w.container('pot');hand.tool=pot;pot.store.water=0
 assert.ok(w.work({direct:{water:1}}))
 advance(sim,1,20)
 assert.equal(pot.store.water,1);assert.equal(hand.tool,pot)
 assert.equal(w.work({direct:{water:1}}),false)
 pot.store.water=0;pot.store.food=1
 assert.equal(w.work({direct:{water:1}}),false)
 assert.equal(pot.store.water,0);assert.equal(pot.store.food,1)
})
test('move one source with a bucket, retaining the bucket and updating irrigation',()=>{
 const sim=create(),e=sim.environment,w=sim.workbench,hand=e.kit()
 const cells=[...e.cells.values()]
 const source=cells.find(c=>w.waterSpot(c,false)&&!w.twoSources(c))
 const dest=cells.find(c=>w.waterSpot(c,true)&&c.soil&&!c.wet&&cells.some(p=>p.soil&&!p.wet&&Math.hypot(p.x-c.x,p.z-c.z)===1))
 const field=cells.find(p=>p.soil&&!p.wet&&Math.hypot(p.x-dest.x,p.z-dest.z)===1)
 const waterCount=()=>cells.filter(c=>!w.natural(c.x,c.z)).length
 const before=waterCount()
 hand.tool=w.container('bucket');e.position(source.x,source.z,0)
 assert.ok(w.work({direct:{water:1}}));advance(sim,1,19)
 assert.equal(w.bucketFill(),1);assert.equal(waterCount(),before-1)
 assert.ok(w.natural(source.x,source.z)>0)
 e.position(dest.x,dest.z,0)
 assert.ok(w.work({direct:{place:1}}));advance(sim,20,40)
 assert.equal(waterCount(),before);assert.equal(w.natural(dest.x,dest.z),0)
 assert.equal(field.wet,true);assert.equal(w.bucketFill(),0)
 assert.equal(hand.tool.kind,'bucket')
 assert.ok(w.work({direct:{water:1}}));advance(sim,41,60)
 assert.equal(field.wet,false);assert.equal(waterCount(),before-1)
})
test('all held models attach once and detach cleanly without moving the wings',()=>{
 const w=create().workbench,fly=w.fly
 const base=fly.children.length
 for(const k of w.heldKinds.filter(Boolean)){
  w.syncHeld(fly,k,'water',1);w.syncHeld(fly,k,'water',1)
  assert.equal(fly.children.length,base+1)
  const obj=fly.children.at(-1)
  assert.ok(obj.userData.held&&obj.children.length)
  assert.ok(obj.position.z<0&&obj.position.y<0)
 }
 w.syncHeld(fly,null);assert.equal(fly.children.length,base)
})
test('two cardinal sources refill holes, but not dropped blocks or occupied cells',()=>{
 const sim=create(),w=sim.workbench,e=sim.environment,kit=e.kit()
 const cells=[...e.cells.values()]
 const c=cells.find(c=>!c.wet&&[0,1,100,-100,101].every(d=>{
  const t=e.cells.get(c.x*100+c.z+d);return t&&e.clearSite(t)
 }))
 const at=(i,j)=>e.cells.get((c.x+i)*100+c.z+j)
 e.position(c.x,c.z,0)
 w.changeWaterCell(at(1,0),true);w.changeWaterCell(at(1,1),true)
 w.editCell(c,false)
 assert.ok(c.vacant&&w.natural(c.x,c.z)>0)
 w.changeWaterCell(at(0,1),true);w.settleWater(at(0,1))
 assert.equal(w.natural(c.x,c.z),0)
 assert.ok(w.natural(c.x-1,c.z)>0)
 kit.stone=1
 assert.ok(w.work({direct:{place:1}}));advance(sim,1,20)
 assert.equal(w.natural(c.x,c.z),0);assert.equal(e.nearGoods('stone')[0].n,1)
 kit.dirt=1
 assert.ok(w.work({direct:{install:1}}));advance(sim,21,50)
 assert.ok(w.natural(c.x,c.z)>0);assert.equal(c.node.kind,'dirt')
 w.settleWater(c);assert.ok(w.natural(c.x,c.z)>0)
 assert.ok(w.work({direct:{collect:1}}));advance(sim,51,75)
 assert.equal(w.natural(c.x,c.z),0)
})
test('a bucket scoops a full cell while two adjoining sources refill it',()=>{
 const sim=create(),w=sim.workbench,e=sim.environment
 const src=[...e.cells.values()].find(c=>w.waterSpot(c,false)&&w.twoSources(c))
 e.position(src.x,src.z,0);e.kit().tool=w.container('bucket')
 assert.ok(w.work({direct:{water:1}}));advance(sim,1,20)
 assert.equal(w.natural(src.x,src.z),0)
 assert.equal(w.bucketFill(),1)
})
