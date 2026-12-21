'use strict'
const fs=require('fs'),assert=require('assert/strict'),{hash,json}=require('../format.cjs')
const {home,out,roundSeconds,roundTicks}=require('./cycle.cjs'),{groups,order,recentFor}=require('./shuffle.cjs')
const {routes,sum}=require('./course.cjs'),{engine,read}=require('./worker.cjs')
const fresh=require('./fresh.cjs')
function report(end,partial=false){
 const d=out,b=read(d+'/batch'),base=end-100,through=b.completed
 assert.equal(b.seconds,roundSeconds);assert.equal(b.deathPenalty,false);assert.equal(b.base,base);assert.equal(b.rounds,end);assert.equal(b.window,5);assert.equal(b.negativeB,false);assert.deepEqual(b.trial,[])
 if(!partial){assert.equal(through,end);assert.equal(b.state,'finished')}
 assert(through>base)
 const result={time:new Date().toISOString(),base,through,negativeB:false,resumes:b.resumes,trial:b.trial,routes:{}}
 const seen=new Set(),times=[]
 for(const k of routes){
  const a=home+'/history/'+k+'/',archive=home+'/checkpoints/'+k+'/',origin=fresh.origin(k)
  const initial=read(origin+'state'),maps=initial.maps,driver=require('../'+engine(k)+'/runner.cjs')
  maps.forEach(id=>seen.add(id))
  const row=n=>read(a+'round-'+n)
  const prev=n=>n<=0?fresh.empty(driver.names):row(n).individual
  const window=[base-3,base-2,base-1,base].map(prev)
  let prior=base?row(base).hashes:initial.initial
  const t=result.routes[k]={meals:0,held:0,matings:0,laid:0,hatched:0,deaths:0,bat:0,starved:0,corrected:0,over:0,drawn:0,spikes:0,scenes:{}}
  const flies=maps.map((id,j)=>({id:j+1,map:id,prev:0,carry:0,place:0,drawn:0,over:0,corrected:0,segments:[0,0,0,0,0]}))
  if(base&&k==='staged')for(let n=base-99;n<=base;n++)prev(n).forEach((f,i)=>flies[i].prev+=f.carry.completed+f.place.completed)
  for(let n=base+1;n<=through;n++){
   const r=row(n),s=r.stats
   assert.equal(r.round,n);assert.equal(r.seconds,roundSeconds);assert.deepEqual(r.maps,maps);assert.deepEqual(r.prior,prior)
   assert.deepEqual(r.groups,groups(k,n))
   const pieces=r.groups.map((ids,g)=>{
    const p=read(a+'world-'+g+'-'+n)
    assert.deepEqual(p.job.ids,ids);assert.equal(p.job.females.toString(2).split('1').length-1,4)
    assert.equal(p.stats.ticks,roundTicks);assert.equal(p.stats.fullSenses.frames,roundTicks)
    assert.equal(p.recentHash,hash(Buffer.from(recentFor(driver.names,ids,window).buffer)))
    assert.deepEqual(p.maps,ids.map(i=>maps[i]))
    assert.equal(p.stats.negatives,0);assert.equal(p.stats.corrected+p.stats.drawn+p.stats.over,0)
    const v=t.scenes[p.job.scene+'-'+p.job.level]??={rounds:0,meals:0,held:0,bat:0,starved:0,mated:0,collect:0,foodPickup:0,ate:0}
    v.rounds++;v.meals+=p.stats.meals;v.held+=p.stats.handMeals;v.bat+=p.stats.deaths[2];v.starved+=p.stats.deaths[1];v.mated+=p.stats.matings;v.collect+=p.stats.actions.collect;v.foodPickup+=sum(p.stats.pickedFood);v.ate+=p.individual.filter(x=>x.eat.completed).length
    if(n===through&&!partial){
     const w=require('../weight-bank.cjs').loadBank(d+'/private/'+k+g,p.bank,8,2698236)
     assert.deepEqual(driver.shaSet(w),p.hashes)
    }
    return p
   })
   assert.deepEqual(order(pieces,p=>p.hashes),r.hashes)
   assert.deepEqual(order(pieces,p=>p.individual),r.individual)
   if(k==='general')times.push((Math.max(...pieces.map(p=>p.end))-Math.min(...pieces.map(p=>p.start)))/1000)
   prior=r.hashes;window.shift();window.push(r.individual)
   if(n%10===0){
    for(const tag of n===end?['eval-'+n,'final-1','final-2']:['eval-'+n]){
     const ev=read(a+tag);assert.deepEqual(ev.weights,prior)
     for(const j of ['baseline','after']){assert.equal(ev[j].ticks,1800);assert.equal(ev[j].updates,0)}
    }
    const stage=read(archive+'stage-'+n+'/manifest');assert.equal(stage.length,32)
    for(const [i,item] of stage.entries()){
     assert.equal(item.weights,prior[i]);assert.equal(item.map,maps[i])
     assert.equal(hash(fs.readFileSync(archive+'stage-'+n+'/'+item.file)),item.compressed)
    }
   }
   for(const key of ['meals','matings','laid','hatched','corrected','over','drawn'])t[key]+=s[key]
   t.deaths+=s.revived;t.starved+=s.deaths[1];t.bat+=s.deaths[2];t.held+=s.handMeals;t.spikes+=s.fired
   if(k==='staged')r.individual.forEach((f,i)=>{
    const x=flies[i];for(const cmd of ['carry','place']){
     x[cmd]+=f[cmd].completed;x.segments[Math.floor((n-base-1)/20)]+=f[cmd].completed
     for(const name of ['over','drawn','corrected'])x[name]+=f[cmd][name]
    }
   })
  }
  if(k==='staged'){
   for(const x of flies){x.total=x.carry+x.place;x.changePct=x.prev?100*(x.total/x.prev-1):null}
   t.five=[...flies].sort((a,b)=>b.total-a.total).slice(0,5);t.fiveTotal=sum(t.five.map(x=>x.total));t.fivePrior=sum(t.five.map(x=>x.prev))
   t.total=sum(flies.map(x=>x.total));t.coverage=flies.filter(x=>x.place).length;t.fiveShare=t.fiveTotal/Math.max(1,t.total);t.all=flies
  }
  if(!partial){
   const field=require('../'+engine(k)+'/field.cjs')
   const pair=read(a+'natural-'+end)
   t.field={}
   for(const side of ['baseline','after']){
    const x=read(a+'field-'+end+'-'+side)
    field.validate(x.stats,32)
    assert.equal(x.identity.founders,32);assert.equal(x.identity.worldSize,64)
    assert(!x.identity.test);assert.equal(x.inputHash,pair.inputHash)
    assert.deepEqual(x.identity.maps,maps);assert.deepEqual(x.identity.weights,side==='after'?prior:initial.initial)
    assert(x.stats.ticks===36000||(!x.stats.alive&&!x.stats.pendingEggs))
    const {curve,...metrics}=field.summarize([x])
    t.field[side]={...metrics,held:x.stats.handMeals,carry:x.stats.actions.carry,place:x.stats.actions.place}
   }
  }
 }
 assert.equal(seen.size,96)
 result.performance={wallSeconds:sum(times),speed:times.length*roundSeconds/sum(times),runningMs:Date.parse(b.finished||b.time)-Date.parse(b.started)}
 const dest=home+'/reports/'+end;fs.mkdirSync(dest,{recursive:true})
 json(dest+'/'+(partial?'live':'report')+'.json',result)
 return result
}
module.exports={report}
