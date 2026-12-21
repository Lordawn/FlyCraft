'use strict'
const fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert/strict'),net=require('net'),crypto=require('crypto'),{once}=require('events')
process.chdir(path.resolve(__dirname,'..'))
const {json,hash}=require('../training/format.cjs')
const {read,raw,worker}=require('../training/independent/worker.cjs')
const {routes,jobs,merge}=require('../training/independent/course.cjs')
const arg=k=>process.argv.slice(2).find(x=>x.startsWith('--'+k+'='))?.split('=')[1]
if(arg('from'))process.env.FLY_BATCH_BASE=arg('from')
if(arg('b'))process.env.FLY_B_ONLY=arg('b')
if(arg('test'))process.env.FLY_ISOLATED=arg('test')
if(!arg('test')&&!['worker','controller'].includes(process.argv[2]))delete process.env.FLY_ISOLATED
const cycle=require('../training/independent/cycle.cjs'),{base,end,negative}=cycle
const test=arg('test'),seconds=test?Number(arg('seconds')||6):cycle.roundSeconds,until=test?Number(arg('until')||base+2):end
assert(!test||/^[a-zA-Z0-9_-]+$/.test(test))
assert(until>base&&until<=end&&Number.isInteger(until)&&Number.isInteger(seconds)&&seconds>0&&seconds<=cycle.roundSeconds)
const out=cycle.out
const cursor=require('../training/independent/cursor.cjs'),fresh=require('../training/independent/fresh.cjs'),output=require('../training/independent/outputs.cjs')
const binary=arg('variant')||'sparse'
assert.equal(binary,'sparse')
const audit=!!test&&process.argv.includes('--audit')
const children=new Set(),now=()=>new Date().toISOString()
function track(p){children.add(p);p.once('exit',()=>children.delete(p));return p}
function ask(p,cmd,onProgress){
 return new Promise((ok,no)=>{
  const done=()=>{p.off('message',message);p.off('exit',exit);p.off('error',error);clearTimeout(timeout)}
  const error=e=>{done();no(e)},exit=c=>error(Error('worker '+p.pid+' exited '+c))
  const timeout=setTimeout(()=>error(Error('worker timeout '+p.pid)),600000)
  function message(x){if(x.progress!=null){onProgress?.(x.progress);return}done();ok(x)}
  p.on('message',message);p.once('exit',exit);p.once('error',error);if(cmd)p.send(cmd)
 })
}
function fingerprints(){
 const list=new Set(['training/independent/cycle.cjs','training/independent/shuffle.cjs','scripts/train-independent.cjs','training/independent/'+binary+'.exe','training/independent/host.cpp','training/independent/kernel.cjs','training/independent/shared.h','training/independent/worker.cjs','training/independent/eval.cjs','training/independent/course.cjs'])
 if(binary!=='host')list.add('training/independent/optimize.cjs')
 if(binary!=='host')for(const k of ['general','staged'])list.add('training/independent/'+binary+'-'+k+'.ptx')
 for(const name of ['fresh.cjs','cursor.cjs','dependencies.json'])list.add('training/independent/'+name)
 for(const f of require('../training/independent/dependencies.json'))list.add(f)
 return Object.fromEntries([...list].sort().map(f=>[f,hash(fs.readFileSync(f))]))
}
async function main(){
 assert(test||!fs.existsSync(cycle.stop),'Training paused')
 const files=fingerprints(),manifest=out+'/batch',exists=fs.existsSync(manifest+'.json')
 fs.mkdirSync(out,{recursive:true})
 await fresh.prepareStart(routes,!exists&&base===0)
 const identity=hash(fs.readFileSync(cycle.home+'/initial/ready.json'))
 const old=exists?read(manifest):null
 if(old){assert.equal(old.identity,identity);assert.equal(old.seconds,seconds);assert.equal(old.deathPenalty,false);assert.deepEqual(old.files,files)}
 if(!old)assert.equal(base,0)
 if(old&&old.base!==base)assert(old.completed===base&&old.rounds===base&&old.state==='finished')
 let b=old?.base===base?old:{base,identity,deathPenalty:false,completed:base,rounds:end,negativeB:negative,started:now(),seconds,files,layout:[4,4,4],window:5,grouping:"route-shuffle-v1",deployment:{worlds:3,perWorld:32,size:64},perWorld:8,trial:[],positiveCutoff:0.25,variant:binary,fp64:true,worldSize:64}
 assert.equal(b.base,base);assert.equal(b.negativeB,negative);assert.equal(b.positiveCutoff,.25);assert.deepEqual(b.trial,[]);assert.deepEqual(b.files,files);assert.equal(b.seconds,seconds)
 if(b.completed>=until||fs.existsSync(out+'/pause'))return
 const save=()=>json(manifest+'.json',{...b,time:now()})
 delete b.finished;b.pid=process.pid;b.state='loading';b.error=null;b.resumes=(b.resumes||0)+Number(exists);save()
 const history=routes.map(k=>b.completed===base?[]:cursor.load(out,k,b.completed).plans)
 const workers=[],ids=new Set()
 const ready=[]
 for(let start=0;start<12;start+=2)ready.push(...await Promise.all(Array.from({length:2},(_,offset)=>{
  const i=start+offset
  fs.mkdirSync(raw(out,routes[i%3],Math.floor(i/3)),{recursive:true})
  const p=track(cp.fork(__filename,['worker',out,i,b.completed].map(String),{windowsHide:true,stdio:['ignore','inherit','inherit','ipc']}))
  workers.push(p);return ask(p)
 })))
 for(const [i,x] of ready.entries()){assert.equal(x.ready,b.completed);for(const id of x.maps)ids.add(id)}
 assert.equal(ids.size,96)
 for(const [i,k] of routes.entries()){
  const m=read(fresh.origin(k)+'state'),d=out+'/'+k
  fs.mkdirSync(d,{recursive:true})
  const rows=ready.filter((_,j)=>j%3===i)
  assert.deepEqual(rows.flatMap(x=>x.maps),m.maps)
  assert.deepEqual(rows.flatMap(x=>x.prior),b.completed===0?m.initial:cursor.load(out,k,b.completed).hashes)
  json(d+'/initial.json',{count:32,maps:m.maps,initial:m.initial})
 }
 let host,closed
 async function open(){
  const name='\\\\.\\pipe\\fc12-'+crypto.randomBytes(16).toString('hex')+'-'
  await Promise.all(workers.map((p,i)=>ask(p,{listen:name+i,audit})))
  const env={...process.env}
  if(audit)env.FLY_R14_AUDIT='1'
  host=track(cp.spawn('training/independent/'+binary+'.exe',['--resident',name,'12'],{windowsHide:true,stdio:['ignore','inherit','inherit'],env}))
  closed=once(host,'close');b.gpuPid=host.pid
 }
 async function release(){
  if(!host)return
  await Promise.all(workers.map(p=>ask(p,{close:true})))
  assert.equal((await closed)[0],0);host=null;b.gpuPid=null
 }
 for(let r=b.completed+1;r<=until;r++){
  if(fs.existsSync(out+'/pause')||(!test&&fs.existsSync(cycle.stop)))break
  if(!host)await open()
  const plan=routes.map((k,i)=>jobs(k,history[i],r))
  b.state='training';b.round=r;b.progress=[0,0,0];b.scenes=plan.map(group=>group.map(x=>x.name+' L'+x.level));b.eval=null;save()
  const steps=Array(12).fill(0),start=Date.now()
  function progress(i,v){steps[i]=v;const j=i%3;b.progress[j]=Math.min(...steps.filter((_,z)=>z%3===j))}
  const timer=setInterval(save,3000)
  let parts
  try{
   parts=await Promise.race([Promise.all(workers.map((p,i)=>ask(p,{job:{sparseHeader:binary==='sparse',...plan[i%3][Math.floor(i/3)],seconds}},v=>progress(i,v)))),closed.then(()=>{throw Error('host terminated')})])
  }finally{clearInterval(timer)}
  b.trainMs=Date.now()-start
  const rows=[]
  for(const [i,k] of routes.entries()){
   const row=merge(k,parts.filter(x=>x.k===k))
   const prev=r===1?read(fresh.origin(k)+'state'):cursor.load(out,k,r-1)
   assert.deepEqual(row.maps,prev.maps)
   assert.deepEqual(row.prior,r===1?prev.initial:prev.hashes)
   assert.equal(row.round,r);assert.equal(row.seconds,seconds)
   history[i].push(cursor.courseState(row))
   cursor.store(out,k,row,history[i]);rows.push(row)
  }
  await release()
  if(r%10===0||test&&process.argv.includes('--evaluate')&&r===until){
   b.state='evaluating';save()
   for(const k of routes)await require('../training/independent/eval.cjs').evaluate(out,k,r,!!test,x=>{b.eval=x;save()})
  }
  for(const row of rows)output.record(row.route,'round-'+r,row)
  b.completed=r;b.state='committed';save()
  console.log(now(),'committed',r,b.trainMs,seconds*1000/b.trainMs)
 }
 await release();await Promise.all(workers.map(p=>ask(p,{stop:true})))
 b.state=b.completed===end?'finished':test?'checked':'paused';b.finished=now();save()
}
async function guard(){
 if(!test){
  assert(!process.env.FLY_NO_HISTORY&&!process.env.FLY_NO_ARCHIVE,'Training requires history and checkpoints')
  assert(!fs.existsSync(cycle.stop),'Training paused');assert.equal(binary,'sparse')}
 const lock=net.createServer(s=>s.end())
 lock.listen('\\\\.\\pipe\\flycraft-independent-'+(test||'production'));await once(lock,'listening')
 if(!test)track(cp.fork('scripts/monitor-independent.cjs',[],{windowsHide:true,stdio:['ignore','inherit','inherit','ipc']}))
 for(let attempt=0;;attempt++){
  const p=track(cp.fork(__filename,['controller',...process.argv.slice(2)],{windowsHide:true,stdio:['ignore','inherit','inherit','ipc']}))
  const [code]=await once(p,'exit')
  if(!code)break
  if(fs.existsSync(out+'/batch.json')){
   const file=out+'/batch.json',b=JSON.parse(fs.readFileSync(file))
   json(file,{...b,state:test||attempt>=4?'failed':'restarting',error:'控制器退出，代码 '+code,time:now()})
  }
  if(test||fs.existsSync(cycle.stop)||attempt>=4)throw Error('controller failed; inspect logs before retry')
  await new Promise(res=>setTimeout(res,10000*(attempt+1)))
 }

 if(!test)try{require('./monitor-independent.cjs').sample()}catch(e){console.error('Monitor:',e.message)}
 lock.close()
}
function fail(e){console.error(e.stack);process.exit(1)}
process.on('exit',()=>{for(const p of children)p.kill()})
if(process.argv[2]==='worker')worker(process.argv[3],+process.argv[4],+process.argv[5]).catch(fail)
else if(process.argv[2]==='controller'){
 process.once('disconnect',()=>process.exit(1))
 main().then(()=>process.exit(0)).catch(fail)
}else guard().then(()=>process.exit(0)).catch(fail)
