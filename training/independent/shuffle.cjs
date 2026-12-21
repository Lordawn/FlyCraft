'use strict'
const assert=require('node:assert/strict'),crypto=require('node:crypto')
// IDs are zero-based positions in the route's immutable 32-model roster.
function groups(route,round){
 const a=Array.from({length:32},(_,i)=>i)
 let draw=0
 for(let n=32;n>1;n--){
  let x
  do{x=crypto.createHash('sha256').update('parallel07/shuffle/v1/'+route+'/'+round+'/'+draw++).digest().readUInt32LE()}while(x>=4294967296-4294967296%n)
  const i=x%n;[a[i],a[n-1]]=[a[n-1],a[i]]
 }
 return Array.from({length:4},(_,i)=>a.slice(i*8,i*8+8))
}
function order(pieces,fn){
 const result=new Array(32),seen=new Set()
 assert.equal(pieces.length,4)
 pieces.forEach((x,g)=>{
  const ids=x.job.ids,items=fn(x,g)
  assert.equal(ids.length,8);assert.equal(items.length,8)
  ids.forEach((id,i)=>{
   assert(Number.isInteger(id)&&id>=0&&id<32&&!seen.has(id));seen.add(id)
   result[id]=items[i]
  })
 })
 assert.equal(seen.size,32)
 return result
}
// Rebase only the concatenated arrays. No edge order, neural ID or gain changes.
function select(full,ids){
 assert.equal(ids.length,8);assert.equal(new Set(ids).size,8)
 const n=full.g.port.length,p=full.parts.slice(),take=a=>ids.map(i=>a[i])
 const g={...full.g}
 for(const f of ['initial','individual','channelBySlot'])g[f]=take(g[f])
 for(const [i,stride] of [[6,n],[9,n],[10,20],[15,n]]){
  const src=p[i],dest=new src.constructor(8*stride)
  ids.forEach((id,j)=>dest.set(src.subarray(id*stride,(id+1)*stride),j*stride))
  p[i]=dest
 }
 const rows=p[12],length=ids.reduce((s,id)=>s+rows[(id+1)*n]-rows[id*n],0)
 const xr=new Uint32Array(8*n+1),xs=new Uint32Array(length),xw=new Float64Array(length)
 let cursor=0
 ids.forEach((id,j)=>{
  const low=id*n,high=low+n,start=rows[low],end=rows[high],base=j*n
  for(let k=0;k<n;k++)xr[base+k]=rows[low+k]-start+cursor
  xw.set(p[14].subarray(start,end),cursor)
  for(let k=start;k<end;k++){
   const u=p[13][k];if(u<low||u>=high)throw Error('cross-brain source')
   xs[cursor++]=base+u-low
  }
 })
 assert.equal(cursor,length);xr[8*n]=cursor
 p[11]=Uint32Array.of(cursor);p[12]=xr;p[13]=xs;p[14]=xw
 const maps=take(full.manifest.maps).map((m,i)=>({...m,slot:i}))
 const manifest={...full.manifest,maps,ids,offset:0,slotSeeds:full.manifest.slotSeeds&&take(full.manifest.slotSeeds)}
 delete manifest.components
 return {...full,manifest,parts:p,g,records:take(full.records)}
}
function recentFor(names,ids,history){
 assert.equal(history.length,4)
 const recent=new Uint32Array(48*8)
 ids.forEach((id,j)=>names.forEach((name,c)=>{
  if(!c)return
  for(const rows of history){
   const v=rows[id][name].completed;assert(Number.isSafeInteger(v)&&v>=0&&v<100000)
   recent[j*48+c]+=v
  }
 }))
 return recent
}
module.exports={groups,order,select,recentFor}
