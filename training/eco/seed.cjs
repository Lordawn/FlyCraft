'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {cohort}=require('../social.cjs'),{layout}=require('../pairing.cjs'),io=require('../readout.cjs')
const T=require('../../web/vendor/three.min.js')
const source=['world','habitat','senses','labor','locomotion','population','workshop'].map(n=>fs.readFileSync(path.join(__dirname,'../../web',n+'.js'),'utf8')).join('\n;\n').replace('let seed=2801','let seed=worldSeed%2147483646+1')
const build=new Function('THREE','FLYCRAFT_HEADLESS','document','addEventListener','Math','onresize','onkeydown','worldSeed','trainingFood','slots',source+`
 startPopulation(slots,false,slots.length)
 return {columns,trees,fruits,animals,colony,seed,laborRules,recipes,capacity,meatDropChance,healing,seedChance,drySeconds,femaleCapacity,cycle,natural,available,key}
`)
function initialize(q,seed,paired,females){
 let z=seed>>>0
 const math=Object.create(Math);math.random=()=>((z=(Math.imul(z,1664525)+1013904223)>>>0)/4294967296)
 const el={getContext:()=>({fillRect(){}}),classList:{toggle(){}}}
 const slots=cohort(q)
 if(females!=null)slots.forEach((p,i)=>p.sex=(females>>>i)&1?"F":"M")
 const g=build(T,true,{getElementById:()=>el,createElement:()=>el},()=>{},math,null,null,seed,{adults:18,rate:.5175,cap:50,initial:28},slots)
 const fixed=paired?layout(slots,seed,(x,y)=>{const c=g.columns.get(g.key(x,y));return g.available(c)?c.height:null}):null
 const cells=[]
 for(let j=-32;j<32;j++)for(let i=-32;i<32;i++){
  const c=g.columns.get(g.key(i,j)),tree=g.trees.find(t=>t.x===i&&t.z===j)
  cells.push(c.height,g.natural(i,j),+c.wet,tree?.h||0,['','stone','wood','dirt','ore'].indexOf(c.node?.kind||''),g.fruits.findIndex(f=>f.position.x===i&&f.position.z===j)+1)
 }
 assert.equal(g.animals.length,50);assert.equal(g.fruits.length,28)
 const mobs=g.animals.flatMap(a=>[a.x,a.z,a.body.position.y,a.dir,a.seed,a.grazeAt])
 const bodies=g.colony.flatMap(({body},i)=>{const b=fixed?.anchors[i]||body;return [b.x,b.z,b.y,body.angle]})
 const aliases={open:'hinge',close:'hinge',smelt:'ignite',pottery:'ignite',withdraw:'store'}
 const costs=['',...io.names].flatMap(k=>g.laborRules.costs[aliases[k]||k]||[0,0])
 assert.deepEqual(g.recipes,{kiln:['stone',4],bucket:['wood',2],chest:['wood',4]})
 assert.deepEqual(g.capacity,{bucket:4,pot:8,chest:24})
 assert.deepEqual([g.seedChance,g.drySeconds,g.femaleCapacity,g.cycle,g.healing.cooldown,g.healing.foodPerHP,...g.healing.rates],[.65,25,1.6,120,5,.1,2,1.2,.6,.2,0])
 assert.deepEqual(g.meatDropChance,{rabbit:.4,fly:.1,bat:.05})
 return Float64Array.from([g.seed,z,...costs,...cells,...mobs,...bodies])
}
module.exports={initialize}
