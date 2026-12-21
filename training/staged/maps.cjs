'use strict'

const path=require('path'),fs=require('fs'),assert=require('assert/strict')
const {graph,cells}=require('./graph.cjs')
const roles=require('../functional-allocation.cjs')
const {rng,shuffle}=require('../../scripts/assignment.cjs')
const {connect}=require('../../scripts/memory-links.cjs')

const enhanced=['sweet','eat','matingOpen','matingClose','lay']
const couplingRule={groups:['secrete','matingOpen'],min:2,max:3,gain:.06}
function makeCoupling(readout,key){
 const links=[]
 for(const [pre,post] of [['secrete','matingOpen'],['matingOpen','secrete']]){
  const draw=rng(key+'couple/'+pre)
  const src=shuffle(readout[pre].slice(),draw),dst=shuffle(readout[post].slice(),draw)
  let cursor=0
  for(const target of dst){
   const n=couplingRule.min+draw(couplingRule.max-couplingRule.min+1)
   const weights=Array.from({length:n},()=>.9+.2*draw())
   const sum=weights.reduce((x,y)=>x+y,0)
   for(const w of weights)links.push([src[cursor++%src.length],target,couplingRule.gain*w/sum])
  }
 }
 return links
}
function memoryRule(k){
 const index=enhanced.indexOf(k)
 return {probability:index<0?.25:.30,gain:index<0?.05:.075,code:index<0?1:index+2}
}
const {audioPorts,healthPorts}=require('../../web/brain.js')
const {bytes,hash}=require('../format.cjs')
const root=path.resolve(__dirname,'../..')
const wiring=require('../config/wiring.json')
const portList=wiring.inputs.filter(p=>![17,19,21,23].includes(p))
const actions=wiring.actions.map(r=>[null,r.slot,r.key,null,null,null,null,null,r.min,r.max])
const official=new Map(fs.readFileSync(path.join(root,'data/annotations/Supplemental_file1_neuron_annotations.tsv'),'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split('\t')).map(r=>[r[1],r]))
const type=u=>official.get(cells[u].id)
const proxy={policy:'Only annotation fields constrain identity. Unknown game functions are unweighted, untested and unclassified.',input:'Side and sensory taxonomy where defined; otherwise neutral assignment within the corresponding anatomical direction. No inferred HP, protein, foot or frequency tuning.',output:'Per-action eligible sets from official descending annotation after this individual’s inputs. No action-specific score.',kc:'Annotated Kenyon_Cell with a nonzero edge to an annotated MBON.'}
function pools(g){
 const kc=new Set(),result={}
 for(const {i:v} of cells)if(type(v)?.[11]==='MBON')for(let j=g.incoming[v];j<g.incoming[v+1];j++)if(g.w[j]&&type(g.src[j])?.[11]==='Kenyon_Cell')kc.add(g.src[j])
 assert.equal(kc.size,5099)
 for(const side of ['left','right']){
  const row=result[side]={}
  row.kc=[...kc].filter(u=>type(u)[22]===side)
  const all=cells.filter(c=>type(c.i)?.[22]===side&&g.row[c.i+1]>g.row[c.i])
  const find=(superclass,cl='',sub='',name='')=>all.filter(c=>{
   const a=type(c.i)
   return a[10]===superclass&&(!cl||a[11]===cl)&&(!sub||a[12]===sub)&&(!name||a[14]===name)
  }).map(c=>c.i)
  for(const k of ['R1-6','R7','R8'])row[k]=find('sensory','visual','',k)
  for(const k of ['sugar','water','bitter'])row[k]=find('sensory','gustatory',k)
  row.olfactoryUnknown=find('sensory','olfactory').filter(u=>!type(u)[12])
  row.pheromone=find('sensory','olfactory','pheromone')
  row.auditory=find('sensory','mechanosensory','auditory')
  row.wind=find('sensory','mechanosensory','wind_gravity')
  row.warm=find('sensory','thermosensory','heating')
  row.cold=find('sensory','thermosensory','cold')
  row.moist=find('sensory','hygrosensory','moist')
  row.ocellar=find('sensory','visual','ocellar')
  row.mechUnknown=find('sensory','mechanosensory').filter(u=>!type(u)[12])
  row.otherSensory=find('sensory','unknown_sensory')
  row.tasteUnknown=find('sensory','gustatory','taste peg')
  row.ascendingUnknown=find('ascending','AN')
  row.bodyAfferent=find('sensory_ascending','AN')
  row.centralUnknown=find('central').filter(u=>!type(u)[11]&&!type(u)[12])
 }
 return result
}
function assign(g,ps,id,seed,fresh=true){
 assert.match(seed,/^[a-f0-9]{64}$/)
 const key='FlyCraft/R14/'+seed+'/'+id+'/',draw=k=>rng(key+k)
 roles.certifyInputs(ps)
 const input={},inputSet=new Set(),source={}
 function wire(p,u,k){assert.ok(Number.isInteger(u)&&g.row[u+1]>g.row[u]&&!inputSet.has(u),'bad input '+p+' '+u+' '+k)
  inputSet.add(u);(input[p]??=[]).push(u);(source[p]??=[]).push(k)}
 for(let side=0;side<2;side++){
  const which=side?'right':'left',row=ps[which],requests={}
  const ask=(k,p,n=1)=>{for(let j=0;j<n;j++)(requests[k]??=[]).push(p)}
  const widths=shuffle(Array.from({length:144},(_,i)=>8+i%3),draw('eyes/'+side))
  for(let j=0;j<144;j++){
   const i=j+side*144,channels=[96+3*i,97+3*i,98+3*i,1024+i]
   for(const [c,p] of channels.entries()){ask('R1-6',p);ask(c===0?'R7':c===2?'R8':'R1-6',p)}
   for(const p of shuffle(channels,draw('facet/'+i)).slice(0,widths[j]-8))ask('R1-6',p)
  }
  ask('ocellar',65+side,4);ask('ocellar',67);ask('ocellar',68,2)
  for(let k=0;k<16;k++)ask('auditory',audioPorts[2*k+side])
  ask('auditory',side?95:79)
  for(let j=0;j<8;j++)ask('olfactoryUnknown',966+2*j+side,12)
  for(const p of [69+side,92+side])ask('olfactoryUnknown',p,2)
  for(const p of [89+2*side,side?94:90])ask('pheromone',p,12)
  for(const [k,p,n] of [['sugar',32,2],['bitter',33,2],['water',34,2],['warm',14,2],['cold',15,2],['moist',85,2],['tasteUnknown',982,4]])ask(k,p,n)
  for(const p of healthPorts){ask('bodyAfferent',p);ask('centralUnknown',p,2)}
  for(let k=0;k<3;k++){ask('mechUnknown',71+2*k+side,4);ask('mechUnknown',960+2*k+side,4)}
  ask('otherSensory',77+side,4);ask('otherSensory',10,2)
  for(const p of [11,39,80,81,82,83,84])ask(p===11||p===39?'ascendingUnknown':'wind',p,p===39?4:2)
  for(const p of [37,88,86])ask('ascendingUnknown',p,4)

  for(const p of [983,984,985])ask('ascendingUnknown',p,4)
  for(const [k,ports] of Object.entries(requests)){
   const options=row[k].filter(u=>!inputSet.has(u))
   assert.ok(options.length>=Math.ceil(ports.length*1.1),which+' '+k+' '+options.length+'/'+ports.length)
   const eligible=shuffle(options,draw(which+'/'+k))
   ports.forEach((p,j)=>wire(p,eligible[j],which+'/'+k))
  }
 }
 assert.equal(inputSet.size,3084)
 assert.deepEqual(Object.keys(input).map(Number),portList)
 for(const side of ['left','right']){
  const pool=ps[side].ascendingUnknown.filter(u=>!inputSet.has(u))
  assert(pool.length>=Math.ceil(18*1.1))
  const candidates=shuffle(pool,draw('state-v1/'+side))
  for(const [p,n] of [[17,4],[19,6],[21,4],[23,4]]){
   for(const u of candidates.splice(0,n)){
    wire(p,u,side+'/ascendingUnknown')
   }
  }
 }
 assert.equal(Object.keys(input).length,1257);assert.equal(inputSet.size,3120)
 const remaining=cells.filter(c=>!inputSet.has(c.i)&&type(c.i)?.[10]==='descending').map(c=>c.i)
 // The TSV labels anatomical direction, not individual game commands. Keep unknowns neutral.
 roles.checkInputs(source)
 assert.ok(remaining.length>=Math.ceil(1.1*actions.reduce((s,r)=>s+Number(r[9]),0)))
 const limits=actions.map(r=>+r[9])
 const sizes=actions.map(r=>+r[8]+draw('width/'+r[2])(+r[9]-r[8]+1))
 const list=roles.allocate({actions,remaining,sizes,limits,g,cells,draw})
 const used=new Set(inputSet),readout={},memory={}
 const kcSides=['left','right'].map(k=>shuffle(ps[k].kc.slice(),draw('kc/'+k)))
 assert.ok(kcSides.every(side=>side.length>=Math.ceil(720*1.1)))
 const ordered=shuffle([...actions.map(r=>r[2]),'sweet'],draw('kc/order'))
 for(const [i,row] of actions.entries()){
  const k=row[2],ids=shuffle(list[i],draw('members/'+k))
  for(const u of ids){assert.equal(type(u)[10],'descending');assert.ok(!used.has(u));used.add(u)}
  readout[k]=ids
 }
 assert.equal(input[32].length,4)
 for(const [j,k] of ordered.entries()){
  const ids=k==='sweet'?input[32]:readout[k],rule=memoryRule(k)
  const targets=kcSides.flatMap(a=>a.slice(j*16,j*16+16))
  for(const u of targets){assert.ok(!used.has(u));used.add(u)}
  const {fan}=connect(ids.length,32,key+'side/'+k,rule.probability)
  memory[k]={targets,fan,...rule}
 }
 assert.equal(used.size,3120+1440+sizes.reduce((a,b)=>a+b))
 return {id,key,input,source,readout,memory,reserved:{input:[87],output:[6,14,15,16,17,36,41]},coupling:makeCoupling(readout,key),outputCandidates:remaining.length,policy:'annotation-only'}
}
module.exports={makeCoupling,couplingRule,memoryRule,enhanced,assign,pools,actions,graph,proxy}
