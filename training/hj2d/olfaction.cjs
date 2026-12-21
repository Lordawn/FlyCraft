'use strict'

const assert=require('node:assert/strict')
const {rng,shuffle}=require('../../scripts/assignment.cjs')
const dims=Array.from({length:64},(_,i)=>i),sides=[0,1]
const groups=[{start:1312,width:8,name:'antenna'}]

function histogram(side,kind){
 const counts=new Map()
 for(const id of side){const t=kind(id);counts.set(t,(counts.get(t)||0)+1)}
 return counts
}
function common(left,right,kind){
 const other=histogram(right,kind)
 let n=0
 for(const [t,k] of histogram(left,kind))n+=Math.min(k,other.get(t)||0)
 return n
}
function rearrange(input,identity,kind){
 const report={}
 for(const {start,width,name} of groups){
  const draw=label=>rng(identity+'/olf-v2/'+start+'/'+label)
  const paired=draw('branch')(4)!==0
  const status=report[name]={paired,swaps:0}
  if(!paired)continue
  const original=sides.map(s=>dims.flatMap(d=>input[start+2*d+s]))
  const [left,right]=original.map((row,s)=>shuffle(row.slice(),draw('cells'+s)))
  const pairedCells=[],unused=[]
  for(const u of left){
   const i=right.findIndex(v=>kind(v)===kind(u))
   if(i<0)unused.push(u)
   else pairedCells.push([u,right.splice(i,1)[0]])
  }
  const n=pairedCells.length
  assert.equal(n,common(...original,kind))
  shuffle(pairedCells,draw('same'))
  const rest=shuffle(unused.map((u,j)=>[u,right[j]]),draw('different'))
  const bins=dims.map(d=>{
   const size=Math.floor(n*(d+1)/64)-Math.floor(n*d/64)
   return pairedCells.splice(0,size).concat(rest.splice(0,width-size))
  })
  assert.equal(pairedCells.length+rest.length,0)

  // Assign chemistry labels only after all structural decisions.
  const order=shuffle(dims.slice(),draw('labels'))
  const counts=[]
  for(const d of dims){
   const row=bins[order[d]]
   assert.equal(row.length,width)
   const parts=sides.map(s=>shuffle(row.map(pair=>pair[s]),draw('inside/'+s+'/'+d)))
   for(const s of sides)input[start+2*d+s]=parts[s]
   counts.push(common(...parts,kind))
  }
  assert.equal(counts.reduce((x,y)=>x+y,0),n)
  assert(Math.max(...counts)-Math.min(...counts)<=1)
  for(const s of sides){
   const after=dims.flatMap(d=>input[start+2*d+s])
   assert.equal(new Set(after).size,64*width)
   assert.deepEqual(after.sort((a,b)=>a-b),original[s].sort((a,b)=>a-b))
  }
 }
 return report
}
module.exports={rearrange}
