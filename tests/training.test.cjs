'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const chem=require('../training/hj2d/odor.cjs')
const {balanced}=require('../training/independent/shuffle.cjs')
const {summarize}=require('../training/independent/program.cjs')
test('sparse odor vectors preserve source concentration',()=>{
 const p=chem.profile('fruit'),mix=new Float64Array(64)
 a.equal(p.length,64)
 a(p.filter(Boolean).length>=6&&p.filter(Boolean).length<=10)
 a(Math.abs(Math.hypot(...p)-1)<1e-12)
 chem.add(mix,p,1);chem.add(mix,p,1)
 a.deepEqual([...mix],p.map(v=>v*2))
 a.deepEqual(chem.temporary('123'),chem.temporary('123'))
})
test('each four-round block gives every fly one visit to each slot',()=>{
 for(let n=1;n<=500;n+=4){
  const slots=Array.from({length:32},()=>new Set())
  for(let r=n;r<n+4;r++){
   const b=balanced(r)
   a.equal(new Set(b.ids.flat()).size,32)
   b.ids.forEach((ids,g)=>ids.forEach(i=>slots[i].add(b.slots[g])))
  }
  a(slots.every(s=>s.size===4))
 }
})
test('physical completions count once per fly and dropping is not building',()=>{
 const part={job:{scene:3,level:1,ids:[0,1]},individual:Array(2).fill({mating:{},lay:{},defend:{},eat:{}}),
 stats:{detailByFly:[{makeChisel:{finished:4},sow:{finished:2}},{dropLoose:{finished:3},irrigate:{finished:1}}]}}
 a.deepEqual(summarize([part]).slice(1,5).map(x=>x.ok),[[0],[1],[0],[]])
})
