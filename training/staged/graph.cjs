'use strict'
// Decode the original graph.
const fs=require('fs'),path=require('path'),z=require('zlib'),assert=require('assert/strict')
const root=path.resolve(__dirname,'../..')
const rawSize=139255, size=134178, count=2698236
function decode(){
 const b=z.gunzipSync(fs.readFileSync(path.join(root,'data/connectome.bin.gz')))
 assert.equal(b.readUInt32LE(0),rawSize);assert.equal(b.readUInt32LE(4),count)
 assert.equal(b.length,8+12*count+3*rawSize)
 return b
}
// Build one stable, dense index before any stimulus/readout assignment.
// The source index never becomes a per-fly state or a CUDA allocation.
const cells=(()=>{
 const ids=z.gunzipSync(fs.readFileSync(path.join(root,'data/annotations/neurons.csv.gz'))).toString('utf8').trim().split(/\r?\n/).slice(1)
 assert.equal(ids.length,rawSize)
 const b=decode(),used=new Uint8Array(rawSize),list=[]
 for(let p=8;p<8+12*count;p+=12){
  const u=b.readUInt32LE(p),v=b.readUInt32LE(p+4),w=b.readFloatLE(p+8)
  if(u>=rawSize||v>=rawSize||!w||!Number.isFinite(w))throw Error('invalid native edge')
  used[u]=used[v]=1
 }
 for(let raw=0;raw<rawSize;raw++)if(used[raw])list.push({i:list.length,raw,id:ids[raw].split(',')[0]})
 assert.equal(list.length,size);assert.equal(new Set(list.map(c=>c.id)).size,size)
 return list
})()
async function graph(){
 const b=decode(),n=cells.length,e=count,compact=new Int32Array(rawSize).fill(-1)
 for(const c of cells)compact[c.raw]=c.i
 for(let p=8;p<8+12*e;p+=12){
  b.writeUInt32LE(compact[b.readUInt32LE(p)],p)
  b.writeUInt32LE(compact[b.readUInt32LE(p+4)],p+4)
 }
 const row=new Uint32Array(n+1),incoming=new Uint32Array(n+1),src=new Uint32Array(e),w=new Float64Array(e),edgeIndex=new Uint32Array(e)
 for(let k=0;k<e;k++){row[b.readUInt32LE(8+12*k)+1]++;incoming[b.readUInt32LE(12+12*k)+1]++}
 for(let i=1;i<=n;i++){row[i]+=row[i-1];incoming[i]+=incoming[i-1]}
 const cursor=row.slice(),head=incoming.slice(),to=new Uint32Array(e),weight=new Float64Array(e)
 for(let p=8;p<8+12*e;p+=12){
  const k=cursor[b.readUInt32LE(p)]++
  to[k]=b.readUInt32LE(p+4)
  weight[k]=Math.max(-.8,Math.min(.8,b.readFloatLE(p+8)*.004))
 }
 for(let u=0;u<n;u++)for(let k=row[u];k<row[u+1];k++){
  const j=head[to[k]]++;edgeIndex[k]=j;src[j]=u;w[j]=weight[k]
 }
 for(let i=0;i<n;i++)if(row[i]===row[i+1]&&incoming[i]===incoming[i+1])throw Error('isolated node survived compaction')
 return {port:new Uint16Array(n).fill(65535),row,incoming,src,w,edgeIndex}
}
module.exports={cells,graph}
