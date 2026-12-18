'use strict'

// Abstract simulation genetics. Loci have no correspondence to DNA sequences.
const VERSION = 'flycraft-diploid-v3'
const PAIRS = 4, LENGTH = 32, LATENTS = 8
const rates=require('./rates.json')
function validateRates(r){
  const probability=x=>Number.isFinite(x)&&x>=0&&x<=1
  if(!probability(r.crossoverPerPair))throw Error('Invalid crossover probability')
  if(!probability(r.mutationPerAllele)||!probability(r.mutationStep))throw Error('Invalid mutation parameters')
}
validateRates(rates)
Object.freeze(rates)
const {mutationPerAllele:MUTATION,mutationStep:STEP}=rates
// Stable ABI of the five expressed scalars consumed by the CUDA kernels.
const traits = [
  ['learningRate', 0.001, 0.0003, 0.002],
  ['retention', 0.935, 0.90, 0.96],
  ['depletion', 0.04, 0.012, 0.09],
  ['forgetting', 0.02, 0.004, 0.045],
  ['rewire', 0.025, 0.005, 0.08]
].map(([name,base,min,max])=>Object.freeze({name,base,min,max}))
Object.freeze(traits)

function rng(seed){
  let state=seed>>>0
  return ()=>{
    state=(state+0x6d2b79f5)>>>0
    let n=Math.imul(state^(state>>>15),1|state)
    n^=n+Math.imul(n^(n>>>7),61|n)
    return ((n^(n>>>14))>>>0)/4294967296
  }
}
function checkGenome(pairs){
  if(!Array.isArray(pairs)||pairs.length!==PAIRS)throw Error('Expected four chromosome pairs')
  for(const pair of pairs){
    if(!Array.isArray(pair)||pair.length!==2)throw Error('Expected two homologues')
    for(const strand of pair){
      if(!Array.isArray(strand)||strand.length!==LENGTH)throw Error('Invalid strand length')
      for(const value of strand)if(!Number.isFinite(value)||Math.abs(value)>1)throw Error('Invalid allele')
    }
  }
}
function founder(draw){
  return Array.from({length:PAIRS},()=>Array.from({length:2},()=>
    Array.from({length:LENGTH},()=>draw()-draw())))
}
function gamete(genome,draw,sex){
  if(!['F','M'].includes(sex))throw Error("Invalid parent sex")
  const cross=rates.crossoverPerPair
  checkGenome(genome)
  const route=[]
  const strands=genome.map(pair=>{
    const start=draw()<.5?0:1
    const cut=draw()<cross?1+Math.floor(draw()*(LENGTH-1)):null
    const mutations=[]
    const strand=Array.from({length:LENGTH},(_,i)=>{
      let value=pair[start^Number(cut!==null&&i>=cut)][i]
      if(draw()<MUTATION){
        const next=Math.max(-1,Math.min(1,value+STEP*(draw()-draw())))
        if(next!==value)mutations.push({i,from:value,to:next})
        value=next
      }
      return value
    })
    route.push({start,cut,mutations})
    return strand
  })
  return {strands,route}
}
function combine(maternal,paternal){
  const genome=Array.from({length:PAIRS},(_,i)=>[maternal.strands[i].slice(),paternal.strands[i].slice()])
  checkGenome(genome)
  return genome
}

// Fixed, versioned decoder. Every locus contributes to multiple regulators.
// It never observes the world, the sex, the parent traits or a score.
const coefficients=rng(0x46434d31)
const projection=(rows,cols)=>Array.from({length:rows},()=>
  Array.from({length:cols},()=>coefficients()*2-1))
const basis=projection(LATENTS,PAIRS*LENGTH),readout=projection(traits.length,LATENTS)
// Separate somatic trait, independent of the five CUDA parameters and RNG streams.
// Founders have independent triangular alleles with variance 1/6.
// Odd, bounded transform preserves symmetry under sign reversal.
const lifespanRule=Object.freeze({center:900,radius:180,slope:.72,hz:20})
const signDraw=rng(0x4c494645)
const lifeSigns=Array.from({length:PAIRS*LENGTH},()=>signDraw()<.5?-1:1)
function lifespanTicks(genome){
 checkGenome(genome)
 let sum=0
 for(let c=0;c<PAIRS;c++){
  const [a,b]=genome[c]
  for(let j=0;j<LENGTH;j++)sum+=lifeSigns[c*LENGTH+j]*(a[j]+b[j])
 }
 const {center,radius,slope,hz}=lifespanRule
 const z=sum/Math.sqrt(2*PAIRS*LENGTH/6)
 const offset=radius*hz*Math.tanh(slope*z)
 return center*hz+Math.sign(offset)*Math.round(Math.abs(offset))
}
function express(genome){
  checkGenome(genome)
  const dosage=genome.flatMap(([a,b])=>a.map((v,i)=>(v+b[i])*.5+.12*(v*b[i])))
  const raw=basis.map(row=>row.reduce((s,c,i)=>s+c*dosage[i],0)/(2.5*Math.sqrt(2)))
  let state=raw.map(Math.tanh)
  for(let round=0;round<4;round++){
    state=raw.map((v,j)=>Math.tanh(v+.27*state[(j+1)%8]-.19*state[(j+3)%8]+.12*state[j]*state[(j+5)%8]))
  }
  const phenotype=traits.map(({base,min,max},i)=>{
    const normalized=Math.tanh(readout[i].reduce((s,c,j)=>s+c*state[j],0)/1.6)
    const value=base+.32*Math.min(base-min,max-base)*normalized
    if(!Number.isFinite(value)||value<min||value>max)throw Error('Unsafe expression')
    return value
  })
  return {state,phenotype,lifespanTicks:lifespanTicks(genome)}
}
function offspringRisk(){
 const unchanged=(1-rates.mutationPerAllele)**(2*PAIRS*LENGTH)
 return {unchanged,atLeastOne:1-unchanged}
}
module.exports={lifespanRule,lifespanTicks,offspringRisk,VERSION,PAIRS,LENGTH,rates,validateRates,MUTATION,STEP,traits,rng,founder,gamete,combine,express,checkGenome}
