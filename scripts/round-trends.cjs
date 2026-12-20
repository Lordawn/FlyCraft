'use strict'
// Read only committed rounds. No controller, GPU or model loading.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {group,names,labels}=require('./behavior-distribution.cjs')
const {atomic}=require('../training/format.cjs')
const root=path.resolve(__dirname,'../runs/training'),out=path.join(root,'behaviors')

const keys=['general','staged','explore']
const events={gatherTotal:'全部采集',gatherCrop:'采集·农作物',gatherSoil:'采集·泥土',gatherWood:'采集·木块',gatherTree:'采集·树木',gatherStone:'采集·石头',gatherOre:'采集·矿石',gatherFood:'采集·野果及肉',pregnancies:'受孕次数',contacts:'接触配对',born:'孵化次数',paidMeals:'可奖励进食',heldMeals:'手持进食',starve:'饿死',bat:'蝙蝠击杀',rabbit:'兔子击杀',fly:'同类击杀',positive:'正向强化',negative:'负向强化'}
const metricNames={...labels,covered:'执行覆盖个体数'}
const read=f=>JSON.parse(fs.readFileSync(f+'.json','utf8'))
function source(k,id){
 const name=k+'-trio-0'+id,d=path.join(root,name),first=(id-1)*100+1
 const poll=group(name,k,first,'A'),points=[]
 return ()=>{
  const batch=read(d+'/batch'),r=poll()
  assert.equal(batch.name,name);assert.equal(r.ids.length,32)
  assert(r.completed>=first-1&&r.completed<=first+99)
  for(let j=points.length;j<r.rows.length;j++){
   const n=first+j,a=read(d+'/A/round-'+n),s=a.stats,b=r.rows[j]
   assert.equal(a.round,n);assert.equal(s.ticks,4800);assert.equal(s.fullSenses.frames,4800)
   const values={}
   for(const m of Object.keys(metricNames)){
    const row=values[m]={}
    for(const key of Object.keys(names)){
     const arr=b[key][m==='covered'?'executions':m]
     assert.equal(arr.length,32)
     row[key]=m==='covered'?arr.filter(Boolean).length:arr.reduce((x,y)=>x+y,0)
    }
   }
   const v=values.executions
   Object.assign(v,{pregnancies:s.matings,contacts:s.contacts,born:s.hatched,paidMeals:s.mealRewards,heldMeals:s.handMeals,starve:s.deaths[1],bat:s.deaths[2],rabbit:s.deaths[3],fly:s.deaths[4],positive:s.positives,negative:s.negatives})
   const src=s.gathered||v
   const total=src.dig+src.stone+src.ore+src.wood+src.chop+src.collect+src.harvest
   if(s.gathered)assert.equal(total,v.collect)
   Object.assign(v,{gatherTotal:total,gatherCrop:src.harvest,gatherSoil:src.dig,gatherWood:src.wood,gatherTree:src.chop,gatherStone:src.stone,gatherOre:src.ore,gatherFood:src.collect})
   assert.equal(v.eat,s.meals);assert.equal(v.mating,2*v.pregnancies);assert.equal(v.death,s.revived)
   assert(Object.values(v).every(x=>Number.isSafeInteger(x)&&x>=0))
   points.push({n,scene:batch.plan.titles[a.scene],level:a.level,speed:240000/a.wallMs,values})
  }
  return {points,ids:r.ids,done:batch.state==='finished'||batch.state==='paused'}
 }
}
function reader(k,batch){
 const feeds=Array.from({length:batch},(_,j)=>source(k,j+1))
 let count=-1
 return ()=>{
  const all=feeds.map(f=>f()),a=all[0],b=all.at(-1);for(const p of all.slice(0,-1)){assert.deepEqual(p.ids,b.ids);assert.equal(p.points.length,100)}
  assert.deepEqual(a.ids,b.ids)

  if(count!==b.points.length){
   const data={key:k,names,events,metricNames,blocks:all.map(x=>x.points),sampled:new Date().toISOString()}
   atomic(path.join(out,'trend-'+k+'.js'),'window.flyTrends=window.flyTrends||{};window.flyTrends.'+k+'='+JSON.stringify(data)+';')
   count=b.points.length;console.log(data.sampled,k,(batch-1)*100+count)
  }
  return b.done
 }
}

module.exports={reader}
