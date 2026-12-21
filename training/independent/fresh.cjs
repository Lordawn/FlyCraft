'use strict'
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const {json,hash}=require('../format.cjs'),bank=require('../weight-bank.cjs')
const root=()=>require('./cycle.cjs').home+'/initial'
function origin(k){return root()+'/'+k+'/'}
function empty(names){
 const row=Object.fromEntries(names.map(name=>[name,{completed:0}]))
 return Array(32).fill(row)
}
async function make(k,d){
 const t=require('../'+(k==='staged'?'staged':'general')+'/runner.cjs')
 const seed=()=>crypto.randomBytes(32).toString('hex')
 const cfg={...t.cfgFor('A',seed()),slotSeeds:Array.from({length:32},seed)}
 const data=await t.prepare(cfg),maps=data.manifest.maps.map(x=>x.sha256)
 assert.equal(data.manifest.version,'FlyCraft-R5-Odor64-v1');assert.equal(data.manifest.neurons,134178);assert.equal(data.e,2698236)
 assert.equal(new Set(maps).size,32);assert(data.manifest.maps.every(v=>v.inputs===3976&&v.wiringV3.noPositiveExternal===0))
 const w=data.g.initial
 assert(w.every(x=>x instanceof Float64Array&&x.length===data.e))
 const structure={policy:require('../structure.cjs').policy,round:0,flies:maps.map(()=>({edges:[],stats:{}}))}
 t.saveMaps(data,d)
 const saved=bank.saveBank(d,0,w),initial=t.shaSet(w)
 assert.deepEqual(initial,saved.slots.map(x=>x.sha256))
 json(d+'state.json',{...saved,initial,maps,round:0,structure,mapSeed:cfg.seed,slotSeeds:cfg.slotSeeds})
}
async function prepareStart(routes,allowNew){
 const dir=root()
 if(!fs.existsSync(dir+'/ready.json')){
  assert(allowNew&&!fs.existsSync(dir),'No verified start or incomplete initialization')
  fs.mkdirSync(dir,{recursive:true})
  const hashes={}
  for(const k of routes){
   const d=origin(k);await make(k,d)
   hashes[k]=hash(fs.readFileSync(d+'state.json'))
  }
  json(dir+'/ready.json',hashes)
 }
 const expected=JSON.parse(fs.readFileSync(dir+'/ready.json')),unique=new Set(),seeds=new Set()
 for(const k of routes){
  const d=origin(k),buf=fs.readFileSync(d+'state.json')
  assert.equal(hash(buf),expected[k]);const m=JSON.parse(buf)
  assert.equal(m.round,0);assert.equal(m.maps.length,32);assert(m.structure.flies.every(x=>x.edges.length===0))
  assert.deepEqual(m.initial,m.slots.map(s=>s.sha256))
  m.maps.forEach(x=>unique.add(x));m.slotSeeds.forEach(x=>seeds.add(x))
  bank.loadBank(d,m,32,2698236)
 }
 assert.equal(unique.size,96);assert.equal(seeds.size,96)
}
module.exports={origin,prepareStart,empty}
