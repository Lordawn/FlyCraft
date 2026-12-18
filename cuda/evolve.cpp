#include "driver.hpp"
int main(){
 _setmode(_fileno(stdin),_O_BINARY);_setmode(_fileno(stdout),_O_BINARY);
 driver=LoadLibraryExW(L"nvcuda.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32);
 if(!driver)fail("NVIDIA driver missing");
 call("cuInit",0u);
 int dev=0;call("cuDeviceGet",&dev,0);
 char name[128]={};call("cuDeviceGetName",name,128,dev);
 P ctx=nullptr,mod=nullptr,live=nullptr,birth=nullptr,history=nullptr,audit=nullptr;
 call("cuDevicePrimaryCtxRetain",&ctx,dev);call("cuCtxSetCurrent",ctx);
#ifdef ACTIVE_EDGES
 P mark=nullptr;
 call("cuModuleLoad",&mod,"cuda/fast.ptx");
 call("cuModuleGetFunction",&mark,mod,"mark");
#else
 call("cuModuleLoad",&mod,"cuda/evolution.ptx");
#endif
 call("cuModuleGetFunction",&live,mod,"live");
 call("cuModuleGetFunction",&birth,mod,"birth");
 call("cuModuleGetFunction",&history,mod,"history");
 call("cuModuleGetFunction",&audit,mod,"audit");
 U n=139255,e=2698236,qty=0;
 readExact(&qty,4);if(!qty||qty>80)fail("Invalid evolutionary batch");
 auto row=alloc((n+1)*4,true),src=alloc(e*4,true),weight=alloc(e*8,true);
 auto sensor=alloc(n*2,true),motor=alloc(n,true);
 size_t size=size_t(n)*qty;
 auto cells=alloc(size*56),links=alloc(size_t(e)*qty*24),prev=alloc(size),next=alloc(size);
 std::vector<double> rates(1312*qty),genes(5*qty);
 std::vector<U> counts(16*qty);
 auto input=alloc(rates.size()*8),out=alloc(counts.size()*4),dna=alloc(genes.size()*8);
 U tick=0,seed=0,slot=0,fixed=0;
#ifdef ACTIVE_EDGES
 U words=(e+31)/32;
 const size_t bitBytes=size_t(qty)*words*4;
 auto outgoing=alloc((n+1)*4,true),edgeIndex=alloc(e*4,true);
 auto bits=alloc(bitBytes),rewired=alloc(size);
 void* markArgs[]={&outgoing,&edgeIndex,&prev,&bits,&n,&words,&dna};
#endif
 void* args[]={&row,&src,&weight,&sensor,&motor,&cells,&links,&prev,&next,&input,&out,&dna,&n,&e,&tick,&seed,&fixed
#ifdef ACTIVE_EDGES
 ,&bits,&words,&rewired
#endif
 };
 void* reset[]={&cells,&links,&src,&prev,&next,&slot,&n,&e};
 void* traces[]={&cells,&prev,&dna,&n,&fixed};
 void* check[]={&links,&weight,&out,&e};
 auto launch=[](P fn,U jobs,U batch,void** params){
  call("cuLaunchKernel",fn,(jobs+255)/256,batch,1u,256u,1u,1u,0u,P{},params,P{});
 };
 call("cuCtxSynchronize");writeExact(name,sizeof name);
 U mode;
 while(fread(&mode,4,1,stdin)==1){
  if(mode==0||mode==2){
   if(!mode){
    readExact(&seed,4);readExact(&fixed,4);tick=0;
#ifdef ACTIVE_EDGES
    call("cuMemsetD8_v2",rewired,0u,size);
#endif
    for(slot=0;slot<qty;slot++)launch(birth,e,1,reset);
   }else{
    readExact(&slot,4);if(slot>=qty)fail("Invalid slot");
#ifdef ACTIVE_EDGES
    call("cuMemsetD8_v2",rewired+size_t(slot)*n,0u,size_t(n));
#endif
    launch(birth,e,1,reset);
   }
   call("cuCtxSynchronize");writeExact(&tick,4);continue;
  }
  if(mode!=1)fail("Unknown command");
  readExact(genes.data(),genes.size()*8);readExact(rates.data(),rates.size()*8);
  call("cuMemcpyHtoD_v2",dna,genes.data(),genes.size()*8);
  call("cuMemcpyHtoD_v2",input,rates.data(),rates.size()*8);
  call("cuMemsetD8_v2",out,0u,counts.size()*4);
  for(U k=0;k<5;k++){
#ifdef ACTIVE_EDGES
   call("cuMemsetD8_v2",bits,0u,bitBytes);
   launch(mark,n,qty,markArgs);
#endif
   launch(live,n,qty,args);
   launch(history,n,qty,traces);
   ++tick;std::swap(prev,next);
  }
  if(tick%100==0)launch(audit,e,qty,check);
  call("cuMemcpyDtoH_v2",counts.data(),out,counts.size()*4);
  writeExact(counts.data(),counts.size()*4);
 }
}
