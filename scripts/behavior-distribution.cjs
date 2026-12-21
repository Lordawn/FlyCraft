'use strict'
const fs=require('fs'),path=require('path'),net=require('net'),assert=require('assert/strict')
const {atomic,json}=require('../training/format.cjs')
const root=path.resolve(__dirname,'../runs/training'),out=path.join(root,'behaviors')
const names={
 carry:'拾取',place:'放下',eat:'进食',collect:'采集',harvest:'收获',sow:'播种',water:'取水',irrigate:'浇灌',drink:'预留 41',
 secrete:'分泌信息素',matingOpen:'开放交配',matingClose:'关闭交配',contact:'接触参与',matingStep:'交配参与步',mating:'受孕参与',lay:'产卵',hatch:'孵化归因',
 hit:'攻击命中',defend:'防御生效',death:'死亡',dig:'挖土',stone:'采石',ore:'采矿',wood:'收木',chop:'砍树',dismantle:'拆除',store:'存入',withdraw:'取出',smelt:'冶炼',pottery:'烧陶',unload:'出炉',kiln:'制作炉子',bucket:'制作木桶',chest:'制作木箱',fence:'制作栅栏',install:'安装',gate:'改装门',open:'开门',close:'关门',buildFence:'架栅栏',left:'左转',right:'右转',wing:'振翅',lift:'升力',reverse:'后退',descend:'下降',rest:'休息'
}
const labels={executions:'行为计数',intent:'意图步',credit:'有效强化',output:'读出放电',both:'可执行时激活步'}
const keys=Object.keys(names)
const units=Object.fromEntries(keys.map(k=>[k,['secrete','matingOpen','matingClose'].includes(k)?'started':['wing','lift','left','right','reverse','descend','rest'].includes(k)?'intent':'completed']))
function measure(a,rounds){
 assert.ok(a.length===32)
 const sorted=a.slice().sort((x,y)=>y-x),total=a.reduce((s,v)=>s+v,0)
 return {total,mean:total/a.length,perRound:rounds?total/(rounds*a.length):null,median:(sorted[a.length/2-1]+sorted[a.length/2])/2,covered:sorted.filter(Boolean).length,max:sorted[0],top5:total?sorted.slice(0,5).reduce((s,v)=>s+v,0)/total:null,values:a}
}
const read=f=>JSON.parse(fs.readFileSync(f+'.json'))
function group(name,title,first,letters){
 const dir=path.join(root,name),count=letters.length
 const rosters=[...letters].map(w=>read(path.join(dir,w,'initial')))
 const ids=rosters.flatMap(x=>x.maps)
 assert.equal(new Set(ids).size,32*count)
 const rows=[]
 function poll(){
  const b=read(path.join(dir,'batch'))
  for(let r=first+rows.length;r<=b.completed;r++){
   const block=Object.fromEntries(keys.map(k=>[k,{}]))
   for(const [j,w] of [...letters].entries()){
    const file=path.join(dir,w),all=read(file+'/funnel-'+r),ref=read(file+'/round-'+r)
    assert.equal(all.length,rosters[j].count)
    for(const k of keys)for(const m of Object.keys(labels)){
     const field=m==='executions'?units[k]:m
     const values=all.map(f=>f[k][field])
     assert.ok(values.every(v=>Number.isSafeInteger(v)&&v>=0))
     assert.equal(values.reduce((x,y)=>x+y,0),ref.funnel[k][field],name+' '+r+' '+k+' '+field)
     ;(block[k][m]??=[]).push(...values)
    }
   }
   rows.push(block)
  }
  return {name,title,first,completed:b.completed,state:b.state,ids,rows}
 }
 return poll
}
function collect(route,limit=0){
 const {rows,...info}=route,slice=limit?rows.slice(-limit):rows
 const metrics={}
 for(const k of keys){
  metrics[k]={}
  for(const m of Object.keys(labels)){
   const a=Array(route.ids.length).fill(0)
   for(const row of slice)for(let i=0;i<a.length;i++)a[i]+=row[k][m][i]
   metrics[k][m]=measure(a,slice.length)
  }
 }
 return {...info,first:route.first+rows.length-slice.length,rounds:slice.length,metrics}
}
module.exports={group,labels,names,measure,collect}
