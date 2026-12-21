// v3: voice members have no motor-counter index. The 20-element table is
// authoritative; no inference from channel zero or from spiking activity.
constexpr U VOICE_ROLE=255u;
static_assert(C<VOICE_ROLE,"voice tag must not collide with any action");
__device__ inline bool maskedNative(U from,U to){
 return from && to && !(from==VOICE_ROLE && to==VOICE_ROLE);
}
// Cached credit can outlive a pairing. Use the recipient's own input rows,
// not the sparse propagation layout (which repacks a.index and a.dst).
__device__ inline bool cachedMasked(Task& a,U f,U e){
 const U pre=a.channel[f*N+a.src[e]];
 if(!pre)return false;
 U lo=0,hi=N;
 while(lo+1<hi){
  const U m=(lo+hi)/2;
  if(a.row[m]<=e)lo=m;else hi=m;
 }
 return maskedNative(pre,a.channel[f*N+lo]);
}
__device__ bool coupled(U a,U b){
 return (a==SECRETE&&b==MATING_OPEN)||(a==MATING_OPEN&&b==SECRETE);
}
KERNEL(resetOverlay){
 U f=blockIdx.y;
 if(!a.body[f].dead)return;
 for(U i=blockIdx.x*T+threadIdx.x;i<overlayWords;i+=gridDim.x*T)a.xReady[f*overlayWords+i]=0;
}
// Immutable during a round. Low 17 bits hold a one-based structural edge,
// bit 17 an incoming overlay flag, and bits 18..29 a sensory address + 1.
static_assert(GROW*32u < (1u<<17));
KERNEL(indexInputs){
 U j=blockIdx.x*T+threadIdx.x;
 if(j>=a.n)return;
 // During field tests a.qty includes spare bodies; indexInputs sees founder neurons only.
 if(j<(a.n/N)*20u)a.channel[(j/20u)*N+a.voice[j]]=VOICE_ROLE;
 U port=a.port[j];
 a.heads[j]|=(U(a.xr[j]!=a.xr[j+1])<<17)|((port==65535?0u:port+1u)<<18);
}
KERNEL(fire){
 World& s=*a.world;
 U t=s.tick*5+sub+1;
 U p=blockIdx.x*T+threadIdx.x;
 if(p>=a.n||(a.field&&a.body[p/N].dead))return;
 {
  U j=p;
  U f=j/N,i=j%N;
  U source=a.field?a.body[f].pedigree.source:f,ref=source*N+i;
  // Dispatch and integration run in separate kernels. The upper bit
  // flags queued native pages; the lower 31 bits hold the exact refractory deadline.
  // At most 1,000,000 ticks * 5 substeps + 10, including frozen runs.
  R v=a.v[j];const U state=a.until[j],until=state&0x7fffffffu;
  // All retained, non-refractory neurons receive independent counter noise.
  const bool pending=(state>>31)!=0;
  const U inputs=a.heads[ref],bud=inputs&0x1ffffu;
  if(pending){a.until[j]=until;
  U start=a.row[i],lo=a.offset[i]+a.words*f,hi=a.offset[i+1]+a.words*f;
  for(U page=lo;page<hi;page++){
   U m=a.bits[page];if(!m)continue;
   a.bits[page]=0;
   while(m){
    U k=start+32*(page-lo)+__ffs(m)-1;
    v+=a.w[source*a.e+k];m&=m-1;
   }
  }
  }
  // Sparse side edges transmit only real readout spikes, one neural substep later.
  if(t>1&&(inputs&0x20000u)){
   U startX=a.xr[ref],endX=a.xr[ref+1];
   for(U first=startX;first<endX;first+=32){
    U bits=~0u;
    if(a.xReady){
     U address=f*overlayWords+a.xOffset[ref]+(first-startX)/32;
     bits=a.xReady[address];if(!bits)continue;
     a.xReady[address]=0;
    }
    while(bits){
     U k=first+__ffs(bits)-1;bits&=bits-1;if(k>=endX)break;
   if(a.lastFire[a.field?f*N+a.xs[k]%N:a.xs[k]]==t-1){
    v+=a.xw[k];
    if(coupled(a.channel[ref],a.channel[a.xs[k]])){
     atomicAdd(a.channel[ref]==MATING_OPEN?&s.secreteToOpen:&s.openToSecrete,1u);
    }
    if(a.isKC[ref]){atomicAdd(&s.kcTransmissions,1u);atomicAdd(&s.kcByGroup[a.isKC[ref]-1],1u);}
   }
  }
   }
  }
  // New edges read real spikes at a delay of one substep.
  for(U link=bud;link;link=a.buds[link-1].next){
   const Bud& syn=a.buds[link-1];
   if(t>1&&a.lastFire[f*N+syn.pre]==t-1)v+=syn.weight;
  }
  if(t>=until){
   const U noise=mix(mix(j^0x708c4b31u)^mix(t+0x6a09e667u)^mix(a.seed^0xc2b2ae35u));
   const R perturbation=.01*((R(noise)+.5)*0x1p-31-1.);
   v=fmax(-1.,v*.935+perturbation);
   U port=inputs>>18;R prob=port?a.rates[f*1440+(port-1)]:0.;
   if(prob>0.&&R(mix(j^((t-1)*0x9e3779b9u)^a.seed))*0x1p-32<prob*.24)v+=1.1;
   if(v>=1.){
    if(a.learn){
     a.stampRound[j]=(a.body[f].generation<<16)|t;
     for(U link=bud;link;link=a.buds[link-1].next){
      Bud& syn=a.buds[link-1];
      U before=a.lastFire[f*N+syn.pre];
      if(before&&t>before&&t-before<=9)syn.hits++;
     }
    }
    v=0.;a.until[j]=t+10;
    a.spikes[atomicAdd(&s.spikes,1u)]=j;
    a.spikesTotal[j]++;U top=a.top[j]++;a.hist[(top%H)*a.n+j]=t;
    U ch=a.channel[ref];
    if(ch && ch<C){atomicAdd(&a.body[f].count[ch],1u);atomicMax(&a.body[f].read[ch],t);}
    U *d=a.digest+4*s.tick;
    atomicAdd(d,1u);atomicXor(d+1,mix(j*5+sub));atomicAdd(d+2,mix(j*5+sub+31337));
   }
  }else if(!a.all&&v>=1.&&!a.always[i]){
   a.spikes[atomicAdd(&s.spikes,1u)]=j|0x80000000u;
  }
  a.v[j]=v;
 }
}
KERNEL(dispatch){
 if(threadIdx.x)return;
 World& s=*a.world;s.work=0;s.events=s.spikes;s.spikes=0;
}
__device__ void queue(Task& a,World& s,U j,U t){
 if(!a.all)atomicOr(a.stamp+j/32,1u<<(j%32));
}
// Only fired cells traverse outgoing edges. Each target owns whole 32-bit
// pages so sparse gathers consume a stable increasing edge order.
KERNEL(prop){
 World& s=*a.world;U lane=threadIdx.x%32,t=s.tick*5+sub+1;
 for(U z=(blockIdx.x*T+threadIdx.x)/32;z<s.events;z+=gridDim.x*T/32){
  U j=a.spikes[z];
  if(j>>31){if(!lane)queue(a,s,j&0x7fffffffu,t);continue;}
  U i=j%N,f=j/N;if(!lane)a.lastFire[j]=t;
  const U map=(a.field?a.body[f].pedigree.source:f)*N,pre=a.channel[map+i];
  if(a.xReady)for(U k=a.xOut[map+i]+lane;k<a.xOut[map+i+1];k+=32){
   U bit=a.xBit[k];
   atomicOr(a.xReady+f*overlayWords+bit/32,1u<<(bit%32));
  }
  for(U k=a.out[i]+lane;k<a.out[i+1];k+=32){
   U e=a.index[k],v=a.dst[e],b=e-a.row[v];
   if(pre && maskedNative(pre,a.channel[map+v]))continue;
   U bit=1u<<(b&31);
   U prev=atomicOr(a.bits+f*a.words+a.offset[v]+b/32,bit);
   if(!prev)atomicOr(a.until+f*N+v,0x80000000u);
  }
 }
}
__device__ int spike(Task& a,U j,U index){return int(a.hist[(index%H)*a.n+j]);}
__device__ R eligibility(Task& a,U pre,U post,int lo,int hi,int end,bool death){
 U m=a.top[pre],n=a.top[post];
 if(!m||spike(a,pre,m-1)<lo)return 0.;
 int pt[20],count=0;
 for(U z=0;z<n&&z<H;z++){
  int t=spike(a,post,n-1-z);if(t<lo)break;
  if(t<=hi)pt[count++]=t;
 }
 R sum=0.;
 // Nearest predecessor before each post, then nearest successor in reverse order.
 for(int dir=1;dir>=-1;dir-=2){
  for(int r=0;r<count;r++){
   int t=pt[dir>0?count-1-r:r],best=10;
   for(U z=0;z<m&&z<H;z++){
    int u=spike(a,pre,m-1-z);
    if(u<lo||u<t-9)break;
    int lag=(t-u)*dir;
    if(u<=hi&&lag>=1&&lag<best)best=lag;
   }
   if(best<10){
    R decay=a.decay[(death?210:10)+end-(dir>0?t:t+best)];
    sum+=decay*a.decay[best]*(dir>0?1.:-.6);
   }
  }
 }
 return tanh(sum);
}
KERNEL(trace){
 U f=blockIdx.y;Body& b=a.body[f];
 if(sub>=b.nev)return;
 Event ev=b.ev[sub];
 if(ev.cache<0||!ev.anchor||(ev.gain==0.&&!ev.cache))return;
 bool labor=sustained(ev.kind)&&b.anchorCount>1;
 bool death=ev.kind==DEATH;
 U tid=threadIdx.x,block=blockIdx.x,off=f*a.e;
 int lo=max(1,ev.anchor-(death?199:99)),hi=ev.anchor;
 R p=0.,q=0.;
 U lane=tid%32;
 for(U group=block*T+(tid-lane);group<N;group+=gridDim.x*T){
  U j=f*N+group+lane;
  U top=(group+lane<N)?a.top[j]:0;
  U active=__ballot_sync(0xffffffff,top&&spike(a,j,top-1)>=lo);
  while(active){
   U v=group+__ffs(active)-1,post=f*N+v;
   active&=active-1;
   for(U k=a.row[v]+lane;k<a.row[v+1];k+=32){
   R w=a.base[k];if(w==0.||maskedNative(a.channel[f*N+a.src[k]],a.channel[post]))continue;
   R x=0.;
   if(labor){
    // One credit per completed job. Each distinct motor refresh has an equal window.
    for(U h=0;h<b.anchorCount;h++){
     int end=int(b.anchors[h]);
     x+=eligibility(a,f*N+a.src[k],post,max(1,end-99),end,end,false);
    }
    x/=R(b.anchorCount);
   }else x=eligibility(a,f*N+a.src[k],post,lo,hi,ev.end,death);
   if(x==0.)continue;
   U slot=off+atomicAdd(a.sizes+f,1u);
   a.edges[slot]=k;a.score[slot]=x;
   if(w>0.)p+=fabs(x);else q+=fabs(x);
   }
  }
 }
 __shared__ R pp[T],qq[T];
 pp[tid]=p;qq[tid]=q;__syncthreads();
 for(U d=T/2;d;d>>=1){
  if(tid<d){pp[tid]+=pp[tid+d];qq[tid]+=qq[tid+d];}
  __syncthreads();
 }
 if(!tid){a.pos[f*L+block]=pp[0];a.neg[f*L+block]=qq[0];}
}
KERNEL(update){
 U f=blockIdx.y;if(sub>=a.body[f].nev)return;
 Event ev=a.body[f].ev[sub];int bank=abs(ev.cache)-1;
 U total=ev.cache<0?a.world->cacheSize[bank]:a.sizes[f];
 if(ev.cache>0&&blockIdx.x==0&&threadIdx.x==0)a.world->cacheSize[bank]=total;
 if(ev.cache&&total>CAP){if(!threadIdx.x)atomicExch(&a.world->failed,2u);return;}
 if(!total||(ev.gain==0.&&ev.cache<=0))return;
 U tid=threadIdx.x,off=f*a.e;
 __shared__ R pp[T],qq[T];
 pp[tid]=tid<gridDim.x?a.pos[f*L+tid]:0.;qq[tid]=tid<gridDim.x?a.neg[f*L+tid]:0.;__syncthreads();
 for(U d=T/2;d;d>>=1){
  if(tid<d){pp[tid]+=pp[tid+d];qq[tid]+=qq[tid+d];}
  __syncthreads();
 }
 U count=0,up=0,down=0;
 for(U i=blockIdx.x*T+tid;i<total;i+=gridDim.x*T){
  U j=off+(ev.cache<0?a.keys[bank*CAP+i]:a.edges[off+i]);
  if(ev.cache<0 && cachedMasked(a,f,j-off))continue;
  R w=a.base[j-off],m=fabs(w),prev=a.w[j],sign=w<0.?-1.:1.;
  R x=ev.cache<0?a.saved[bank*CAP+i]:a.score[off+i]/fmax(1.,(w<0.?qq[0]:pp[0])/128.);
  if(ev.cache>0){a.keys[bank*CAP+i]=j-off;a.saved[bank*CAP+i]=x;}
  if(ev.gain==0.)continue; // Keep deferred reproductive traces, never credit zero gain.
  R delta=ev.gain*m*x*(w<0.?1./3.:1.);
  R val=sign*fmax(m*.75,fmin(m*1.25,sign*(prev+delta)));
  if(val==prev)continue;
  a.w[j]=val;count++;
  if(w<0.){if(val<prev)up++;else down++;}
 }
 for(int d=16;d;d/=2){
  count+=__shfl_down_sync(0xffffffff,count,d);
  up+=__shfl_down_sync(0xffffffff,up,d);
  down+=__shfl_down_sync(0xffffffff,down,d);
 }
 if(!(tid%32)&&count){
  if(ev.operation)atomicAdd(measureOp(a,f,ev.operation)+Writes,count);
  if(!atomicExch(&a.body[f].ev[sub].credited,1u)){if(ev.operation)atomicAdd(measureOp(a,f,ev.operation)+Credited,1u);atomicAdd(&a.flow[f*48+ev.kind].credit,1u);atomicAdd(ev.kind==DEATH?&a.world->negatives:&a.world->positives,1u);}
  atomicAdd(&a.world->updates,(unsigned long long)count);
  atomicAdd(&a.world->up,(unsigned long long)up);
  atomicAdd(&a.world->down,(unsigned long long)down);
 }
}


KERNEL(clearEvent){if(threadIdx.x<a.qty)a.sizes[threadIdx.x]=0;}
