'use strict'
// Words 1–5 carry voice level, pitch, secretion, mating open and close as
// 16-bit counts. Even five substeps yield at most 75 spikes per ensemble.
const {voiceCells}=require('../web/brain.js')
function bank(batch,base){
 const channel=base.slice(),levels=new Float64Array(5*batch)
 voiceCells(base,65).forEach((u,k)=>{channel[u]=k<20?9+k%2:11+(k-20)%3})
 return {channel,reset(i){
  if(i===undefined)levels.fill(0)
  else levels.fill(0,i*5,i*5+5)
 },step(i,a){
  const reproductive={}
  for(let j=0;j<5;j++){
   const k=5*i+j
   levels[k]=Math.min(1,.78*levels[k]+(a[1+j]>>>16)/(j<2?10:15))
   if(j>=2&&(a[1+j]>>>16)&&levels[k]>=.15)reproductive[['secrete','matingOpen','matingClose'][j-2]]=levels[k]
   a[1+j]&=65535
  }
  return {voice:levels[5*i],pitch:levels[5*i+1],reproductive}
 }}
}
module.exports={bank}
