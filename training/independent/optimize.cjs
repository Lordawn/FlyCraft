const fs=require('fs'),assert=require('assert/strict'),cp=require('child_process')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r','')
const [name,k]=process.argv.slice(2)
assert(['packed','sparse','fusion'].includes(name))
const packet=name==='sparse',fusion=name!=='packed'
let host=read('host.cpp').replace('training/independent/general.ptx','training/independent/'+name+'-general.ptx').replace('training/independent/staged.ptx','training/independent/'+name+'-staged.ptx')
cp.execFileSync(process.execPath,['kernel.cjs',k])
let s=read('kernel.cu')
function sub(a,b){assert(s.includes(a),a);s=s.replaceAll(a,b)}
function cpp(a,b){assert(host.includes(a),a);host=host.replaceAll(a,b)}
// Repurpose the same two read-only arrays after all twelve uploads are checked.
cpp(' const U capacity=ticks;',` gate->arrive_and_wait();
 if(slot==0){
  std::vector<U> edges(e),dst(e),dest(e),row(N+1),offset(N+1);
  download(edges.data(),a.index,e);download(dst.data(),a.dst,e);
  download(row.data(),a.row,N+1);download(offset.data(),a.offset,N+1);
  for(U j=0;j<e;j++){
   U edge=edges[j],v=dst.at(edge);
   if(v>=N||edge<row[v]||edge>=row[v+1])fail("edge order");
   dest[j]=v;
   edges[j]=32*offset[v]+edge-row[v];
   if(edges[j]/32>=a.words)fail("packed address");
  }
  call("cuMemcpyHtoD_v2",(D)a.index,edges.data(),size_t(e)*4);
  call("cuMemcpyHtoD_v2",(D)a.dst,dest.data(),size_t(e)*4);
  download(dst.data(),a.index,e);if(dst!=edges)fail("address verification");
  download(dst.data(),a.dst,e);if(dst!=dest)fail("target verification");
 }
 gate->arrive_and_wait();
 const U capacity=ticks;`)
sub('U e=a.index[k],v=a.dst[e],b=e-a.row[v];','U v=a.dst[k],b=a.index[k];')
sub('a.bits+f*a.words+a.offset[v]+b/32','a.bits+f*a.words+b/32')
if(fusion){
 cpp('a.sizes=mem<U>(q);','a.sizes=mem<U>(q*MAXE);')
 cpp('run(clear,1);','')
 sub('a.sizes+f,1u','a.sizes+sub*a.qty+f,1u')
 sub('a.world->cacheSize[bank]:a.sizes[f]','a.world->cacheSize[bank]:a.sizes[sub*a.qty+f]')
 sub('KERNEL(act){','KERNEL(act){\n for(U i=threadIdx.x;i<MAXE*a.qty;i+=T)a.sizes[i]=0;')
 cpp('run(active,(cap*1440+T-1)/T);run(sense,1);','run(sense,(cap*1440+T-1)/T);')
 sub('KERNEL(sense){',`KERNEL(sense){
 U ix=blockIdx.x*T+threadIdx.x;
 if(ix<a.qty*1440&&a.rates[ix]!=0.)atomicOr(a.active+ix%1440,1u);
 if(blockIdx.x)return;`)
}
if(packet){
 // Header is an epoch-tagged GPU lookup. Sparse triples point into the unchanged box list.
 cpp('#include "../general/snapshot.h"','#include "sparse-snapshot.h"')
 let snap=read('../general/snapshot.h').replace('358*a.qty+14000','358*a.qty+1').replace('limit>total-14000','limit>=total')
 snap=snap.replace('  call("cuMemcpyHtoDAsync_v2"',`  const R *bins=env+limit;U m=U(bins[0]);
  if(m>7000||1+3*m>total-limit)fail("sparse bins");
  for(U j=0;j<m;j++){
   const R* v=bins+1+3*j;
   if(!(v[0]>=0&&v[0]<7000&&v[1]>=1+3*m&&v[2]>=0&&v[1]+v[2]<=total-limit))fail("sparse bounds");
  }
  call("cuMemcpyHtoDAsync_v2"`)
 fs.writeFileSync('sparse-snapshot.h',snap)
 cpp('a.packet=mem<R>(1000000)','a.packet=mem<R>(1000000+14000)')
 cpp('auto tick=[&](){','P expand=kernel("expandBins");auto tick=[&](){run(expand,16);')
 cpp('zero(a.trial,','zero(a.packet+1000000,14000);zero(a.trial,')
 sub('KERNEL(rays){',`KERNEL(expandBins){
  R* env=a.packet+4244+358*a.qty;
  R* src=env+U(env[5]);
  U* table=(U*)(a.packet+1000000);
  for(U j=blockIdx.x*T+threadIdx.x;j<U(src[0]);j+=gridDim.x*T){
   U id=U(src[1+3*j]);
   table[3*id]=a.world->tick+1;table[3*id+1]=U(src[2+3*j]);table[3*id+2]=U(src[3+3*j]);
  }
}
KERNEL(rays){`)
 sub('U count=U(base[id*2+1]),first=U(base[id*2]);',`U* entry=(U*)(packet+1000000)+3*id;
   if(type&&entry[0]!=a.world->tick+1)continue;
   U count=type?entry[2]:U(base[id*2+1]),first=type?entry[1]:U(base[id*2]);`)
}
fs.writeFileSync('kernel.cu',s)
fs.writeFileSync(name+'.cpp',host)
