// The simulation kernel uses a private FP64 base-weight array per slot.
// Zero base means no edge. No pulse or amplitude is converted to an integer.
struct BirthEdit { U kind,index,src,row; double value; };
extern "C" __global__ void develop(Cell* cells,Link* links,B* rewired,
 const BirthEdit* edits,U count,U slot,U n,U edges,double* weights){
 const U i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i>=count)return;
 const BirthEdit t=edits[i];
 if(t.kind==1){cells[slot*n+t.index].threshold=t.value;return;}
 weights[slot*edges+t.index]=t.value;
 if(t.kind==2){
  links[slot*edges+t.index].source=t.src;
  rewired[slot*n+t.row]=1;
 }
}
extern "C" __global__ void verifyBirth(const Cell* cells,const Link* links,const B* rewired,
 const BirthEdit* edits,U count,U slot,U n,U edges,const double* weights,U* counters){
 const U i=blockIdx.x*blockDim.x+threadIdx.x;
 U sum=(i<edges&&weights[slot*edges+i]!=0.);
 for(U d=16;d;d>>=1)sum+=__shfl_down_sync(0xffffffff,sum,d);
 if((i&31)==0&&sum)atomicAdd(counters+1,sum);
 if(i>=count)return;
 const BirthEdit t=edits[i];
 bool ok=t.kind==1?cells[slot*n+t.index].threshold==t.value:
  (weights[slot*edges+t.index]==t.value&&links[slot*edges+t.index].source==t.src);
 if(t.kind==2)ok=ok&&rewired[slot*n+t.row];
 if(!ok)atomicAdd(counters,1u);
}
