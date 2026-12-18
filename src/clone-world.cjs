'use strict'
const {Lineage}=require('./genetics/lineage.cjs')
const {VERSION,rates,rng,founder,checkGenome}=require('./genetics/genome.cjs')
const {keyOf}=require('./screen.cjs')
const SIZE=25,CAPACITY=40,TARGET=4
function plan(count,seed,seconds,input=[]){
 if(!Number.isInteger(count)||count<1||count>10000||input.length>count||
    !Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(seconds)||seconds<76||seconds>86400)throw Error('Invalid world count, seed or time budget')
 const draw=rng(seed),used=new Set()
 const worlds=Array.from({length:count},(_,i)=>{
  const genome=input[i]?.genome??founder(draw)
  checkGenome(genome)
  const hash=keyOf(genome)
  if(used.has(hash))throw Error('Duplicate genome in batch')
  used.add(hash)
  return {id:i+1,seed:(seed+Math.imul(i+1,0x9e3779b9))>>>0,origin:i<input.length?'candidate':'random',hash,genome}
 })
 return {genetics:VERSION,rates,seed,seconds,founders:SIZE,capacity:CAPACITY,target:TARGET,worlds}
}
function cloneWorld(spec,log=()=>{}){
 if(keyOf(spec.genome)!==spec.hash)throw Error('Corrupt founder')
 const initial=Array.from({length:SIZE},()=>({genome:structuredClone(spec.genome),species:0}))
 const births=new Map(),counts={1:0,2:0,3:0,4:0}
 let best=0,proof=[]
 function record(e){
  if(e.event==='audit')return
  if(e.event!=='birth'){log(e);return}
  let chain
  if(e.gen===1){
   if(e.mother!==null||e.father!==null||keyOf(e.genome)!==spec.hash)throw Error('Mixed founders')
   chain=[e.id]
  }else{
   const m=births.get(e.mother),f=births.get(e.father)
   if(m?.sex!=='F'||f?.sex!=='M'||Math.max(m.gen,f.gen)+1!==e.gen||e.born<=Math.max(m.born,f.born))throw Error('Invalid genealogy')
   chain=[...(m.gen>=f.gen?m:f).chain,e.id]
  }
  births.set(e.id,{gen:e.gen,sex:e.sex,born:e.born,chain})
  counts[e.gen]=(counts[e.gen]||0)+1
  if(e.gen>best){best=e.gen;proof=chain}
  if(e.gen===1)log({event:'birth',id:e.id,gen:1,sex:e.sex,born:0,hash:spec.hash})
  else log(e)
 }
 const pop=new Lineage(SIZE,spec.seed,record,{initial,capacity:CAPACITY})
 const female=pop.slots.filter(p=>p.sex==='F').length
 return {pop,summary:()=>({female,male:SIZE-female,maxGen:best,transmissions:best-1,births:{...counts},chain:proof.slice()})}
}
function outcome(summary,living,stats,limit){
 if(summary.transmissions>=TARGET-1)return 'pass'
 if(!stats.eggs&&!stats.carrying){
  if(!living.length)return 'extinct'
  if(new Set(living.map(b=>b.info.sex)).size<2)return 'no-pair'
 }
 return stats.seconds>=limit?'time-limit':'running'
}
module.exports={SIZE,CAPACITY,TARGET,plan,cloneWorld,outcome}
