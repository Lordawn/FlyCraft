'use strict'
const fs=require('node:fs'),path=require('node:path')
const {lifespanRule,offspringRisk,VERSION,rates,traits,rng,founder,gamete,combine,express}=require('./genome.cjs')
const ADULT=300,CONTACT=1,CARRY=60,HATCH=100,COST=12
function chanceBP(n){return n===1?25:n===2?50:Math.min(2500,100*(n-2))}
function compatible(m,f){
  return m?.sex==='F'&&f?.sex==='M'&&m.id!==f.id&&m.species===f.species
}
function near(a,b){return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=1}
class Lineage{
 constructor(size,seed,record=()=>{},options={}){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid seed')
  this.pairDraw=rng(seed^0x6cb52439);this.draw=rng(seed^0x824fa793);this.sexDraw=rng(seed^0x7f4a7c15)
  this.record=record;this.lastId=0;this.eggId=0;this.eggs=[];this.links=[]
  this.capacity=options.capacity??size
  if(this.capacity<size)throw Error('Population exceeds capacity')
  this.slots=Array.from({length:size},(_,slot)=>{
   const src=options.initial?.[slot]
   return this.birth(slot,0,src??{genome:founder(this.draw),species:0})
  })
 }
 birth(slot,tick,src){
  const genome=src.genome
  const member={id:++this.lastId,slot,born:tick,sex:this.sexDraw()<.5?'F':'M',
    gen:src.gen??1,species:src.species,mother:src.mother??null,father:src.father??null,
    genome,inheritance:src.inheritance??null,...express(genome)}
  this.record({event:'birth',...member})
  return member
 }
 availability(){
  const living=this.slots.filter(p=>p.died==null)
  return living.some(m=>living.some(f=>compatible(m,f)))
 }
 advance(list,tick){
  if(list.length!==this.slots.length)throw Error('Invalid population mask')
  const births=[],costs=[],phenotypes=new Float64Array(this.capacity*traits.length)
  const living=[]
  for(const p of this.slots){
   if(!list[p.slot]&&p.died==null){
    p.died=tick;this.record({event:'death',id:p.id,tick})
    if(p.carrying){this.record({event:'lost',egg:p.carrying.id,tick});delete p.carrying}
   }
   if(p.died==null){phenotypes.set(p.phenotype,p.slot*traits.length);living.push(p)}
  }
  const body=p=>list[p.slot]?.life
  const mature=p=>p.died==null&&tick-p.born>=ADULT&&!p.carrying
  const ready=p=>mature(p)&&body(p)?.energy>=COST&&!body(p).hurt&&!body(p).attack
  const eligible=living.filter(ready)
  // Both partners must be open. Odor emission is independent.
  const pairs=[]
  for(const m of eligible)for(const f of eligible){
   if(!compatible(m,f))continue
   const a=body(m),b=body(f)
   if(!near(a,b))continue
   if(!a.matingOpen||!b.matingOpen)continue
   const old=this.links.find(l=>l.m===m.id&&l.f===f.id)
   pairs.push({m:m.id,f:f.id,ms:m.slot,fs:f.slot,steps:(old?.steps??0)+1,
     distance:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)})
  }
  const engaged=new Set()
  this.links=[]
  let reserved=living.length+this.eggs.length+living.filter(p=>p.carrying).length
  for(const l of pairs.sort((a,b)=>b.steps-a.steps||a.distance-b.distance)){
   if(engaged.has(l.m)||engaged.has(l.f)||reserved>=this.capacity)continue
   engaged.add(l.m);engaged.add(l.f)
   if(this.pairDraw()*10000>=chanceBP(l.steps)){this.links.push(l);continue}
   const m=this.slots[l.ms],f=this.slots[l.fs]
   const egg=gamete(m.genome,this.draw,'F'),sperm=gamete(f.genome,this.draw,'M')
   m.carrying={id:++this.eggId,mother:m.id,father:f.id,species:m.species,gen:1+Math.max(m.gen,f.gen),
    genome:combine(egg,sperm),inheritance:{egg:egg.route,sperm:sperm.route},since:tick}
   reserved++
   costs.push(m.slot,f.slot)
   this.record({event:'fertilized',egg:m.carrying.id,mother:m.id,father:f.id,tick})
  }
  for(const m of living){
   const e=m.carrying,b=body(m)
   if(!e||tick-e.since<CARRY||!b?.lay||!b.land||b.hurt||b.attack)continue
   Object.assign(e,{x:b.x,z:b.z,hatch:tick+HATCH})
   this.eggs.push(e);delete m.carrying
   this.record({event:'laid',egg:e.id,x:e.x,z:e.z,tick})
  }
  for(const e of this.eggs.filter(e=>tick>=e.hatch)){
   const vacant=this.slots.find(p=>p.died!=null)
   const slot=vacant?.slot??this.slots.length
   if(slot>=this.capacity)throw Error('Missing egg reservation')
   const member=this.birth(slot,tick+1,e)
   this.slots[slot]=member
   births.push({...member,x:e.x,z:e.z})
  }
  this.eggs=this.eggs.filter(e=>tick<e.hatch)
  const eggs=this.eggs.map(({id,x,z,hatch})=>({id,x,z,hatch}))
  const carrying=living.filter(p=>p.carrying).map(p=>p.slot)
  return {phenotypes,births,eggs,carrying,costs,links:this.links}
 }
}
function journal(seed,frozen,options={}){
 const dir=path.resolve(__dirname,'../../runs',process.argv.includes('--no-open')?'tests':'worlds')
 fs.mkdirSync(dir,{recursive:true})
 const file=path.join(dir,Date.now()+'-'+seed+'.jsonl')
 const record=entry=>fs.appendFileSync(file,JSON.stringify(entry)+'\n')
 record({event:'start',project:'FlyCraft',schema:4,lifespanRule,worldStepMs:50,genetics:VERSION,rates,risk:offspringRisk(),seed,frozen,dtMs:10,traits,capacity:options.capacity})
 return new Lineage(options.initial?.length??10,seed,record,options)
}
module.exports={chanceBP,compatible,Lineage,journal,ADULT,CONTACT,CARRY,HATCH,COST}
