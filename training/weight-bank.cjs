'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {gzipSync,gunzipSync}=require('node:zlib')
const {bytes,atomic,hash}=require('./format.cjs')
// Alternate banks so the previous manifest stays valid until the new one commits.
function saveBank(dir,round,weights){
 const bank='fp64-'+(round%2)
 fs.mkdirSync(path.join(dir,bank),{recursive:true})
 const slots=weights.map((w,i)=>{
  const raw=bytes(w),sha256=hash(raw)
  const file=path.join(dir,bank,i+'.gz')
  atomic(file,gzipSync(raw,{level:1}))
  return {bytes:raw.length,sha256}
 })
 return {encoding:'fp64-le-gzip',bank,slots}
}
function loadBank(dir,manifest,n,e){
 const {bank,slots,encoding}=manifest
 assert.equal(encoding,'fp64-le-gzip')
 assert.match(bank,/^fp64-[01]$/)
 assert.equal(slots.length,n)
 return slots.map(({bytes:length,sha256},i)=>{
  assert.equal(length,e*8)
  const raw=gunzipSync(fs.readFileSync(path.join(dir,bank,i+'.gz')),{maxOutputLength:length})
  assert.equal(raw.length,length)
  assert.equal(hash(raw),sha256)
  const w=new Float64Array(e)
  raw.copy(bytes(w))
  return w
 })
}
module.exports={saveBank,loadBank}

async function saveParallel(dir,round,weights){
 const bank='fp64-'+(round%2), slots=[], gzip=require('util').promisify(require('zlib').gzip)
 fs.mkdirSync(path.join(dir,bank),{recursive:true})
 let index=0
 async function lane(){
  while(index<weights.length){
   const i=index++,raw=bytes(weights[i])
   const compressed=await gzip(raw,{level:1})
   slots[i]={bytes:raw.length,sha256:hash(raw)}
   atomic(path.join(dir,bank,i+'.gz'),compressed)
  }
 }
 await Promise.all([lane(),lane(),lane()])
 return {encoding:'fp64-le-gzip',bank,slots}
}
module.exports.saveParallel=saveParallel
