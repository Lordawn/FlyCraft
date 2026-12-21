'use strict'

const assert=require('node:assert/strict')
const {compile}=require('../../scripts/assignment.cjs')
const catalog=require('../functional-evidence.json')

const checked=new WeakSet()
const perSide=Object.freeze({'R1-6':1008,R7:144,R8:144,ocellar:7,auditory:33,
 olfactoryUnknown:512,pheromone:24,sugar:2,bitter:2,water:2,warm:2,cold:2,
 moist:2,tasteUnknown:4,bodyAfferent:4,centralUnknown:8,club:6,ascendingUnknown:81,ISN:1,kc:720})
// Group -> membership-pattern flow. A cut with a group subset S requires
// 10*|union(S)| >= 11*seats(S). Strict integer Hall slack then also certifies
// every edge: fix one seat to that cell and all remaining subsets are feasible.
function certify(groups,max){
 assert(groups.length===max.length&&max.length>0)
 const layout=compile(groups),p=layout.patterns,source=groups.length+p.length,sink=source+1
 const adj=Array.from({length:sink+1},()=>[])
 function link(i,j,n){
  const a={j,n,back:adj[j].length},b={j:i,n:0,back:adj[i].length}
  adj[i].push(a);adj[j].push(b)
 }
 let need=0
 max.forEach((n,i)=>{assert(Number.isSafeInteger(n)&&n>0);link(source,i,11*n);need+=11*n})
 for(const [j,t] of p.entries()){
  const k=groups.length+j
  link(k,sink,10*t.units.length)
  for(const i of t.gs)link(i,k,need)
 }
 let flow=0
 while(flow<need){
  const q=[source],prev=Array(adj.length).fill(null);prev[source]=true
  for(let i=0;i<q.length&&!prev[sink];i++)for(const e of adj[q[i]]){
   if(e.n>0&&!prev[e.j]){prev[e.j]=[q[i],e];q.push(e.j)}
  }
  if(!prev[sink])throw Error('Joint reserve below 110%: '+q.filter(i=>i<groups.length).map(i=>groups[i].name).join(','))
  let n=need-flow
  for(let v=sink;v!==source;v=prev[v][0])n=Math.min(n,prev[v][1].n)
  for(let v=sink;v!==source;v=prev[v][0]){
   const e=prev[v][1];e.n-=n;adj[v][e.back].n+=n
  }
  flow+=n
 }
 const x=layout.matrix(max)
 // All candidates can be omitted under the strict Hall surplus. A full
 // marginal leaves no probability for that valid combination.
 const free=x[groups.length].map((n,i)=>n/p[i].units.length)
 assert(free.every(v=>v>1e-10),'Optional unit has zero marginal slack')
 return {layout,maxLoad:1-Math.min(...free),demand:need/11}
}
function certifyInputs(ps){
 if(checked.has(ps))return
 const seen=new Set()
 for(const side of ['left','right']){
  for(const [name,n] of Object.entries(perSide)){
   const pool=ps[side][name]
   assert(pool.length*10>=11*n,side+'/'+name+' insufficient')
   // These pools are sampled by separate permutations. Any new overlap
   // requires an explicit joint draw, never an order-dependent fallback.
   for(const u of pool){assert(!seen.has(u),'Expected disjoint sensory/KC classes');seen.add(u)}
  }
 }
 checked.add(ps)
}
function checkInputs(source){
 const counts={}
 for(const list of Object.values(source))for(const k of list)counts[k]=(counts[k]||0)+1
 for(const s of ['left','right'])for(const [k,n] of Object.entries(perSide))
  if(k!=='kc')assert.equal(counts[s+'/'+k],n,s+'/'+k)
}
function anyOutside(g,u,blocked,positive=false){
 for(let j=g.incoming[u];j<g.incoming[u+1];j++)
  if(!blocked.has(g.src[j])&&(positive?g.w[j]>0:g.w[j]!==0))return true
 return false
}
// A future approval has to bind exact v783 IDs, role and action. There is
// deliberately no CLI switch for experimental labels or arbitrary lists.
function authorize(r){
 assert(r&&r.adult===true&&r.causal===true&&r.direction==='descending'&&r.semanticMatch===true&&r.sexCompatible===true)
 assert(r.version===783&&/^https:\/\//.test(r.study)&&r.approval&&r.approval.trim())
 assert(r.kind==='seat'||r.kind==='protect')
 assert(!['dig','chop','wood','stone','ore','harvest','drink'].includes(r.action))
 assert(Array.isArray(r.ids)&&r.ids.length>0&&r.ids.every(v=>/^\d{18}$/.test(v)))
 assert.equal(new Set(r.ids).size,r.ids.length)
}
function allocate({actions,remaining,sizes,limits,g,cells,draw}){
 const all=new Set(remaining),protectedIDs=new Set(),plans=[],pools=[]
 const evidence=catalog.approved
 const byId=evidence.length?new Map(cells.map(x=>[x.id,x.i])):null
 const seats=new Map()
 for(const r of evidence){
  authorize(r)
  const i=actions.findIndex(row=>row[2]===r.action)
  assert(i>=0,'Unrecognized role')
  const members=r.ids.map(id=>byId.get(id))
  assert(members.every(u=>all.has(u)),'Ineligible or unmapped functional cell')
  if(r.kind==='protect'){for(const u of members)protectedIDs.add(u);continue}
  assert(!seats.has(i)&&Number.isSafeInteger(r.count)&&r.count>0&&r.count<=Number(actions[i][8]))
  // A non-DN source suffices only when 'all' includes all DN. Always
  // validate again after allocation against the actual readout union.
  const pool=members.filter(u=>anyOutside(g,u,all))
  assert(pool.length>=r.count,'Dedicated seats lack external incoming edges')
  seats.set(i,{pool,count:r.count})
 }
 const shared=remaining.filter(u=>!protectedIDs.has(u))
 function add(i,pool,n,m,special){
  if(!m)return
  assert(n>=0&&n<=m)
  plans.push({i,n,m,special})
  pools.push({name:actions[i][2]+(special?'/dedicated':''),pool})
 }
 for(let i=0;i<actions.length;i++){
  const slot=seats.get(i),count=slot?.count||0
  if(slot)add(i,slot.pool,count,count,true)
  add(i,shared,sizes[i]-count,limits[i]-count,false)
 }
 const cert=certify(pools,plans.map(p=>p.m))
 const used=plans.map((_,i)=>i).filter(i=>plans[i].n)
 const active=used.length===plans.length?cert.layout:compile(used.map(i=>pools[i]))
 const {list,mode}=active.draw(used.map(i=>plans[i].n),draw('joint'))
 assert.equal(mode,'coverage-and-marginals')
 const result=actions.map(()=>[]),special=[]
 list.forEach((arr,j)=>{const p=plans[used[j]];result[p.i].push(...arr);if(p.special)special.push(...arr)})
 const selected=new Set(result.flat())
 assert.equal(selected.size,sizes.reduce((x,y)=>x+y,0))
 special.forEach(u=>assert(anyOutside(g,u,selected),'Lost dedicated external input'))
 return result
}
function audit(g,record){
 const roles=new Map()
 for(const [name,ids] of Object.entries(record.readout))for(const u of ids)roles.set(u,name)
 const voice=x=>x==='bandLevel'||x==='bandSelect'
 const r={noNativeIn:0,noExternal:0,noPositiveExternal:0,masked:0,coupled:0,retainedVoice:0,opposed:0}
 for(const [u,name] of roles){
  if(g.incoming[u]===g.incoming[u+1])r.noNativeIn++
  if(!anyOutside(g,u,roles))r.noExternal++
  if(!anyOutside(g,u,roles,true))r.noPositiveExternal++
  for(let i=g.incoming[u];i<g.incoming[u+1];i++){
   const pre=roles.get(g.src[i]);if(!pre)continue
   if(voice(pre)&&voice(name)){r.retainedVoice++;continue}
   r.masked++
   if(pre==='secrete'&&name==='matingOpen'||name==='secrete'&&pre==='matingOpen')r.coupled++
   else if((pre===name)!==(g.w[i]>0))r.opposed++
  }
 }
 return r
}
module.exports={certify,certifyInputs,checkInputs,authorize,allocate,audit,anyOutside}
