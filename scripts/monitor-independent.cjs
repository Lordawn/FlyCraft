'use strict'
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os'),assert=require('assert/strict')
process.chdir(path.resolve(__dirname,'..'))
delete process.env.FLY_ISOLATED
const {names:legacy,labels,measure}=require('./behavior-distribution.cjs')
const {atomic}=require('../training/format.cjs')
const home='runs/independent',out=home+'/panel',routes=['general','staged','explore']
const read=f=>JSON.parse(fs.readFileSync(f+'.json'))
const cache={},names=Object.fromEntries(Object.entries(legacy).filter(([k])=>!('drink dig chop wood stone ore water smelt pottery unload kiln bucket chest fence gate open close buildFence sow harvest irrigate'.split(' ').includes(k))))
Object.assign(names,{collect:'作用',place:'放下',install:'放置',carry:'拾取'})
const ops={harvestRaw:'采集总计',sawBoard:'加工木板',splitRod:'加工木杆',makeChisel:'制作石凿',carveTable:'雕刻石台',removeTable:'拆石台',pickPackage:'拾取工具或容器',pickFacility:'搬起设施',pickSurface:'拿取台面物品',placeSurface:'摆放台面材料',dropPackage:'放下工具或容器',charge:'炉子装料',stoke:'加燃料',ignite:'点火',removeBlock:'拆方块',erectPost:'立栅栏',dismantleFacility:'拆设施',unload:'出炉',assemble:'台面合成',toggle:'开关栅栏门',makeGate:'改装栅栏门',sow:'播种',pour:'倒水',fill:'取水',irrigate:'灌溉',pickLoose:'拾取散落物',placeBlock:'安置方块',installFacility:'安置设施',harvest:'收获作物',removePost:'拆栅栏',dropLoose:'放下散落物',makeKiln:'制炉',makeBucket:'制桶',makeChest:'制箱',makeFence:'制栅栏',makeStoneAxe:'石斧',makeStonePick:'石镐',makeCopperAxe:'铜斧',makeCopperPick:'铜镐'}
const chains={pickupMeal:'拾食→进食',pickupProcess:'拾料→加工',processPickup:'拾料→加工→再拾取',toolCarve:'拾凿→凿台',seedHarvest:'拾种→播种→收获',fillIrrigate:'取水→灌溉',materialAssembly:'拾料→摆放→合成',assemblyPickup:'合成→取成品',conceiveLay:'受孕→产卵'}
const extra={...ops,...chains,pickedFood:'拾取食物',heldEaten:'手持进食'}
const fields={...labels,credit:'有效强化',cancelled:'主动取消或超时'}
function value(r,i,k,m){
 if(k in chains)return r.stats.chains[i][k]
 if(k==='pickedFood'||k==='heldEaten')return r.stats[k][i]
 if(k in ops)return r.stats.opByFly[i][k]??r.stats.detailByFly[i][k]?.finished??0
 const f=m!=='executions'?m:['secrete','matingOpen','matingClose'].includes(k)?'started':['wing','lift','left','right','reverse','descend','rest'].includes(k)?'intent':'completed'
 return r.individual[i][k][f]
}
const all={...names,...extra}
function metrics(rows){
 const out={}
 for(const k in all){
  out[k]={}
  for(const m of k in extra?['executions']:Object.keys(fields)){
   const vals=Array(32).fill(0)
   for(const r of rows)for(let j=0;j<32;j++)vals[j]+=value(r,j,k,m)
   assert(vals.every(Number.isSafeInteger),k)
   out[k][m]=measure(vals,rows.length)
  }
 }
 return out
}
function point(r){
 const s=r.stats,g=s.gathered,values={}
 for(const m of [...Object.keys(labels),'covered']){
  const row=values[m]={}
  for(const k in (m==='executions'||m==='covered'?all:names)){
   row[k]=r.individual.reduce((v,_,i)=>{const n=value(r,i,k,m==='covered'?'executions':m);return v+(m==='covered'?+!!n:n)},0)
  }
 }
 Object.assign(values.executions,{pregnancies:s.matings,contacts:s.contacts,born:s.hatched,paidMeals:s.mealRewards,heldMeals:s.handMeals,starve:s.deaths[1],bat:s.deaths[2],rabbit:s.deaths[3],fly:s.deaths[4],positive:s.positives,negative:s.negatives+s.corrected,gatherTotal:s.operations.harvestRaw,gatherCrop:g.harvest,gatherSoil:g.dig,gatherWood:g.wood,gatherTree:g.chop,gatherStone:g.stone,gatherOre:g.ore,gatherFood:g.collect})
 return {n:r.round,scene:r.scenes,level:r.level||1,speed:r.seconds*1000/r.wallMs,values}
}
const hardware=()=>os.cpus().reduce(([i,t],x)=>[i+x.times.idle,t+Object.values(x.times).reduce((a,b)=>a+b)], [0,0])
let prev=hardware()
function tick(){
 if(!fs.existsSync(home+'/live/batch.json'))return
 const b=read(home+'/live/batch'),time=new Date().toISOString()
 const worlds=routes.map((k,i)=>{
  const ids=read(home+'/initial/'+k+'/state').maps,dir=home+'/history/'+k+'/'
  if(cache[k]?.n!==b.completed||cache[k]?.base!==b.base){
   function series(start,n){return Array.from({length:n},(_,j)=>{const x=read(dir+'round-'+(start+j));assert.deepEqual(x.maps,ids);return x})}
   const rows=series(b.base+1,b.completed-b.base)
   const trends={...read('training/independent/chart-labels'),names,extra,key:k,base:b.base,blocks:[b.base?series(b.base-99,100).map(point):[],rows.map(point)],sampled:time}
   trends.events.gatherTotal='采集总计';trends.events.negative='负向强化（关闭）'
   delete trends.events.heldMeals
   for(const row of trends.blocks.flat())for(const [m,v] of Object.entries(row.values))assert(Object.values(v).every(Number.isFinite),m)
   const data=rows.length?[rows,rows.slice(-10),rows.slice(-1)].map(metrics):[]
   atomic(out+'/trend-away-'+k+'.js','window.flyTrends=window.flyTrends||{};window.flyTrends.'+k+'='+JSON.stringify(trends)+';')
   cache[k]={n:b.completed,base:b.base,data,last:rows.at(-1)}
  }
  const {data,last:r}=cache[k],s=r?.stats
  const p=b.state==='evaluating'&&b.eval?.k===k?b.eval:{phase:b.state,round:b.round||b.completed,progress:b.progress?.[i]||0}
  const field=['baseline','after'].map(side=>b.completed===b.rounds?require('../training/'+(k==='staged'?'staged':'general')+'/field.cjs').summarize([read(dir+'field-'+b.rounds+'-'+side)]):null)
  return {ids,state:b.state,completed:b.completed,p,verified:{independent:[ids.length]},scene:[...new Set(b.scenes?.[i]||[])].join(' · '),speed:r&&r.seconds*1000/r.wallMs,data,field,structure:{total:r?.totalEdges},food:s&&{picked:s.pickedFood,held:s.heldEaten},summary:s&&{deaths:s.revived,starve:s.deaths[1],matings:s.matings,spikes:s.fired}}
 })
 const gpu=cp.spawnSync('nvidia-smi',['--query-gpu=utilization.gpu,memory.used,memory.total,power.draw,temperature.gpu','--format=csv,noheader,nounits'],{encoding:'utf8',timeout:3000,windowsHide:true}).stdout?.trim()
 const cur=hardware(),cpu=Math.round(100*(1-(cur[0]-prev[0])/Math.max(1,cur[1]-prev[1])));prev=cur
 const h={roundSeconds:b.seconds,roundTicks:b.seconds*20,base:b.base,end:b.rounds,time,gpu,cpu,ram:Math.round((os.totalmem()-os.freemem())/2**30),names,extra,labels:fields,worlds,realSpeed:b.trainMs?300000/b.trainMs:null}
 atomic(out+'/trio-away.js','window.trio='+JSON.stringify(h)+';')
 return b
}
module.exports={sample:tick}
if(require.main===module){
 tick()
 if(process.send){setInterval(tick,10000);process.on('disconnect',()=>process.exit())}
}
