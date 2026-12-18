// Evolution backend. Each thread owns one postsynaptic neuron and all its
// incoming edges. Only spike history and local state enter the learning rule.
using U=unsigned int;
using B=unsigned char;
struct Cell {
 double voltage,trace,rate,threshold,resources,facilitation;
 U rest,life;
};
struct Link { double change,slow; U source,original; };
__device__ U mix(U x){
 x=(x^(x>>16))*0x7feb352du;x=(x^(x>>15))*0x846ca68bu;return x^(x>>16);
}
__device__ double clip(double v,double a,double b){return v<a?a:v>b?b:v;}
extern "C" __global__ void birth(Cell* cells,Link* links,const U* source,B* prev,B* next,U slot,U n,U edges){
 const U i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i<edges)links[slot*edges+i]={0.,0.,source[i],source[i]};
 if(i<n){
  cells[slot*n+i]={0.,0.,0.,1.,1.,0.,0,0};
  prev[slot*n+i]=next[slot*n+i]=0;
 }
}
#ifdef ACTIVE_EDGES
// The bits refer to incoming CSR slots. Original presynaptic rows scatter
// events into this index. Rewired postsynaptic rows always use the full path.
extern "C" __global__ void mark(const U* outgoing,const U* edgeIndex,const B* prev,
 U* bits,U n,U words,const double* genes){
 const U i=blockIdx.x*blockDim.x+threadIdx.x,f=blockIdx.y;
 if(i>=n||!genes[5*f]||!prev[f*n+i])return;
 for(U p=outgoing[i];p<outgoing[i+1];++p){
  const U edge=edgeIndex[p];
  atomicOr(bits+f*words+(edge>>5),1u<<(edge&31));
 }
}
#endif
// One neural step = 10 ms. The previous tick's events arrive after one step.
// Trace values here exclude that tick, so simultaneous spikes don't pair.
extern "C" __global__ void live(const U* row,const U* source,const double* weight,
 const unsigned short* sensor,const B* motor,Cell* cells,Link* links,
 const B* prev,B* next,const double* rates,U* counts,const double* genes,
 U n,U edges,U step,U seed,U fixed
#ifdef ACTIVE_EDGES
 ,const U* bits,U words,B* rewired
#endif
 ){

 const U i=blockIdx.x*blockDim.x+threadIdx.x,f=blockIdx.y;
 if(i>=n)return;
 const U j=f*n+i,base=f*n;
 Cell& post=cells[j];
 const double* dna=genes+f*5;
 U* stats=counts+f*16;
 next[j]=0;
 if(!dna[0])return;
 const bool fired=prev[j];
 const U a=row[i],b=row[i+1];
 const bool scale=!fixed&&post.life>0&&post.life%50==0;
 const double meta=dna[0]/(1.+6.*post.rate);
 double v=post.voltage,total=0.,budget=0.;
 U positives=0;
 for(U k=a;k<b;k++){
#ifdef ACTIVE_EDGES
  // Never skip post-spike depression, homeostatic scaling, or structural changes.
  if(!scale&&!fired&&!rewired[j]){
   U page=k>>5;
   U mask=bits[f*words+page] & (0xffffffffu<<(k&31));
   while(!mask&&((page+1)<<5)<b)mask=bits[f*words+(++page)];
   if(!mask)break;
   k=(page<<5)+__ffs(mask)-1;
   if(k>=b)break;
  }
#endif
  Link& l=links[f*edges+k];
  const U p=base+l.source;
  const bool spike=prev[p];
  if(!spike&&!fired&&!scale)continue;
  const Cell& pre=cells[p];
  double w=weight[k];
  if(spike)v+=w*(1.+l.change)*(fixed?1.:pre.resources*(1.+pre.facilitation));
  if(fixed)continue;
  double dw=0.;
  if(w>0.){
   dw=meta*((fired?pre.trace:0.)-(spike?1.04*post.trace:0.));
  }else if(w<0.){
   // Inhibitory magnitude, symmetric spike pairing and presynaptic depression.
   dw=meta*.45*((fired?pre.trace:0.)+(spike?post.trace-.06:0.));
  }
  if(dw!=0.){
   l.change=clip(l.change+dw,-.45,.45);
   atomicAdd(stats+(w<0.?11:dw>0.?9:10),1u);
  }
  if(scale){
   // Slowly consolidate persistent shifts; labile changes leak toward them.
   l.slow+=.005*(l.change-l.slow);
   l.change+=dna[3]*(l.slow-l.change);
   if(w>0.){positives++;budget+=w;total+=w*(1.+l.change);}
  }
 }
 if(scale&&positives>1&&total>0.){
  const double ratio=1.+.12*(budget/total-1.);
  for(U k=a;k<b;k++)if(weight[k]>0.){
   Link& l=links[f*edges+k];
   l.change=clip((1.+l.change)*ratio-1.,-.45,.45);
  }
 }
 // Sparse pruning: replace a weak, silent excitatory input only with an
 // active two-hop excitatory source. Candidate search reads immutable CSR.
 if(scale&&post.life>=500&&post.life%500==0&&positives>=3&&post.rate>.0005){
  U hash=mix(j^step^seed);
  if((hash&255)<dna[4]*256.){
   U weak=b;
   for(U k=a;k<b;k++){
    const Link& l=links[f*edges+k];
    if(weight[k]>0.&&weight[k]<=.04&&cells[base+l.source].rate<1.e-5&&l.change<=.005
       &&(weak==b||weight[k]<weight[weak]))weak=k;
   }
   if(weak!=b)for(U attempt=0;attempt<12;attempt++){
    hash=mix(hash+attempt+1);
    U mid=source[a+hash%(b-a)];
    if(row[mid]==row[mid+1])continue;
    U edge=row[mid]+mix(hash)%(row[mid+1]-row[mid]),candidate=source[edge];
    if(candidate==i||weight[edge]<=0.||cells[base+candidate].rate<.001)continue;
    bool duplicate=false;
    for(U k=a;k<b;k++)if(links[f*edges+k].source==candidate)duplicate=true;
    if(!duplicate){
#ifdef ACTIVE_EDGES
      rewired[j]=1;
#endif
      links[f*edges+weak]={0.,0.,candidate,source[weak]};atomicAdd(stats+12,1u);break;}
   }
  }
 }
 if(post.rest)--post.rest;
 else{
  v=clip(v*dna[1],-1.,1.e6);
  const double p=rates[f*1312+sensor[i]];
  if(p>0.&&double(mix(j^(step*0x9e3779b9u)^seed))*0x1p-32<p*.24)v+=1.1;
  if(v>=post.threshold){
   v=0.;post.rest=9;next[j]=1;
   atomicAdd(stats,1u);if(motor[i])atomicAdd(stats+((motor[i]-1)%8)+1,motor[i]>8?65536u:1u);
  }
 }
 post.voltage=v;
}
extern "C" __global__ void history(Cell* cells,const B* prev,const double* genes,U n,U fixed){
 const U j=blockIdx.x*blockDim.x+threadIdx.x;
 if(j>=n||fixed)return;
 const double* dna=genes+blockIdx.y*5;
 if(!dna[0])return;
 const U i=blockIdx.y*n+j;
 Cell& c=cells[i];const double fire=prev[i];
 c.trace=.6065306597126334*(c.trace+fire);
 c.rate+=.004*(fire-c.rate);
 c.resources=clip(c.resources+.08*(1.-c.resources)-fire*dna[2]*c.resources,.55,1.);
 c.facilitation=clip(.87*c.facilitation+.018*fire,0.,.12);
 // Intrinsic excitability adapts slowly outside a broad firing band.
 if(c.rate>.04)c.threshold+=.00008;
 if(c.rate<.0005)c.threshold-=.000008;
 c.threshold=clip(c.threshold,.89,1.08);
 ++c.life;
}
extern "C" __global__ void audit(const Link* links,const double* weight,U* out,U edges){
 U i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i>=edges)return;
 const Link& l=links[blockIdx.y*edges+i];
 U* a=out+blockIdx.y*16;
 if(l.change>1.e-5||l.change< -1.e-5)atomicAdd(a+13,1u);
 if(l.slow>1.e-6||l.slow< -1.e-6)atomicAdd(a+14,1u);
 if(!(l.change>=-.45&&l.change<=.45)||!(l.slow>=-.45&&l.slow<=.45)||l.source>=139255)atomicAdd(a+15,1u);
}
