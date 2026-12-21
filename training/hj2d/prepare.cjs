'use strict'
const {actions,pools,assign,graph,proxy,count,roles}=require('./maps.cjs')
const {rng}=require('../../scripts/assignment.cjs')
const {bytes,hash}=require('../format.cjs')
const assert=require('assert/strict'),fs=require('fs'),zlib=require('zlib'),path=require('path')
const version='FlyCraft-R5-Odor64-v1'
const keys=actions.map(r=>r[2])
async function prepare(cfg){
 const g=await graph(),pool=pools(g),n=g.port.length,e=g.w.length,q=cfg.count
 assert.equal(n,134178);assert.equal(e,2698236)
 const offset=new Uint32Array(n+1),dst=new Uint32Array(e)
 for(let v=0;v<n;v++){
  offset[v+1]=offset[v]+Math.ceil((g.incoming[v+1]-g.incoming[v])/32)
  dst.fill(v,g.incoming[v],g.incoming[v+1])
 }
 const port=new Uint16Array(q*n).fill(65535),channel=new Uint8Array(n*q),isKC=new Uint8Array(n*q)
 const voice=new Uint32Array(q*20),xr=new Uint32Array(q*n+1),xs=new Uint32Array(q*250000),xw=new Float64Array(xs.length)
 let cursor=0
 const records=[],maps=[]
 g.channelBySlot=[];g.individual=[];g.initial=[]
 for(let f=0;f<q;f++){
  const off=f*n,record=assign(g,pool,cfg.offset+f,cfg.slotSeeds?.[f]??cfg.seed,!!cfg.slotSeeds?.[f]),{readout,input,memory,key}=record
  const ch=channel.subarray(off,off+n),random=rng(key+'gains')
  for(const [p,ids] of Object.entries(input))for(const u of ids)port[off+u]=Number(p)
  const local=Object.fromEntries(actions.slice(0,42).map(r=>[r[1],readout[r[2]]]))
  g.individual.push(local);g.channelBySlot.push(ch);g.initial.push(g.w)
  for(let i=0;i<42;i++)for(const u of readout[keys[i]])ch[u]=i+1
  const vlist=[...readout.bandSelect,...readout.bandLevel]
  voice.set(vlist,f*20)
  const actors=keys.flatMap(k=>readout[k])
  const voiced=new Set(vlist)
  let negative=0,kcEdges=0,compete=0
  for(const v of vlist)for(let j=g.incoming[v];j<g.incoming[v+1];j++)if(g.src[j]!==v&&voiced.has(g.src[j])&&g.w[j]<0)negative++
  const kc=new Map(),gain=new Map(),memoryEdges={}
  for(const [k,{targets,fan,code,gain:strength}] of Object.entries(memory)){
   const src=k==='sweet'?input[32]:readout[k]
   for(const u of targets){kc.set(u,[]);isKC[off+u]=code;gain.set(u,strength)}
   memoryEdges[k]=fan.reduce((n,a)=>n+a.length,0)
   fan.forEach((ids,i)=>ids.forEach(v=>kc.get(targets[v]).push(src[i])))
  }
  const pairs=new Map()
  for(const [from,to,weight] of record.coupling){
   if(!pairs.has(to))pairs.set(to,[])
   pairs.get(to).push([from,weight])
  }
  const crossPair=(i,j)=>i===9&&j===10||i===10&&j===9
  let maskedPositive=0,maskedNegative=0
  for(const u of pairs.keys())for(let t=g.incoming[u];t<g.incoming[u+1];t++){
   if(crossPair(ch[u],ch[g.src[t]])){if(g.w[t]<0)maskedNegative++;else maskedPositive++}
  }
  const begin=cursor
  for(let u=0;u<n;u++){
   const j=off+u
   xr[j]=cursor
   if(!(ch[u]||voiced.has(u)||isKC[j]))continue
   assert.equal(port[j],65535)
   const from=kc.get(u)
   let ex=0,inh=0
   for(const v of from||actors){
    if(!from&&(v===u||voiced.has(u)&&voiced.has(v)))continue
    const pos=from||ch[v]===ch[u]
    const a=.9+.2*random()
    if(!from&&crossPair(ch[v],ch[u]))continue
    if(pos)ex+=a;else inh+=a
    if(from)kcEdges++
    else if(voiced.has(v)||voiced.has(u))compete++
    xs[cursor]=off+v;xw[cursor++]=pos?a:-a
   }
   assert.ok(cursor>xr[j]&&cursor<=xs.length)
   for(let t=xr[j];t<cursor;t++)xw[t]*=xw[t]>0?(from?gain.get(u):.6)/ex:.8/inh
   // Separate budget, outside both the within-action and inhibitory normalization.
   if(pairs.has(u))for(const [v,w] of pairs.get(u)){
    assert.ok(cursor<xs.length&&crossPair(ch[u],ch[v])&&w>0)
    xs[cursor]=off+v;xw[cursor++]=w
   }
  }
  assert.equal(compete,(actors.length-20)*40)
  xr[off+n]=cursor
  require('./allocation.cjs').restoreGains(record.allocation,off,xr,xw)
  const raw=Buffer.from(JSON.stringify(record))
  records.push(raw)
  maps.push({wiringV3:roles.audit(g,record),slot:f,id:record.id,sha256:hash(raw),inputs:count,outputs:actors.length,kc:kc.size,kcEdges,memoryEdges,maskedPositive,maskedNegative,couplingEdges:record.coupling.length,naturalVoiceInhibition:negative,addedVoiceInhibition:0,crossInhibition:compete,extraEdges:cursor-begin})
 }
 xr[n*q]=cursor
 const decay=Float64Array.from({length:410},(_,i)=>i>=210?Math.exp(-(i-210)/65):i<10?Math.exp(-(i-1)/3):Math.exp(-(i-10)/35))
 const parts=[g.incoming,g.src,g.row,g.edgeIndex,dst,offset,port,Uint32Array.of(0),new Uint8Array(n),channel,voice,Uint32Array.of(cursor),xr,xs.subarray(0,cursor),xw.subarray(0,cursor),isKC,decay,g.w]
 const manifest={version,neuronsLayout:"native-nonisolated-v1",noiseHalfRange:.01,proxy,seed:cfg.seed,offset:cfg.offset,original:e,neurons:n,...(cfg.slotSeeds?{slotSeeds:cfg.slotSeeds}:{}),maps,components:parts.map(a=>hash(bytes(a)))}
 return {g,e,words:offset[n],fixed:1,parts,manifest,records}
}

function saveMaps(data,d){
 const dir=path.join(d,'maps')
 fs.mkdirSync(dir,{recursive:true})
 for(const [i,raw] of data.records.entries()){
  const p=path.join(dir,i+'.json.gz')
  fs.writeFileSync(p,zlib.gzipSync(raw))
  assert.equal(hash(zlib.gunzipSync(fs.readFileSync(p))),data.manifest.maps[i].sha256)
 }
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(data.manifest,null,2))
}
module.exports={prepare,saveMaps,version}
