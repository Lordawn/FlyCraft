#define KERNEL(name) extern "C" __global__ void name(Task a,U sub)
#define D __device__
D U opRow(U op,U kind,U item){
 if(op==ASSEMBLE)return 40+item;
 if(op==HARVEST_RAW)return 80+kind;
 return op;
}
D U* measureOp(Task& a,U f,U op){return a.metrics+(f*OpRows+op)*OpFields;}
D U* activeOp(Task& a,Body& b){return measureOp(a,U(&b-a.body),opRow(b.op,b.gather,b.item));}


D U mix(U x){x=(x^(x>>16))*0x7feb352du;x=(x^(x>>15))*0x846ca68bu;return x^(x>>16);}
D R rnd(World& s){s.z=1664525u*s.z+1013904223u;return R(s.z)*0x1p-32;}
D R mapRnd(World& s){s.randomID=U((16807ull*s.randomID)%2147483647ull);return R(s.randomID)/2147483647.;}
D int nearInt(R x){return int(floor(x+.5));}
D U cell(R x,R z){return U(max(0,min(63,nearInt(z)+32))*64+max(0,min(63,nearInt(x)+32)));}
D int X(U k){return int(k%64)-32;}
D int Z(U k){return int(k/64)-32;}
D R sq(R x){return x*x;}
D R dist(R x,R z,R u,R v){return sq(x-u)+sq(z-v);}
D R range(Body& b,U k){return dist(b.x,b.z,X(k),Z(k));}
D R sat(R x){return fmin(1.,fmax(0.,x));}
D R bound(R x){return fmin(31.,fmax(-31.,x));}
D void soundPulse(Task& a,R x,R z,R power,R y,U when){
 World& w=*a.world;R h=a.cells[cell(x,z)].height;
 if(w.np>=256){w.failed=3;return;}
 w.pulses[w.np++]={x,z,power,y,when,U(h>0.&&y<=h+.9)};
}
D bool clear(Cell& c){return !c.slab&& c.natural>.3&&!c.fence&&!c.node&&!c.crop&&!c.station.type&&!c.tree&&!c.fruit;}
D bool solid(Cell& c){return c.fence&&c.gate!=2;}
D bool treeNear(Task& a,R x,R z,R radius){
 for(int i=nearInt(x)-3;i<=nearInt(x)+3;i++)for(int j=nearInt(z)-3;j<=nearInt(z)+3;j++)
  if(dist(x,z,i,j)<radius*radius&&a.cells[cell(i,j)].tree)return true;
 return false;
}
D bool available(Task& a,U k){
 Cell& c=a.cells[k];
 if(!clear(c)||treeNear(a,X(k),Z(k),2.5))return false;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)if(a.cells[cell(X(k)+i,Z(k)+j)].fruit)return false;
 return true;
}
D void birth(Task& a,U f,bool first){
 Body& b=a.body[f];World& s=*a.world;
 R* p=a.input+88+4096*6+300+4*f;
 U gen=b.generation+1; b=Body{};b.generation=gen;
 b.x=p[0];b.z=p[1];b.y=p[2];b.angle=p[3];
 if(!first&&!a.paired){
  for(int r=0;r<64;r++){
   b.x=nearInt(rnd(s)*54-27);b.z=nearInt(rnd(s)*54-27);
   Cell& c=a.cells[cell(b.x,b.z)];
   if(c.natural>.3&&!c.node&&!c.station.type&&!c.fence&&!treeNear(a,b.x,b.z,2.00001))break;
  }
  b.y=a.cells[cell(b.x,b.z)].height+1.65;b.angle=rnd(s)*6.283185307179586;
 }
 b.ax=b.x;b.az=b.z;b.energy=72;b.hp=b.previous=100;b.hunger=a.paired?0.:32.;
}
KERNEL(init){
 World& s=*a.world;U i=threadIdx.x;
 if(!i){s.randomID=U(a.input[0]);s.z=U(a.input[1]);s.serial=100;s.foodID=s.wild=28;}
 if(i<86)s.costs[i]=a.input[2+i];
 for(U k=i;k<4096;k+=T){
  R *r=a.input+88+6*k;Cell& c=a.cells[k];
  c.height=r[0];c.natural=r[1];c.wet=U(r[2]);c.tree=r[3];c.node=U(r[4]);c.fruitID=U(r[5]);c.fruit=c.fruitID?1:0;
 }
 if(i<50){R *r=a.input+88+4096*6+i*6;Mob& m=s.mobs[i];m.x=r[0];m.z=r[1];m.y=r[2];m.dir=r[3];m.phase=r[4];m.graze=U(ceil(r[5]*20));m.hp=i<34?35:60;}
 if(i<a.qty){
  if(a.field&&i>=a.founders)a.body[i].dead=6;
  else{
   birth(a,i,true);
   a.body[i].pedigree={i+1,0,0,0,i,1,i%2,0,0,0,0};
   if(a.field)a.field->log[i]=a.body[i].pedigree;
  }
 }
 __syncthreads();
 for(U j=i;j<a.n;j+=T)if(a.channel[j] && a.channel[j]<C)atomicAdd(&a.body[j/N].width[a.channel[j]],1u);
 __syncthreads();
 if(a.field&&i<a.founders){
  if(!i)a.field->total=a.field->alive=a.founders;
  for(U c=0;c<C;c++)a.field->widths[i][c]=a.body[i].width[c];
 }
}
D void stateFeedback(Body& b,U tick,R* out){
 out[87]=0.;
 out[17]=sat(R(b.openTicks)/60.);
 out[19]=b.locked==1?1.:0.;
 out[21]=b.job?1.:0.;
 out[23]=b.job&&b.due>b.start?sat((R(tick)-b.start)/(b.due-b.start)):0.;
}
D R rollingScale(Task& a,U f,U kind,U* prior){
 if(kind==DEATH)return 1.;
 // Count tenths so an exact 30% share never rounds below the cutoff.
 U total=240,n=0;
 for(U j=HIT;j<=MATING_STEP;j++){
  if(j==DEATH||j==CONTACT||j==LIFT||j==REVERSE||j==DESCEND||j==REST||j==DRINK)continue;
  U v=(prior[f*48+j]+a.flow[f*48+j].completed)*(j==MATING_STEP?1u:10u);
  if(j==kind)n=v;
  total+=v;
 }
 if(10*n>=3*total)return 0.;
 R x=8.*n/total;
 R u=fmin(1.,R(3*total-10*n)/total);
 return 2.*u*u*(3.-2.*u)/(1.+x*x*x);
}
D R personalScale(Task& a,U f,U kind){
 if(a.recent)return rollingScale(a,f,kind,a.recent);
 if(kind==DEATH)return 1.;
 U n=a.flow[f*48+kind].completed;
 R span=kind==MATING_STEP?120.:12.;
 return n<=1?1.:fmax(.5,sqrt(span/(span+R(n-1))));
}
D void emit(Task& a,U f,U kind,U anchor,U end,int cache=0,R factor=1.){
 World& s=*a.world;Body& b=a.body[f];if(a.scene==9&&kind!=CARRY&&kind!=PLACE){s.failed=991;return;}s.count[kind]++;a.flow[f*48+kind].completed++;
 if(kind==HIT&&a.paired){s.blockedHits++;return;}
 if(b.nev>=MAXE){s.failed=1;return;}
 U now=s.tick+1;
 U key=(kind==CLOSE?OPEN:kind==WITHDRAW?STORE:kind==POTTERY?SMELT:kind);
 R gain=kind==DEATH?-.012:.006*(kind==CONTACT?.25:1.)*(b.last[key]?fmin(1.,.2+(now-b.last[key])/100.):1.);
 if(kind==MATING_STEP)gain=.00010616374775453668;
 b.last[key]=now;
 const R scale5=personalScale(a,f,kind);
 const R gain5=gain*factor*scale5;
 const U physical=kind==HIT?39u:((kind==PLACE||kind==COLLECT||kind==CARRY||kind==INSTALL||kind==STORE||kind==WITHDRAW||kind==DISMANTLE)&&b.job==kind?opRow(b.op,b.gather,b.item):0u);
 if(physical){
  U* row=measureOp(a,f,physical);
  row[FinishJobs]++;
  if(scale5==0.)row[GainZero]++;
  row[ScaleSum]+=U(scale5*10000.+.5);
  row[GainSum]+=U(gain5*10000000.+.5);
 }
 b.ev[b.nev++]={int(anchor),int(end*5),cache,kind,gain5,0u,physical};

}
D void fuel(Task& a,U f,R amount){
 Body& b=a.body[f];
 if(a.paired){a.world->rations+=amount;b.hunger=0.;}
 else b.hunger=fmin(100.,fmax(0.,b.hunger+amount/((a.field?b.pedigree.sex:((a.females>>f)&1u))?1.6:1.)));
}
D void drop(Task& a,R x,R z,U kind){
 if(rnd(*a.world)<(kind==Rabbit?.4:kind==Fly?.1:.05)){a.world->drops[kind]++;a.cells[cell(x,z)].loose[Meat]++;}
}
D void die(Task& a,U f,U why){
 Body& b=a.body[f];World& s=*a.world;
 if(b.dead)return;
 if(a.field){
  Life& p=b.pedigree;p.died=s.tick+1;p.cause=why;
  a.field->log[p.id-1]=p;a.field->alive--;
 }
  // Release once. An intact carried tool keeps its contents and durability.
 U deadCell=cell(b.x,b.z);
 if(b.hand){a.cells[deadCell].loose[b.hand]++;b.hand=0;}
 if(b.tool.type){
  U best=4096;R distance=1.e9;
  for(U i=0;i<4096;i++)if(!a.cells[i].package.type&&!a.cells[i].slab){
   R d=range(b,i);if(d<distance){distance=d;best=i;}
  }
  if(best==4096){s.failed=768;return;}
  a.cells[best].package=b.tool;b.tool=Tool{};a.cells[best].rev++;
 }

 b.dead=why;b.hp=0;s.death[why]++;
 if(b.job){Funnel& u=a.flow[f*48+b.job];u.interrupted++;u.killed++;activeOp(a,b)[Stops]++;b.job=0;s.interrupted++;}
 if(why>=Bat&&why<=Fly)drop(a,b.x,b.z,Fly);
}
D void damage(Task& a,U f,U cause,R amount){
 Body& b=a.body[f];World& s=*a.world;
 if(b.dead||(a.scene==5&&a.level==1))return;
 if(b.defend){amount*=.5;emit(a,f,DEFEND,b.defendAnchor,b.defendTime);}
 if(cause!=Fly)soundPulse(a,b.x,b.z,cause==Bat?.45:.35,b.y,s.tick+1);
 b.lastDamage=s.tick+1;b.hurt=b.lastDamage+6;b.hp-=amount;
 if(b.hp<=0)die(a,f,cause);
}
D void vital(Task& a,U f,U t){
 World& s=*a.world;Body& b=a.body[f];
 if(++b.life>=18000){die(a,f,Old);return;}
 fuel(a,f,.05*1.15);
 if(b.foe){
  Mob& m=s.mobs[b.foe-1];if(!s.night||dist(b.x,b.z,m.x,m.z)>25.)b.foe=0;
 }
 if(b.hunger>=100.){b.hp-=.25;if(b.hp<=0)die(a,f,Starve);}
 else if(b.hp<100&&!b.foe&&(!b.lastDamage||t>=b.lastDamage+100)){
  R rate=b.hunger<20?2.:b.hunger<40?1.2:b.hunger<60?.6:b.hunger<80?.2:0.;
  R n=fmin(100.-b.hp,rate*.05);b.hp+=n;fuel(a,f,n*.1);s.healed+=n;s.fuel+=n*.1;
 }
 if(b.foe){Mob& m=s.mobs[b.foe-1];if(!m.hp||m.owner!=f)b.foe=0;}
}
D void eatFruit(World& s,Cell& c){if(!--c.fruit&&!c.farm)s.wild--;}
D void tickKilns(Task& a,U t);
D void grow(Task& a,U t){
 World& s=*a.world;
 s.credit+=.05*(a.field?.2875:a.scene==1&&a.level==3?.20:a.scene==5&&a.level==4?.9:.5175);
 if(s.credit+1e-9>=1){
  s.credit-=1;
  if(s.wild<(a.field?28:50))for(int it=0;it<100;it++){
   int x=nearInt(mapRnd(s)*56-28),z=nearInt(mapRnd(s)*56-28);Cell& c=a.cells[cell(x,z)];
   if(c.slab||!c.natural||c.height<=.3||c.fence||c.crop||c.station.type||c.node||treeNear(a,x,z,2.600001))continue;
   bool ok=true;
   for(int i=-4;i<=4&&ok;i++)for(int j=-4;j<=4;j++)if(i*i+j*j<=16&&a.cells[cell(x+i,z+j)].fruit){ok=false;break;}
   if(ok){c.fruit=1;c.fruitID=++s.foodID;c.farm=0;s.wild++;break;}
  }
 }
 tickKilns(a,t);
 for(U j=s.nc;j>0;j--){
  Cell& c=a.cells[s.crops[j-1]];
  if(c.crop<=t){
   c.crop=0;c.irrigated=0;c.farm=1;c.fruitID=++s.foodID;c.fruit=3+U(3*rnd(s));s.farm+=c.fruit;s.ripe++;
   for(U r=j;r<s.nc;r++)s.crops[r-1]=s.crops[r];s.nc--;
  }
 }
}
D bool crossing(Task& a,R x,R z,R u,R v){
 int n=int(ceil(sqrt(dist(x,z,u,v))*6));
 for(int i=0;i<=n;i++){R r=R(i)/max(1,n);if(solid(a.cells[cell(x+(u-x)*r,z+(v-z)*r)]))return true;}
 return false;
}
D void animal(Task& a,U i,U t){
 World& s=*a.world;Mob& m=s.mobs[i];bool bat=i>=34;
 if(!m.hp||(bat&&!s.night))return;
 R best=1e8;U f=a.qty;
 for(U j=0;j<a.qty;j++){
  Body& b=a.body[j];if(b.dead)continue;
  R d=dist(b.x,b.z,m.x,m.z);
  if(!bat&&t<m.angry&&m.attacker==j){f=j;best=d;break;}
  if(d<best){best=d;f=j;}
 }
 if(f==a.qty)return;
 m.owner=f;Body& b=a.body[f];R d=sqrt(best),phase=.05*t+m.phase,v=bat?1.25:.57;
 m.dir+=sin(phase*1.6)*.07;
 R ground=a.cells[cell(m.x,m.z)].height;
 if(!bat){
  if(m.angry>t&&m.attacker==f){
   m.dir=atan2(b.x-m.x,m.z-b.z);v=1.5;
   if(d<1.65&&fabs(b.y-m.y-.55)<1.85){
    if(t>=m.next){damage(a,f,Rabbit,5);m.next=t+25;s.retorts++;}v=0;
   }
  }else if(t>=m.graze){
   int food=-1;R limit=3.6*3.6;
   for(int u=nearInt(m.x)-4;u<=nearInt(m.x)+4;u++)for(int z=nearInt(m.z)-4;z<=nearInt(m.z)+4;z++){
    U k=cell(u,z);R r=dist(m.x,m.z,X(k),Z(k));
    if(a.cells[k].fruit&&r<limit&&!crossing(a,m.x,m.z,X(k),Z(k))){food=k;limit=r;}
   }
   Cell& c=a.cells[cell(m.x,m.z)];
   if(food>=0&&limit<.83*.83&&fabs(a.cells[food].height-ground)<.8){
    eatFruit(s,a.cells[food]);m.graze=t+720;s.raids++;v=0;
   }else if(food>=0&&t<m.graze+80){m.dir=atan2(X(food)-m.x,m.z-Z(food));v=.98;}
   else if(c.natural>.3&&!c.cleared&&!c.crop&&!c.node&&!c.station.type&&t>=c.bare){c.bare=t+520;m.graze=t+340;s.grass++;}
  }
 }
 if(bat&&d<5){
  m.dir=atan2(b.x-m.x,m.z-b.z);v=1.85;
  if(d<2.8&&!b.foe)b.foe=i+1;
  if(b.foe==i+1&&d<=1.55){
   v=0;if(t>=m.next&&fabs(m.y+.4-b.y)<1.8){damage(a,f,Bat,12);m.next=t+18;}
  }else if(b.foe&&b.foe!=i+1&&d<3){m.dir+=1.5707963267948966;v=.95;}
 }else if(fmax(fabs(m.x),fabs(m.z))>29)m.dir=atan2(-m.x,m.z);
 R oldX=m.x,oldZ=m.z;
 R u=m.x+sin(m.dir)*v*.05,z=m.z-cos(m.dir)*v*.05,nh=a.cells[cell(u,z)].height;
 if(!bat&&(crossing(a,m.x,m.z,u,z)||nh<=0||nh-ground>.7))m.dir+=3.141592653589793;
 else {m.x=bound(u);m.z=bound(z);}
 ground=a.cells[cell(m.x,m.z)].height;
 if(!bat&&(m.x!=oldX||m.z!=oldZ)&&t>=m.nextStep){
  soundPulse(a,m.x,m.z,.13,ground,t);m.nextStep=t+U(ceil(6.8/fmax(.3,v)));
 }
 m.y=bat?fmax(ground+.9,b.y-.4+.24*sin(phase*5)):ground+.28*fmax(0.,sin(phase*5));
}
D void impact(Task& a,U f,U t){
 World& s=*a.world;Body& b=a.body[f];
 b.impact=0;R best=1.9*1.9;int target=-1;
 for(U i=0;i<50;i++){
  Mob& m=s.mobs[i];if(!m.hp||(i>=34&&!s.night)||fabs(m.y+.45-b.y)>=1.9)continue;
  R d=dist(m.x,m.z,b.x,b.z);if(d<best){best=d;target=i;}
 }
 for(U i=0;i<a.qty;i++){
  Body& p=a.body[i];if(i==f||p.dead||fabs(p.y-b.y)>1.65)continue;
  R d=dist(p.x,p.z,b.x,b.z);if(d<best){best=d;target=i+50;}
 }
 if(target<0)return;
 bool chisel=b.swingTool&&b.tool.uid==b.swingTool&&b.tool.type==Chisel&&b.tool.life;
 R strikeDamage=chisel?21.:20.;
 if(chisel&&!--b.tool.life)b.tool=Tool{};
 if(target>=50){Body& p=a.body[target-50];soundPulse(a,p.x,p.z,.5,fmin(p.y,b.y),t);}
 else{Mob& m=s.mobs[target];soundPulse(a,m.x,m.z,.5,fmin(m.y,b.y),t);}
 if(target>=50)damage(a,target-50,Fly,strikeDamage);
 else{
  Mob& m=s.mobs[target];m.hp=fmax(0.,m.hp-strikeDamage);
  if(!m.hp){U kind=target<34?Rabbit:Bat;drop(a,m.x,m.z,kind);s.kills[kind]++;if(b.foe==U(target+1))b.foe=0;}
  else if(target<34){m.attacker=f;m.angry=t+80;m.next=t+3;}
 }
 emit(a,f,HIT,b.hitAnchor,t-4);
}
