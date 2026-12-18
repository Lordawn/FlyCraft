'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const dir=path.resolve(__dirname,'..')
const file=path.join(dir,'data','connectome.bin.gz')
const revision='9191824d17871b7851645782d53d23f213ddb938'
const hash='fbf8d440ca1207c7573e1acdd2366f9d0beb9b533c1710f21681264f81b1cc49'
const url='https://raw.githubusercontent.com/snedea/flybrain/'+revision+'/data/connectome.bin.gz'
async function main(){
 const cached=fs.existsSync(file)
 let bytes
 if(cached)bytes=fs.readFileSync(file)
 else{
  if(!process.argv.includes('--download'))throw Error('Missing data/connectome.bin.gz. Run npm run setup -- --download or supply it manually.')
  const response=await fetch(url,{signal:AbortSignal.timeout(90000)})
  if(!response.ok)throw Error('Download returned HTTP '+response.status)
  bytes=Buffer.from(await response.arrayBuffer())
 }
 if(crypto.createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Unexpected connectome hash. No files changed.')
 if(!cached){
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,bytes,{flag:'wx'})
 }
 fs.writeFileSync(path.join(dir,'web','wiring.js'),'const wiring='+JSON.stringify(bytes.toString('base64')))
 console.log('FlyCraft data verified. Open index.html for the CPU world.')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
