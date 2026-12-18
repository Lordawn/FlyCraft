const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path')
const {brain,motorReader,encodeRates}=require('../web/brain.js')
const {traits}=require('../src/genetics/genome.cjs')
const root=path.resolve(__dirname,'..')
function data(){
 const b=require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/connectome.bin.gz')))
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
}
async function start(batch=1,disconnect=false,evolve=true){
 if((evolve&&batch>80)||!Number.isInteger(batch)||batch<1||batch>256)throw Error('Invalid batch')
 const {row,to,weight,group,port,channel,output}=await brain({graphOnly:true,buffer:data(),disconnect})
 const n=port.length,src=new Uint32Array(to.length),incoming=new Uint32Array(n+1),w=new Float64Array(to.length)
 for(const t of to)incoming[t+1]++
 for(let i=1;i<=n;i++)incoming[i]+=incoming[i-1]
 const cursor=incoming.slice(),edgeIndex=new Uint32Array(to.length)
 for(let i=0;i<n;i++){
  for(let k=row[i];k<row[i+1];k++){
   const j=cursor[to[k]]++;edgeIndex[k]=j;src[j]=i;w[j]=weight[k]
  }
  if(!port[i]&&group[i]>=64)throw Error('Invalid group')
  port[i]=port[i]?64+port[i]:group[i]
 }
 const exe=path.join(__dirname,'fast.exe')
 if(!fs.existsSync(exe))throw Error('Build CUDA workers with cuda/build.cmd first')
 const proc=spawn(exe,[],{cwd:root,windowsHide:true,stdio:['pipe','pipe','inherit']})
 let pending,failed
 function fail(err){failed=err;pending?.reject(err);pending=null}
 proc.on('error',fail);proc.on('exit',code=>fail(Error('CUDA worker exit '+code)))
 proc.stdin.on('error',fail)
 proc.stdout.on('data',b=>{
  if(!pending)return
  pending.parts.push(b);pending.got+=b.length
  if(pending.got===pending.bytes){
   const p=pending;pending=null;p.resolve(Buffer.concat(p.parts))
  }
 })
 function exchange(bytes,...parts){
  if(failed)throw failed
  if(pending)throw Error('Concurrent CUDA request')
  return new Promise((resolve,reject)=>{
   pending={resolve,reject,parts:[],bytes,got:0}
   for(const a of parts)proc.stdin.write(Buffer.from(a.buffer,a.byteOffset,a.byteLength))
  })
 }
 const vocal=require('./voice.cjs').bank(batch,channel)
 const name=(await exchange(128,Uint32Array.of(batch),incoming,src,w,port,vocal.channel,row,edgeIndex)).toString().split('\0')[0]
 const rates=new Float64Array(1312*batch)
 const stride=evolve?16:9
 let readers,ticks=0
 const changed=Array(batch).fill(0),stable=Array(batch).fill(0)
 return {name,batch,close:()=>proc.stdin.end(),
  async reset(seed,frozen=false){
   vocal.reset();ticks=0;changed.fill(0);stable.fill(0)
   await exchange(4,evolve?Uint32Array.of(0,seed,+frozen):Uint32Array.of(0,seed))
   readers=Array.from({length:batch},()=>motorReader(output))
  },
  async rebirth(i){
   if(!evolve||!Number.isInteger(i)||i<0||i>=batch)throw Error("Invalid individual")
   await exchange(4,Uint32Array.of(2,i))
   vocal.reset(i);readers[i]=motorReader(output);changed[i]=stable[i]=0
  },
  async run(sensors,phenotypes){
   if(sensors.length!==batch||!readers)throw Error('Invalid CUDA state')
   for(let j=0;j<batch;j++)if(sensors[j])encodeRates(sensors[j],rates.subarray(j*1312))
   if(evolve&&(!(phenotypes instanceof Float64Array)||phenotypes.length!==batch*5))throw Error("Invalid phenotype")
   if(evolve)for(let j=0;j<batch;j++){
    const row=phenotypes.subarray(j*5,j*5+5)
    if(row.every(v=>v===0))continue // a vacant GPU slot
    if(!traits.every(({min,max},k)=>Number.isFinite(row[k])&&row[k]>=min&&row[k]<=max))throw Error('Invalid CUDA trait')
   }
   const b=await exchange(4*stride*batch,Uint32Array.of(1),...(evolve?[phenotypes,rates]:[rates]))
   ticks++
   const counts=new Uint32Array(b.buffer,b.byteOffset,b.length/4)
   return readers.map((read,j)=>{
    const a=counts.subarray(j*stride,(j+1)*stride)
    const result={activity:a[0],...vocal.step(j,a),motor:read(a)}
    if(evolve){
     if(a[15])throw Error("Plasticity invariant failed")
     if(ticks%20===0){changed[j]=a[13];stable[j]=a[14]}
     result.syn={plus:a[9],minus:a[10],inhibitory:a[11],rewired:a[12],changed:changed[j],stable:stable[j]}
    }
    return result
   })
  }
 }
}
module.exports={start,data}
