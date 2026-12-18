'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {traits,rates,validateRates,rng,founder,gamete,combine,express,STEP}=require('../src/genetics/genome.cjs')
const {Lineage,compatible}=require('../src/genetics/lineage.cjs')
test('every chromosome segregates, crossover has known breakpoints and mutation is bounded',()=>{
 const g=Array.from({length:4},()=>[Array(32).fill(-.4),Array(32).fill(.4)])
 const draw=rng(54),starts=new Set()
 let mutated=0,recombined=0
 for(let i=0;i<10000;i++){
  const {strands,route}=gamete(g,draw,'F')
  starts.add(route.map(r=>r.start).join(''))
  route.forEach(({start,cut,mutations},p)=>{
   if(cut!==null){assert.ok(cut>0&&cut<32);recombined++}
   const expected=Array.from({length:32},(_,j)=>g[p][start^Number(cut!==null&&j>=cut)][j])
   for(const {i,from,to} of mutations){
    mutated++;assert.equal(expected[i],from);assert.ok(Math.abs(to-from)<=STEP+1e-12)
    expected[i]=to
   }
   assert.deepEqual(strands[p],expected)
  })
 }
 assert.equal(starts.size,16)
 assert.ok(recombined>3500&&recombined<4500&&mutated>0&&mutated<40)
})
test('implicit decoder is symmetric, many-to-many, finite and bounded',()=>{
 const g=Array.from({length:4},()=>[Array(32).fill(0),Array(32).fill(0)])
 assert.deepEqual(express(g).phenotype,traits.map(t=>t.base))
 g[0][0][0]=.9
 assert.ok(express(g).phenotype.every((v,i)=>v!==traits[i].base))
 const draw=rng(8)
 for(let k=0;k<512;k++){
  const genome=founder(draw)
  const a=express(genome)
  assert.deepEqual(a,express(genome.map(([l,r])=>[r,l])))
  a.phenotype.forEach((v,i)=>assert.ok(v>=traits[i].min&&v<=traits[i].max))
 }
 for(const bad of [NaN,1.01,-2,undefined]){
  g[0][0][0]=bad
  assert.throws(()=>express(g))
 }
 assert.throws(()=>express([]))
})
test('gametes do not share mutable storage with parents or offspring',()=>{
 const draw=rng(8),mother=founder(draw),father=founder(draw)
 const copy=structuredClone(mother)
 const egg=gamete(mother,draw,'F'),sperm=gamete(father,draw,'M')
 const g=combine(egg,sperm)
 assert.deepEqual(g.map(p=>p[0]),egg.strands)
 assert.deepEqual(g.map(p=>p[1]),sperm.strands)
 g[0][0][0]=42
 assert.notEqual(egg.strands[0][0],42)
 assert.deepEqual(mother,copy)
})
test('independent random sex allows both mixed and single-sex cohorts',()=>{
 const group=new Lineage(4,2)
 assert.equal(new Set(group.slots.map(p=>p.sex)).size,1)
 assert.equal(group.availability(),false)
 group.advance([{},null,{},{}],0)
 assert.equal(group.advance([true,false,true,true],400).births.length,0)
 const sexes=new Lineage(1000,63).slots.map(p=>p.sex)
 assert.ok(sexes.every(s=>s==='F'||s==='M'))
 assert.ok(Math.abs(sexes.filter(s=>s==='F').length-500)<65)
})
test('no self or same-sex mating; no kinship veto',()=>{
 const f={sex:'F',id:4,mother:9,father:8},m={sex:'M',id:7,mother:3,father:1}
 assert.ok(compatible(f,m))
 for(const blocked of [f,{...m,id:4}])assert.ok(!compatible(f,blocked))
 for(const allowed of [{...m,id:8},{...m,mother:4},{...m,mother:9,father:8}])assert.ok(compatible(f,allowed))
})
test('both parents use identical rates for all chromosome pairs; invalid rates fail',()=>{
 const draw=rng(138),g=founder(draw)
 assert.deepEqual(rates,{crossoverPerPair:.10,mutationPerAllele:.00001,mutationStep:.08})
 const egg=rng(778),sperm=rng(778),cuts=[0,0,0,0]
 for(let k=0;k<500;k++){
  const m=gamete(g,egg,'F'),p=gamete(g,sperm,'M')
  assert.deepEqual(m,p)
  m.route.forEach((r,i)=>{if(r.cut!==null)cuts[i]++})
 }
 assert.ok(cuts.every(n=>n>20&&n<80))
 assert.equal(g.flat(2).length,256)
 for(const value of [Infinity,NaN,-.01,1.001,'0.3']){
  assert.throws(()=>validateRates({...rates,mutationPerAllele:value}))
  assert.throws(()=>validateRates({...rates,crossoverPerPair:value}))
 }
})
test('extreme inputs remain finite and within conservative expression bounds',()=>{
 for(const a of [-1,1])for(const b of [-1,1]){
  const g=Array.from({length:4},()=>[Array(32).fill(a),Array(32).fill(b)])
  const {phenotype}=express(g)
  for(const [j,v] of phenotype.entries()){
   const {base,min,max}=traits[j]
   assert.ok(Number.isFinite(v)&&Math.abs(v-base)<=.32*Math.min(base-min,max-base))
  }
 }
})
test('256 independent 0.001% trials per offspring, not one trial per chromosome',()=>{
 const {offspringRisk}=require('../src/genetics/genome.cjs')
 const {unchanged,atLeastOne}=offspringRisk()
 assert.equal(unchanged,(1-0.001/100)**256)
 assert.ok(Math.abs(atLeastOne*100-0.25567387617613235)<1e-10)
 const g=founder(rng(18))
 let draws=0
 const draw=()=>{draws++;return .8}
 gamete(g,draw,'F');gamete(g,draw,'M')
 // Eight start choices, eight crossover draws, then one draw per allele.
 assert.equal(draws,16+256)
})
test('genetic lifespan is symmetric, bounded, inherited and independent of homologue order',()=>{
 const {lifespanTicks}=require('../src/genetics/genome.cjs'),draw=rng(9)
 const zero=founder(()=>.5)
 assert.equal(lifespanTicks(zero),18000)
 for(let i=0;i<1000;i++){
  const a=founder(draw),b=founder(draw)
  const g=combine(gamete(a,draw,'F'),gamete(b,draw,'M'))
  const t=express(g).lifespanTicks
  assert.ok(Number.isInteger(t)&&t>=14400&&t<=21600)
  assert.equal(lifespanTicks(g.map(([x,y])=>[y,x])),t)
  assert.equal(lifespanTicks(g.map(p=>p.map(h=>h.map(x=>-x))))+t,36000)
  assert.equal(new Lineage(1,i,()=>{},{initial:[{genome:g}]}).slots[0].lifespanTicks,t)
 }
})
