'use strict'
const assert=require('node:assert/strict'),crypto=require('crypto')
const {course,routes}=require('../trio.cjs')
const labels=['自由生存','农业','水利','制造','建筑','繁殖','携卵','战斗','进食','拾放','自然过渡','散落食物']
const key=s=>crypto.createHash('sha256').update('parallel07/'+s).digest().readUInt32LE()
function sex(k,r,g){
 const a=Array.from({length:8},(_,i)=>i).sort((i,j)=>key([k,r,g,i])-key([k,r,g,j]))
 return a.slice(0,4).reduce((m,i)=>m|(1<<i),0)
}
const {groups,order}=require('./shuffle.cjs')
const policy=require('./program.cjs'),{balanced}=require('./shuffle.cjs')
function jobs(k,h,r){
 assert(routes.includes(k)&&r>=1&&r<=require('./cycle.cjs').end&&h.length===(r-1)%100)
 const grouping=groups(k,r)
 const base=k==='explore'?null:course(k).pick([h],h.length+1)[0]
 return Array.from({length:4},(_,g)=>{
  const {scene,level,tier,theme,slot}=base||policy.explore(h,r,g,balanced(r).slots[g])
  const j={theme,slot,ids:grouping[g],round:r,seconds:require('./cycle.cjs').roundSeconds,scene,level,name:labels[scene],tier,variant:h.length+g,seed:key('env/'+[k,r,g]),females:sex(k,r,g),paired:scene===5&&level<=2}
  if(k==='general'||(k==='explore'&&![0,7,10,11].includes(scene)))j.waterRevision=1
  return j
 })
}
function sum(rows){return rows.reduce((a,b)=>a+b,0)}
function combine(rows){
 const a=rows[0]
 if(typeof a==='number')return sum(rows)
 if(Array.isArray(a))return a.map((_,i)=>combine(rows.map(x=>x[i])))
 return Object.fromEntries(Object.keys(a).map(k=>[k,combine(rows.map(x=>x[k]))]))
}
function merge(k,parts){
 const xs=[...parts].sort((a,b)=>a.g-b.g)
 assert.deepEqual(xs.map(x=>x.g),[0,1,2,3])
 const job=xs[0].job,individual=order(xs,x=>x.individual)
 assert.equal(individual.length,32)
 const funnel=combine(individual),stats={}
 for(const field of ['operations','products','actions','gathered','deaths','meals','mealRewards','handMeals','matings','contacts','hatched','laid','revived','positives','negatives','fired','updates','over','drawn','corrected','up','down'])stats[field]=combine(xs.map(x=>x.stats[field]))
 for(const name of ['chains','detailByFly','opByFly','pickedFood','heldEaten'])stats[name]=order(xs,x=>x.stats[name])
 const src=xs.find(x=>x.job.scene===0)
 const free=src&&{members:src.job.ids.map((id,i)=>({id,fed:+!!src.individual[i].eat.completed,held:+!!src.stats.heldEaten[i]})),fed:src.individual.filter(x=>x.eat.completed).length,held:src.stats.heldEaten.filter(Boolean).length,dead:src.stats.revived,bat:src.stats.deaths[2]}
 const skills=xs.find(x=>![0,10,11].includes(x.job.scene))?.job.scene
 assert.equal(funnel.eat.completed,stats.meals);assert.equal(funnel.death.completed,stats.revived)
 assert.equal(funnel.mating.completed,stats.matings*2)
 assert.equal(sum(Object.values(funnel).map(x=>x.credit)),stats.positives+stats.negatives+stats.corrected)
 const scenes=[...new Set(xs.map(x=>x.job.name+' L'+x.job.level))].join(' · ')
 const goals=policy.summarize(xs),skillWorld=xs.find(x=>x.job.slot===3)
 const skillGoal=skillWorld&&policy.summarize([skillWorld])[skills]
 const skillChains=skillWorld&&skillWorld.stats.chains.filter(x=>[['pickupProcess','processPickup','toolCarve'],['materialAssembly','assemblyPickup'],['seedHarvest','fillIrrigate'],['conceiveLay'],[]][job.theme].some(k=>x[k])).length
 return {goals,theme:job.theme,skillGoal,skillChains,route:k,round:job.round,seconds:job.seconds,scene:k==='explore'?-1:job.scene,scenes,level:job.level,tier:job.tier,skills,free,stats,funnel,individual,groups:xs.map(x=>x.job.ids),structures:order(xs,x=>x.structures),hashes:order(xs,x=>x.hashes),prior:order(xs,x=>x.prior),maps:order(xs,x=>x.maps),totalEdges:sum(xs.map(x=>x.totalEdges)),wallMs:Math.max(...xs.map(x=>x.end))-Math.min(...xs.map(x=>x.start))}
}
module.exports={routes,labels,jobs,merge,sex,sum}
