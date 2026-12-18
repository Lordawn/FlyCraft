'use strict'
// Merge identical membership patterns; round the group-by-pattern matrix on cycles.
const assert=require('node:assert/strict'),crypto=require('node:crypto')
function rng(seed){
 let data,at=0,n=0
 const word=()=>{
  if(!data||at===data.length){data=crypto.createHash('sha256').update(seed+':'+n++).digest();at=0}
  const x=data.readUInt32LE(at);at+=4;return x
 }
 return k=>{
  if(!k)return word()/4294967296
  const bound=4294967296-(4294967296%k)
  let x;do{x=word()}while(x>=bound)
  return x%k
 }
}
function shuffle(a,r){
 for(let i=a.length-1;i>0;i--){const j=r(i+1);[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function compile(groups){
 const membership=new Map()
 for(const [i,g] of groups.entries()){
  assert.ok(g.pool.length&&new Set(g.pool).size===g.pool.length)
  for(const u of g.pool){if(!membership.has(u))membership.set(u,[]);membership.get(u).push(i)}
 }
 const pats=new Map()
 for(const [u,gs] of membership){
  const key=gs.join(',')
  if(!pats.has(key))pats.set(key,{gs,units:[]})
  pats.get(key).units.push(u)
 }
 const p=[...pats.values()]
 function matrix(n){
  const a=Array.from({length:groups.length+1},()=>Array(p.length).fill(0))
  for(const [j,t] of p.entries()){
   let cost=0
   for(const i of t.gs){
    const demand=n[i]/groups[i].pool.length
    cost+=demand;a[i][j]=demand*t.units.length
   }
   if(cost>1+1e-10)throw Error('Incompatible equal marginals: '+t.gs+' '+cost)
   a[groups.length][j]=Math.max(0,1-cost)*t.units.length
  }
  return a
 }
 function roundMatrix(n,r,x){
  const m=x.length,result=groups.map(()=>[])
  for(;;){
   const adj=Array.from({length:m+p.length},()=>[])
   for(let i=0;i<m;i++)for(let j=0;j<p.length;j++){
    const v=x[i][j]
    if(Math.abs(v-Math.round(v))<1e-8){x[i][j]=Math.round(v);continue}
    adj[i].push(m+j);adj[m+j].push(i)
   }
   let cur=adj.findIndex(v=>v.length)
   if(cur<0)break
   const trail=[],pos=new Map()
   while(!pos.has(cur)){
    pos.set(cur,trail.length);trail.push(cur)
    const prev=trail.at(-2)
    cur=adj[cur].find(w=>w!==prev)
    assert.notEqual(cur,undefined)
   }
   const cycle=trail.slice(pos.get(cur));assert.equal(cycle.length%2,0)
   let up=1,down=1
   const edges=cycle.map((u,k)=>{
    const v=cycle[(k+1)%cycle.length],i=Math.min(u,v),j=Math.max(u,v)-m
    const f=x[i][j]-Math.floor(x[i][j]),sgn=k%2?-1:1
    up=Math.min(up,sgn===1?1-f:f);down=Math.min(down,sgn===1?f:1-f)
    return [i,j,sgn]
   })
   const step=r()<down/(down+up)?up:-down
   for(const [i,j,sgn] of edges)x[i][j]+=sgn*step
  }
  for(const [j,t] of p.entries()){
   const cells=shuffle(t.units.slice(),r)
   let offset=0
   for(const i of t.gs){
    const end=offset+x[i][j];result[i].push(...cells.slice(offset,end));offset=end
   }
   assert.equal(offset+x[m-1][j],cells.length)
  }
  for(const [i,row] of result.entries()){assert.equal(row.length,n[i]);shuffle(row,r)}
  return result
 }
 // A randomized maximum matching can propose every feasible full assignment.
 // If the first choices are distinct, no augmenting path changes them.
 const category=new Map()
 p.forEach((t,j)=>t.units.forEach(u=>category.set(u,j)))
 function propose(n,r,ban=null){
  const pref=groups.map(g=>shuffle(g.pool.filter(u=>u!==ban),r))
  const seats=shuffle(n.flatMap((v,i)=>Array(v).fill(i)),r),owner=new Map()
  const cursor=groups.map(()=>0)
  function take(i,seen){
   while(cursor[i]<pref[i].length){
    const u=pref[i][cursor[i]++]
    if(!owner.has(u)){owner.set(u,i);return true}
   }
   for(const u of pref[i]){
    if(seen.has(u))continue
    seen.add(u)
    if(!owner.has(u)||take(owner.get(u),seen)){owner.set(u,i);return true}
   }
   return false
  }
  for(const i of seats)if(!take(i,new Set()))return null
  const list=groups.map(()=>[])
  for(const [u,i] of owner)list[i].push(u)
  return list.map(a=>shuffle(a,r))
 }
 function draw(n,r){
  assert.ok(n.length===groups.length&&n.every((v,i)=>Number.isSafeInteger(v)&&v>0&&v<=groups[i].pool.length))
  const proposal=propose(n,r)
  if(!proposal)throw Error('No feasible matching')
  let x
  try{x=matrix(n)}catch(e){
   if(!e.message.startsWith('Incompatible equal marginals'))throw e
   return {list:proposal,mode:'coverage-only',reason:e.message}
  }
  // Equality of marginals can force a cell that a valid matching could omit.
  for(let j=0;j<p.length;j++)if(x[groups.length][j]<1e-10&&propose(n,r,p[j].units[0])){
   return {list:proposal,mode:'coverage-only',reason:'Optional unit has zero marginal slack'}
  }
  const v=x.map(row=>row.map(()=>0))
  for(let j=0;j<p.length;j++)v[groups.length][j]=p[j].units.length
  proposal.forEach((list,i)=>list.forEach(u=>{
   const j=category.get(u);v[i][j]++;v[groups.length][j]--
  }))
  let alpha=1
  for(let i=0;i<x.length;i++)for(let j=0;j<p.length;j++)if(v[i][j])alpha=Math.min(alpha,x[i][j]/v[i][j])
  alpha*=.9
  assert.ok(alpha>1e-9)
  // Within each category, draw cells afresh on BOTH branches; this makes
  // each cell exchangeable even conditional on the proposed count matrix.
  const y=r()<alpha?v:x.map((row,i)=>row.map((value,j)=>Math.max(0,(value-alpha*v[i][j])/(1-alpha))))
  const list=roundMatrix(n,r,y)
  return {list,mode:'coverage-and-marginals',alpha}
 }
 return {draw,matrix,patterns:p}
}
module.exports={compile,rng,shuffle}
