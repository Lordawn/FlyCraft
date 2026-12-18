'use strict'
// World-level diagnostics; this module never sees an individual genome or motor command.
const version='labor-policy-1',windowSize=5
const defaults=Object.freeze({workScale:1,recovery:1.6,swing:4,flightPerCell:.24})
const round=x=>+x.toFixed(4)
const bound=(v,lo,hi)=>Math.min(hi,Math.max(lo,round(v)))
function summarize(rows){
 const total=key=>rows.reduce((s,r)=>s+r.economy[key],0)
 const ticks=Math.max(1,total('personTicks'))
 const spent=Object.keys(rows[0].economy.spent).reduce((s,k)=>s+rows.reduce((t,r)=>t+r.economy.spent[k],0),0)
 const dead=rows.reduce((s,r)=>s+Object.values(r.economy.deaths).reduce((a,b)=>a+b,0),0)
 const combat=rows.reduce((s,r)=>s+r.economy.deaths.fly,0)
 return {seconds:rows.reduce((s,r)=>s+r.seconds,0),meanEnergy:round(total('totalEnergy')/ticks),
  low:round(total('lowTicks')/ticks),busy:round(total('workingTicks')/ticks),
  laborShare:round(rows.reduce((s,r)=>s+r.economy.spent.work,0)/Math.max(1,spent)),
  denied:total('denied'),started:total('started'),completed:total('finished'),
  invalid:total('invalid'),interrupted:total('interrupted'),deaths:dead,flyDeaths:combat,
  adultEnergyReady:round(total('readyTicks')/Math.max(1,total('adultTicks'))),
  meanAt15:round(rows.reduce((s,r)=>s+r.liveAt15,0)/rows.length),
  foodLeft:rows.reduce((s,r)=>s+r.food.stock,0),conceptions:rows.reduce((s,r)=>s+r.conceptions,0),
  longestContact:Math.max(...rows.map(r=>r.longestContact))/20}
}
function decide(rows,current){
 if(rows.length!==windowSize)throw Error('Incomplete window')
 const m=summarize(rows),next={...current},notes=[]
 if(m.low>.35){
  if(m.laborShare>=.45){
   next.workScale=bound(current.workScale-.05,.8,1.2)
   notes.push('低体力占比超过 35%，劳动占支出至少 45%，下调劳动耗能系数')
  }else{
   next.recovery=bound(current.recovery+.15,1.3,2.2)
   notes.push('低体力占比超过 35%，主要消耗来自非劳动，提高非工作时恢复')
  }
 }else if(m.deaths>=25&&m.flyDeaths/m.deaths>.6&&m.meanAt15<18){
  next.swing=bound(current.swing+.5,4,6)
  notes.push('同类致死超过 60% 且 15 秒存活均值低于 18，提高挥击成本')
 }else if(m.busy>.45&&m.meanEnergy>65&&m.low<.05){
  next.workScale=bound(current.workScale+.05,.8,1.2)
  notes.push('工作占比超过 45% 且体力持续充裕，提高劳动耗能系数')
 }
 const changed=Object.keys(next).some(k=>next[k]!==current[k])
 if(!changed)notes.push('未跨过调整阈值或已到安全边界，保持参数')
 if(!m.conceptions)notes.push('未观察到受精，保留双向求偶、接触时间和出生规则')
 return {version,source:rows.map(r=>r.id),from:rows.at(-1).id+1,metrics:m,previous:current,next,changed,notes}
}
module.exports={defaults,version,windowSize,summarize,decide}
