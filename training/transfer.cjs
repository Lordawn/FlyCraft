'use strict'
// Only initial conditions and scene scheduling vary. No reward changes.
function transferCourse(h,round){
 const step=round-201,cycle=Math.floor(step/5)
 const recent=(j,n)=>h.filter(r=>r.scene===j).slice(-n)
 const mean=(a,f)=>a.reduce((s,x)=>s+f(x),0)/Math.max(1,a.length)
 const free=recent(0,4),bridge=recent(10,4)
 const coverage=a=>mean(a,r=>r.coverage.eat)
 const eat=coverage(free),combat=mean(free,r=>r.coverage.combat)
 const bats=mean(free,r=>r.stats.deaths[2]/Math.max(1,r.stats.revived))
 const mortality=mean(free,r=>r.stats.revived)
 const last=bridge.at(-1),trained=coverage(bridge)
 const transfer={eat,combat,bats,mortality,trained,freeRounds:free.map(r=>r.round)}
 const skill=[5,1,5,2,5,3,1,4,5,6][cycle%10]
 const scene=[10,8,10,skill,0][step%5]
 let level=1
 if(scene===10){
  // Recommend the next pressure tier only from multiple completed trials.
  const prior=last?.transfer?.tier??1
  const ready=trained>=4&&eat>=3&&mortality<=120&&bats<.70
  const struggling=trained<2||eat<1||mortality>155
  let tier=prior
  if(step%5===0&&bridge.length>=4)tier=Math.max(1,Math.min(4,prior+(ready?1:struggling?-1:0)))
  // Periodic transfer probes prevent indefinite dependence on the easiest tier.
  level=step%5===2?Math.min(4,tier+(cycle%4===3?2:1)):tier
  Object.assign(transfer,{tier,batCount:4*level,fruitRadius:level===4?null:level})
 }else if(scene===8){
  // Free foraging, no immobilization or automatic hand feeding.
  level=eat>=5?[3,4,5,4][cycle%4]:[3,3,4,3][cycle%4]
 }else if(scene===5){
  const attempts=recent(5,3)
  level=attempts.some(r=>r.stats.matings)?3:1
 }else if(scene!==0){
  const r=recent(scene,1)[0]
  const event={1:'sow',2:'irrigate',3:'kiln',4:'buildFence',6:'lay'}[scene]
  level=r?Math.max(1,Math.min(4,r.level+((r.stats.actions[event]||0)>0?1:-1))):1
 }
 return {scene,level,transfer}
}
function foodCourse(h,round){
 const step=round-301,cycle=Math.floor(step/5),phase=step%5
 // Retain a natural transfer, a rotating skill and a free round in every cycle.
 const old=transferCourse(h,201+cycle*5+(phase===2?0:phase))
 if(phase!==0&&phase!==1)return old
 const practice=h.filter(x=>x.scene===11).slice(-4)
 const avg=k=>practice.reduce((n,x)=>n+x.stats[k].filter(Boolean).length,0)/Math.max(1,practice.length)
 const picked=avg('pickedFood'),fed=avg('heldEaten')
 let rank=practice.at(-1)?.transfer?.rank??1
 if(!phase&&practice.length===4)rank=Math.min(4,Math.max(1,rank+(fed>=3&&picked>=6?1:fed<1||picked<3?-1:0)))
 const level=phase?Math.min(4,rank+1+(cycle%4===3?1:0)):rank
 return {scene:11,level,transfer:{...old.transfer,rank,picked,fed,radius:level-1,predators:4*(level-1)}}
}
module.exports={transferCourse,foodCourse}
