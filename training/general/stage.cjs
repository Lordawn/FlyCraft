'use strict'
// Lossless FP64 checkpoints relative to the exact immutable graph checksum.
const fs=require('fs'),z=require('zlib'),path=require('path'),assert=require('assert/strict')
const {atomic,hash,bytes,json}=require('../format.cjs')
function restore(folder,meta,baseline){
 const file=fs.readFileSync(path.join(folder,meta.file))
 assert.equal(hash(file),meta.compressed);assert.equal(hash(bytes(baseline)),meta.base)
 const raw=z.gunzipSync(file,{maxOutputLength:baseline.length*12})
 assert.equal(raw.length,meta.changed*12)
 const w=baseline.slice()
 let previous=-1
 for(let p=0;p<raw.length;p+=12){
  const j=raw.readUInt32LE(p),v=raw.readDoubleLE(p+4)
  assert.ok(previous<j&&j<w.length&&Number.isFinite(v))
  assert.ok(v/baseline[j]>=.74999999&&v/baseline[j]<=1.25000001)
  w[j]=v;previous=j
 }
 assert.equal(hash(bytes(w)),meta.weights)
 return w
}
function stage(d,r,g,w,maps){
 const folder=path.join(d,'stage-'+r)
 fs.mkdirSync(folder,{recursive:true})
 const base=hash(bytes(g.w))
 const manifest=w.map((a,i)=>{
  let n=0
  for(let j=0;j<a.length;j++)if(a[j]!==g.w[j])n++
  const buf=Buffer.allocUnsafe(12*n)
  for(let j=0,p=0;j<a.length;j++)if(a[j]!==g.w[j]){
   buf.writeUInt32LE(j,p);buf.writeDoubleLE(a[j],p+4);p+=12
  }
  const compressed=z.gzipSync(buf,{level:1})
  const file=i+'.delta.gz'
  atomic(path.join(folder,file),compressed)
  const meta={round:r,slot:i,map:maps[i],file,encoding:'index32-fp64le-v1',changed:n,base,weights:hash(bytes(a)),compressed:hash(compressed)}
  assert.ok(bytes(restore(folder,meta,g.w)).equals(bytes(a)))
  return meta
 })
 json(path.join(folder,'manifest.json'),manifest)
 return manifest
}
module.exports={stage,restore}
