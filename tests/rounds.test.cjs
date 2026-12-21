'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
const {jobs,routes}=require('../training/independent/course.cjs')
const {roundSeconds,roundTicks}=require('../training/independent/cycle.cjs')
test('100 rounds with four balanced worlds per route',()=>{
 assert.equal(roundSeconds,300);assert.equal(roundTicks,6000)
 for(const k of routes){
  const h=[],totals=Array(12).fill(0)
  for(let r=1;r<=100;r++){
   const plan=jobs(k,h,r)
   assert.equal(plan.length,4);assert.equal(new Set(plan.flatMap(j=>j.ids)).size,32)
   for(const j of plan){
    assert.equal(j.ids.length,8);assert.equal(j.seconds,300)
    assert.equal(j.females.toString(2).split('1').length-1,4);totals[j.scene]++
    if(k==='staged')assert.equal(j.scene,9)
   }
   if(k==='explore')for(const scene of [0,10,11])assert(plan.some(j=>j.scene===scene))
   const j=plan[0]
   h.push({...j,goals:Array(9).fill({ok:[],ready:[]}),skillGoal:{ok:[],ready:[]},skillChains:0,stats:{actions:new Proxy({},{get:()=>0}),meals:0,matings:0,hatched:0,laid:0},free:{members:plan.find(x=>x.slot===0)?.ids.map(id=>({id,held:0,fed:0})),dead:0,fed:0,held:0,bat:0},skills:plan.find(x=>![0,10,11].includes(x.scene))?.scene})
  }
  if(k==='general')assert.deepEqual(totals.slice(0,9),[25,11,10,12,7,11,6,3,15].map(n=>4*n))
 }
})
test('every train-time dependency is present or a build/data input',()=>{
 for(const f of require('../training/independent/dependencies.json')){
  if(!f.startsWith('data/')&&!/\.(exe|ptx)$/.test(f))assert(fs.existsSync(f),f)
 }
})
