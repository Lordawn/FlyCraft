'use strict'
const assert=require('node:assert/strict'),genes=require('../../src/genetics/genome.cjs')
const {rng,shuffle}=require('../../scripts/assignment.cjs')
const indices=new WeakMap()
const D=64,NS='FlyCraft/odor64/v1/',cache=new Map()
const strength=Object.freeze({fruit:1,leaves:.12,seed:.05,crop:.15,meat:.8,rabbit:1.2,bat:.75,wood:.15,board:.12,rod:.06,soil:.08,wetSoil:.2,ore:.01,fire:2,smoke:2.5,stone:0,copper:0,water:0,pot:0})
function normalize(v){
 const d=Math.hypot(...v)
 assert(v.length===D&&d>0&&Number.isFinite(d)&&v.every(x=>x>=0))
 return Object.freeze(v.map(x=>x/d))
}
function profile(name){
 if(!cache.has(name)){
  const random=rng(NS+'compound/'+name)
  const indices=shuffle(Array.from({length:D},(_,i)=>i),random),v=Array(D).fill(0)
  const n=6+random(5)
  for(const i of indices.slice(0,n))v[i]=.2+.8*random()
  cache.set(name,normalize(v))
 }
 return cache.get(name)
}
function add(v,signature,x){
 if(!Number.isFinite(x)||x<0)throw Error('invalid concentration')
 if(!x)return
 let slots=indices.get(signature)
 if(!slots){slots=[];for(let j=0;j<D;j++)if(signature[j])slots.push(j);if(Object.isFrozen(signature))indices.set(signature,slots)}
 for(const i of slots)v[i]+=x*signature[i]
}
function attenuate(x,dist2){return x/(1+dist2)}
function saturate(x){return x/(1+x)}
// A fixed projection of the diploid genotype, never a hash of the individual alleles.
// Both the mean and dominance magnitude are symmetric under swapping homologues.
const basis=Array.from({length:D+2},(_,j)=>{
 const random=rng(NS+'basis/'+j)
 return {bias:(random()-.5)*.22,w:Float64Array.from({length:256},()=>2*random()-1)}
})
function traits(pairs){
 genes.checkGenome(pairs)
 const x=[]
 for(const [a,b] of pairs)for(let i=0;i<a.length;i++)x.push((a[i]+b[i])*.5,Math.abs(a[i]-b[i])*.5)
 assert.equal(x.length,256)
 const z=basis.map(row=>{
  let sum=0
  for(let j=0;j<x.length;j++)sum+=x[j]*row.w[j]
  return sum*.40+row.bias
 })
 const raw=z.slice(0,D),cut=raw.slice().sort((a,b)=>b-a)[8]
 // Continuous sparse positive part; a tiny common marker bounds the all-tie case.
 const v=raw.map(y=>Math.max(0,y-cut));v[0]+=.025
 return Object.freeze({profile:normalize(v),body:.1+1.4/(1+2.5*Math.exp(-.85*z[D])),
  secretion:1+2/(1+Math.exp(-.65*z[D+1]))})
}
function temporary(key){
 assert(typeof key==='string'&&key.length>0)
 return traits(genes.founder(rng(NS+'surrogate/'+key)))
}
function offspring(mother,father,key){
 const draw=rng(NS+'gametes/'+key)
 return genes.combine(genes.gamete(mother,draw,'F'),genes.gamete(father,draw,'M'))
}
function pedigree(job){
 const registry=new Map(),founders=job.bodySeeds
 assert(founders&&founders.length)
 if(job.odorGenomes)assert.equal(job.odorGenomes.length,founders.length)
 const roots=founders.map((key,i)=>{
  const dna=job.odorGenomes?.[i]
  if(job.odorGenomes)genes.checkGenome(dna)
  const f={dna,odor:dna?traits(dna):temporary(key)}
  registry.set(i+1,f)
  return f
 })
 return (source,id,mom,dad)=>{
  if(!job.field||!job.odorGenomes)return roots[source].odor
  if(!registry.has(id)){
   const dna=offspring(registry.get(mom).dna,registry.get(dad).dna,[job.seed,id,mom,dad].join('/'))
   registry.set(id,{dna,odor:traits(dna)})
  }
  return registry.get(id).odor
 }
}
module.exports={D,profile,strength,normalize,add,attenuate,saturate,traits,temporary,offspring,pedigree}
