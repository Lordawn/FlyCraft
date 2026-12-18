'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const {founder,rng}=require('../src/genetics/genome.cjs')
const {config,regulate,heads,smooth,catalogue,N,E,K,defaults}=require('../src/genetics/pulse.cjs')
const {selection}=require('../cuda/develop.cjs')
const exists=require('node:fs').existsSync('data/connectome.bin.gz')
let cache
async function get(){
 if(!cache)cache=catalogue(await require('../cuda/dev-graph.cjs').graph())
 return cache
}
test('continuous mapping, symmetric alleles, typed modes, threshold validation',()=>{
 assert.deepEqual(selection([]),defaults)
 assert.equal(selection(['--bits=0']),0)
 assert.equal(selection(['--bits=3']),3)
 assert.throws(()=>selection(['--bits=2','--fixed-gates']))
 for(const k of ['weight','threshold','topology']){
  for(const v of [NaN,-1,Infinity,1.001,'1'])assert.throws(()=>config({[k]:v}))
 }
 const genome=founder(rng(42))
 assert.deepEqual(regulate(genome,defaults),regulate(genome.map(pair=>[pair[1],pair[0]]),defaults))
 const a=regulate(genome,defaults),b=regulate(genome,config({inherit:false}))
 assert.deepEqual(b.gates,{weight:.94,threshold:.94,topology:.96})
 assert.deepEqual(heads(100,a,.25),heads(100,b,.25))
 assert.notDeepEqual(a.gates,b.gates)
 for(let h=0;h<256;h++){
  const i=genome[h>>6][(h>>5)&1],j=h%32,v=i[j]
  i[j]+=v>0?-1e-7:1e-7
  const t=regulate(genome,defaults)
  assert.notDeepEqual(t.local,a.local)
  assert.ok(t.local.every((v,j)=>Math.abs(v-a.local[j])<1e-5))
  assert.ok(Math.abs(t.gates.weight-.94)<=.014&&Math.abs(t.gates.threshold-.94)<=.014&&Math.abs(t.gates.topology-.96)<=.007)
  i[j]=v
 }
})
test('soft gate is zero through boundary, rises continuously, then passes the signed amplitude',()=>{
 assert.equal(smooth(.8,.8),0);assert.equal(smooth(.79,.8),0)
 assert.ok(smooth(.80000001,.8)>0&&smooth(.80000001,.8)<1e-10)
 assert.ok(Math.abs(smooth(.8225,.8)-.5)<1e-12)
 assert.equal(smooth(.86,.8),1);assert.equal(smooth(1,1),0)
})
function edits(b){
 const map=new Map()
 for(let j=0;j<b.length;j+=24){
  const [kind,index,s,t]=[0,4,8,12].map(k=>b.readUInt32LE(j+k)),value=b.readDoubleLE(j+16)
  assert.ok(!map.has((kind===1?'n':'e')+index))
  map.set((kind===1?'n':'e')+index,{kind,index,s,t,value})
 }
 return map
}
test('all four topology operations, totals, direction, degrees, no self-loops or duplicates',{skip:!exists},async()=>{
 const {graph:g,develop}=await get()
 const genome=founder(rng(729))
 for(const options of [defaults,{weight:1,threshold:1,topology:0},{weight:0,threshold:0,topology:1}]){
  const {packet,info}=develop(genome,options)
  const src=g.src.slice(),w=g.w.slice()
  const indegree=new Int32Array(N),outdegree=new Int32Array(N)
  let removed=0,inserted=0
  const unique=edits(packet)
  for(const {kind,index,s,t,value} of unique.values()){
   if(kind===1){assert.ok(value>=.97&&value<=1.03&&index<N);continue}
   assert.ok(index>=g.incoming[t]&&index<g.incoming[t+1])
   assert.ok(Math.abs(value)<=.8)
   if(kind===0)assert.ok(s===src[index]&&Math.abs(value/w[index]-1)<=.05000000001)
   if(kind===2){
    if(!value)removed++
    if(!w[index])inserted++
    if(w[index]){outdegree[src[index]]--;indegree[t]--}
    if(value){outdegree[s]++;indegree[t]++}
   }
   src[index]=s;w[index]=value
  }
  const op=info.operations
  assert.equal(removed,op.remove+op.reverse);assert.equal(inserted,op.add+op.reverse)
  assert.equal(unique.size,info.weights+info.thresholds+removed+inserted+2*op.swap)
  assert.equal(info.edges,E+op.add-op.remove)
  if(options===defaults)assert.ok(Object.values(op).every(n=>n>0))
  assert.ok(Math.abs(info.edges-E)<=K)
  assert.ok(indegree.every(x=>Math.abs(x)<=1)&&outdegree.every(x=>Math.abs(x)<=1))
  const last=new Int32Array(N).fill(-1)
  let edges=0,reverse=0
  for(let i=0;i<N;i++)for(let j=g.incoming[i];j<g.incoming[i+1];j++){
   if(g.w[j]&&!w[j]){
    const t=g.src[j]
    for(let k=g.incoming[t];k<g.incoming[t+1];k++)if(!g.w[k]&&w[k]&&src[k]===i)reverse++
   }
   if(!w[j])continue
   assert.notEqual(src[j],i);assert.notEqual(last[src[j]],i)
   last[src[j]]=i;edges++
  }
  assert.equal(reverse,op.reverse);assert.equal(edges,info.edges)
 }
})
test('threshold sweep is nested, no change when disabled, sub-ppm changes survive',{skip:!exists},async()=>{
 const {develop}=await get(),g=founder(rng(17))
 const at=t=>develop(g,{weight:t,threshold:t,topology:t})
 const off=at(1)
 assert.equal(off.packet.length,0);assert.equal(off.info.edges,E)
 const lo=edits(at(.92).packet),hi=edits(at(.96).packet)
 for(const [k,e] of hi){assert.ok(lo.has(k));if(e.kind===2)assert.deepEqual(lo.get(k),e)}
 const a=at(.94)
 assert.deepEqual(a.packet,at(.94).packet)
 g[0][0][0]+=1e-9
 const b=at(.94)
 assert.equal(a.info.support,b.info.support)
 assert.notEqual(a.info.pattern,b.info.pattern)
})
