'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
const {inputs,actions}=require('../training/config/wiring.json')
test('sensor addresses are unique, ordered and in bounds',()=>{
 assert.equal(inputs.length,1257)
 assert(inputs.every((x,i)=>Number.isInteger(x)&&x>=0&&x<1312&&(!i||x>inputs[i-1])))
})
test('action channels and width budgets match the decoder',()=>{
 assert.equal(actions.length,44)
 assert.equal(new Set(actions.map(x=>x.key)).size,44)
 assert.deepEqual(actions.slice(0,42).map(x=>x.slot),require('../training/readout.cjs').names)
 assert.deepEqual(actions.slice(42).map(x=>x.key).sort(),['bandLevel','bandSelect'])
 assert.equal(actions.reduce((n,x)=>n+x.max,0),472)
 for(const a of actions){
  assert.deepEqual(Object.keys(a),['slot','key','min','max'])
  assert([[8,10],[12,14],[10,10]].some(([lo,hi])=>a.min===lo&&a.max===hi))
 }
})
test('wiring maps and FP64 buffers agree with the connectome when installed', {
 skip:!['data/connectome.bin.gz','data/annotations/neurons.csv.gz','data/annotations/Supplemental_file1_neuron_annotations.tsv'].every(f=>fs.existsSync(path.join(__dirname,'..',f)))
},async()=>{
 for(const engine of ['general','staged']){
  const {prepare}=require('../training/'+engine+'/prepare.cjs')
  const data=await prepare({count:2,offset:0,slotSeeds:['2'.repeat(64),'3'.repeat(64)],seed:'1'.repeat(64)})
  assert.equal(data.manifest.neurons,134178)
  assert.equal(data.e,2698236)
  assert(data.g.w instanceof Float64Array)
  assert.notEqual(data.manifest.maps[0].sha256,data.manifest.maps[1].sha256)
  for(const m of data.manifest.maps){
   assert.equal(m.inputs,3120)
   assert.equal(m.kc,1440)
   assert(m.outputs<=472)
  }
 }
})


test('counter noise is bounded, reproducible, and independent of evaluation order',()=>{
 const mix=x=>{x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0}
 const noise=(j,t,seed)=>.01*((mix(mix(j^0x708c4b31)^mix(t+0x6a09e667)^mix(seed^0xc2b2ae35))+.5)/2**31-1)
 let sum=0,v=0
 for(let t=1;t<=30000;t++){
  const x=noise(132,t,42);assert.ok(Math.abs(x)<.01)
  assert.equal(x,noise(132,t,42));assert.notEqual(x,noise(132+134178,t,42))
  v=.935*v+x;assert.ok(Math.abs(v)<.01/(1-.935));sum+=x
 }
 assert.ok(Math.abs(sum/30000)<.0002)
})
