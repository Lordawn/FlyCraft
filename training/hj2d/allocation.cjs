'use strict'
const assert=require('node:assert/strict')
const {rng,shuffle}=require('../../scripts/assignment.cjs')
const {core,reserved,intent}=require('./roles.cjs')
const jobs=['collect','carry','install','store','withdraw']
const modes=['R5']
const smp=['720575940631103744','720575940621457690']
function build(g,ps,annotation,cells){
 const kc=new Set([...ps.left.kc,...ps.right.kc])
 const inputs=(v,fn)=>{for(let j=g.incoming[v];j<g.incoming[v+1];j++)if(g.w[j])fn(g.src[j],g.w[j])}
 const via=new Map(),bridge=new Map(),protectedKC=new Set()
 for(const u of ps.eligible){
  inputs(u,(v,w)=>{
   if(annotation(v)?.[11]!=='MBON')return
   if(!via.has(v)){
    const prev=[];inputs(v,(k,x)=>{if(kc.has(k))prev.push([k,x])})
    via.set(v,prev)
   }
   for(const [k,x] of via.get(v)){
    if(!bridge.has(u))bridge.set(u,[])
    bridge.get(u).push({kc:k,mb:v,w,x})
   }
  })
 }
 assert.equal(bridge.size,73)
 for(const [i,s] of ['left','right'].entries()){
  const ids=ps[s].centralUnknown.filter(u=>cells[u].id===smp[i])
  assert.equal(ids.length,1);assert.equal(annotation(ids[0])[14],'SMP108')
  protectedKC.add(ids[0])
 }
 return {bridge,protectedKC}
}

function protect(order,n,skip){
 const remaining=order.slice(n).filter(u=>!skip.has(u))
 assert(order.length-1>=Math.ceil(1.1*n))
 return order.slice(0,n).map(u=>skip.has(u)?remaining.shift():u)
}
function balance(groups,mark,random,nullMode=false){
 const values=groups.flat(),N=values.length,M=values.filter(mark).length
 if(!M||M===N)return []
 const seq=shuffle([0,1,2,3,4],random('order')),send=[],receive=[]
 let pos=random('phase')(N),err=0
 for(const i of seq){
  const xs=groups[i],n=xs.length
  const need=Math.floor((pos+n)*M/N)-Math.floor(pos*M/N)
  pos+=n
  assert(Math.abs(need-n*M/N)<1)
  const delta=xs.filter(mark).length-need
  err+=Math.abs(delta)
  if(!delta)continue
  const movable=xs.filter(id=>nullMode||mark(id)===(delta>0))
  const candidates=shuffle(movable,random('group',jobs[i]))
  ;(delta>0?send:receive).push(...candidates.slice(0,Math.abs(delta)))
 }
 shuffle(receive,random('match'))
 assert.equal(send.length,receive.length);assert.equal(send.length*2,err)
 return send.map((u,i)=>[u,receive[i]])
}
function swapPairs(pairs,apply){
 const seen=new Set()
 for(const [u,v] of pairs){
  assert(u!==v&&!seen.has(u)&&!seen.has(v))
  seen.add(u);seen.add(v);apply(u,v)
 }
}
function route(key,mode,readout,memory,graph,type){
 assert(modes.includes(mode))
 const sets=jobs.map(j=>readout[j])
 const ids=sets.flat(),tag=key+'/r4-bridge/v1',K=ids.filter(id=>graph.bridge.has(id)).length
 const meta={mode,core,intent,marked:K,dnOn:rng(tag+'/branch')(4)!==0,dnPairs:[],kcOn:false,kcPairs:[]}
 if(meta.dnOn){
  const pool=graph.bridge
  const d=(name,j)=>rng(tag+'/'+(name==='phase'?'rotation':name==='match'?'links':name==='group'?'ring'+'/slots/'+j:name))
  meta.dnPairs=balance(sets,u=>pool.has(u),d)
  const replace=new Map()
  swapPairs(meta.dnPairs,(u,v)=>{replace.set(u,v);replace.set(v,u)})
  for(const j of jobs)readout[j]=readout[j].map(u=>replace.get(u)??u)
  assert.deepEqual(jobs.flatMap(j=>readout[j]).sort(),ids.slice().sort())
 }
 return meta
}
// The renderer of the sparse matrix draws weights in neuron-ID order.
// Return each incoming row of weights to its original projection slot.
function restoreGains(meta,off,xr,xw){
 for(const [a,b] of meta.kcPairs){
  const i=off+a,j=off+b,n=xr[i+1]-xr[i]
  assert(n>0&&n===xr[j+1]-xr[j])
  for(let t=0;t<n;t++){
   const x=xr[i]+t,y=xr[j]+t
   assert(xw[x]>0&&xw[y]>0)
   const tmp=xw[x];xw[x]=xw[y];xw[y]=tmp
  }
 }
}
module.exports={build,protect,route,restoreGains,modes,jobs,reserved,balance}
