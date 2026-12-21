'use strict'
const fs=require('fs'),cp=require('child_process'),os=require('os'),path=require('path'),assert=require('assert/strict')
const {routes,sum}=require('../training/independent/course.cjs')
const {read,engine}=require('../training/independent/worker.cjs')
const {names,labels,measure}=require('./behavior-distribution.cjs')
const {atomic}=require('../training/format.cjs')
const oldLabels={...labels},keys=Object.keys(names)
const fields={...labels,credit:'有效更新',cancelled:'主动取消或超时'}
function field(k,m){return m!=='executions'?m:['secrete','matingOpen','matingClose'].includes(k)?'started':['wing','lift','left','right','reverse','descend','rest'].includes(k)?'intent':'completed'}
function metrics(rows){
 const out={}
 for(const k of keys){
  out[k]={}
  for(const m of Object.keys(fields)){
   const a=Array(32).fill(0),id=field(k,m)
   for(const r of rows)for(let i=0;i<32;i++)a[i]+=r.individual[i][k][id]
   assert(a.every(Number.isSafeInteger));out[k][m]=measure(a,rows.length)
  }
 }
 return out
}
function point(r){
 const s=r.stats,g=s.gathered,values={}
 for(const m of [...Object.keys(oldLabels),'covered']){
  const row=values[m]={}
  for(const k of keys){
   const f=field(k,m==='covered'?'executions':m)
   row[k]=m==='covered'?r.individual.filter(x=>x[k][f]).length:r.funnel[k][f]
  }
 }
 Object.assign(values.executions,{pregnancies:s.matings,contacts:s.contacts,born:s.hatched,paidMeals:s.mealRewards,heldMeals:s.handMeals,starve:s.deaths[1],bat:s.deaths[2],rabbit:s.deaths[3],fly:s.deaths[4],positive:s.positives,negative:s.negatives+s.corrected,gatherTotal:s.actions.collect,gatherCrop:g.harvest,gatherSoil:g.dig,gatherWood:g.wood,gatherTree:g.chop,gatherStone:g.stone,gatherOre:g.ore,gatherFood:g.collect})
 return {n:r.round,scene:r.scenes,level:r.level||1,speed:r.seconds*1000/r.wallMs,values}
}
const hardware=()=>os.cpus().reduce(([i,t],x)=>[i+x.times.idle,t+sum(Object.values(x.times))],[0,0])
let prev=hardware(),last=0
const cache={},paths=require('../training/independent/cycle.cjs'),away=true
function sample(root=paths.out,out=paths.home+'/panel',live=true){
 fs.mkdirSync(out,{recursive:true})
 const b=fs.existsSync(root+'/batch.json')?read(root+'/batch'):{state:'waiting',completed:0,base:0,rounds:100}
 const cycle={base:b.base,end:b.rounds},folder=paths.home+'/history'
 const available=f=>fs.existsSync(f+'.json')
 const time=new Date().toISOString()
 const worlds=routes.map((k,i)=>{
  const dir=folder+'/'+k,m=require('../training/independent/fresh.cjs').origin(k)+'state',ids=available(m)?read(m).maps:[]
  let c=cache[k]
  if(!c||c.n!==b.completed||c.base!==b.base){
   const series=(start,count)=>Array.from({length:count},(_,i)=>dir+'/round-'+(start+i)).filter(available).map(read)
   const rows=series(b.base+1,b.completed-b.base)
   for(const r of rows)assert.deepEqual(r.maps,ids)
   const trends={...read('training/independent/chart-labels'),key:k,base:b.base,blocks:[b.base?series(b.base-99,100).map(point):[]]}
   trends.blocks.push(rows.map(point));trends.sampled=time
   trends.events.negative='负向更新（已禁用）';trends.metricNames.credit=fields.credit
   atomic(out+(away?'/trend-away-':'/trend7-')+k+'.js','window.flyTrends=window.flyTrends||{};window.flyTrends.'+k+'='+JSON.stringify(trends)+';')
   c=cache[k]={n:rows.length===b.completed-b.base?b.completed:-1,base:b.base,last:rows.at(-1),data:rows.length?[rows,rows.slice(-10),rows.slice(-1)].map(metrics):[]}
  }
  const r=c.last,s=r?.stats
  const p=b.state==='evaluating'&&b.eval?.k===k?b.eval:{phase:b.state,round:b.round||b.completed,progress:b.progress?.[i]||0}
  const field=['baseline','after'].map(side=>b.completed===cycle.end&&available(dir+'/field-'+cycle.end+'-'+side)?require('../training/'+engine(k)+'/field.cjs').summarize([read(dir+'/field-'+cycle.end+'-'+side)]):null)
  return {ids,error:c.n<0?"统计数据缺失，统计不完整":null,state:b.state,completed:b.completed,p,verified:{independent:[ids.length]},scene:[...new Set(b.scenes?.[i]||[])].join(' · '),speed:r&&r.seconds*1000/r.wallMs,data:c.data,field,structure:{total:r?.totalEdges},food:s&&{picked:s.pickedFood,held:s.heldEaten},summary:s&&{deaths:s.revived,starve:s.deaths[1],matings:s.matings,over:s.over,drawn:s.drawn,corrected:s.corrected,spikes:s.fired}}
 })
 const gpu=cp.spawnSync('nvidia-smi',['--query-gpu=utilization.gpu,memory.used,memory.total,power.draw,temperature.gpu','--format=csv,noheader,nounits'],{encoding:'utf8',timeout:3000,windowsHide:true}).stdout?.trim()
 const cur=hardware(),cpu=Math.round(100*(1-(cur[0]-prev[0])/(cur[1]-prev[1]||1)));prev=cur
 const h={roundSeconds:b.seconds??paths.roundSeconds,roundTicks:(b.seconds??paths.roundSeconds)*20,base:cycle.base,end:cycle.end,negativeB:false,time,gpu,cpu,ram:Math.round((os.totalmem()-os.freemem())/2**30),names,labels:fields,worlds}
 atomic(out+(away?'/trio-away.js':'/trio-seventh.js'),'window.trio='+JSON.stringify(h)+';')
 if(live&&process.env.FLY_NO_HISTORY!=='1'&&fs.existsSync(root+'/batch.json')){
  fs.mkdirSync(folder,{recursive:true})
  fs.appendFileSync(folder+'/hardware.jsonl',JSON.stringify({...h,worlds:worlds.map(({data,ids,...r})=>r)})+'\n')
  if(Date.now()-last>900000||['paused','finished'].includes(b.state)){
   fs.appendFileSync(folder+'/quarter-hour.jsonl',JSON.stringify(h)+'\n');last=Date.now()
  }
 }
 return h
}
module.exports={sample,point,metrics}
if(require.main===module){
 function tick(){try{sample()}catch(e){console.error(e.message)}}
 tick()
 if(!process.argv.includes('--once')){setInterval(tick,10000);process.on('disconnect',()=>process.exit())}
}
