#include <cstring>
// Per-tick interchange. The device remains the sole authority for physics;
// send current physical state, never a guessed sensor or a target command.
struct Snapshot{
 std::vector<Body> bodies;
 std::vector<DeltaCell> changes;size_t cellBytes=0;
 std::vector<R> rates,data;R* packet=nullptr;double packMs=0.,inputBytes=0.;
 Snapshot(U q):bodies(q),rates(q*1440){data.reserve(85000);call("cuMemHostAlloc",&packet,size_t(8000000),0u);}
 ~Snapshot(){call("cuMemFreeHost",packet);}
 void exchange(Task& a,P stream){
  auto start=std::chrono::steady_clock::now();
  World s={};download(&s,a.world,1);if(s.failed)fail("GPU invariant",s.failed);
  download(bodies.data(),a.body,a.qty);U countCells;download(&countCells,&a.changes->n,1);
  if(countCells>4096)fail("delta overflow");
  changes.resize(countCells);
  if(countCells)download(changes.data(),a.changes->entries,countCells);
  cellBytes+=sizeof(DeltaCell)*countCells;
  std::sort(changes.begin(),changes.end(),[](const DeltaCell& a,const DeltaCell& b){return a.id<b.id;});
  data.clear();
  auto put=[&](auto... values){(data.push_back(R(values)),...);};
  put(s.tick+1,s.night,s.np);
  for(auto& b:bodies){
   U loaded=b.tool.type||b.hand;
   const R yaw=b.signal[REST]?0.:fmin(3.,fmax(-3.,(b.trace[RIGHT]*.83-b.trace[LEFT])*2.7));
   put(b.x,b.z,b.y,b.angle,b.speed,b.vy,b.energy,b.hp,b.hunger,0.,b.gut,b.pain,b.previous,b.secretion,b.carrying.start,b.eggOffset,b.generation,b.job,loaded,yaw,b.signal[DESCEND]?0.:fmin(1.,b.trace[LIFT]),b.life);for(U j=0;j<20;j++)put(b.vocal[j]);
   U contents=0;for(U n=1;n<=Seed;n++)if(b.tool.items[n])contents=n;
   put(b.hand?b.hand:b.tool.type,contents,contents?b.tool.items[contents]:0);
   if(a.field)put(b.pedigree.sex,b.pedigree.source,b.pedigree.id,b.pedigree.mother,b.pedigree.father);
  }
  for(auto& m:s.mobs)put(m.x,m.z,m.y,m.dir,m.phase,m.hp);
  for(U j=0;j<s.np;j++){auto& p=s.pulses[j];put(p.x,p.z,p.power,p.y,p.tick,p.solid);}
  for(auto& change:changes){
   U k=change.id;auto& c=change.cell;
   put(k,c.height,c.natural,c.tree,c.wet,c.node,c.fruit,c.farm,c.meat,c.crop,c.irrigated,c.cleared,c.stack,c.fence,c.gate,c.station.type,c.station.ready,c.station.product,c.station.items[Water]);
   U mask=0;for(U n=1;n<=Rod;n++)if(c.loose[n])mask|=1u<<n;
   put(mask,c.loose[Food],c.loose[Meat]);
   const Tool& v=c.station;
   put(c.slab,c.rim,c.part,c.productCount,c.package.type,v.fire,v.charge,v.firing);
   for(U j=0;j<4;j++)put(v.bin[j],v.qty[j]);
   put(c.loose[Timber],c.loose[Rock],c.loose[Board],c.loose[Rod],c.placed);
  }
  packMs+=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
  printf("{\"frame\":%u,\"length\":%zu}\n",s.tick+1,data.size());
  writeExact(data.data(),data.size()*8);
  U count;readExact(&count,4);if(count>1000000||count<4244+358*a.qty+14000)fail("packet size");
  readExact(packet,count*8);inputBytes+=count*8;
  // Validate variable length offsets before device dereference.
  const U base=4244+358*a.qty;
  auto env=packet+base;
  const U total=count-base,limit=U(env[5]);
  if(limit<4647+74*a.qty||limit>total-14000||env[1]>1||env[3]>1||env[4]>(limit-4647-74*a.qty)/2)fail("bad sensor header");
  for(U j=0;j<env[4];j++)if(!(env[4647+74*a.qty+2*j]>=0&&env[4647+74*a.qty+2*j]<8*50700))fail("field injection index");
  for(U j=0;j<a.qty;j++){
   R* p=env+4231+j*74;
   for(U side=0;side<2;side++)if(!(p[7+2*side]>=4647+74*a.qty && p[7+2*side]+64<=limit && p[8+2*side]==64))fail("odor vector");
   if(!(p[11]+5*p[12]<=limit))fail("sound list");
   for(U k=0;k<p[12];k++){
    R band=env[U(p[11])+5*k+3];if(!(band>=0&&band<=15))fail("invalid acoustic band");
   }
  }
  call("cuMemcpyHtoDAsync_v2",(D)a.packet,packet,size_t(count)*8,stream);
 }
};
