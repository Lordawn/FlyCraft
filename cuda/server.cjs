const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const {randomBytes}=require('node:crypto'),{spawn}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const {templates,neuralStep}=require('../src/simulation.cjs')
const demo=process.argv.includes('--demo')
const arena=process.argv.includes('--arena')
const experiment=process.argv.find(v=>v.startsWith('--name='))?.slice(7)??'thousand'
if(!/^[a-z0-9_-]{1,40}$/i.test(experiment))throw Error('Invalid name')
const options=arena?{capacity:72,initial:templates(path.join(root,'runs','experiments',experiment,'species'))}:{capacity:24}
const config=path.join(root,'runs','experiments',experiment,'settings.json')
const development=require('./develop.cjs')
const saved=arena&&fs.existsSync(config)?JSON.parse(fs.readFileSync(config)):null
const mode=development.selection(process.argv,saved?(saved.development??saved.bits??0):undefined)
const trained=false
const frozen=!!trained||process.argv.includes('--frozen')
const evolution=demo||arena||frozen||process.argv.includes('--evolution')
const token=()=>randomBytes(16).toString('hex')
const assets=new Set(['index.html',...['world.js','brain.js','locomotion.js','habitat.js','labor.js','habitat.css','vendor/three.min.js','client.js','senses.js','population.js','workshop.js'].map(p=>'web/'+p)])
const seedArg=process.argv.find(a=>a.startsWith('--seed='))
if(seedArg&&(!/^--seed=\d+$/.test(seedArg)||Number(seedArg.slice(7))>0xffffffff))throw Error('Invalid --seed')
const inputs=['protein','gravid','eggMaturity','abdominalLoad','left','right','pheromone','pheromoneL','pheromoneR','malePheromoneL','malePheromoneR','femalePheromoneL','femalePheromoneR','soundL','soundR','volatileL','volatileR','light','floor','scent','volatile','warm','cool','water','bitter','noseL','noseR','humidity','pain','thirst','gut','taste','hunger','contact','load','fatigue']
async function main(){
 const gpu=evolution?await development.start(options.capacity,mode):await require('./bridge.cjs').start(1)
 let population
 let session='',step=0,busy=false,last=Date.now(),host
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('X-Frame-Options','DENY')
  const end=(code,body='')=>{res.statusCode=code;res.end(body)}
  if(req.headers.host!==host)return end(403)
  const file=req.url.slice(1)||'index.html'
  if(req.method==='GET'&&assets.has(file)){
   const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'
   res.setHeader('Content-Type',type+'; charset=utf-8')
   let content=fs.readFileSync(path.join(root,file),'utf8')
   if(file==='index.html')content=content.replace('src="web/wiring.js"','src="web/client.js"')
   return end(200,content)
  }
  if(req.method!=='POST'||!['init','tick','alive'].includes(file))return end(404)
  if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return end(403)
  if(!(Number(req.headers['content-length'])<=1048576))return end(413)
  res.setHeader('Content-Type','application/json')
  let body=''
  try{for await(const chunk of req)body+=chunk}catch{return end(400)}
  let obj
  try{obj=JSON.parse(body)}catch{return end(400)}
  if(!obj)return end(400)
  if(file!=='init'&&session!==obj.session)return end(409)
  last=Date.now()
  if(file==='alive')return end(200,'{}')
  if(busy)return end(409)
  busy=true
  try{
   if(file==='init'){
    const seed=demo?1:seedArg?Number(seedArg.slice(7)):randomBytes(4).readUInt32LE()
    if(evolution){
     population=require('../src/genetics/lineage.cjs').journal(seed,frozen,options)
     gpu.bind?.(population)
    }
    if(!trained)await gpu.reset(seed,frozen)
    session=token();step=0
    return end(200,JSON.stringify({session,demo,device:gpu.name,slots:population?.slots,capacity:trained?population.slots.length:options.capacity,frozen,trained}))
   }
   if(obj.step!==step||!session)return end(409)
   const list=evolution?obj.s:[obj.s]
   if(!Array.isArray(list)||list.length!==(population?.slots.length??1)||(!list.some(Boolean)&&!population?.eggs.length))return end(400)
   for(const sensor of list){
   if(sensor===null&&evolution)continue
   if(!inputs.every(k=>Number.isFinite(sensor?.[k])&&sensor[k]>=0&&sensor[k]<=1))return end(400)
   if(evolution){
    const b=sensor.life
    if(!b||!['x','y','z','energy'].every(k=>Number.isFinite(b[k])&&Math.abs(b[k])<200)||
     !['secreting','matingOpen','lay','land','hurt','attack'].every(k=>typeof b[k]==='boolean'))return end(400)
   }
   for(const [key,n,limit] of [['condition',4,1],['spectrum',64,1],['eye',864,255],['touch',8,1],['mechanics',6,1],['footWave',6,1],['odor',16,1]]){
    const a=sensor[key]
    if(!Array.isArray(a)||a.length!==n||!a.every(x=>Number.isFinite(x)&&x>=0&&x<=limit))return end(400)
   }
   }
   let result
   if(evolution){
    result=await neuralStep(gpu,population,list,step)
    for(const newborn of result.births)newborn.development=population.slots[newborn.slot].development
   }else [result]=await gpu.run(list)
   step++
   return end(200,JSON.stringify(result))
  }catch(e){console.error(e);end(500)}
  finally{busy=false}
 })
 server.listen(0,'127.0.0.1',()=>{
  host='127.0.0.1:'+server.address().port
  const url='http://'+host+'/'
  console.log('FlyCraft CUDA',gpu.name,url)
  if(demo)console.log('Demo ready',process.pid)
  if(!process.argv.includes('--no-open')){
   const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p))
   if(chrome)spawn(chrome,['--app='+url,'--start-maximized'],{stdio:'ignore',detached:true}).unref()
  }
 })
 const idle=setInterval(()=>{if(Date.now()-last>150000)close()},10000)
 function close(){clearInterval(idle);server.close();gpu.close()}
 process.once('SIGINT',close)
}
main().catch(err=>{console.error(err);process.exit(1)})
