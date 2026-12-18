'use strict'
const {range,limits}=require('../src/genetics/voice-range.cjs')
const clamp=v=>Math.max(0,Math.min(1,v))
const frequency=x=>limits.min*(limits.max/limits.min)**clamp(x)
const coordinate=f=>clamp(Math.log(f/limits.min)/Math.log(limits.max/limits.min))
const hearing=Array.from({length:16},(_,j)=>frequency(j/15))
function receive(tones,distance){
 if(!Number.isFinite(distance)||distance<0)throw Error('distance')
 const bins=Array(16).fill(0)
 for(const {hz,amplitude} of tones){
  if(!Number.isFinite(hz)||hz<limits.min||hz>limits.max||!Number.isFinite(amplitude)||amplitude<0)throw Error('outside world range')
  const x=15*coordinate(hz),j=Math.floor(x),p=(amplitude/(1+distance*distance))**2
  bins[j]+=p*(1-(x-j))
  if(j<15)bins[j+1]+=p*(x-j)
 }
 return bins
}
module.exports={limits,frequency,coordinate,hearing,range,receive}
// Each index pairs one frequency selector with its own level. No shared scalar average.
function emit(band,select,level){
 if(select.length!==10||level.length!==10)throw Error('two banks of ten required')
 const a=band.centers.map((hz,i)=>{
  if(!Number.isFinite(select[i])||!Number.isFinite(level[i]))throw Error('invalid voice')
  return {hz,amplitude:select[i]>=limits.threshold?clamp(level[i]):0}
 })
 const scale=Math.max(1,Math.hypot(...a.map(t=>t.amplitude)))
 return a.map(t=>({...t,amplitude:t.amplitude/scale})).filter(t=>t.amplitude>0)
}
function update(previous,spikes){
 if(previous.length!==10||spikes.length!==10)throw Error('bank width')
 return previous.map((v,k)=>clamp(.78*v+.25*spikes[k]))
}
module.exports.update=update
module.exports.emit=emit
