'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const {certify,allocate,authorize,audit,anyOutside}=require('../training/functional-allocation.cjs')
const {rng}=require('../scripts/assignment.cjs')
const catalog=require('../training/functional-evidence.json')
const pool=(n,start=0)=>Array.from({length:n},(_,i)=>i+start)
const group=(name,n,start)=>({name,pool:pool(n,start)})
test('overlap retains shared choices and forbids a joint shortage even when single groups fit',()=>{
 a.throws(()=>certify([group('a',12),group('b',12,9)],[10,10]),/110%/)
 const ok=certify([group('a',15),group('b',15,12)],[7,7])
 for(let i=0;i<50;i++){
  const draw=ok.layout.draw([7,7],rng('joint'+i))
  a.equal(draw.mode,'coverage-and-marginals')
  a.equal(new Set(draw.list.flat()).size,14)
 }
})
test('a nontrivial subset may fail while the grand union passes',()=>{
 a.throws(()=>certify([group('A',16),group('B',16),group('C',50,16)],[8,8,4]),/110%/)
})
test('DNg02 tests joint reserve and unequal admissibility independently',()=>{
 a.throws(()=>certify([group('wing',22),group('lift',22),group('rest',1276)],[10,10,452]),/equal marginals/)
 a.throws(()=>certify([group('x',10),group('y',10,6)],[5,5]),/slack/)
 const ok=certify([group('wing',22),group('rest',1276)],[10,462])
 a(Math.abs(ok.maxLoad-10/22-462/1276)<1e-10)
 a.throws(()=>certify([group('left',10)],[10]),/110%/)
})
test('full support includes every legal pair; shared cells are not exclusive candidates',()=>{
 const {layout}=certify([group('A',3),group('B',3,1)],[1,1])
 const seen=new Set()
 for(let i=0;i<1200;i++)seen.add(layout.draw([1,1],rng('test'+i)).list.flat().join(':'))
 a.deepEqual([...seen].sort(),['0:1','0:2','0:3','1:2','1:3','2:1','2:3'])
})
test('catalog defaults neutral; incomplete evidence is refused',()=>{
 a.deepEqual(catalog.approved,[])
 a.throws(()=>authorize({action:'wing',ids:['720575940600000000']}))
})
test('external input excludes self and all readouts; sign is audit only',()=>{
 const g={incoming:[0,1,3,4],src:[0,0,2,0],w:[1,1,-1,1]}
 const chosen=new Set([0,1])
 a(!anyOutside(g,0,chosen));a(anyOutside(g,1,chosen));a(!anyOutside(g,1,chosen,true))
 const r=audit(g,{readout:{eat:[0],hit:[1]}})
 a.equal(r.noExternal,1);a.equal(r.noPositiveExternal,2);a.equal(r.masked,2)
})
test('synthetic future authorization carves out within group, never adds seats',()=>{
 const cells=pool(11).map(i=>({id:String(720575940000000000n+BigInt(i)),i}))
 const g={incoming:pool(12),src:pool(11).map(()=>10),w:pool(11).map(()=>1)}
 const rule={kind:'seat',action:'sample',adult:true,causal:true,direction:'descending',semanticMatch:true,sexCompatible:true,version:783,study:'https://example.invalid/test',approval:'synthetic-test',ids:cells.slice(0,3).map(c=>c.id),count:1}
 const args={cells,remaining:pool(10),g,actions:[{2:'sample',8:2},{2:'aux',8:1}],limits:[3,2],sizes:[2,2],draw:rng}
 catalog.approved.push(rule)
 try{
  const r=allocate(args)
  a.equal(r[0].length,2);a(r[0][0]<3);a.equal(new Set(r.flat()).size,4)
  g.src.fill(0);a.throws(()=>allocate(args),/external/)
 }finally{catalog.approved.pop()}
})
