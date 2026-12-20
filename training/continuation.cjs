'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash,json}=require('./format.cjs')
const {mask,course}=require('./trio.cjs')
const base=100,end=200
const version='continuation-02'
function load(dir,n){return JSON.parse(fs.readFileSync(path.join(dir,n+'.json')))}
function coverage(flies){
 const n=keys=>flies.filter(f=>keys.some(key=>f[key].completed>0)).length
 return {eat:n(['eat']),defend:n(['defend']),hit:n(['hit']),combat:n(['defend','hit']),mating:n(['mating']),sow:n(['sow']),harvest:n(['harvest'])}
}
function preflight(parent,route,base=100){
 assert([100,200,300].includes(base));const parentName=route+'-trio-0'+base/100
 const src=path.join(parent,parentName),b=load(src,'batch'),d=path.join(src,'A')
 assert.equal(b.state,'finished');assert.equal(b.completed,base);assert.equal(b.name,parentName)
 const m=load(d,'state'),initial=load(d,'initial'),prior=load(d,'round-'+base)
 assert.equal(m.round,base);assert.equal(m.structure.round,base)
 assert.deepEqual(m.maps,initial.maps);assert.equal(new Set(m.maps).size,32)
 assert.deepEqual(m.slots.map(x=>x.sha256),prior.hashes)
 assert.equal(hash(Buffer.from(JSON.stringify(m.structure))),prior.structureHash)
 const field=load(d,'field-'+base+'-after')
 assert.deepEqual(field.identity.weights,prior.hashes);assert.deepEqual(field.identity.maps,m.maps)
 assert.equal(field.identity.structureHash,prior.structureHash)
 assert.match(m.bank,/^fp64-[01]$/)
 return {src,d,b,m,prior}
}
function inherit(batch,dir,source){
 const base=batch.plan.base,{d,b,m,prior}=source,dest=path.join(dir,'A')
 for(const f of ['initial.json','state.json','round-'+base+'.json','maps',m.bank]){
  fs.cpSync(path.join(d,f),path.join(dest,f),{recursive:true,errorOnExist:true,force:false})
 }
 const earlier=base===100?[]:load(d,'context')
 assert.equal(earlier.length,base-100)
 if(earlier.length)assert.equal(hash(Buffer.from(JSON.stringify(earlier))),b.continued.context)
 const previous=Array.from({length:base},(_,i)=>{
  if(i<earlier.length)return earlier[i]
  const r=load(d,'round-'+(i+1))
  assert.equal(r.round,i+1)
  return {round:r.round,scene:r.scene,level:r.level,stats:{gathered:r.stats.gathered,actions:r.stats.actions,meals:r.stats.meals,mealRewards:r.stats.mealRewards,matings:r.stats.matings,hatched:r.stats.hatched,laid:r.stats.laid,deaths:r.stats.deaths,revived:r.stats.revived},coverage:coverage(load(d,'funnel-'+r.round))}
 })
 previous.at(-1).hashes=prior.hashes
 json(path.join(dest,'context.json'),previous)
 batch.mapSeed=b.mapSeed;batch.fresh=false
 batch.continued={source:b.name,round:base,prior:prior.hashes,structureHash:prior.structureHash,context:hash(Buffer.from(JSON.stringify(previous)))}
}
function history(dir,b){
 const base=b.plan.base,d=path.join(dir,'A'),p=load(d,'context')
 assert.equal(p.length,base);assert.equal(hash(Buffer.from(JSON.stringify(p))),b.continued.context)
 assert.deepEqual(p.at(-1).hashes,b.continued.prior)
 for(let n=base+1;n<=b.completed;n++){
  const row=load(d,'round-'+n)
  assert.deepEqual(row.prior,p.at(-1).hashes)
  p.push(row)
 }
 return p
}
function explore(h,round){
 const step=round-base,cycle=Math.floor((step-1)/4)
 const last=(j,n)=>h.filter(x=>x.scene===j).slice(-n)
 const free=last(0,4)
 const avg=(a,f)=>a.reduce((n,x)=>n+f(x),0)/Math.max(1,a.length)
 const eat=avg(free,x=>x.coverage.eat),combat=avg(free,x=>x.coverage.combat)
 const bats=avg(free,x=>x.stats.deaths[2]/Math.max(1,x.stats.revived))
 // Each block trains food and threat response, rehearses another skill,
 // then measures transfer with normal mobility, hunger and predators.
 let scene=[8,7,[5,1,5,2,5,3,1,4,6,5][cycle%10],0][(step-1)%4]
 let level=1
 if(scene===8){
  const reach=avg(last(8,3),x=>x.coverage.eat)
  const sequence=eat>=6&&reach>=6?[3,4,3,5]:eat>=3&&reach>=4?[2,3,3,4]:[1,2,3,3]
  level=sequence[cycle%4]
 }
 if(scene===7){
  // Level 1 is rabbit-only. Always expose this course to real bats.
  level=(bats>.45||combat<6)?[2,2,4,2,3][cycle%5]:[2,3,4][cycle%3]
 }
 const past=last(scene,1000)
 if(scene===5){
  const recent=last(5,3),success=recent.filter(x=>x.stats.matings>0).length
  level=success>=2?3:success?2:[1,2,3][past.filter(x=>x.round>base).length%3]
 }
 if([1,2,3,4,6].includes(scene)){
  const event={1:'sow',2:'irrigate',3:'kiln',4:'buildFence',6:'lay'}[scene]
  const r=past.at(-1)
  level=r?Math.min(4,Math.max(1,r.level+((r.stats.actions[event]||0)>0?1:-1))):1
 }
 return {scene,level,transfer:{eat,combat,bats,freeRounds:free.map(x=>x.round)}}
}
function nextCourse(route,base=100){
 assert([100,200,300].includes(base));const end=base+100
 const original=course(route)
 const plan={...original.plan,base,rounds:end,version:base===300?'continuation-04':base===200?'continuation-03':version,route,adaptiveGain:true}
 if(base>=200&&route==='explore'){plan.names=[...plan.names,'pickup','transfer'];plan.titles=[...plan.titles,'拾放','自然过渡']}
 if(base===300){
  plan.gain={scope:'individual-action-round',span:12,matingStepSpan:120,floor:.5,death:1}
  if(route==='explore'){
   plan.names.push('looseFood');plan.titles.push('落地食物拾取与进食')
   plan.levels=[...plan.levels,1,4,4]
  }
 }
 function pick([h],round){
  assert.equal(h.length,round-1);assert(round>base&&round<=end)
  const step=round-base
  const pick=route==='explore'?(base===300?require('./transfer.cjs').foodCourse(h,round):base===200?require('./transfer.cjs').transferCourse(h,round):explore(h,round)):original.pick([h.slice(base)],step)[0]
  const {scene,level,transfer}=pick
  const prev=h.filter(x=>x.scene===scene)
  let difficulty=level
  if(route==='general'&&prev.length&&prev.at(-1).round<=base){
   const r=prev.at(-1),n=require('./general/plan.cjs').success(r,scene)
   difficulty=Math.max(1,Math.min(plan.levels[scene],r.level+(n>=[0,5,1,3,4,1,2,5,5][scene]?1:n===0?-1:0)))
  }
  const job={world:'A',round,scene,level:difficulty,name:plan.names[scene],seed:(plan.seed+Math.imul(round,0x9e3779b9))>>>0,females:mask(route,round),paired:scene===5&&difficulty<=2,seconds:plan.seconds,variant:prev.length}
  if(transfer)job.transfer=transfer
  return [job]
 }
 return {plan,pick}
}
module.exports={preflight,inherit,history,nextCourse,coverage,explore,version}
