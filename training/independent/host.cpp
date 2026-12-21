#include "../general/stream.hpp"
#include <thread>
#include <algorithm>
#include <cstdarg>
static void response(const char* fmt,...){
 va_list a;va_start(a,fmt);vfprintf(sinkPipe,fmt,a);va_end(a);
}
#define printf response
#include <fstream>
#include <string>
#include <chrono>
#include <cmath>
#include "../course/funnel.h"
#include "shared.h"
static void compile(const char *dll){
 HMODULE lib=LoadLibraryExA(dll,nullptr,LOAD_WITH_ALTERED_SEARCH_PATH);
 if(!lib)fail("NVRTC DLL",GetLastError());
 auto sym=[&](const char* s){auto f=GetProcAddress(lib,s);if(!f)fail(s);return f;};
 auto text=[](const char* f){std::ifstream in(f);if(!in)fail(f);return std::string(std::istreambuf_iterator<char>(in),{});};
 auto source=text("kernel.cu");
 P prog=nullptr;
 if(((int(*)(P*,const char*,const char*,int,P,P))sym("nvrtcCreateProgram"))(&prog,source.c_str(),"turbo.cu",0,nullptr,nullptr))fail("NVRTC program");
 const char* opts[]={"--gpu-architecture=compute_80","--fmad=false","--std=c++17"};
 auto err=((int(*)(P,int,const char**))sym("nvrtcCompileProgram"))(prog,3,opts);
 auto get=[&](const char* len,const char* read){
  size_t n=0;if(((int(*)(P,size_t*))sym(len))(prog,&n))fail(len);
  std::vector<char> data(n);if(((int(*)(P,char*))sym(read))(prog,data.data()))fail(read);return data;
 };
 auto log=get("nvrtcGetProgramLogSize","nvrtcGetProgramLog");fprintf(stderr,"%s",log.data());
 if(err)fail("NVRTC",err);
 auto ptx=get("nvrtcGetPTXSize","nvrtcGetPTX");
#ifdef INDEXED
 std::ofstream out("out.ptx",std::ios::binary);
#else
 std::ofstream out("full.ptx",std::ios::binary);
#endif
out.write(ptx.data(),ptx.size());if(!out)fail("PTX write");
}
template<class A> A* mem(size_t n,bool in=false){return (A*)alloc(n*sizeof(A),in);}
template<class A> void download(A* dst,A* src,size_t n){call("cuMemcpyDtoH_v2",dst,(D)src,n*sizeof(A));}
#include "../general/snapshot.h"
#include "../general/index.hpp"
// Verify device contents against host bytes before the first neural step.
template<class T> T* checked(size_t n){
 auto p=mem<T>(n);std::vector<T> x(n),back(n);
 readExact(x.data(),n*sizeof(T));
 call("cuMemcpyHtoD_v2",(D)p,x.data(),n*sizeof(T));download(back.data(),p,n);
 if(memcmp(x.data(),back.data(),n*sizeof(T)))fail("device readback");
 return p;
}

#include <mutex>
#include <barrier>
#include <array>
static std::barrier<> *gate;
static P modules[12];
static thread_local int slot=0;

struct Shared {D ptr=0;size_t bytes=0;};
static Shared common[10];
static std::mutex commonLock;
template<typename V> V* sharedIn(int key,size_t n){
 std::vector<V> incoming(n),back(n);
 readExact(incoming.data(),n*sizeof(V));
 std::lock_guard<std::mutex> lock(commonLock);
 auto& x=common[key];
 if(!x.ptr){
  x.ptr=(D)mem<V>(n);x.bytes=n*sizeof(V);
  call("cuMemcpyHtoD_v2",x.ptr,incoming.data(),x.bytes);
 }
 if(x.bytes!=n*sizeof(V))fail("shared dimensions");
 call("cuMemcpyDtoH_v2",back.data(),x.ptr,x.bytes);
 if(memcmp(incoming.data(),back.data(),x.bytes))fail("shared topology mismatch");
 return (V*)x.ptr;
}
static int simulate(int argc,char**argv,P ctx,P mod,bool resident){
 call("cuCtxSetCurrent",ctx);P stream=nullptr;
 call("cuStreamCreate",&stream,1u);
 Task a={};U ticks,exportW,fused;
 readExact(&a.qty,4);readExact(&a.e,4);readExact(&a.words,4);readExact(&a.seed,4);readExact(&a.nfixed,4);
 readExact(&a.all,4);readExact(&a.learn,4);readExact(&ticks,4);readExact(&exportW,4);readExact(&fused,4);readExact(&a.side,4);readExact(&a.paired,4);
 readExact(&a.scene,4);readExact(&a.level,4);readExact(&a.variant,4);readExact(&a.females,4);
 bool rolling=(a.side==0x80000040u);if(rolling)a.side=64;
 if(a.side!=64||a.qty>32||a.all!=1)fail("Unsupported grid size");
 U q=a.qty,e=a.e,n=a.n=q*N;
 bool fixture=argc==2&&std::string(argv[1])=="--field-fixture";
 bool field=fixture||(argc==2&&std::string(argv[1])=="--field");
 if(field&&(a.learn||a.paired||a.scene||ticks>36000))fail("field isolation");
 U cap=field?32:q,states=cap*N;
 if(field){a.field=mem<Field>(1);a.founders=q;a.qty=cap;}
 if(q<1||q>64||e<2698236||e>3100000||a.nfixed>N||a.words>400000||ticks<1||ticks>1000000)fail("Bad dimensions");
 a.row=sharedIn<U>(0,N+1);a.src=sharedIn<U>(1,e);a.out=sharedIn<U>(2,N+1);a.index=sharedIn<U>(3,e);
 a.dst=sharedIn<U>(4,e);a.offset=sharedIn<U>(5,N+1);a.port=checked<unsigned short>(n);
 a.fixed=mem<U>(a.nfixed,true);a.always=mem<B>(N,true);a.channel=checked<B>(n);
 a.voice=checked<U>(q*20);U nx=0;readExact(&nx,4);if(nx<q*1440||nx>q*250000)fail("overlay size");
 a.xr=checked<U>(n+1);a.xs=checked<U>(nx);a.xw=checked<R>(nx);a.isKC=checked<B>(n);a.lastFire=mem<U>(states);
 a.decay=sharedIn<R>(6,410);a.base=sharedIn<R>(7,e);a.w=mem<R>(q*e);
 for(U i=0;i<q;i++){std::vector<R> ww(e);readExact(ww.data(),e*8);call("cuMemcpyHtoD_v2",(D)(a.w+i*e),ww.data(),size_t(e)*8);std::vector<R> back(e);download(back.data(),a.w+i*e,e);if(memcmp(ww.data(),back.data(),size_t(e)*8))fail("weights");}
 if(q!=8||!rolling||!a.learn)fail("expected eight learning agents");a.trial=mem<U>(3*q*48);a.flow=mem<Funnel>(cap*48);a.metrics=mem<U>(cap*OpRows*OpFields);a.recent=rolling?mem<U>(cap*48):nullptr;a.spikesTotal=mem<U>(states);
 a.bits=mem<U>(cap*a.words);a.stamp=mem<U>((states+31)/32);a.work=mem<U>((states+31)/32);a.spikes=mem<U>(states);
 a.until=mem<U>(states);a.hist=mem<U>(size_t(states)*H);a.top=mem<U>(states);
 a.v=mem<R>(states);a.rates=mem<R>(cap*1440);a.score=mem<R>(q*e);a.edges=mem<U>(q*e);
 a.pos=mem<R>(q*L);a.neg=mem<R>(q*L);a.sizes=mem<U>(q);
 a.input=mem<R>(88+4096*6+300+q*4,true);a.cells=mem<Cell>(4096);
 a.saved=mem<R>(3*q*CAP);a.keys=mem<U>(3*q*CAP);
 a.changes=mem<ChangeList>(1);a.before=mem<Cell>(4096);
 a.body=mem<Body>(cap);a.world=mem<World>(1);a.digest=mem<U>(ticks*4);
#ifdef INDEXED
 indexOverlay(a,q,nx);
#endif
 auto kernel=[&](const char* name){P f=nullptr;call("cuModuleGetFunction",&f,mod,name);return f;};
 P resetOverlay=kernel("resetOverlay");
 P diffCells=kernel("diffCells"),init=kernel("init"),sense=kernel("sense"),fire=kernel("fire"),dispatch=kernel("dispatch"),prop=kernel("prop"),act=kernel("act"),trace=kernel("trace"),update=kernel("update");
 P env=kernel("environment"),pair=kernel("pairing"),reset=kernel("resetCells"),revive=kernel("revive"),clear=kernel("clearEvent");
 P setup=kernel("setup"),probe=kernel("probe"),decode=kernel("decode");U sub=0;
 void* args[]={&a,&sub};
 auto run=[&](P fn,U x,U y=1,U width=T){call("cuLaunchKernel",fn,x,y,1u,width,1u,1u,0u,stream,args,P{});};
 const U span=1;
 const bool audit=getenv("FLY_R14_AUDIT")!=nullptr;
 a.air=mem<float>(16*50700);a.recHistory=mem<R>(149*cap);
 P diffuse=kernel("diffuse"),sources=kernel("injectSources"),landClimate=kernel("landClimate"),chemo=kernel("chemoAudio");
 a.packet=mem<R>(1000000);a.eyeGen=mem<U>(288*cap);a.hits=mem<EyeHit>(288*cap);a.active=mem<U>(1440);
 P rays=kernel("rays"),eyes=kernel("eyeChannels"),active=kernel("activeInputs");
 a.staticTable=mem<R>(1200000);
 a.heads=mem<U>(n);a.stampRound=mem<U>(states);a.buds=mem<Bud>(GROW*q);
 static_assert(sizeof(Bud)==24);
 const U capacity=ticks;
 for(;;){
 Snapshot snapshot(cap);
 std::vector<Bud> buds(GROW*q);
 std::vector<U> heads(n);
 readExact(buds.data(),buds.size()*sizeof(Bud));
 if(rolling){
  std::vector<U> prior(q*48);readExact(prior.data(),prior.size()*4);a.round=prior[0];prior[0]=0;a.globalOffset=(slot/3)*8;
  call("cuMemcpyHtoD_v2",(D)a.recent,prior.data(),prior.size()*4);
 }
 for(U j=0;j<buds.size();++j){
  Bud& b=buds[j];if(!b.weight)continue;
  if(!std::isfinite(b.weight)||fabs(b.weight)>.60||b.pre>=N||b.post>=N||b.pre==b.post)fail("structural edge");
  U v=(j/GROW)*N+b.post;b.next=heads[v];heads[v]=j+1;b.hits=0;
 }
 call("cuMemcpyHtoD_v2",(D)a.heads,heads.data(),n*4);
 call("cuMemcpyHtoD_v2",(D)a.buds,buds.data(),buds.size()*sizeof(Bud));
 a.n=q*N;sub=0;run(kernel("indexInputs"),(a.n+T-1)/T);
 call("cuStreamSynchronize",P(nullptr));run(init,1);a.n=states;run(setup,1);if(fixture)run(kernel("fieldFixture"),1);call("cuStreamSynchronize",stream);
 if(argc==2&&std::string(argv[1])=="--test"){
  run(kernel("tests"),1);call("cuStreamSynchronize",stream);World test={};download(&test,a.world,1);
  if(test.failed)fail("Rule test",test.failed);
  printf("GPU rules passed\n");return 0;
 }
 auto tick=[&](){
  run(rays,3,cap);run(eyes,1);run(diffuse,(8*50700+T-1)/T);run(sources,1);run(landClimate,(4225+T-1)/T);run(chemo,1);run(active,(cap*1440+T-1)/T);run(sense,1);
  for(sub=0;sub<5;sub++){
   run(fire,(states+T-1)/T);run(dispatch,1);run(prop,256);
  }
  run(decode,1);run(probe,1,cap,64);run(act,1);
  if(a.learn)for(sub=0;sub<MAXE;sub++){run(clear,1);U blocks=sub?16:L;run(trace,blocks,q);run(update,blocks,q);}
  run(reset,32,cap);if(a.xReady)run(resetOverlay,8,cap);run(revive,1);
 };
 P graph=nullptr,exec=nullptr;
 gate->arrive_and_wait();
 if(fused){
  call("cuStreamBeginCapture_v2",stream,1);tick();call("cuStreamEndCapture",stream,&graph);
  call("cuGraphInstantiateWithFlags",&exec,graph,D(0));
  call("cuGraphUpload",exec,stream);call("cuStreamSynchronize",stream);
 }
 gate->arrive_and_wait();
 writeExact("READY\n",6);U go=0;readExact(&go,4);if(go!=1)fail("Missing launch");
 U tableSize=0;readExact(&tableSize,4);if(tableSize<14000||tableSize>1200000)fail("terrain size");
 std::vector<R> table(tableSize);readExact(table.data(),tableSize*8);
 call("cuMemcpyHtoD_v2",(D)a.staticTable,table.data(),tableSize*8);call("cuStreamSynchronize",P(nullptr));
 auto begin=std::chrono::steady_clock::now();
 double deviceWait=0.,exchange=0.;
 auto lap=[](auto t){return std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-t).count();};
 for(U i=0;i<ticks;i+=span){
  traceTick=i;traceSeed=a.seed;auto start=std::chrono::steady_clock::now();
  run(env,1);call("cuMemsetD32Async",(D)&a.changes->n,0u,size_t(1),stream);
  run(diffCells,4096/T);call("cuStreamSynchronize",stream);deviceWait+=lap(start);
  start=std::chrono::steady_clock::now();snapshot.exchange(a,stream);exchange+=lap(start);
  if(fused)call("cuGraphLaunch",exec,stream);else tick();
  if(audit){
   call("cuStreamSynchronize",stream);download(snapshot.rates.data(),a.rates,cap*1440);
   writeExact(snapshot.rates.data(),cap*1440*8);
   U digest[4];download(digest,a.digest+4*i,4);writeExact(digest,sizeof(digest));
  }
  if((i+span)%256==0){
   call("cuStreamSynchronize",stream);
   World p={};download(&p,a.world,1);
   if(p.failed)fail("device invariant",p.failed);
   if(field){
    U pop[4];download(pop,&a.field->total,4);
    if(!pop[1]&&!pop[3]){ticks=p.tick;break;}
   }
   printf("{\"progress\":%u,\"deaths\":%u,\"starve\":%u,\"positive\":%u,\"matings\":%u,\"laid\":%u,\"hatched\":%u,\"sow\":%u,\"irrigate\":%u,\"farm\":%u}\n",p.tick,field?p.count[DEATH]:p.revived,p.death[1],p.positives,p.matings,p.laid,p.hatched,p.count[SOW],p.count[IRRIGATE],p.farm);fflush(sinkPipe);
  }
 }
 call("cuStreamSynchronize",stream);
 double ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-begin).count();
 World s={};download(&s,a.world,1);
 if(s.tick!=ticks)fail("Incomplete execution");
 if(s.failed)fail("device invariant",s.failed);
 std::vector<Body> bodies(cap);download(bodies.data(),a.body,cap);
 for(U i=0;i<cap;i++){
  const auto& b=bodies[i];
  if(!std::isfinite(b.hp+b.hunger+b.energy+b.x+b.y+b.z)||(b.hp<=0&&!(field&&b.dead&&b.hp==0))||b.hp>100||b.hunger<0||b.hunger>100||b.energy< -1e-6||b.energy>100)fail("vitals");
  if(a.scene==9&&(b.hp!=100.||b.hunger!=0.||b.energy!=100.||b.dead))fail("pickup vitals");
  if(b.hand>Rod||b.hand==Pot||(b.hand&&b.tool.type))fail("single hand");
  if(a.paired&&(b.hunger!=0||b.x!=b.ax||b.z!=b.az))fail("fixed position");
 }
 if(a.scene==9){
  U count=0,held=0;
  std::vector<Cell> cells(4096);download(cells.data(),a.cells,4096);
  for(auto& c:cells)for(U k=1;k<=Post;k++)count+=c.loose[k];
  for(auto& b:bodies)held+=!!b.hand;
  for(auto& m:s.mobs)if(m.hp)fail("pickup mob");
  if(count+held!=64||5*count<6*q||s.count[CARRY]!=s.count[PLACE]+held||s.negatives||s.revived)fail("pickup conservation");
 }
 printf("{\"ms\":%.6f,\"ticks\":%u",ms,s.tick);
 #define STAT(k) printf(",\"" #k "\":%.12g",double(s.k))
 STAT(secreteToOpen);STAT(openToSecrete);STAT(kcTransmissions);STAT(trials);STAT(peakContact);STAT(actors);STAT(injected);STAT(updates);STAT(up);STAT(down);STAT(fired);STAT(healed);STAT(fuel);STAT(rations);STAT(flight);STAT(labor);STAT(combat);STAT(meals);STAT(handMeals);STAT(hungryReady);STAT(hungryIntent);STAT(emptyEat);STAT(foodWait);STAT(foodResponses);STAT(mealRewards);STAT(meatMeals);STAT(seedDrops);STAT(positives);STAT(negatives);STAT(farm);STAT(ripe);STAT(wet);STAT(grass);STAT(raids);STAT(retorts);STAT(started);STAT(interrupted);STAT(invalid);STAT(denied);STAT(blockedHits);STAT(contacts);STAT(matings);STAT(laid);STAT(hatched);STAT(lost);STAT(eggStarved);STAT(revived);STAT(copper);STAT(pots);
 auto array=[](const char* name,U* p,int n){printf(",\"%s\":[",name);for(int i=0;i<n;i++)printf("%s%u",i?",":"",p[i]);printf("]");};
 if(field){
  std::vector<Field> f(1);download(f.data(),a.field,1);
  Field& h=f[0];
  if(s.revived||s.injected||s.updates||s.rations||h.total!=q+s.hatched||h.alive+s.count[DEATH]!=h.total)fail("field counters");
  printf(",\"blockedBirths\":%u,\"pendingEggs\":%u,\"alive\":%u,\"lives\":[",h.blocked,h.waiting,h.alive);
  for(U i=0;i<h.total;i++){
   const Life& p=h.log[i];
   printf("%s[%u,%u,%u,%u,%u,%u,%u,%u,%u,%u,%u]",i?",":"",p.id,p.mother,p.father,p.donor,p.source,p.depth,p.sex,p.born,p.died,p.cause,p.meals);
  }
  printf("]");
 }
 U ports[1440];download(ports,a.active,1440);array("activeInputs",ports,1440);
 printf(",\"profile\":{\"changedCellBytes\":%llu,",(unsigned long long)snapshot.cellBytes);printf("\"deviceWait\":%.5f,\"exchange\":%.5f,\"downloadAndPack\":%.5f,\"inputBytes\":%.0f}",deviceWait,exchange,snapshot.packMs,snapshot.inputBytes);
 std::vector<U> trial(3*q*48);download(trial.data(),a.trial,trial.size());array("trial",trial.data(),U(trial.size()));
 std::vector<U> metrics(cap*OpRows*OpFields);download(metrics.data(),a.metrics,metrics.size());array("opMetrics",metrics.data(),int(metrics.size()));
 array("operations",s.operations,40);array("opByFly",s.byFly,40*cap);array("products",s.products,32);array("kcByGroup",s.kcByGroup,6);array("actions",s.count,48);array("cancelled",s.cancelled,cap*48);array("pickedFood",s.pickedFood,cap);array("heldEaten",s.heldEaten,cap);array("gathered",s.gathered,43);array("deaths",s.death,6);array("drops",s.drops,6);array("kills",s.kills,6);
 printf("}\n");fflush(sinkPipe);
 static_assert(sizeof(Funnel)==14*4);
 if(!field){
 std::vector<Funnel> flow(q*48);download(flow.data(),a.flow,flow.size());writeExact(flow.data(),flow.size()*sizeof(Funnel));
 std::vector<U> activity(n);download(activity.data(),a.spikesTotal,n);writeExact(activity.data(),n*4);
 }
 if(a.learn){
  std::vector<U> times(n);download(times.data(),a.stampRound,n);writeExact(times.data(),n*4);
  download(buds.data(),a.buds,buds.size());writeExact(buds.data(),buds.size()*sizeof(Bud));
 }
 if(exportW){std::vector<R> w(e);for(U i=0;i<q;i++){download(w.data(),a.w+i*e,e);writeExact(w.data(),e*8);}}
 if(!resident)break;
 if(exec){call("cuGraphExecDestroy",exec);call("cuGraphDestroy",graph);}
 writeExact("NEXT\n",5);
 U argsNext[8];readExact(argsNext,sizeof(argsNext));if(!argsNext[0])break;
 ticks=argsNext[0];if(ticks>capacity||field||argsNext[6]!=a.learn)fail("resident settings mismatch");
 a.seed=argsNext[1];a.paired=argsNext[2];a.scene=argsNext[3];a.level=argsNext[4];a.variant=argsNext[5];a.females=argsNext[7];
 std::vector<R> next(88+4096*6+300+q*4);readExact(next.data(),next.size()*8);
 call("cuMemcpyHtoD_v2",(D)a.input,next.data(),next.size()*8);
 auto zero=[&](auto p,size_t count){call("cuMemsetD8Async",(D)p,0u,count*sizeof(*p),stream);};
 zero(a.stampRound,states);zero(a.body,q);zero(a.world,1);zero(a.cells,4096);zero(a.before,4096);
 zero(a.top,states);zero(a.digest,capacity*4);
 if(a.xReady)zero(a.xReady,overlayWords*cap);
 zero(a.bits,q*a.words);zero(a.lastFire,states);zero(a.v,states);
 zero(a.trial,3*q*48);zero(a.until,states);zero(a.spikesTotal,states);zero(a.flow,q*48);zero(a.metrics,cap*OpRows*OpFields);
 zero(a.air,16*50700);zero(a.recHistory,149*q);zero(a.active,1440);zero(a.hits,288*q);zero(a.eyeGen,288*q);
 zero(a.pos,q*L);zero(a.neg,q*L);zero(a.sizes,q);
 }
 return 0;
}
#undef printf
static void connectWorld(int argc,char** argv,P ctx,P mod,int id){
 std::string name=std::string(argv[2])+std::to_string(id);
 HANDLE h=CreateFileA(name.c_str(),GENERIC_READ|GENERIC_WRITE,0,nullptr,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,nullptr);
 if(h==INVALID_HANDLE_VALUE)fail("local world pipe",GetLastError());
 HANDLE other;
 if(!DuplicateHandle(GetCurrentProcess(),h,GetCurrentProcess(),&other,0,FALSE,DUPLICATE_SAME_ACCESS))fail("local pipe duplication");
 sourcePipe=_fdopen(_open_osfhandle((intptr_t)h,_O_RDONLY|_O_BINARY),"rb");
 sinkPipe=_fdopen(_open_osfhandle((intptr_t)other,_O_WRONLY|_O_BINARY),"wb");
 if(!sourcePipe||!sinkPipe)fail("world stream");
 slot=id;simulate(argc,argv,ctx,mod,true);
 fclose(sinkPipe);fclose(sourcePipe);
}
int main(int argc,char**argv){
 if(argc==3&&std::string(argv[1])=="--compile"){compile(argv[2]);return 0;}
 _setmode(_fileno(stdin),_O_BINARY);_setmode(_fileno(stdout),_O_BINARY);
 driver=LoadLibraryExW(L"nvcuda.dll",nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32);
 if(!driver)fail("NVIDIA driver missing");
 call("cuInit",0u);int dev=0;call("cuDeviceGet",&dev,0);
 P ctx=nullptr,mod=nullptr;
 call("cuDevicePrimaryCtxRetain",&ctx,dev);call("cuCtxSetCurrent",ctx);
#ifdef INDEXED
 call("cuModuleLoad",&mod,"training/independent/staged.ptx");
#else
 call("cuModuleLoad",&mod,"training/staged/full.ptx");
#endif
 if(argc==4&&std::string(argv[1])=="--resident"){
  int n=atoi(argv[3]);if(n!=12)fail("world count");
  gate=new std::barrier<>(n);
  modules[1]=mod;
  call("cuModuleLoad",&modules[0],"training/independent/general.ptx");modules[2]=modules[0];
  for(int i=0;i<n;i++)modules[i]=(i%3==1?mod:modules[0]);
  std::vector<std::thread> threads;
  for(int j=0;j<n;j++)threads.emplace_back(connectWorld,argc,argv,ctx,modules[j],j);
  for(auto& t:threads)t.join();
  return 0;
 }
 return simulate(argc,argv,ctx,mod,false);
}
