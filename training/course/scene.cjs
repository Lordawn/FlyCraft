'use strict'
const {initialize}=require('../eco/seed.cjs')
// Positions and nearby material only. Neural outputs are never injected.
function originalInput(count,job){
 const {scene:j,level:l,variant,seed}=job
 const paired=j===5&&l<=2
 const x=initialize(count,seed,paired||j===5&&l===3,job.females)
 const start=88+6*4096+300
 if(j===11||j===10||!j||j===1&&l===4||j===2&&l===5||j===5&&(l<=3||l===5))return x
 let z=(seed^0x764da935)>>>0
 const rand=()=>((z=(Math.imul(z,1664525)+1013904223)>>>0)/4294967296)
 if(j===5&&l===4){
  for(let f=0;f<count;f++){
   const u=Math.round(8*rand()-4),v=Math.round(8*rand()-4)
   x.set([u,v,x[88+6*((v+32)*64+u+32)]+.64,rand()*Math.PI*2],start+4*f)
  }
  return x
 }
 const points=Array.from({length:36},(_,i)=>[8*(i%6)-20,8*Math.floor(i/6)-20])
 for(let k=35;k;k--){const m=Math.floor((k+1)*rand());[points[k],points[m]]=[points[m],points[k]]}
 for(let f=0;f<count;f++){
  const [u,v]=points[f],a=rand()*Math.PI*2
  x.set([u,v,1.64,a],start+4*f)
  for(let i=-2;i<=2;i++)for(let k=-2;k<=2;k++){
   const p=88+6*((v+k+32)*64+u+i+32)
   x.set([1,1,0,0,0,0],p)
  }
 }
 return x
}
function sceneInput(count,job){
 const x=originalInput(count,job)
 if(job.frozen||!job.waterRevision)return x
 return require('./waters.cjs').enrichWater(x,count,job)
}
module.exports={sceneInput}
