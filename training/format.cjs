'use strict'
const fs=require('node:fs'),path=require('node:path'),{gzipSync,gunzipSync}=require('node:zlib'),{createHash}=require('node:crypto')
const hash=b=>createHash('sha256').update(b).digest('hex')
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength)
const magic=Buffer.from('FLYTRN01')
const file=(folder,i)=>path.join(folder,'fly-'+String(i+1).padStart(2,'0')+'.fcb.gz')
function atomic(file,data){
 const temp=file+'.tmp';fs.writeFileSync(temp,data)
 for(let j=0;;j++){
  try{fs.renameSync(temp,file);return}catch(err){
   if(j>=24||!['EPERM','EBUSY','EACCES'].includes(err.code))throw err
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25)
  }
 }
}
function json(name,data){atomic(name,JSON.stringify(data,null,2)+'\n')}
module.exports={bytes,hash,atomic,json}
