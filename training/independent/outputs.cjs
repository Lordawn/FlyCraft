'use strict'
const fs=require('node:fs'),{home}=require('./cycle.cjs'),{json}=require('../format.cjs')
function optional(type,work){
 try{return work()}catch(e){console.error('[output failed]',type,e.message);return false}
}
function record(k,id,data){
 if(process.env.FLY_NO_HISTORY==='1')return
 optional('history',()=>{
  const dir=home+'/history/'+k
  fs.mkdirSync(dir,{recursive:true})
  if(id.startsWith('round-')){
   for(let g=0;g<4;g++){
    const source=home+'/live/private/'+k+g+'/meta-'+(data.round%2)+'.json'
    const {structure,...meta}=JSON.parse(fs.readFileSync(source))
    if(meta.job.round!==data.round)throw Error('wrong generation')
    json(dir+'/world-'+g+'-'+data.round+'.json',meta)
   }
  }
  json(dir+'/'+id+'.json',data)
 })
}
function checkpoint(k,r,data,w,m,stage){
 if(process.env.FLY_NO_ARCHIVE==='1')return
 optional('archive',()=>{
  const dir=home+'/checkpoints/'+k
  fs.mkdirSync(dir,{recursive:true});stage.stage(dir,r,data.g,w,m.maps)
  json(dir+'/stage-'+r+'/structure.json',data.structure)
 })
}
module.exports={record,checkpoint}
