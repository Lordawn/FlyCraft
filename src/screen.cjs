'use strict'
const {createHash}=require('node:crypto')
const {VERSION,checkGenome,express}=require('./genetics/genome.cjs')
function keyOf(genome){
 checkGenome(genome)
 // Exchange of homologues does not change identity.
 const canonical=genome.map(pair=>pair.map(x=>JSON.stringify(x)).sort())
 return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}
function observe(founders,births,seed){
 const parents=new Set()
 for(const b of births){
  if(b.mother!=null&&b.father!=null){parents.add(b.mother);parents.add(b.father)}
 }
 return founders.map(p=>({id:p.id,hash:keyOf(p.genome),seed,sex:p.sex,reproduced:parents.has(p.id)}))
}
// Unsupervised coverage of genetic variation. No simulator outcome is used.
function diverse(records,limit){
 const list=records.slice().sort((a,b)=>a.hash.localeCompare(b.hash))
 const out=[],coords=g=>g.flatMap(([a,b])=>a.flatMap((v,k)=>[(v+b[k])*.5,Math.abs(v-b[k])*.5]))
 const xy=list.map(p=>coords(p.genome))
 const distances=list.map(()=>Infinity)
 while(out.length<limit&&list.length){
  const i=distances.indexOf(Math.max(...distances))
  out.push(list.splice(i,1)[0])
  const point=xy.splice(i,1)[0];distances.splice(i,1)
  for(let j=0;j<xy.length;j++){
   const d=xy[j].reduce((s,x,k)=>s+(x-point[k])**2,0)
   distances[j]=Math.min(distances[j],d)
  }
 }
 return out
}
function summarize(genomes,observations,limit){
 const index=new Map()
 for(const genome of genomes){
  const hash=keyOf(genome)
  index.set(hash,{hash,genome,phenotype:express(genome).phenotype,tested:new Set(),parents:new Set()})
 }
 for(const o of observations){
  const item=index.get(o.hash)
  if(!item)throw Error('Unregistered genome')
  item.tested.add(o.seed)
  if(o.reproduced)item.parents.add(o.seed)
 }
 const records=Array.from(index.values(),p=>({...p,tested:[...p.tested],parents:[...p.parents]}))
 const breeders=records.filter(p=>p.parents.length>=2)
 const make=(kind,pool)=>({format:'flycraft-screen-v1',genetics:VERSION,kind,pool})
 return {breeders:make('replicated-parents',diverse(breeders,limit)),reserve:make('diversity-only',diverse(records,limit)),
  counts:{tested:records.filter(p=>p.tested.length).length,once:records.filter(p=>p.parents.length).length,replicated:breeders.length}}
}
module.exports={observe,summarize,keyOf}
