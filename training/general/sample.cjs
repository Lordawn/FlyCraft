'use strict'
const fs=require('node:fs'),path=require('node:path')
const T=require('../../web/vendor/three.min.js')
const acoustics=require('../../scripts/acoustics.cjs')
const {encodeRates,audioPorts}=require('../../web/brain.js')
const {cohort}=require('../social.cjs')
const sources=['world','habitat','senses','labor','locomotion','population','workshop']
const source=sources.map(k=>fs.readFileSync(path.join(__dirname,k==='senses'?'.':'../../web',k+'.js'),'utf8')).join('\n;\n').replace('let seed=2801','let seed=worldSeed%2147483646+1')
const build=new Function('THREE','FLYCRAFT_HEADLESS','document','addEventListener','Math','onresize','onkeydown','worldSeed','slots','encodeRates','job','acoustics','audioPorts','chem',source+'\n;\n'+fs.readFileSync(path.join(__dirname,'packet.js'),'utf8')+'\n;\n'+fs.readFileSync(path.join(__dirname,'mirror.js'),'utf8'))
function createSampler(q,job){
 if(!job.cudaVision)throw Error('Odor64 requires CUDA world')
 let z=job.seed>>>0
 const math=Object.create(Math)
 math.random=()=>((z=(Math.imul(z,1664525)+1013904223)>>>0)/4294967296)
 const el={getContext:()=>({fillRect(){}}),classList:{toggle(){}}}
 return build(T,true,{getElementById:()=>el,createElement:()=>el},()=>{},math,null,null,job.seed,cohort(q).map((p,i)=>({...p,sex:job.females==null?p.sex:((job.females>>>i)&1?"F":"M"),species:job.species?.[i]??0})),encodeRates,job,acoustics,audioPorts,require("../hj2d/odor.cjs"))
}
module.exports={createSampler}
