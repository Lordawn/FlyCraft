'use strict'
// Seeded placement only. No access to signals, scores or learned weights.
function isPaired(phase,round,every=5){
 return phase==='training'&&every>0&&round>0&&round%every===0
}
function layout(slots,seed,valid){
 let state=(seed^0x543312ee)>>>0
 const pick=n=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.floor(state/4294967296*n)}
 function shuffle(a){
  for(let i=a.length-1;i>0;i--){
   const j=pick(i+1),v=a[i];a[i]=a[j];a[j]=v
  }
  return a
 }
 const group=sex=>shuffle(slots.filter(s=>s.sex===sex).map(s=>s.slot))
 const males=group('M'),females=group('F')
 if(males.length!==females.length||males.length*2!==slots.length)throw Error('Fixed pairs require equal counts')
 const points=[],anchors=[],pairs=[]
 for(let x=-26;x<=26;x++)for(let z=-26;z<=26;z++){
  const height=valid(x,z)
  if(Number.isFinite(height))points.push({x,y:height+.64,z})
 }
 const order=shuffle(points)
 for(const spacing of [13,11,6]){
  pairs.length=0
  for(const p of order){
   if(pairs.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<spacing))continue
   const i=pairs.length,m= males[i],f=females[i]
   anchors[m]={...p,x:p.x-.4}
   anchors[f]={...p,x:p.x+.4}
   pairs.push({...p,male:m+1,female:f+1})
   if(pairs.length===males.length)return {anchors,pairs,spacing}
  }
 }
 throw Error('No valid fixed-pair placement')
}
module.exports={layout,isPaired}
