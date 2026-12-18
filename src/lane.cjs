'use strict'
const {Worker}=require('node:worker_threads'),path=require('node:path')
class Lane{
 constructor(){
  this.worker=new Worker(path.resolve(__dirname,'parallel-lane.cjs'))
  this.worker.on('message',m=>{
   if(m.type==='sample')this.onSample?.(m.row)
   else if(m.type==='error')this.reject(Error(m.error))
   else this.resolve(m.row||m.device)
  })
  this.worker.on('error',err=>{this.error=err;this.reject?.(err)})
  this.worker.on('exit',code=>{if(code){this.error=Error('Lane exited '+code);this.reject?.(this.error)}})
 }
 request(m,onSample){
  if(this.error)return Promise.reject(this.error)
  this.onSample=onSample
  return new Promise((resolve,reject)=>{this.resolve=resolve;this.reject=reject;this.worker.postMessage(m)})
 }
 close(){this.worker.postMessage({type:'stop'})}
}
module.exports=Lane
