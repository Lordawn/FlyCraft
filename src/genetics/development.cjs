'use strict'
// All indices refer to *incoming* CSR, in the same order as the CUDA worker.
const {createHash}=require('node:crypto')
const {checkGenome,rng}=require('./genome.cjs')
const VERSION='flycraft-development-v1'
const BLOCKS=16,BANKS=4,SECTORS=BLOCKS*BANKS
const W=200,H=20,P=5,OPTIONS=9
const profiles=[2,3,4,5]
function project(genome){
 checkGenome(genome)
 // Symmetric in the two homologues. No whole-genome hash drives expression.
 const sums=new Float64Array(BLOCKS)
 for(let p=0;p<4;p++)for(let i=0;i<32;i++){
  sums[p*4+(i>>3)]+=(genome[p][0][i]+genome[p][1][i])/16
 }
 return sums
}
function quantize(value,bits){
 if(!profiles.includes(bits)||!Number.isFinite(value)||Math.abs(value)>1)throw Error('Invalid developmental projection')
 return Math.min((1<<bits)-1,Math.floor((1+value)*(1<<bits)/2))
}
function codeOf(genome,bits){
 const bins=Array.from(project(genome),v=>quantize(v,bits))
 // Adjacent quantized levels differ in exactly ONE of the four sub-banks.
 const code=bins.flatMap(q=>Array.from({length:BANKS},(_,s)=>Math.floor((q+s)/BANKS)))
 return {bins,code}
}
function catalogue({incoming,src,w,group}){
 const n=incoming.length-1,e=src.length
 if(n!==139255||e!==2698236||w.length!==e)throw Error('Unexpected graph dimensions')
 const rand=rng(0x783fac17),pick=max=>Math.floor(rand()*max)
 const dest=new Uint32Array(e),seen=new Uint8Array(e),usedRows=new Uint8Array(n),thresholds=new Uint8Array(n)
 for(let i=0;i<n;i++)dest.fill(i,incoming[i],incoming[i+1])
 const contains=(i,s)=>{
  for(let k=incoming[i];k<incoming[i+1];k++)if(src[k]===s)return true
  return false
 }
 const candidates=Array.from({length:SECTORS*OPTIONS},()=>({weights:[],levels:[],swaps:[]}))
 let tries=0
 for(const bin of candidates){
  while(bin.swaps.length<P){
   if(++tries>5000000)throw Error('Insufficient eligible swaps')
   const a=pick(e),b=pick(e),i=dest[a],j=dest[b]
   if(i===j||usedRows[i]||usedRows[j]||src[a]===src[b]||src[a]===j||src[b]===i)continue
   if(w[a]!==w[b]||!w[a]||Math.abs(w[a])>.06||group[src[a]]!==group[src[b]])continue
   if(contains(i,src[b])||contains(j,src[a]))continue
   seen[a]=seen[b]=usedRows[i]=usedRows[j]=1
   bin.swaps.push([a,b])
  }
 }
 const sign=()=>rand()<.5?-1:1
 for(const bin of candidates){
  while(bin.weights.length<W){
   const k=pick(e)
   if(seen[k]||!w[k]||Math.abs(w[k])>.75)continue
   seen[k]=1
   // Integer millionths ensure that initial offsets are exactly reproducible.
   bin.weights.push([k,sign()*(10000+pick(40001))])
  }
  while(bin.levels.length<H){
   const i=pick(n)
   if(thresholds[i])continue
   thresholds[i]=1
   bin.levels.push([i,sign()*(5000+pick(25001))])
  }
 }
 function develop(genome,bits){
  const {bins,code}=codeOf(genome,bits)
  const items=[]
  for(const [index,q] of code.entries()){
   const bin=candidates[index*OPTIONS+q]
   for(const [k,ppm] of bin.weights)items.push([0,k,ppm,0])
   for(const [i,ppm] of bin.levels)items.push([1,i,ppm,0])
   for(const [a,b] of bin.swaps){
    items.push([2,a,src[b],dest[a]],[2,b,src[a],dest[b]])
   }
  }
  const packet=Int32Array.from(items.flat())
  const pattern=createHash('sha256').update(packet).digest('hex')
  const info={version:VERSION,bits,bins,pattern,weights:W*SECTORS,thresholds:H*SECTORS,edges:2*P*SECTORS}
  return {packet,info}
 }
 return {develop,dest}
}
module.exports={VERSION,BLOCKS,SECTORS,profiles,project,quantize,codeOf,catalogue}
