'use strict'
const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const {json}=require('../format.cjs')
const seconds=1800,cap=32
const seedFor=world=>[0x577a1193,0x19a5e031,0x7dc60351]['ABC'.indexOf(world)]
const spec={version:1,seconds,cap,interval:100,foodRate:.2875,foodCap:28,genomes:false,inherit:'one-parent-whole',frozen:true,founderDefaults:{lifespanTicks:18000,retention:.935,voiceHz:[.75,5],species:0},lifeColumns:['id','mother','father','donor','founderSlot','generation','female','bornTick','deathTick','deathCause','meals']}
function validate(s,q){
 assert.equal(s.fullSenses.frames,s.ticks)
 assert.equal(s.fullSenses.version,'general-1')
 for(const k of ['revived','injected','rations','updates','positives','negatives'])assert.equal(s[k],0,k)
 assert.equal(s.lives.length,q+s.hatched)
 assert.equal(s.laid,s.hatched+s.pendingEggs+s.blockedBirths)
 assert.equal(s.meals,s.actions.eat)
 assert.equal(s.matings*2,s.actions.mating)
 assert.equal(s.actions.death,s.lives.length-s.alive)
 assert.equal(s.lives.reduce((a,p)=>a+p[10],0),s.meals)
 const causes=Array(6).fill(0)
 for(const [i,p] of s.lives.entries()){
  const [id,m,f,donor,source,depth,sex,born,died,cause]=p
  assert.equal(id,i+1);assert.ok(sex===0||sex===1)
  assert.ok(born<=s.ticks&&(!died||died>born&&died<=s.ticks))
  assert.equal(!!cause,!!died)
  if(cause)causes[cause]++
  if(i<q)assert.deepEqual(p.slice(1,8),[0,0,0,i,1,i%2,0])
  else{
   assert.ok(m&&f&&m<id&&f<id&&(donor===m||donor===f))
   assert.equal(s.lives[m-1][6],1);assert.equal(s.lives[f-1][6],0)
   assert.equal(source,s.lives[donor-1][4])
   assert.equal(depth,1+Math.max(s.lives[m-1][5],s.lives[f-1][5]))
  }
 }
 assert.deepEqual(causes,s.deaths)
}
function summarize(rows){
 const all=rows.flatMap(x=>x.stats.lives),founders=all.filter(p=>!p[1])
 const lifespan=founders.map(p=>p[8]/20).sort((a,b)=>a-b)
 const count=k=>rows.reduce((n,r)=>n+(r.stats[k]??(k==='harvest'?r.stats.gathered?.harvest:null)??r.stats.actions[k]??0),0)
 const curve=Array.from({length:61},(_,i)=>all.filter(p=>p[7]<=i*600&&(!p[8]||p[8]>i*600)).length)
 return {founders:founders.length,medianSec:(lifespan[Math.floor((lifespan.length-1)/2)]+lifespan[Math.floor(lifespan.length/2)])/2,
  alive60:curve[2],alive300:curve[10],alive900:curve[30],end:curve[60],curve,
  maxGeneration:Math.max(...all.map(p=>p[5])),starved:all.filter(p=>p[9]===1).length,
  bat:all.filter(p=>p[9]===2).length,ate:founders.filter(p=>p[10]>0).length,
  ...Object.fromEntries(['meals','sow','irrigate','harvest','matings','laid','hatched','blockedBirths','pendingEggs'].map(k=>[k,count(k)]))}
}
async function deploy({d,r,cfg,world,data,weights,native,progress,shaSet}){
 assert.ok(r>=100&&r<=500&&r%100===0)
 const job={round:r,scene:0,name:'free',level:1,variant:0,seed:seedFor(world),field:true,frozen:true,paired:false,seconds}
 let inputHash
 for(const [side,set] of [['baseline',data.g.initial],['after',weights]]){
  const file=path.join(d,'field-'+r+'-'+side+'.json')
  const identity={structureHash:side==='baseline'?null:require('../format.cjs').hash(Buffer.from(JSON.stringify(data.structure))),spec,world,round:r,side,seed:job.seed,maps:data.manifest.maps.map(m=>m.sha256),weights:shaSet(set)}
  let row
  if(fs.existsSync(file))row=JSON.parse(fs.readFileSync(file))
  else{
   progress('field',job,{side,progress:0})
   const result=await native(data,cfg,set,job,p=>progress('field',job,{...p,side}))
   row={identity,...result}
  }
  assert.deepEqual(row.identity,identity);validate(row.stats,cfg.count)
  if(inputHash)assert.equal(row.inputHash,inputHash)
  inputHash=row.inputHash
  assert.ok(row.stats.ticks===seconds*20||!row.stats.alive&&!row.stats.pendingEggs)
  assert.ok(row.stats.lives.slice(0,cfg.count).every(p=>p[8]>0))
  if(!fs.existsSync(file))json(file,row)
 }
}
module.exports={validate,summarize,deploy,seedFor,spec}
