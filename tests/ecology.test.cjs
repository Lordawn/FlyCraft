'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {Lineage}=require('../src/genetics/lineage.cjs')
const {assemble,snapshot}=require('../src/simulation.cjs')
const {world}=require('../src/headless.cjs')
function setup(capacity=5){
 const pop=new Lineage(3,1,()=>{},{capacity})
 // Force the timing of conception in incubation and interruption fixtures only.
 let draws=0
 pop.pairDraw=()=>++draws%40===0?0:.99
 const state=[0,1,2].map(i=>({life:{x:i===1?10:0,y:1,z:0,energy:90,matingOpen:i!==1,lay:false,land:true,hurt:false,attack:false}}))
 return {pop,state,advance:t=>pop.advance(state,t)}
}
test('empty slots, age, and one open partner cannot create a child',()=>{
 const {state,advance}=setup()
 state[1]=null
 for(let t=0;t<300;t++)assert.equal(advance(t).links.length,0)
 state[2].life.matingOpen=false
 for(let t=300;t<500;t++)assert.equal(advance(t).links.length,0)
 state[2].life.matingOpen=true;state[2].life.x=1.01
 assert.equal(advance(500).links.length,0)
 state[2].life.x=.95;state[2].life.energy=11
 assert.equal(advance(501).links.length,0)
})
test('each interruption resets the contact count',()=>{
 for(const [k,v] of [['x',2],['matingOpen',false],['attack',true],['hurt',true]]){
  const {pop,state,advance}=setup();pop.pairDraw=()=>.99
  for(let t=300;t<339;t++)assert.equal(advance(t).links[0].steps,t-299)
  const old=state[2].life[k];state[2].life[k]=v
  assert.equal(advance(339).costs.length,0)
  state[2].life[k]=old
  assert.equal(advance(340).links[0].steps,1)
 }
})
test('with and without pheromone, incubation and a new slot with all parents alive',()=>{
 for(const reverse of [true,false]){
  const {state,pop,advance}=setup()
  for(const {life} of state)life.secreting=reverse
  for(let t=300;t<339;t++)advance(t)
  assert.deepEqual(advance(339).costs,[2,0])
  assert.deepEqual(advance(399).carrying,[2])
  state[2].life.lay=true;state[2].life.land=false
  assert.equal(advance(400).eggs.length,0)
  state[2].life.land=true
  assert.equal(advance(401).eggs.length,1)
  assert.equal(advance(500).births.length,0)
  const result=advance(501),kid=result.births[0]
  assert.deepEqual([kid.slot,kid.mother,kid.father,kid.gen],[3,3,1,2])
  assert.equal(pop.slots.length,4)
  assert.ok(result.phenotypes.slice(15).every(v=>v===0))
  assert.ok(!pop.slots.some(p=>p.died!=null))
 }
})
test('capacity, loss before laying, independent hatching after laying',()=>{
 const full=setup(3)
 assert.equal(full.advance(300).links.length,0)
 for(const laid of [true,false]){
  const {state,advance}=setup()
  for(let t=300;t<340;t++)advance(t)
  state[2].life.lay=laid;advance(400)
  state.fill(null);advance(401)
  assert.equal(advance(500).births.length,Number(laid))
 }
})
test('four frozen populations produce 15 independent agents per species, no interbreeding',()=>{
 const groups=[1,2,3,4].map(seed=>snapshot(new Lineage(10,seed),200))
 const initial=assemble(groups)
 assert.equal(initial.length,60)
 const pop=new Lineage(60,1,()=>{},{initial,capacity:72})
 for(let i=0;i<4;i++)assert.equal(pop.slots.filter(p=>p.species===i).length,15)
 assert.notEqual(initial[0].genome,initial[4].genome)
 assert.throws(()=>assemble(groups.slice(1)))
 const pair=setup();pair.pop.slots[2].species=1
 assert.equal(pair.advance(310).links.length,0)
})
test('wild supply is time-limited, not consumption-triggered, and one seed yields 3 to 5 portions',()=>{
 const e=world(7,0).environment
 for(const f of e.fruits.slice())e.eatFruit(f)
 for(let i=0;i<8000;i++){e.advanceFood();if(e.fruits[0])e.eatFruit(e.fruits[0])}
 assert.equal(e.foodLedger.wild,115)
 assert.ok(Math.abs(e.foodLedger.wild*40/(400*1.15)-10)<1e-10)
 const c=[...e.cells.values()].find(c=>e.available(c)&&!c.wet)
 e.seed(1);assert.ok(e.sow(c))
 for(let j=0;j<500;j++)e.grow()
 const f=e.fruits.find(f=>f.userData.farmed)
 const amount=f.userData.portions
 assert.ok([3,4,5].includes(amount))
 for(let n=0;n<amount;n++)assert.ok(e.eatFruit(f))
 assert.equal(e.eatFruit(f),false)
})
function buildRing(sim,tiles){
 let tick=0
 const e=sim.environment,w=sim.workbench
 for(let i=0;i<8;i++){
  if(i%4===0){e.kit().wood=1;assert.ok(e.makeFence());assert.equal(e.nearGoods('fence')[0].n,3)}
  else{
   e.time(tick/20);assert.ok(e.pickupGround())
   while(e.kit().job&&tick<300){e.time(++tick/20);w.workTick()}
   tick+=6
  }
  assert.equal(e.kit().fence,1);assert.ok(e.placeFence(tiles[i]))
 }
 assert.equal(e.nearGoods('fence').length,0)
 e.time(0)
}
test('wood fences form connected enclosure; no eating through the fence',()=>{
 const sim=world(5,0),e=sim.environment
 e.animals.forEach(a=>a.health=0)
 const ring=c=>[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]].map(([i,j])=>e.cells.get((c.x+i)*100+c.z+j))
 const center=[...e.cells.values()].find(c=>e.clearSite(c)&&ring(c).every(e.clearSite))
 assert.ok(!e.makeFence());buildRing(sim,ring(center))
 e.seed(1);assert.ok(e.sow(center))
 assert.equal(e.fieldTrace.enclosed,1)
 assert.equal(e.getFenceCount(),8)
 const {x,z}=center
 assert.ok(e.fenceBetween(x+2,z,x,z))
 assert.equal(e.removeFence(ring(center)[3]),true)
 assert.equal(e.fenceBetween(x+2,z,x,z),false)
 assert.equal(e.kit().fence,1);assert.equal(e.fieldTrace.enclosed,0)
})
test('gate retrofit, neural operation, occupancy, path and enclosure accounting',()=>{
 const sim=world(2,0),e=sim.environment
 e.animals.forEach(a=>a.health=0)
 const ring=c=>[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]].map(([i,j])=>e.cells.get((c.x+i)*100+c.z+j))
 const c=[...e.cells.values()].find(c=>e.available(c)&&e.clearSite(c)&&ring(c).every(t=>e.clearSite(t)&&Math.abs(t.height-c.height)<.5))
 buildRing(sim,ring(c))
 const gate=ring(c)[3]
 e.seed(1);assert.ok(e.sow(c))
 e.position(c.x,c.z,Math.PI/2)
 const build=e.decode([1,0,0,0,0,0,1,0]),open=e.decode([.5,0,0,0,0,0,.5,0]),close=e.decode([0,.5,0,0,0,0,.5,0])
 assert.equal(e.operateGate(build),false)
 e.kit().wood=1;assert.ok(e.operateGate(build))
 assert.equal(e.kit().wood,0);assert.equal(e.fieldTrace.enclosed,1)
 const blocked=()=>e.fenceBetween(c.x+1.8,c.z,c.x,c.z)
 assert.ok(blocked())
 assert.equal(e.operateGate(open),false)
 e.time(2);e.position(c.x,c.z,-Math.PI/2)
 assert.equal(e.operateGate(open),false)
 e.position(c.x,c.z,Math.PI/2)
 assert.equal(e.operateGate(e.decode(Array(8).fill(0))),false)
 assert.ok(e.operateGate(open));assert.ok(!blocked())
 assert.equal(e.fieldTrace.enclosed,0)
 assert.equal(e.operateGate(close),false)
 const rabbit=e.animals.find(a=>!a.bat)
 Object.assign(rabbit,{x:gate.x,z:gate.z,health:35})
 e.time(4);assert.equal(e.operateGate(close),false)
 rabbit.x+=2
 assert.ok(e.operateGate(close));assert.ok(blocked())
 assert.equal(e.fieldTrace.enclosed,1)
 assert.ok(e.removeFence(gate))
 assert.equal(e.kit().wood,0);assert.equal(e.nearGoods('wood')[0].n,1)
 assert.equal(e.kit().fence,1)
 assert.deepEqual(e.fieldTrace.events.slice(-4).map(a=>a.kind),['gate','open','close','remove'])
})
test('genome screening deduplicates trials and ignores non-reproductive events',()=>{
 const {observe,summarize}=require('../src/screen.cjs')
 const pop=new Lineage(10,34)
 const pool=pop.slots.map(p=>p.genome)
 const sample=s=>observe(pop.slots,[...pop.slots,{mother:1,father:2},{mother:1,father:3}],s)
 const empty=summarize(pool,observe(pop.slots,pop.slots,17),4)
 assert.equal(empty.breeders.pool.length,0)
 assert.equal(empty.reserve.pool.length,4)
 assert.equal(summarize(pool,[...sample(17),...sample(17)],4).breeders.pool.length,0)
 const repeated=summarize(pool,[...sample(17),...sample(18)],4)
 assert.equal(repeated.breeders.pool.length,3)
 assert.deepEqual(empty.reserve.pool.map(p=>p.hash),repeated.reserve.pool.map(p=>p.hash))
})


test('genetic world can start the next contact one step after laying without a cooldown',()=>{
 const {advance,state}=setup(6)
 for(let t=300;t<=339;t++)advance(t)
 state[2].life.lay=true
 assert.equal(advance(399).eggs.length,1)
 assert.equal(advance(400).links[0].steps,1)
 for(let t=401;t<439;t++)advance(t)
 assert.deepEqual(advance(439).costs,[2,0])
 assert.equal(advance(499).births.length,1)
})
