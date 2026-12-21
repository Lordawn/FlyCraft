'use strict'
const assert=require('assert/strict')
const targets=[[],['sow','harvest'],['fill','pour','irrigate'],['makeChisel','sawBoard','splitRod','carveTable','placeSurface','makeStoneAxe','makeStonePick','makeCopperAxe','makeCopperPick','makeKiln','makeBucket','makeChest','makeFence','charge','stoke','ignite','unload'],['placeBlock','erectPost','installFacility','makeGate','toggle','removePost','removeBlock','dismantleFacility'],['mating'],['lay'],['defend'],['eat']]
function result(x,j){
 const f=x.job.scene
 const ok=[],ready=[]
 for(let i=0;i<x.job.ids.length;i++){
  const d=x.stats.detailByFly[i],b=x.individual[i]
  const names=j===3&&f===3&&x.job.level<=2?targets[3].slice(0,3):targets[j]
  const n=names.some(k=>j>=5?b[k].completed>0:d[k]?.finished>0)
  const opportunity=n||names.some(k=>j>=5?b[k].ready>0:d[k]?.ready>0)
  if(n)ok.push(x.job.ids[i]);if(opportunity)ready.push(x.job.ids[i])
 }
 return {ok,ready}
}
function summarize(xs){
 const goals=targets.map((_,j)=>{
  const z=xs.map(x=>result(x,j))
  return {ok:z.flatMap(x=>x.ok),ready:z.flatMap(x=>x.ready)}
 })
 return goals
}
function success(row,j){return row.goals[j].ok.length}
function level(j,p,old,max){
 if(!p.length||!j)return 1
 const last=p.at(-1),v=last.goals[j]
 const threshold=[0,5,1,3,4,1,2,5,5][j]
 let next=last.level+(v.ok.length>=threshold?1:v.ok.length?0:-1)
 if(j===3&&[1,2,3].includes(p.length%6))next=1+p.length%6
 return Math.max(1,Math.min(max,next))
}
const themes=['初加工工具','台面建筑','农业水利','繁殖产卵','战斗防御']
function skill(h,block){
 const prior=h.filter((_,i)=>i%4===3)
 const recent=prior.at(-1)?.theme
 const cycle=[[0,2,1,3,4],[3,1,4,0,2],[2,4,3,1,0]]
 const span=block%5,pass=Math.floor(block/5)
 if(span<3)return cycle[span][pass]
 const scores=themes.map((_,j)=>{
  if(j===recent||(block%5===4&&j===cycle[0][(pass+1)%5]))return -Infinity
  const rows=h.filter(x=>x.theme===j),last=rows.slice(-4)
  const ok=new Set(last.flatMap(x=>x.skillGoal.ok)),ready=new Set(last.flatMap(x=>x.skillGoal.ready))
  // Low opportunity calls for easier staging, never a failure assigned to a fly.
  const gap=ready.size<8?.5:1-ok.size/ready.size
  const chains=last.reduce((s,x)=>s+(x.skillChains||0),0)
  return gap+(j!==4&&ready.size>=8&&!chains?.12:0)+.06*(block-1-prior.findLastIndex(x=>x.theme===j))-.03*rows.length/4
 })
 return scores.indexOf(Math.max(...scores))
}
function explore(h,r,g,slot){
 const i=(r-1)%100,block=Math.floor(i/4),history=h.slice(0,i-i%4)
 let tier=history.at(-1)?.tier??2
 if(history.length){
  const samples=history.slice(-4).map(x=>x.free),ids=samples.flatMap(x=>x.members)
  assert.equal(new Set(ids.map(x=>x.id)).size,32)
  const sum=(a,k)=>a.reduce((s,x)=>s+x[k],0)
  const fed=sum(ids,'fed'),held=sum(ids,'held'),dead=sum(samples,'dead'),bat=sum(samples,'bat')/Math.max(1,dead)
  tier=Math.max(1,Math.min(4,tier+(fed>=6&&held>=2&&dead<=110&&bat<=.65?1:fed<3||dead>150||bat>.8?-1:0)))
 }
 const theme=skill(history,block),previous=history.filter(x=>x.theme===theme),n=previous.length/4
 const last=previous.slice(-4)
 const scarce=n&&new Set(last.flatMap(x=>x.skillGoal.ready)).size<8
 const choices=[[[3,1],[3,2],[3,3]],[[4,1],[3,3],[4,3]],[[1,1],[2,1],[1,2],[2,2]],[[5,1],[6,1],[5,3]],[[7,1],[7,2],[7,3]]][theme]
 let [scene,level]=choices[n%choices.length]
 if(scarce&&block%5>=3)[scene,level]=choices[0]
 if(slot!==3){scene=[0,11,10][slot];level=slot===0?1:tier}
 return {scene,level,tier,theme,slot}
}
module.exports={targets,success,level,explore,themes,summarize}
