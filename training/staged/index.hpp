// Precompute the transpose of only the artificial overlay. Preserve the
// incoming CSR order by using a bit position relative to each target.
template<class V> V* mirrorArray(const std::vector<V>& values){
 V* device=mem<V>(values.size());
 call("cuMemcpyHtoD_v2",(D)device,values.data(),values.size()*sizeof(V));
 std::vector<V> back(values.size());download(back.data(),device,values.size());
 if(back!=values)fail("overlay index round-trip");
 return device;
}
void indexOverlay(Task& a,U founders,U edges){
 const U n=founders*N;
 std::vector<U> row(n+1),src(edges),offset(n),out(n+1),bit(edges);
 download(row.data(),a.xr,n+1);download(src.data(),a.xs,edges);
 for(auto u:src){if(u>=n)fail("overlay index");out[u+1]++;}
 for(U i=1;i<=n;i++)out[i]+=out[i-1];
 auto head=out;
 for(U f=0;f<founders;f++){
  U at=0;
  for(U u=f*N;u<(f+1)*N;u++){
   offset[u]=at;
   for(U e=row[u];e<row[u+1];e++){
    if(src[e]/N!=f)fail("cross-world edge");
    bit[head[src[e]]++]=at*32+e-row[u];
   }
   at+=(row[u+1]-row[u]+31)/32;
  }
  if(at>overlayWords)fail("overlay mask capacity");
 }
 a.xOffset=mirrorArray(offset);a.xOut=mirrorArray(out);a.xBit=mirrorArray(bit);
 a.xReady=mem<U>(overlayWords*a.qty);
}
