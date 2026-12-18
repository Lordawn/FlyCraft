// Compiled after evolution.cu. No wiring patch is applied after the first tick.
// Link.original is otherwise always a source index < 139255. Values starting
// at 200000 are a private tag for an inherited relative weight offset.
struct Patch { int kind,index,value,row; };
__device__ double birthOffset(const Link& l){
 return l.original>=200000u?(int(l.original)-300000)*1.e-6:0.;
}
extern "C" __global__ void develop(Cell* cells,Link* links,B* rewired,
 const Patch* patches,U count,U slot,U n,U edges){
 const U i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i>=count)return;
 const Patch t=patches[i];
 if(t.kind==0){
  Link& l=links[slot*edges+t.index];
  l.change=l.slow=t.value*1.e-6;
  l.original=300000+t.value;
 }else if(t.kind==1){
  cells[slot*n+t.index].threshold=1.+t.value*1.e-6;
 }else{
  links[slot*edges+t.index].source=t.value;
  rewired[slot*n+t.row]=1;
 }
}
// Verify on device by reading back every touched element, not just patch counts.
extern "C" __global__ void verifyBirth(const Cell* cells,const Link* links,const B* rewired,
 const Patch* patches,U count,U slot,U n,U edges,U* errors){
 const U i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i>=count)return;
 const Patch t=patches[i];
 bool ok=false;
 if(t.kind==0){
  const Link& l=links[slot*edges+t.index];
  ok=l.change==t.value*1.e-6&&l.slow==l.change&&birthOffset(l)==l.change;
 }else if(t.kind==1){
  ok=cells[slot*n+t.index].threshold==1.+t.value*1.e-6;
 }else{
  ok=links[slot*edges+t.index].source==t.value&&rewired[slot*n+t.row]==1;
 }
 if(!ok)atomicAdd(errors,1u);
}
extern "C" __global__ void relativeAudit(const Link* links,const double*,U* out,U edges){
 const U i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i>=edges)return;
 const Link& l=links[blockIdx.y*edges+i];
 U* a=out+blockIdx.y*16;
 const double start=birthOffset(l);
 if(fabs(l.change-start)>1.e-5)atomicAdd(a+13,1u);
 if(fabs(l.slow-start)>1.e-6)atomicAdd(a+14,1u);
 if(!(l.change>=-.45&&l.change<=.45)||!(l.slow>=-.45&&l.slow<=.45)||l.source>=139255)atomicAdd(a+15,1u);
}
