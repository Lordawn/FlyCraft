'use strict'
// Virtual voice organ. The caller explicitly chooses training, matchedTest, or genetic.
const {checkGenome,PAIRS,LENGTH,rng}=require('./genome.cjs')
const limits=Object.freeze({version:'acoustics-r9',min:.75,max:5,bands:16,emitters:10,minSpan:.4,threshold:.15})
const size=PAIRS*LENGTH
const draw=rng(0x56523931)
const order=Array.from({length:size},(_,i)=>i)
for(let i=size-1;i>0;i--){const j=Math.floor(draw()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
// Each of the four sign combinations occurs 32 times. Both traits span all loci.
const signs=order.map(k=>[k&1?1:-1,k&2?1:-1])
// Remove linear overlap with the v3 brain and lifespan projections.
// Recreate their frozen coefficient streams locally without advancing the simulation RNG.
const oldBrain=rng(0x46434d31),oldLife=rng(0x4c494645),basis=[]
function dot(a,b){return a.reduce((s,x,i)=>s+x*b[i],0)}
function orthogonal(a){
 for(const b of basis){const q=dot(a,b);a=a.map((v,i)=>v-q*b[i])}
 const norm=Math.sqrt(dot(a,a))
 if(norm<1e-8)throw Error('Degenerate acoustic projection')
 const w=a.map(x=>x/norm)
 basis.push(w);return w
}
for(let j=0;j<8;j++)orthogonal(Array.from({length:size},()=>oldBrain()*2-1))
orthogonal(Array.from({length:size},()=>oldLife()<.5?-1:1))
const axes=[0,1].map(k=>orthogonal(signs.map(x=>x[k])))
const scale=Math.sqrt(1/12+.12**2/36)
function geneticTraits(genome){
 checkGenome(genome)
 let width=0,location=0
 for(let i=0;i<size;i++){
  const [a,b]=genome[Math.floor(i/LENGTH)],j=i%LENGTH
  const dosage=.5*(a[j]+b[j])+.12*(a[j]*b[j])
  width+=dosage*axes[0][i]
  location+=dosage*axes[1][i]
 }
 return {span:.7+.3*Math.tanh(.75*width/scale),position:.5+.5*Math.tanh(.95*location/scale)}
}
function frequency(x){return limits.min*(limits.max/limits.min)**Math.max(0,Math.min(1,x))}
function range(genome,mode){
 if(!['training','matchedTest','genetic'].includes(mode))throw Error('unknown phenotype context')
 const {span,position}=mode==='genetic'?geneticTraits(genome):{span:1,position:.5}
 const lo=(1-span)*position
 const f=x=>frequency(lo+span*x)
 return {lo,span,min:f(0),max:f(1),centers:Array.from({length:10},(_,i)=>f(i/9)),edges:[f(0),...Array.from({length:9},(_,i)=>f((i+.5)/9)),f(1)]}
}
const maxDelta05=axes.map((v,i)=>Math.max(...v.map(Math.abs))*.05*.62*(i?.475:.225)/scale)
module.exports={limits,geneticTraits,range,maxDelta05}
