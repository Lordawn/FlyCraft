'use strict'
const assert=require('assert/strict')
const routes=['general','staged','explore']
function mask(route,r){
 const h=require('crypto').createHash('sha256').update('trio01/'+route+'/'+r).digest('hex')
 const random=require('../scripts/assignment.cjs').rng(h)
 const a=Array.from({length:32},(_,i)=>i)
 for(let i=31;i;i--){const j=Math.floor(random()*(i+1));[a[j],a[i]]=[a[i],a[j]]}
 return a.slice(0,16).reduce((m,i)=>m|(1<<i),0)>>>0
}
function course(route){
 assert.ok(routes.includes(route))
 const {plan:base,success}=require(route==='staged'?'./staged/plan.cjs':'./general/plan.cjs')
 const plan={...base,route,worlds:[32],gender:'sha256-shuffle-v1',targets:route==='explore'?null:base.targets}
 function pick([h],round){
  assert.equal(h.length,round-1);assert(Number.isInteger(round)&&round>0&&round<=plan.rounds)
  const recent=h.filter(x=>!x.scene).slice(-4)
  const past=j=>h.filter(x=>x.scene===j)
  const missing=j=>recent.length&&recent.every(x=>!success(x,j))
  let scene=9
  if(route==='explore'){
   // Recheck transfer every fourth round, cool down repeated drills.
   const pool=round<=4?[8]:[8,1,2,3,4,5,6,7]
   const score=j=>(missing(j)?2:0)+(j===8?2:0)+Math.min(5,(round-(past(j).at(-1)?.round||0))/4)-h.slice(-3).filter(x=>x.scene===j).length*3
   scene=round%4===0||round===1?0:pool.sort((a,b)=>score(b)-score(a))[0]
  }
  if(route==='general'){
   const scores=plan.targets.map((n,j)=>{
    const p=past(j),focus=p.slice(-3)
    return p.length>=n?-Infinity:n*round/100-p.length+(j&&recent.length>=2&&missing(j)?.95:0)+(focus.length&&focus.every(x=>!success(x,j))?.7:0)-(j&&recent.length>=3&&recent.every(x=>success(x,j)>0)?1.25:0)-(h.at(-1)?.scene===j?1:0)+.12*((j+round)%5)
   })
   scene=scores.indexOf(Math.max(...scores))
  }
  const p=past(scene),last=p.at(-1)
  let level=1
  if(last&&scene<9){
   const ok=success(last,scene)
   level=Math.max(1,Math.min(plan.levels[scene],last.level+(ok>=[0,5,1,3,4,1,2,5,5][scene]?1:ok===0?-1:0)))
  }
  return [{world:'A',round,scene,level,name:plan.names[scene],seed:(plan.seed+Math.imul(round,0x9e3779b9))>>>0,females:mask(route,round),paired:scene===5&&level<=2,seconds:plan.seconds,variant:p.length}]
 }
 return {plan,pick}
}
module.exports={routes,mask,course}
