'use strict'
// Round-boundary plasticity for additional edges only. No reward, task or world label enters selection.
const assert=require('node:assert/strict')
const {rng}=require('../scripts/assignment.cjs')
const cap=2048,degree=8,perRound=256
const policy={version:1,explorationBundle:6,cap,degree,perRound,delayMs:10,windowMs:90,initial:.12,min:.025,max:.60,maxInput:1.8,grace:5}
function pack(state,q){
 const out=Buffer.alloc(24*q*cap)
 if(!state)return out
 assert.deepEqual(state.policy,policy);assert.equal(state.flies.length,q)
 state.flies.forEach(({edges},f)=>{
  assert.ok(edges.length<=cap)
  for(const [i,[u,v,w]] of edges.entries()){
   assert.ok(u!==v&&Number.isFinite(w)&&Math.abs(w)<=policy.max&&w!==0)
   const p=24*(cap*f+i);out.writeUInt32LE(u,p);out.writeUInt32LE(v,p+4);out.writeDoubleLE(w,p+8)
  }
 })
 return out
}
// Older non-independent callers use 240 s. Live runners pass the actual elapsed duration.
function evolve({old,counts,times,hits,draw,allowed,sign,seconds=240}){
 assert(Number.isFinite(seconds)&&seconds>0)
 const n=counts.length,active=[],ranked=[],inDeg=new Map(),outDeg=new Map(),seen=new Set(),budget=new Map(),edges=[]
 const stats={grown:0,pruned:0,causal:0,exploratory:0}
 for(let i=0;i<n;i++)if(counts[i]&&times[i])active.push(i)
 active.sort((a,b)=>times[a]-times[b]||a-b)
 function add(edge){
  const [u,v,w]=edge,id=u*n+v
  if(edges.length>=cap||u===v||seen.has(id)||(inDeg.get(v)||0)>=degree||(outDeg.get(u)||0)>=degree||!allowed(u,v))return false
  const sum=(budget.get(v)||0)+Math.abs(w)
  if(sum>policy.maxInput)return false
  seen.add(id);inDeg.set(v,(inDeg.get(v)||0)+1);outDeg.set(u,(outDeg.get(u)||0)+1);budget.set(v,sum);edges.push(edge)
  return true
 }
 for(let i=0;i<old.length;i++){
  const [u,v,w,age,idle,score]=old[i],pairs=hits(i)
  const rate=counts[v]/seconds
  // Decaying coactivity evidence for excitation. Inhibition is retained by
  // presynaptic use at active targets, not rewarded for causing more spikes.
  const evidence=w>0?Math.min(1,pairs/Math.max(1,counts[v])):Math.min(1,counts[u]/12)*Math.min(1,rate/2)
  const value=.8*score+.2*evidence,quiet=evidence>0?0:idle+1
  const gain=w>0?1+.12*evidence-.04-.07*Math.min(1,rate/5):1+.10*evidence-.04
  const magnitude=Math.min(policy.max,Math.abs(w)*gain)
  if(quiet>=policy.grace||magnitude<policy.min)continue
  ranked.push([u,v,Math.sign(w)*magnitude,age+1,quiet,value])
 }
 ranked.sort((a,b)=>b[5]-a[5]||a[4]-b[4]||a[0]-b[0]||a[1]-b[1])
 for(const e of ranked)add(e)
 stats.pruned=old.length-edges.length
 // Sample coactive pairs within a life. Random exploratory contacts allow
 // silent targets and cells without efferents to enter the network.
 if(active.length)for(let attempt=0;attempt<perRound*12&&stats.grown<perRound&&edges.length<cap;attempt++){
  const i=draw(active.length),u=active[i],probe=attempt%2===0
  let v
  if(probe)v=draw(n)
  else{
   let j=i+1
   while(j<active.length&&times[active[j]]===times[u])j++
   if(j===active.length)continue
   v=active[j]
   if(times[v]-times[u]>9||(times[v]>>>16)!==(times[u]>>>16))continue
  }
  if(draw()>1/(1+counts[v]/(5*seconds)))continue
  const w=sign(u)*policy.initial*(.9+.2*draw())
  if(add([u,v,w,0,0,0])){
   stats.grown++;stats[probe?'exploratory':'causal']++
   // Random convergence, regardless of target degree or functional class.
   if(probe)for(let j=i+1;j<active.length&&j<i+policy.explorationBundle&&stats.grown<perRound;j++){
    const other=active[j]
    if(times[other]-times[u]>9||(times[other]>>>16)!==(times[u]>>>16))break
    if(add([other,v,sign(other)*policy.initial*(.9+.2*draw()),0,0,0])){stats.exploratory++;stats.grown++}
   }
  }
 }
 return {edges,stats}
}
function advance(data,state,spikes,trace,buds,round,seconds){
 const {g,parts,manifest}=data,n=g.port.length,q=manifest.maps.length
 assert.equal(state?.round??0,round-1)
 const flies=[]
 for(let f=0;f<q;f++){
  const off=f*n,key=(manifest.slotSeeds?.[f]??manifest.seed)+'/structure/'+(manifest.ids?.[f]??(manifest.offset+f))
  const counts=new Uint32Array(spikes.buffer,spikes.byteOffset+4*off,n)
  const times=new Uint32Array(trace.buffer,trace.byteOffset+4*off,n)
  const action=u=>parts[9][off+u]||parts[10].subarray(20*f,20*f+20).includes(u)
  function allowed(u,v){
   if(action(u)&&action(v))return false
   for(let j=g.incoming[v];j<g.incoming[v+1];j++)if(g.src[j]===u)return false
   for(let j=parts[12][off+v];j<parts[12][off+v+1];j++)if(parts[13][j]===off+u)return false
   return true
  }
  function sign(u){
   let w=0
   for(let j=g.row[u];j<g.row[u+1];j++)w+=g.w[g.edgeIndex[j]]
   return Math.sign(w)||(rng(key+'/unknown/'+u)(2)?1:-1)
  }
  const old=state?.flies[f].edges||[]
  const hits=i=>{const p=(cap*f+i)*24;assert.equal(buds.readUInt32LE(p),old[i][0]);assert.equal(buds.readUInt32LE(p+4),old[i][1]);return buds.readUInt32LE(p+20)}
  flies.push(evolve({old,counts,times,hits,seconds,draw:rng(key+'/'+round),allowed,sign}))
 }
 return {policy,round,flies}
}
module.exports={advance,pack,evolve,policy,cap}
