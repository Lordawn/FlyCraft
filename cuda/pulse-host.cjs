'use strict'
// Add an isolated worker target to the historical build. All variable edges
// live in the per-slot base arrays, not the shared template or learned delta.
const fs=require('fs'),path=require('path')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r','')
let source=read('evolve.cpp')
function sub(find,repl){
 if(source.split(find).length!==2)throw Error('Unexpected CUDA layout '+find)
 source=source.replace(find,repl)
}
sub('"cuda/fast.ptx"','"cuda/pulse.ptx"')
sub('e=2698236','e=2698236+8192')
sub('auto row=alloc((n+1)*4,true),src=alloc(e*4,true),weight=alloc(e*8,true);',`
 auto row=alloc((n+1)*4,true),src=alloc(e*4,true),baseWeight=alloc(e*8,true);
 auto weight=alloc(size_t(qty)*e*8);
 P apply=nullptr,verify=nullptr;
 call("cuModuleGetFunction",&apply,mod,"develop");
 call("cuModuleGetFunction",&verify,mod,"verifyBirth");
 struct Edit{U kind,index,source,row;double value;};
 static_assert(sizeof(Edit)==24);
 const U limit=320000;
 D edits=alloc(size_t(limit)*sizeof(Edit)),errors=alloc(8);
 std::vector<Edit> host(limit);
`)
sub('if(mode!=1)fail("Unknown command");',`
  if(mode==3){
   U cnt=0;readExact(&slot,4);readExact(&cnt,4);
   if(slot>=qty||cnt>limit)fail("Invalid pulse header");
   const size_t bytes=size_t(cnt)*sizeof(Edit);
   if(bytes)readExact(host.data(),bytes);
   for(U k=0;k<cnt;k++){
    const Edit& t=host[k];
    if(t.kind>2||t.index>=(t.kind==1?n:e)||t.source>=n||t.row>=n)fail("Patch index");
    if(t.kind==1){
     if(!(t.value>=.97&&t.value<=1.03))fail("Threshold range");
    }else if(t.source==t.row||!(t.value>=-.8&&t.value<=.8))fail("Edge range");
   }
   if(bytes)call("cuMemcpyHtoD_v2",edits,host.data(),bytes);
   call("cuMemsetD8_v2",errors,0u,size_t(8));
   void* op[]={&cells,&links,&rewired,&edits,&cnt,&slot,&n,&e,&weight,&errors};
   if(cnt)launch(apply,cnt,1,op);
   launch(verify,e,1,op);
   U result[2]={};call("cuMemcpyDtoH_v2",result,errors,size_t(8));
   writeExact(result,8);continue;
  }
  if(mode!=1)fail("Unknown command");`)
sub('for(slot=0;slot<qty;slot++)launch(birth,e,1,reset);',`for(slot=0;slot<qty;slot++){
     call("cuMemcpyDtoD_v2",weight+size_t(slot)*e*8,baseWeight,size_t(e)*8);
     launch(birth,e,1,reset);
    }`)
sub('call("cuMemsetD8_v2",rewired+size_t(slot)*n,0u,size_t(n));',`call("cuMemsetD8_v2",rewired+size_t(slot)*n,0u,size_t(n));
    call("cuMemcpyDtoD_v2",weight+size_t(slot)*e*8,baseWeight,size_t(e)*8);`)
fs.writeFileSync(path.join(__dirname,'pulse.generated.cpp'),'#define ACTIVE_EDGES\n'+source)
source=read('fast.cjs')
source=source.slice(0,source.indexOf(' const {row,to,weight'))+`
 const table=require('../src/genetics/pulse.cjs').catalogue(await require('./dev-graph.cjs').graph())
 const {incoming,src,w,port,channel,row,edgeIndex,output}=table.graph
`+source.slice(source.indexOf(' const exe='))
sub("'fast.exe'","'pulse.exe'")
sub('return {name,batch,close:',`return {name,batch,develop:table.develop,
  async imprint(i,packet,edges){
   if(!Number.isInteger(i)||i<0||i>=batch||!Buffer.isBuffer(packet)||packet.length%24||packet.length>320000*24)throw Error('Invalid birth patch')
   const result=await exchange(8,Uint32Array.of(3,i,packet.length/24),packet)
   if(result.readUInt32LE()||result.readUInt32LE(4)!==edges)throw Error('GPU pulse verification failed')
  },close:`)
fs.writeFileSync(path.join(__dirname,'pulse.generated.cjs'),source)
