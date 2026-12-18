#include "driver.hpp"
int main(){
 _setmode(_fileno(stdin),_O_BINARY);_setmode(_fileno(stdout),_O_BINARY);
 driver=LoadLibraryExW(L"nvcuda.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32);
 if(!driver)fail("NVIDIA driver missing");
 call("cuInit",0u);
 int dev=0;call("cuDeviceGet",&dev,0);
 char name[128]={};call("cuDeviceGetName",name,128,dev);
 P ctx=nullptr,mod=nullptr,kernel=nullptr;
 call("cuDevicePrimaryCtxRetain",&ctx,dev);call("cuCtxSetCurrent",ctx);
 call("cuModuleLoad",&mod,"cuda/network.ptx");
 call("cuModuleGetFunction",&kernel,mod,"simulate");
 U n=139255,e=2698236,qty=0;
 readExact(&qty,4);if(!qty||qty>256)fail("Invalid batch");
 auto row=alloc((n+1)*4,true),src=alloc(e*4,true),weight=alloc(e*8,true);
 auto sensor=alloc(n*2,true),motor=alloc(n,true);
 size_t cells=size_t(n)*qty;
 auto v=alloc(cells*8),ref=alloc(cells),prev=alloc(cells),next=alloc(cells);
 std::vector<double> rates(1312*qty);
 std::vector<U> counts(9*qty);
 auto input=alloc(rates.size()*8),out=alloc(counts.size()*4);
 U tick=0,seed=0;
 void* args[]={&row,&src,&weight,&sensor,&motor,&v,&ref,&prev,&next,&input,&out,&n,&tick,&seed};
 call("cuCtxSynchronize");
 writeExact(name,sizeof name);
 U mode;
 while(fread(&mode,4,1,stdin)==1){
  if(mode==0){
   readExact(&seed,4);tick=0;
   call("cuMemsetD8_v2",v,0u,cells*8);call("cuMemsetD8_v2",ref,0u,cells);
   call("cuMemsetD8_v2",prev,0u,cells);
   writeExact(&tick,4);continue;
  }
  if(mode!=1)fail("Invalid command");
  readExact(rates.data(),rates.size()*8);
  call("cuMemcpyHtoD_v2",input,rates.data(),rates.size()*8);
  call("cuMemsetD8_v2",out,0u,counts.size()*4);
  call("cuLaunchKernel",kernel,(n+255)/256,qty,1u,256u,1u,1u,0u,P{},args,P{});
  call("cuMemcpyDtoH_v2",counts.data(),out,counts.size()*4);
  ++tick;std::swap(prev,next);
  writeExact(counts.data(),counts.size()*4);
 }
 return 0;
}
