// x64 Windows CUDA Driver API. No CUDA toolkit DLLs needed at runtime.
#include <windows.h>
#include <cstdio>
#include <vector>
#include <cstdint>
#include <cstdlib>
#include <io.h>
#include <fcntl.h>
using U=uint32_t;
using D=uint64_t;
using P=void*;
static HMODULE driver;
static thread_local FILE *sourcePipe=stdin,*sinkPipe=stdout;
static thread_local U traceTick=0,traceSeed=0;
[[noreturn]] void fail(const char* why,int code=0){
 fprintf(stderr,"%s (status %d, tick %u, seed %u)\n",why,code,traceTick,traceSeed);exit(1);
}
template<typename... Args> void call(const char* name,Args... args){
 auto fn=reinterpret_cast<int(WINAPI*)(Args...)>(GetProcAddress(driver,name));
 if(!fn)fail(name);
 int code=fn(args...);if(code)fail(name,code);
}
void readExact(void* buf,size_t bytes){
 if(fread(buf,1,bytes,sourcePipe)!=bytes)fail("Incomplete pipe input");
}
void writeExact(const void* buf,size_t bytes){
 if(fwrite(buf,1,bytes,sinkPipe)!=bytes||fflush(sinkPipe))fail("Pipe closed");
}
D alloc(size_t size,bool upload=false){
 D ptr=0;call("cuMemAlloc_v2",&ptr,size);
 if(upload){
  std::vector<unsigned char> bytes(size);readExact(bytes.data(),size);
  call("cuMemcpyHtoD_v2",ptr,bytes.data(),size);
 }else call("cuMemsetD8_v2",ptr,0u,size);
 return ptr;
}
