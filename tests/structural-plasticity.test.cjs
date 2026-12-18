'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {rng}=require('../scripts/assignment.cjs')
const {evolve,policy,pack,cap}=require('../training/structure.cjs')
const input=(old=[])=>({old,counts:[3,1,0,0],times:[65537,65539,0,0],hits:()=>0,allowed:(u,v)=>u!==v&&!(u===0&&v===3),sign:u=>u===1?-1:1,draw:rng('demo')})
test('silent network never creates activity from nothing',()=>{
 const x=input();x.counts.fill(0)
 assert.deepEqual(evolve(x).edges,[])
})
test('causal and exploratory creation under uniform constraints',()=>{
 const a=evolve(input()),b=evolve(input())
 assert.deepEqual(a,b)
 assert.ok(a.edges.some(([u,v])=>u===0&&v===1))
 assert.ok(a.edges.some(([u,v])=>v===2))
 assert.ok(a.edges.every(([u,v,w])=>u!==v&&u<2&&!(u===0&&v===3)&&(u===1?w<0:w>0)))
 assert.equal(new Set(a.edges.map(([u,v])=>u*4+v)).size,a.edges.length)
 const bytes=pack({policy,flies:[a]},1)
 assert.equal(bytes.length,cap*24)
 a.edges.forEach(([u,v,w],i)=>{assert.equal(bytes.readUInt32LE(i*24),u);assert.equal(bytes.readUInt32LE(i*24+4),v);assert.equal(bytes.readDoubleLE(i*24+8),w)})
})
test('no causal proposal across lives; unsupported links expire',()=>{
 const x=input([[0,2,.1,4,4,0]])
 x.times[1]=131073;x.allowed=()=>false
 const z=evolve(x);assert.equal(z.stats.pruned,1);assert.equal(z.edges.length,0)
 x.allowed=()=>true;assert.equal(evolve(x).stats.causal,0)
})
test('bounded gains, homeostasis and per-node resource competition',()=>{
 const x=input(Array.from({length:12},(_,u)=>[u,15,.25,1,0,.5]))
 x.counts=Array(16).fill(100);x.times=Array(16).fill(65538);x.hits=()=>80
 const z=evolve(x)
 for(let i=0;i<16;i++){
  const list=z.edges.filter(e=>e[1]===i)
  assert.ok(list.length<=policy.degree&&z.edges.filter(e=>e[0]===i).length<=policy.degree)
  assert.ok(list.reduce((n,e)=>n+Math.abs(e[2]),0)<=policy.maxInput)
 }
 assert.ok(z.edges.find(e=>e[1]===15)[2]>.25)
})
test('round state restarts deterministically from serialized sidecar',()=>{
 const a=evolve(input())
 assert.deepEqual(evolve(input(a.edges)),evolve(input(JSON.parse(JSON.stringify(a)).edges)))
})
test('post-round output survives serialization, can recruit a silent target, and rejects duplicates',()=>{
 const n=8,g={port:new Uint16Array(n),row:new Uint32Array(n+1),incoming:new Uint32Array(n+1),w:[],edgeIndex:[],src:[]}
 const parts=[];parts[9]=new Uint8Array(n);parts[10]=new Uint32Array(20).fill(7);parts[12]=new Uint32Array(n+1);parts[13]=[]
 const data={g,parts,manifest:{seed:'synthetic',offset:0,maps:[{}]}}
 const a=Buffer.alloc(4*n),b=Buffer.alloc(4*n)
 for(let i=0;i<6;i++){a.writeUInt32LE(1,i*4);b.writeUInt32LE(65537+i,i*4)}
 const {advance}=require('../training/structure.cjs')
 const first=advance(data,null,a,b,pack(null,1),1)
 assert.ok(first.flies[0].edges.some(([u,v])=>v===6))
 const second=advance(data,first,a,b,pack(first,1),2)
 assert.deepEqual(second,advance(data,JSON.parse(JSON.stringify(first)),a,b,pack(first,1),2))
 assert.throws(()=>advance(data,first,a,b,pack(first,1),3))
})
