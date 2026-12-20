'use strict'
const fs=require('fs'),child=require('child_process'),os=require('os'),net=require('net'),assert=require('assert/strict')
const {routes}=require('../training/trio.cjs'),{group,collect,names,labels}=require('./behavior-distribution.cjs'),{atomic,json}=require('../training/format.cjs')
process.chdir(require('path').resolve(__dirname,'..'))
const args=process.argv.slice(2)
if(args.length>1||args.length&&!/^--batch=[1234]$/.test(args[0]))throw Error('Use --batch=1, --batch=2, --batch=3 or --batch=4')
const batch=Number(args[0]?.at(-1)||1),id='0'+batch,base=(batch-1)*100,end=base+100
const trends={}, {reader}=require('./round-trends.cjs')
function controller(k,resume){
 const entry=base?['training/next/start.cjs',k,...batch===4?['--fourth']:batch===3?['--third']:[]]:
  ['training/'+(k==='staged'?'staged':'general')+'/start.cjs',...k==='explore'?['--explore']:[]]
 return resume?[...entry,'--resume']:entry
}
const root='runs/training/',out=root+'behaviors/',titles=['综合','分阶段 · 拾放','探索 · 生存迁移']
const required=['data/connectome.bin.gz','data/annotations/neurons.csv.gz','data/annotations/Supplemental_file1_neuron_annotations.tsv',...['general','staged'].flatMap(engine=>['exe','ptx'].map(ext=>'training/'+engine+'/indexed.'+ext))]
const missing=required.filter(f=>!fs.existsSync(f)||!fs.statSync(f).isFile()||!fs.statSync(f).size)
if(missing.length){
 console.error('Missing training inputs. See docs/manual/training.md\n'+missing.join('\n'))
 process.exit(1)
}
if(base)for(const k of routes)require('../training/continuation.cjs').preflight(root,k,base)
fs.mkdirSync(out,{recursive:true})
const read=f=>fs.existsSync(f+'.json')?JSON.parse(fs.readFileSync(f+'.json')):null
const alive=id=>{if(!id)return false;try{process.kill(id,0);return true}catch(e){return e.code!=='ESRCH'}}
const workers={},poll={},delay={},bad={}
function world(k,i){
 const name=k+'-trio-'+id,d=root+name+'/',a=d+'A/',b=read(d+'batch')
 if(!workers[k]&&!fs.existsSync(d+'pause')&&(!b||['failed','running','starting','original'].includes(b.state))&&![b?.pid,b?.gpuPid,...Object.values(b?.pids||{})].some(alive)&&Date.now()>(delay[k]||0)){
  const fd=fs.openSync(root+name+'.log','a')
  const p=workers[k]=child.spawn(process.execPath,controller(k,!!b),{windowsHide:true,stdio:['ignore',fd,fd]})
  fs.closeSync(fd)
  p.on('exit',code=>{delete workers[k];if(code)delay[k]=Date.now()+Math.min(900000,10000*2**(bad[k]=(bad[k]||0)+1))})
 }
 const x={base,target:end,title:titles[i],state:b?.state||'starting',completed:b?.completed||0,error:b?.error}
 if(!b||!fs.existsSync(a+'initial.json'))return x
 x.transfer=b.current?.[0]?.transfer
 const p=read(a+'progress'),job=b.current?.[0],last=b.completed>base?read(a+'round-'+b.completed):null
 Object.assign(x,{p,verified:b.verified,scene:b.plan.titles[job?.scene],mask:job?.females,started:b.roundStarted,speed:last?240000/last.wallMs:null,structure:last?.structureStats,profile:last?.profile})
 if(b.completed>base&&b.state==="running")bad[k]=0
 poll[k]??=group(name,x.title,base+1,'A')
 const r=poll[k]()
 try{(trends[k]??=reader(k,batch))()}catch(e){console.error(e.message);delete trends[k]}
 x.data=[0,10,1].map(n=>collect(r,n).metrics)
 x.ids=r.ids
 if(last)x.food={picked:last.stats.pickedFood,held:last.stats.heldEaten}
 x.field=['baseline','after'].map(side=>{const v=read(a+'field-'+end+'-'+side);return v&&require('../training/general/field.cjs').summarize([v])})
 return x
}
const cpu=()=>os.cpus().reduce(([idle,total],c)=>[idle+c.times.idle,total+Object.values(c.times).reduce((a,b)=>a+b)], [0,0])
let prev=cpu(),next=0
const lock=net.createServer(c=>c.end())
function tick(){
 try{
 const worlds=routes.map((k,i)=>{try{return world(k,i)}catch(e){console.error(e);return {title:titles[i],error:e.message}}})
 const ids=worlds.flatMap(x=>x.ids||[]);assert.equal(new Set(ids).size,ids.length)
 const cur=cpu(),gpu=child.spawnSync('nvidia-smi',['--query-gpu=utilization.gpu,memory.used,memory.total,power.draw,temperature.gpu','--format=csv,noheader,nounits'],{encoding:'utf8',windowsHide:true,timeout:4000}).stdout?.trim()
 const h={time:new Date().toISOString(),gpu,cpu:Math.round(100*(1-(cur[0]-prev[0])/(cur[1]-prev[1]||1))),ram:Math.round((os.totalmem()-os.freemem())/2**30),worlds:worlds.map(({ids,data,...w})=>w)}
 prev=cur
 fs.appendFileSync(out+'hardware-'+id+'.jsonl',JSON.stringify(h)+'\n')
 if(Date.now()>next){fs.appendFileSync(out+'quarter-hour-'+id+'.jsonl',JSON.stringify({ ...h,actions:worlds.map(x=>Object.fromEntries(Object.entries(x.data?.[0]||{}).map(([k,v])=>[k,[v.executions.total,v.executions.mean,v.executions.covered]])) )})+'\n');next=Date.now()+900000}
 atomic(out+'trio.js','window.trio='+JSON.stringify({...h,names,labels,worlds})+';')
 if(worlds.every(w=>['paused','finished'].includes(w.state))){lock.close();return}
 }catch(e){console.error(e)}
 setTimeout(tick,10000)
}
lock.listen(String.raw`\\.\pipe\flycraft-public-trio`,tick)
