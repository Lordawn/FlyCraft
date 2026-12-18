'use strict'
const fs=require('node:fs'),path=require('node:path')
const {VERSION,checkGenome}=require('./genetics/genome.cjs')
const root=path.resolve(__dirname,'..')
const files=['A','B','C','D']
function snapshot(pop,tick){
 const live=pop.slots.filter(p=>p.died==null)
 if(!live.length)throw Error('No viable population to sample')
 return {format:'FlyCraft-pool-v1',genetics:VERSION,tick,generation:Math.max(...live.map(p=>p.gen)),
  pool:live.map(p=>({id:p.id,gen:p.gen,genome:p.genome}))}
}
function assemble(groups){
 if(groups.length!==4)throw Error('Need four species')
 const initial=[]
 for(const [species,g] of groups.entries()){
  if(g.format!=='FlyCraft-pool-v1'||g.genetics!==VERSION||!Array.isArray(g.pool)||!g.pool.length)throw Error('Invalid species template')
  for(const p of g.pool)checkGenome(p.genome)
 }
 // Interleave species on the map. No ranking, filtering or inherited experience.
 for(let i=0;i<15;i++)for(let species=0;species<4;species++){
  const pool=groups[species].pool
  const p=pool[Math.floor(i*pool.length/15)]
  initial.push({species,genome:structuredClone(p.genome)})
 }
 return initial
}
function templates(dir=path.join(root,'runs','species')){
 return assemble(files.map(name=>{
  const file=path.join(dir,name+'.json')
  if(!fs.existsSync(file))throw Error('Missing population template: '+file)
  return JSON.parse(fs.readFileSync(file,'utf8'))
 }))
}
async function neuralStep(gpu,population,list,step){
 const {phenotypes,births,eggs,carrying,costs,links}=population.advance(list,step)
 const inputs=Array.from({length:gpu.batch},(_,i)=>list[i]||null)
 const brains=await gpu.run(inputs,phenotypes)
 brains.length=list.length
 for(const {slot} of births)await gpu.rebirth(slot)
 for(let i=0;i<brains.length;i++){
  if(!list[i])continue
  const p=population.slots[i]
  p.rewires=(p.rewires||0)+brains[i].syn.rewired
 }
 if(step%100===99)population.record({event:'audit',tick:step+1,brains:brains.map((b,i)=>list[i]?{id:population.slots[i].id,rewires:population.slots[i].rewires,...b.syn}:null)})
 return {brains,births,possible:population.availability(),eggs,carrying,costs,links}
}
module.exports={neuralStep,templates,snapshot,assemble,files}
