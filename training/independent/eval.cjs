'use strict'
const fs=require('fs'),assert=require('assert/strict')
const {order}=require('./shuffle.cjs')
const {get,raw,read,engine}=require('./worker.cjs'),bank=require('../weight-bank.cjs'),{hash,json}=require('../format.cjs')
async function evaluate(out,k,r,test=false,progress=()=>{}){
 const {t,cfg,m}=get(k),data=await t.prepare(cfg),output=require('./outputs.cjs')
 const row=require('./cursor.cjs').load(out,k,r),pieces=Array.from({length:4},(_,g)=>read(raw(out,k,g)+'/meta-'+(r%2)))
 const w=order(pieces,(p,g)=>bank.loadBank(raw(out,k,g),p.bank,8,data.e))
 assert.equal(w.length,32);assert.deepEqual(order(pieces,p=>p.maps),m.maps);assert.deepEqual(row.maps,m.maps);assert.deepEqual(t.shaSet(w),row.hashes);assert.deepEqual(data.manifest.maps.map(x=>x.sha256),m.maps)
 data.structure={policy:pieces[0].structure.policy,round:r,flies:order(pieces,p=>p.structure.flies)}
 const field=require('../'+engine(k)+'/field.cjs')
 output.checkpoint(k,r,data,w,m,require('../'+engine(k)+'/stage.cjs'))
 async function pair(tag,seed,seconds,natural){
  const result={round:r,worlds:1,count:32,seed,weights:row.hashes,structure:hash(Buffer.from(JSON.stringify(data.structure)))}
  for(const [side,set] of [['baseline',data.g.initial],['after',w]]){
   const job={world:'A',round:r,frozen:true,field:natural,scene:0,variant:0,level:1,paired:false,keepHistory:true,seed,seconds}
   const tick=p=>progress({k,round:r,phase:natural?'field':'frozen',side,progress:p.progress||0})
   tick({})
   const z=await t.native(data,cfg,set,job,tick)
   if(result.inputHash)assert.equal(result.inputHash,z.inputHash)
   result.inputHash=z.inputHash
   assert.equal(z.stats.updates,0)
   result[side]=z.stats
   if(natural){
    field.validate(z.stats,32)
    assert(z.stats.ticks===seconds*20||(!z.stats.alive&&!z.stats.pendingEggs))
    const identity={world:'A',side,seed,round:r,weights:t.shaSet(set),structureHash:side==='after'?result.structure:null,maps:m.maps,spec:{...field.spec,seconds},test:!!test,founders:32,worldSize:64}
    output.record(k,'field-'+r+'-'+side,{identity,stats:z.stats,inputHash:z.inputHash})
   }
  }
  output.record(k,tag,result)
 }
 for(const rep of r===require('./cycle.cjs').end?[0,1,2]:[0])await pair(rep?'final-'+rep:'eval-'+r,require('../'+engine(k)+'/plan.cjs').heldSeed(0,rep),test?2:90,false)
 if(r===require('./cycle.cjs').end||test)await pair('natural-'+r,field.seedFor('A'),test?2:1800,true)
}
module.exports={evaluate}
