'use strict'
// Only add water on empty dry land. Avoid all spawn points and prepared sites.
function enrichWater(x,q,job){
 const meta={revision:1,before:0,after:0,wetBefore:0,wetAfter:0}
 const start=88+6*4096+300,at=k=>88+k*6
 const dist=(k,i)=>((k%64)-(i%64))**2+((k>>6)-(i>>6))**2
 const protectedCells=[]
 for(let f=0;f<34;f++)protectedCells.push((Math.round(x[start-300+6*f+1])+32)*64+Math.round(x[start-300+6*f])+32)
 for(let f=0;f<q;f++)protectedCells.push((Math.round(x[start+4*f+1])+32)*64+Math.round(x[start+4*f])+32)
 let state=(job.seed^0xb355ca11)>>>0
 const draw=n=>Math.floor(((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*n)
 const candidates=[],newCells=[]
 for(let k=0;k<4096;k++){
  const i=at(k)
  if(!x[i+1])meta.before++
  meta.wetBefore+=x[i+2]
  if(x[i+1]>.3&&!x[i+2]&&!x[i+3]&&!x[i+4]&&!x[i+5]&&k%64>=3&&k%64<=60&&(k>>6)>=3&&(k>>6)<=60&&protectedCells.every(p=>dist(k,p)>16))candidates.push(k)
 }
 const allowed=new Set(candidates)
 for(let p=0;p<12&&newCells.length<64&&allowed.size;p++){
  const pool=[...allowed],source=pool[draw(pool.length)]
  let edge=[source]
  for(let n=0;n<16&&edge.length&&newCells.length<64;n++){
   const k=edge.splice(draw(edge.length),1)[0]
   newCells.push(k);allowed.delete(k)
   for(const j of [k+1,k-1,k+64,k-64])if(allowed.has(j)&&!edge.includes(j))edge.push(j)
  }
 }
 for(const k of newCells){
  const i=at(k);x[i]=x[i+1]=x[i+2]=0
  for(let u=-3;u<=3;u++)for(let v=-3;v<=3;v++)if(u*u+v*v<=9){
   const j=at(k+64*v+u)
   if(x[j+1]>.3)x[j+2]=1
  }
 }
 for(let k=0;k<4096;k++){meta.after+=!x[at(k)+1];meta.wetAfter+=x[at(k)+2]}
 x.waterInfo=meta
 return x
}
module.exports={enrichWater}
