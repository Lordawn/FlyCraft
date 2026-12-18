'use strict'
const {catalogue,VERSION,profiles}=require('../src/genetics/development.cjs')
const pulse=require('../src/genetics/pulse.cjs')
const {keyOf}=require('../src/screen.cjs')
function precision(args=process.argv){
 const bits=Number(args.find(a=>a.startsWith('--bits='))?.slice(7)??3)
 if(bits!==0&&!profiles.includes(bits))throw Error('Use --bits=0, 2, 3, 4 or 5')
 return bits
}
function selection(args=process.argv,fallback){
 const flags=args.filter(a=>a.startsWith('--pulse-')||a==='--fixed-gates')
 if(args.some(a=>a.startsWith('--bits='))){
  if(flags.length)throw Error('Cannot mix --bits and pulse thresholds')
  return precision(args)
 }
 if(!flags.length&&fallback!==undefined)return fallback
 const cfg={}
 for(const arg of flags){
  if(arg==='--fixed-gates'){cfg.inherit=false;continue}
  const match=/^--pulse-(weight|threshold|topology)=(.+)$/.exec(arg)
  if(!match)throw Error('Invalid pulse option: '+arg)
  cfg[match[1]]=Number(match[2])
 }
 return pulse.config(cfg)
}
async function start(batch,bits=selection()){
 if(bits===0)return require('./fast.cjs').start(batch,false,true)
 const continuous=typeof bits==='object'&&bits!==null
 if(continuous)bits=pulse.config(bits)
 else if(!profiles.includes(bits))throw Error('Unsupported developmental precision')
 const raw=await require(continuous?'./pulse.generated.cjs':'./development.generated.cjs').start(batch,false,true)
 const develop=continuous?raw.develop:catalogue(raw.graph).develop
 let pop=null,ready=false
 const cache=new Map()
 const kernel=continuous?'pulse.ptx':'development.ptx'
 const kernelHash=require('node:crypto').createHash('sha256').update(require('node:fs').readFileSync(require('node:path').join(__dirname,kernel))).digest('hex')
 async function init(p){
  if(!p||!Number.isInteger(p.slot))throw Error('Missing newborn identity')
  const key=keyOf(p.genome)
  let patch=cache.get(key)
  if(!patch){
   patch=develop(p.genome,bits)
   if(cache.size>=80)cache.delete(cache.keys().next().value)
   cache.set(key,patch)
  }
  await raw.imprint(p.slot,patch.packet,patch.info.edges)
  p.development={...patch.info,kernelHash,verified:true}
  pop.record({event:'development',id:p.id,slot:p.slot,genomeHash:key,...p.development})
 }
 return {
  name:raw.name,batch,close:raw.close,version:continuous?pulse.VERSION:VERSION,bits:continuous?null:bits,
  bind(next){
   if(!next?.slots?.length||next.capacity>batch)throw Error('Invalid development cohort')
   pop=next;ready=false
  },
  async reset(seed,frozen=false){
   ready=false
   if(!pop)throw Error('Bind a population before initialization')
   await raw.reset(seed,frozen)
   for(const p of pop.slots)if(p.died==null)await init(p)
   ready=true
  },
  async rebirth(i){
   ready=false
   await raw.rebirth(i)
   await init(pop.slots[i])
   ready=true
  },
  async run(sensors,phenotypes){
   if(!ready)throw Error('Population not initialized')
   return raw.run(sensors,phenotypes)
  }
 }
}
module.exports={start,precision,selection}
