'use strict'
const {createHash}=require('node:crypto')
const {checkGenome,rng}=require('./genome.cjs')
const VERSION='flycraft-pulse-v1',N=139255,E=2698236,K=4096
const defaults=Object.freeze({version:VERSION,weight:.94,threshold:.94,topology:.96,inherit:true})
function config(options={}){
 const cfg={...defaults,...options}
 if(cfg.version!==VERSION||typeof cfg.inherit!=='boolean')throw Error('Invalid pulse configuration')
 for(const key of ['weight','threshold','topology']){
  if(!Number.isFinite(cfg[key])||cfg[key]<0||cfg[key]>1)throw Error('Invalid pulse threshold '+key)
 }
 return cfg
}
function smooth(p,t){
 if(p<=t)return 0
 const x=Math.min(1,(p-t)/.045)
 return x*x*(3-2*x)
}
const hash=b=>createHash('sha256').update(b).digest('hex')
function mix(x){
 x=Math.imul(x^(x>>>16),0x7feb352d)
 x=Math.imul(x^(x>>>15),0x846ca68b)
 return (x^(x>>>16))>>>0
}
// Indexing is a property of the template, never derived from genotype bits.
const signed=(v,h)=>h&1?v:-v
function regulate(genome,cfg){
 checkGenome(genome)
 const dosage=new Float64Array(128)
 for(let p=0;p<4;p++)for(let j=0;j<32;j++){
  const a=genome[p][0][j],b=genome[p][1][j]
  dosage[p*32+j]=(a+b)/2+.12*(a*b)
 }
 const global=new Float64Array(4),regional=new Float64Array(64),local=new Float64Array(256)
 for(let k=0;k<4;k++){
  let s=0
  for(let i=0;i<128;i++)s+=signed(dosage[i],mix(1000*k+i))
  global[k]=Math.tanh(s/3.5)
 }
 for(let i=0;i<64;i++){
  let sum=0
  for(let j=0;j<12;j++){
   const h=mix(i*23+j+8800)
   sum+=signed(dosage[(h>>>1)%128],h)
  }
  regional[i]=Math.tanh(.9*sum+.10*global[i%4])
 }
 for(let i=0;i<256;i++){
  let sum=0
  for(let j=0;j<8;j++){
   const h=mix(0x783fac17+i*19+j)
   sum+=signed(dosage[j===0?i%128:(h>>>1)%128],h)
  }
  local[i]=Math.tanh(1.16*sum+.15*regional[i%64]+.08*global[i%4])
 }
 // The endpoints 0 and 1 remain exact even under heritable modulation.
 function gate(t,span,index){
  const limit=Math.min(t,1-t,span)
  return t+(cfg.inherit?limit*Math.tanh(global[index]+.3*global[3]):0)
 }
 return {regional,local,global,gates:{weight:gate(cfg.weight,.014,0),
  threshold:gate(cfg.threshold,.014,1),topology:gate(cfg.topology,.007,2)}}
}
function score(h,r,feature){
 const a=r.local
 return .73*signed(a[h&255],h>>>24)+.66*signed(a[(h>>>8)&255],h>>>25)
  +.57*signed(a[(h>>>16)&255],h>>>26)+.33*feature+.09*r.global[(h>>>27)&3]
}
function heads(index,r,feature){
 const drive=score(mix(index^0x64ac1f21),r,feature)
 const amount=score(mix(index^0x12bd8d73),r,feature)
 return {pulse:.5+.5*Math.tanh(drive),amplitude:Math.tanh(amount)}
}
function catalogue(graph){
 const {incoming,src,w,group,row}=graph
 if(src.length!==E||incoming.length!==N+1)throw Error('Unexpected graph size')
 const dest=new Uint32Array(E),outSign=new Int8Array(N),degree=new Float64Array(N)
 const occupied=new Uint8Array(N),reserved=new Uint8Array(E),extra=new Uint8Array(N)
 const cand=[],weights=[],levels=[],draw=rng(0x57525031)
 for(let i=0;i<N;i++){
  dest.fill(i,incoming[i],incoming[i+1])
  degree[i]=Math.tanh(Math.log((1+incoming[i+1]-incoming[i])/(1+row[i+1]-row[i]))*.42)
 }
 for(let k=0;k<E;k++){
  const i=src[k],sign=Math.sign(w[k])
  if(!outSign[i])outSign[i]=sign
  else if(outSign[i]!==sign)outSign[i]=2
 }
 function exists(i,s){
  for(let k=incoming[i];k<incoming[i+1];k++)if(src[k]===s)return true
  return false
 }
 const pick=n=>Math.floor(draw()*n)
 // Disjoint endpoints avoid cascade rejections when a single gate flips.
 function edge(){
  const k=pick(E),s=src[k],t=dest[k]
  return !occupied[s]&&!occupied[t]&&Math.abs(w[k])<=.06&&w[k]&&
    incoming[t+1]-incoming[t]>1&&row[s+1]-row[s]>1?k:-1
 }
 for(const kind of ['swap','reverse','remove','add']){
  let count=0,tries=0
  while(count<K){
   if(++tries>1e7)throw Error('Insufficient legal '+kind+' candidates')
   const a=edge()
   if(a<0)continue
   const s=src[a],t=dest[a]
   let b=-1,u=s,v=t
   if(kind==='swap'){
    b=edge()
    if(b<0||w[a]!==w[b]||group[s]!==group[src[b]])continue
    u=src[b];v=dest[b]
    if(new Set([s,t,u,v]).size<4||exists(t,u)||exists(v,s))continue
    reserved[b]=1
   }else if(kind==='reverse'){
    if(exists(s,t)||Math.abs(outSign[t])!==1)continue
    extra[s]=1
   }else if(kind==='add'){
    // Use a two-hop path to propose a new edge s -> v, never a duplicate.
    if(!row[t+1]||row[t+1]===row[t])continue
    const k=graph.edgeIndex[row[t]+pick(row[t+1]-row[t])]
    v=dest[k]
    if(v===s||occupied[v]||exists(v,s))continue
    extra[v]=1
   }
   if(kind!=='add')reserved[a]=1
   occupied[s]=occupied[t]=occupied[u]=occupied[v]=1
   cand.push({kind,a,b,s,t,u,v});count++
  }
 }
 // Pre-allocate at most one initially empty entry at any destination.
 const padded=E+2*K,offset=new Uint32Array(N+1),mapping=new Uint32Array(E)
 const g={...graph,incoming:new Uint32Array(N+1),src:new Uint32Array(padded),w:new Float64Array(padded),
  edgeIndex:new Uint32Array(padded)}
 for(let t=0;t<N;t++){
  offset[t+1]=offset[t]+extra[t]
  g.incoming[t+1]=incoming[t+1]+offset[t+1]
  // Sparse promoter accessibility is fixed for this template, not a gene bin.
  if(mix(t^0xa587c73d)%4===0)levels.push(t)
 }
 if(g.incoming[N]!==padded)throw Error('Invalid extra edge count')
 for(let k=0;k<E;k++){
  const j=k+offset[dest[k]]
  mapping[k]=j;g.src[j]=src[k];g.w[j]=w[k]
  if(!reserved[k]&&w[k]&&Math.abs(w[k])<=.75&&mix(k^0xb028675a)%12===0)weights.push(k)
 }
 for(const c of cand){
  if(c.kind==='add')g.src[g.incoming[c.v+1]-1]=c.s
  if(c.kind==='reverse')g.src[g.incoming[c.s+1]-1]=c.t
 }
 for(let k=0;k<E;k++)g.edgeIndex[k]=mapping[graph.edgeIndex[k]]
 const candidates={weight:weights.length,threshold:levels.length,structural:cand.length}
 function develop(genome,options=defaults){
  const cfg=config(options),r=regulate(genome,cfg),gates=r.gates
  const edits=[],mask=[],operations={add:0,remove:0,reverse:0,swap:0}
  let weightCount=0,levelCount=0
  const context=(s,t,v)=>.41*r.regional[group[s]]+.42*r.regional[group[t]]+.25*degree[t]-.15*degree[s]+.17*Math.tanh(v*20)
  // Each numeric output uses two different heads. Only the first gates it.
  function add(kind,index,s,t,value){
   edits.push([kind,index,s,t,value])
   mask.push(kind,index,s)
  }
  for(const k of weights){
   const t=dest[k],s=src[k],value=w[k]
   const {pulse,amplitude}=heads(k,r,context(s,t,value))
   if(pulse<=gates.weight)continue
   const updated=value*(1+.05*smooth(pulse,gates.weight)*amplitude)
   if(updated===value)continue
   add(0,mapping[k],s,t,updated);weightCount++
  }
  for(const i of levels){
   const {pulse,amplitude}=heads(i+E,r,context(i,i,0))
   if(pulse<=gates.threshold)continue
   const updated=1+.03*smooth(pulse,gates.threshold)*amplitude
   if(updated===1)continue
   add(1,i,0,0,updated);levelCount++
  }
  for(const [id,c] of cand.entries()){
   const {kind,a,b,s,t,u,v}=c
   const {pulse,amplitude}=heads(id+E+N,r,context(s,v,w[a]))
   if(pulse<=gates.topology)continue
   operations[kind]++
   if(kind==='swap'){
    add(2,mapping[a],u,t,w[a]);add(2,mapping[b],s,v,w[b])
   }else{
    if(kind!=='add')add(2,mapping[a],s,t,0)
    if(kind==='reverse')add(2,g.incoming[s+1]-1,t,s,outSign[t]*Math.abs(w[a]))
    if(kind==='add')add(2,g.incoming[v+1]-1,s,v,w[a]*(.65+.3*amplitude))
   }
  }
  const packet=Buffer.alloc(edits.length*24)
  for(let k=0;k<edits.length;k++){
   const [type,index,s,t,value]=edits[k]
   const pos=k*24
   packet.writeUInt32LE(type,pos);packet.writeUInt32LE(index,pos+4)
   packet.writeUInt32LE(s,pos+8);packet.writeUInt32LE(t,pos+12);packet.writeDoubleLE(value,pos+16)
  }
  const edges=E+operations.add-operations.remove
  const pattern=hash(packet),support=hash(Buffer.from(Uint32Array.from(mask).buffer))
  return {packet,info:{version:VERSION,config:cfg,pattern,support,weights:weightCount,thresholds:levelCount,
   edges,operations,candidates,gates}}
 }
 return {develop,graph:g,candidates}
}
module.exports={VERSION,defaults,N,E,K,config,regulate,smooth,heads,catalogue}
