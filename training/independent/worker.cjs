'use strict'
const fs=require('fs'),net=require('net'),z=require('zlib'),assert=require('assert/strict'),{once}=require('events')
const {hash,bytes,json}=require('../format.cjs'),bank=require('../weight-bank.cjs'),{routes,sum}=require('./course.cjs')
const read=f=>JSON.parse(fs.readFileSync(f+'.json'))

const engine=k=>k==='staged'?'staged':'general'
const raw=(out,k,g)=>out+'/private/'+k+g
function get(k){
 const a=require('./fresh.cjs').origin(k),b=read(a+'state'),m=b,d=a
 assert.equal(m.round,0)
 const t=require('../'+engine(k)+'/runner.cjs'),cfg={...t.cfgFor('A',b.mapSeed),slotSeeds:b.slotSeeds}
 return {d,a,b,m,t,cfg}
}
async function worker(out,index,r){
 const k=routes[index%3],g=Math.floor(index/3),offset=8*g,dir=raw(out,k,g),slice=v=>v.slice(offset,offset+8)
 const {a,t,cfg,m}=get(k)
 const cursor=require('./cursor.cjs')
 const {select,order,recentFor,groups}=require('./shuffle.cjs')
 const full=await t.prepare(cfg)
 assert.deepEqual(full.manifest.maps.map(x=>x.sha256),m.maps)
 const allMaps=m.maps
 const before=r===0?m.initial:cursor.load(out,k,r).hashes
 function regroup(ids){
  const data=select(full,ids),maps=ids.map(id=>allMaps[id])
  const pieces=r===0?null:[0,1,2,3].map(j=>read(raw(out,k,j)+'/meta-'+(r%2)))
  const slots=pieces?order(pieces,(p,j)=>p.maps.map((key,i)=>({map:key,file:raw(out,k,j)+'/'+p.bank.bank+'/'+i+'.gz',fly:p.structure.flies[i]}))):
   allMaps.map((map,id)=>({map,file:a+m.bank+'/'+id+'.gz',fly:m.structure.flies[id]}))
  const priorRow=r===0?null:cursor.load(out,k,r)
  if(pieces){
   pieces.forEach(p=>assert.equal(p.job.round,r))
   assert.deepEqual(priorRow.groups,pieces.map(p=>p.job.ids))
   assert.deepEqual(priorRow.maps,allMaps)
   assert.deepEqual(order(pieces,p=>p.hashes),priorRow.hashes)
   assert.deepEqual(priorRow.structures,order(pieces,p=>p.structure.flies.map(f=>hash(Buffer.from(JSON.stringify(f))))))
  }
  const weights=ids.map(id=>{
   const slot=slots[id];assert.equal(slot.map,allMaps[id])
   const buf=z.gunzipSync(fs.readFileSync(slot.file),{maxOutputLength:data.e*8})
   assert.equal(buf.length,data.e*8)
   return new Float64Array(buf.buffer,buf.byteOffset,data.e)
  })
  const prior=ids.map(id=>(priorRow?priorRow.hashes:m.slots.map(x=>x.sha256))[id])
  assert.deepEqual(t.shaSet(weights),prior)
  data.structure={policy:m.structure.policy,round:r,flies:ids.map(id=>slots[id].fly)}
  const blank=require('./fresh.cjs').empty(t.names)
  const history=(priorRow?.recent??Array(4).fill(null)).map(x=>x??blank)
  const recent=recentFor(t.names,ids,history)
  return {data,maps,weights,prior,recent}
 }
 cfg.count=8
 let waiting,link
 process.on('disconnect',()=>process.exit())
 process.on('message',async msg=>{
  try{
   if(msg.listen){
    const server=net.createServer()
    waiting=once(server,'connection').then(([socket])=>{server.close();socket.on('error',()=>{});return {socket,iterator:socket[Symbol.asyncIterator](),audit:!!msg.audit}})
    server.listen(msg.listen,()=>process.send('listening'));return
   }
   if(msg.close){
    const end=once(link.socket,'close');link.socket.end(bytes(new Uint32Array(8)));await end;link=null;process.send('closed');return
   }
   if(msg.stop){process.send('stop',()=>process.exit(0));return}
   link=await waiting
   const job=msg.job;assert.equal(job.round,r+1)
   assert.deepEqual(job.ids,groups(k,job.round)[g])
   const {data,maps,weights,prior,recent}=regroup(job.ids),recentHash=hash(bytes(recent))
   // Reserved metadata in non-counted ports 0 and 1; CUDA uses the original model ID.
   job.ids.forEach((id,i)=>{recent[i*48+1]=id})
   // No-action slot zero carries this round across the resident pipe.
   assert.equal(recent[0],0);recent[0]=job.round
   const pipe=bank.pipeline(dir,job.round),start=Date.now(),digest=require('crypto').createHash('sha256')
   const auditFile=dir+'/frames-'+job.round+'.txt',frameRows=[]
   const x=await t.native(data,cfg,weights,{...job,keepHistory:true,resident:link,recent,onSlot:pipe.accept,audit:link.audit,onFrame(n,rates,frame,spikes){digest.update(bytes(rates));digest.update(bytes(frame));digest.update(spikes);frameRows.push([n,hash(bytes(rates)),hash(bytes(frame)),hash(spikes)].join(' '))}},p=>process.send({progress:p.progress}))
   if(link.audit)fs.writeFileSync(auditFile,frameRows.join('\n')+'\n')
   const stats=x.stats,trial=stats.trial
   assert.equal(stats.ticks,job.seconds*20);assert.equal(stats.fullSenses.frames,stats.ticks)
   assert(!stats.fullSenses.activePorts.includes(87))
   assert.equal(trial.length,1152);delete stats.trial
   stats.over=stats.drawn=stats.corrected=0
   x.individual.forEach((row,i)=>t.names.forEach((name,c)=>{
    if(!c)return
    const id=i*48+c,v=row[name]
    v.over=trial[id];v.drawn=trial[384+id];v.corrected=trial[768+id]
    assert(v.over>=v.drawn&&v.drawn>=v.corrected&&v.credit>=v.corrected)
    for(const f of ['over','drawn','corrected'])stats[f]+=v[f]
   }))
   assert.equal(stats.over+stats.drawn+stats.corrected,0)
   stats.positives-=stats.corrected
   assert(stats.positives>=0);assert.equal(stats.negatives,0);assert.equal(stats.actions.death,stats.revived);assert(x.individual.every(f=>f.death.credit===0))
   const saved=await bank.saveParallel(dir,job.round,x.weights,link.hashes,pipe.pending)
   const hashes=saved.slots.map(s=>s.sha256);assert.deepEqual(hashes,link.hashes)
   const row={job,k,g,start,end:Date.now(),structures:data.structure.flies.map(f=>hash(Buffer.from(JSON.stringify(f)))),stats,individual:x.individual,maps,prior,hashes,recentHash,profile:x.profile,inputHash:x.inputHash,totalEdges:sum(data.structure.flies.map(f=>f.edges.length)),audit:link.audit?digest.digest('hex'):null}
   json(dir+'/meta-'+(job.round%2)+'.json',{...row,structure:data.structure,bank:saved})
   r=job.round
   process.send(row)
  }catch(e){console.error(k,g,e.stack);process.exit(1)}
 })
 process.send({ready:r,maps:slice(allMaps),prior:slice(before)})
}
module.exports={worker,get,raw,read,engine}
