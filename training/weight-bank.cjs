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

const knownSlots=new Map()
// Compress an immutable slot as soon as its full FP64 payload arrives.
// No writes until the full download and bank validation path completes.
function pipeline(dir,round){
 const pending=[],gzip=require('util').promisify(require('zlib').gzip)
 const lanes=Array.from({length:3},()=>Promise.resolve())
 function accept(i,v){
  const file=path.join(dir,'fp64-'+(round%2),i+'.gz')
  const digest=hash(bytes(v))
  if(knownSlots.get(file)?.sha256===digest)return
  const j=i%lanes.length
  const task=lanes[j].then(()=>gzip(bytes(v),{level:1})).then(compressed=>({compressed}),error=>({error}))
  pending[i]={digest,task}
  lanes[j]=task.then(()=>{})
 }
 return {pending,accept}
}
module.exports.pipeline=pipeline
async function saveParallel(dir,round,weights,expected,pending=[]){
 const bank='fp64-'+(round%2), slots=[], gzip=require('util').promisify(require('zlib').gzip)
 fs.mkdirSync(path.join(dir,bank),{recursive:true})
 let index=0
 async function lane(){
  while(index<weights.length){
   const i=index++,raw=bytes(weights[i])
   const file=path.join(dir,bank,i+'.gz')
   const sha256=hash(raw)
   if(expected)assert.equal(sha256,expected[i])
   // Bank alternation can leave an identical, already durable payload in place.
   const prev=knownSlots.get(file)
   if(prev?.sha256===sha256&&fs.existsSync(file)&&hash(fs.readFileSync(file))===prev.packed){
    slots[i]={bytes:raw.length,sha256};continue
   }
   let compressed
   const item=pending[i]
   if(item){
    assert.equal(item.digest,sha256)
    const result=await item.task
    if(result.error)throw result.error
    compressed=result.compressed
    pending[i]=null
   }else compressed=await gzip(raw,{level:1})
   slots[i]={bytes:raw.length,sha256}
   atomic(file,compressed);knownSlots.set(file,{sha256,packed:hash(compressed)})
  }
 }
 await Promise.all([lane(),lane(),lane()])
 return {encoding:'fp64-le-gzip',bank,slots}
}
module.exports.saveParallel=saveParallel
