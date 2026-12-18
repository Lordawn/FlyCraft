// Generate the optional host from the immutable baseline. Fail at build time
// if upstream dispatch changes, instead of silently dropping birth patches.
const fs=require('node:fs'),path=require('node:path')
const dir=__dirname
let src=fs.readFileSync(path.join(dir,'evolve.cpp'),'utf8').replaceAll('\r','')
function insert(a,b){
 if(src.split(a).length!==2)throw Error('Unexpected CUDA host layout: '+a)
 src=src.replace(a,b)
}
insert('"cuda/fast.ptx"','"cuda/development.ptx"')
insert('call("cuModuleGetFunction",&audit,mod,"audit");',`
 call("cuModuleGetFunction",&audit,mod,"relativeAudit");
 P apply=nullptr,verify=nullptr;
 call("cuModuleGetFunction",&apply,mod,"develop");
 call("cuModuleGetFunction",&verify,mod,"verifyBirth");
 const U limit=20000;
 D edits=alloc(size_t(limit)*16),errors=alloc(4);
 std::vector<int> patch(size_t(limit)*4);
`)
insert('if(mode!=1)fail("Unknown command");',`
  if(mode==3){
   U cnt=0;readExact(&slot,4);readExact(&cnt,4);
   if(slot>=qty||!cnt||cnt>limit)fail("Invalid development header");
   readExact(patch.data(),size_t(cnt)*16);
   for(U k=0;k<cnt;k++){
    const int* t=&patch[k*4];
    if(t[0]<0||t[0]>2||U(t[1])>=(t[0]==1?n:e))fail("Patch index");
    if(t[0]==2){
     if(U(t[2])>=n||U(t[3])>=n||t[2]==t[3])fail("Patch source");
    }else if(t[2]<-50000||t[2]>50000)fail("Patch range");
   }
   call("cuMemcpyHtoD_v2",edits,patch.data(),size_t(cnt)*16);
   call("cuMemsetD8_v2",errors,0u,size_t(4));
   void* op[]={&cells,&links,&rewired,&edits,&cnt,&slot,&n,&e,&errors};
   launch(apply,cnt,1,op);
   launch(verify,cnt,1,op);
   U bad=0;call("cuMemcpyDtoH_v2",&bad,errors,size_t(4));
   writeExact(&bad,4);continue;
  }
  if(mode!=1)fail("Unknown command");`)
fs.writeFileSync(path.join(dir,'development.generated.cpp'),'#define ACTIVE_EDGES\n'+src)

// Preserve the versioned fast transport used by the ongoing clone experiments.
let transport=fs.readFileSync(path.join(dir,'fast.cjs'),'utf8').replaceAll('\r','')
function adapt(a,b){
 if(transport.split(a).length!==2)throw Error('Unexpected transport layout: '+a)
 transport=transport.replace(a,b)
}
adapt("'fast.exe'","'development.exe'")
adapt('return {name,batch,close:',`return {name,batch,graph:{incoming,src,w,group},
  async imprint(i,packet){
   if(!Number.isInteger(i)||i<0||i>=batch||!(packet instanceof Int32Array)||packet.length%4||packet.length>80000||!packet.length)throw Error('Invalid birth patch')
   const result=await exchange(4,Uint32Array.of(3,i,packet.length/4),packet)
   if(result.readUInt32LE())throw Error('GPU birth verification failed')
  },close:`)
fs.writeFileSync(path.join(dir,'development.generated.cjs'),transport)
// Generate a separate lane ABI for new experiments. Never change the pinned
// runner or transport used by existing, replayable jobs.
const produce=(file,edits)=>{
 let s=fs.readFileSync(path.resolve(dir,'..',file),'utf8').replaceAll('\r','')
 for(const [needle,replacement] of edits){
  if(s.split(needle).length!==2)throw Error('Unexpected build layout: '+file+' '+needle)
  s=s.replace(needle,replacement)
 }
 const target=file.replace('.cjs','.development.generated.cjs')
 fs.writeFileSync(path.resolve(dir,'..',target),s)
}
produce('src/lane.cjs',[["'parallel-lane.cjs'","'parallel-lane.development.generated.cjs'"]])
produce('src/parallel-lane.cjs',[
 ["require(process.env.FLYCRAFT_FAST==='1'?'../cuda/fast.cjs':'../cuda/bridge.cjs')","require('../cuda/develop.cjs')"],
 ['const sim=await simulate','gpu.bind(pop)\n const sim=await simulate'],
 ['start(CAPACITY,false,true)','start(CAPACITY,m.bits)'],
 ['const begin=performance.now()', 'const initialPattern=pop.slots[0].development\n if(!pop.slots.every(p=>p.development.pattern===initialPattern.pattern))throw Error(\'Founder patterns differ\')\n const begin=performance.now()'],
 ['const row={id:spec.id,profile','const row={id:spec.id,development:initialPattern,profile']
])
produce('scripts/parallel.cjs',[
 ["require('../src/lane.cjs')","require('../src/lane.development.generated.cjs')"],
 ["const manifest=['scripts/parallel.cjs'","const manifest=['src/genetics/pulse.cjs','cuda/pulse.cu','cuda/pulse.exe','cuda/pulse.ptx','cuda/pulse-host.cjs','cuda/pulse_source.py','cuda/pulse.generated.cjs','scripts/parallel.development.generated.cjs','src/lane.development.generated.cjs','src/parallel-lane.development.generated.cjs','src/genetics/development.cjs','cuda/dev-host.cjs','cuda/develop.cjs','cuda/development.generated.cjs','cuda/development.cu','cuda/development.ptx','cuda/development.exe','scripts/parallel.cjs'"],
 ["lane.request({type:'init'})","lane.request({type:'init',bits:plan.development.config??plan.development.bits})"],
 ["<title>FlyCraft · 25 只同基因组","<title>FlyCraft · 发育实验 · 25 只同基因组"],
 ["<h1>FlyCraft · '+name","<h1>FlyCraft · 先天扰动 '+(plan.development.config?'Pulse':plan.development.bits+' bit')+' · '+name"]
])
