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
// With random regrouping, use distinct identities for the last four free trials.
function coverage32(free,k){
 const ids=new Map()
 for(const row of free)for(const sample of row.members||[]){
  const a=ids.get(sample.id)||[0,0];a[0]+=sample[k];a[1]++;ids.set(sample.id,a)
 }
 return ids.size?32*sum([...ids.values()].map(([s,n])=>s/n))/ids.size:sum(free.map(r=>r[k]))
}
function explore(h,r,g){
 const i=(r-1)%100,cycle=Math.floor(i/4),phase=(i+g)%4
 const free=h.slice(-4).map(x=>x.free)
 let tier=h.at(-1)?.tier??2
 if(i%4===0&&free.length===4){
  const sum=k=>k==='fed'||k==='held'?coverage32(free,k):free.reduce((n,x)=>n+x[k],0)
  const bat=sum('bat')/Math.max(1,sum('dead'))
  if(sum('fed')>=6&&sum('held')>=2&&sum('dead')<=110&&bat<=.65)tier=Math.min(4,tier+1)
  else if(sum('fed')<3||sum('dead')>150||bat>.8)tier=Math.max(1,tier-1)
 }
 const skill=[5,1,10,2,5,3,1,4,10,6][cycle%10]
 const scene=[0,11,10,skill][phase]
 let level=1
 if(scene===11)level=cycle%4===3?Math.min(4,tier+1):tier
 // Alternate medium-distance practice with adaptive trials. Keep all natural tests unchanged.
 if(scene===11&&cycle%2===0)level=Math.max(2,level)
 if(scene===10)level=phase===3?Math.min(3,tier+1):cycle%4===3?4:tier

 if(scene===5)level=[1,1,3,1][Math.floor(cycle/2)%4]
 if([1,2,3,4,6].includes(scene))level=1+Math.floor(h.filter(x=>x.skills===scene).length/4)%4
 return {scene,level,tier}
}
function jobs(k,h,r){
 assert(routes.includes(k)&&r>=1&&r<=require('./cycle.cjs').end&&h.length===(r-1)%100)
 const grouping=groups(k,r)
 const base=k==='explore'?null:course(k).pick([h],h.length+1)[0]
 return Array.from({length:4},(_,g)=>{
  const {scene,level,tier}=base||explore(h,r,g)
  const j={ids:grouping[g],round:r,seconds:require('./cycle.cjs').roundSeconds,scene,level,name:labels[scene],tier,variant:h.length+g,seed:key('env/'+[k,r,g]),females:sex(k,r,g),paired:scene===5&&level<=2}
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
 for(const field of ['actions','gathered','deaths','meals','mealRewards','handMeals','matings','contacts','hatched','laid','revived','positives','negatives','fired','updates','over','drawn','corrected','up','down'])stats[field]=combine(xs.map(x=>x.stats[field]))
 for(const name of ['pickedFood','heldEaten'])stats[name]=order(xs,x=>x.stats[name])
 const src=xs.find(x=>x.job.scene===0)
 const free=src&&{members:src.job.ids.map((id,i)=>({id,fed:+!!src.individual[i].eat.completed,held:+!!src.stats.heldEaten[i]})),fed:src.individual.filter(x=>x.eat.completed).length,held:src.stats.heldEaten.filter(Boolean).length,dead:src.stats.revived,bat:src.stats.deaths[2]}
 const skills=xs.find(x=>![0,10,11].includes(x.job.scene))?.job.scene
 assert.equal(funnel.eat.completed,stats.meals);assert.equal(funnel.death.completed,stats.revived)
 assert.equal(funnel.mating.completed,stats.matings*2)
 assert.equal(sum(Object.values(funnel).map(x=>x.credit)),stats.positives+stats.negatives+stats.corrected)
 const scenes=[...new Set(xs.map(x=>x.job.name+' L'+x.job.level))].join(' · ')
 return {route:k,round:job.round,seconds:job.seconds,scene:k==='explore'?-1:job.scene,scenes,level:job.level,tier:job.tier,skills,free,stats,funnel,individual,groups:xs.map(x=>x.job.ids),structures:order(xs,x=>x.structures),hashes:order(xs,x=>x.hashes),prior:order(xs,x=>x.prior),maps:order(xs,x=>x.maps),totalEdges:sum(xs.map(x=>x.totalEdges)),wallMs:Math.max(...xs.map(x=>x.end))-Math.min(...xs.map(x=>x.start))}
}
module.exports={routes,labels,jobs,merge,sex,sum}
