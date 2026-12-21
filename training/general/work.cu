D U volume(Tool& v){U n=0;for(U j=1;j<=9;j++)n+=v.items[j];return n;}
D bool portable(Tool& v){return v.type&&!v.ready&&!v.product&&(v.type==Pot||v.type==BUCKET||!volume(v));}
D bool waterInHand(Body& b){return b.hand==Water||((b.tool.type==Pot||b.tool.type==BUCKET)&&b.tool.items[Water]);}
D bool fits(Tool& v,U i){
 U n=volume(v);
 if(v.type==BUCKET)return i>=Rock&&i<=Seed&&n<4&&(!n||v.items[i]);
 if(v.type==CHEST)return i!=Water&&n<24;
 return v.type==Pot&&i>=Food&&n<(i==Water?1u:8u)&&(!n||v.items[i]);
}
D R bucketLoad(Body& b){return b.tool.type==BUCKET?volume(b.tool)/4.:0.;}
D bool waterSpace(Cell& c){
 return !c.node&&!c.station.type&&!c.tree&&!c.crop&&!c.fence&&!c.stack;
}
D bool blockSite(Cell& c){
 return clear(c)||((!c.natural||c.vacant)&&waterSpace(c)&&!c.fruit&&!c.meat);
}
D int cardinal(U k,int dir){
 int x=k%64,z=k/64;
 if(dir==0)return x<63?int(k)+1:-1;
 if(dir==1)return x>0?int(k)-1:-1;
 if(dir==2)return z<63?int(k)+64:-1;
 return z>0?int(k)-64:-1;
}
D bool twoSources(Task& a,U k){
 U n=0;
 for(int i=0;i<4;i++){int p=cardinal(k,i);if(p>=0&&!a.cells[p].natural&&++n==2)return true;}
 return false;
}
D void changeWater(Task& a,U k,bool fill,U t){
 Cell& site=a.cells[k];site.vacant=!fill;
 if(fill){site.bed=site.natural;site.natural=0;}
 else {site.natural=site.bed>0?site.bed:.23;if(!site.bed)site.height=.23;site.bed=0;}
 site.rev++;
 for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){
  int x=X(k)+i,z=Z(k)+j;
  if(i*i+j*j>9||x< -32||x>31||z< -32||z>31)continue;
  Cell& c=a.cells[cell(x,z)];bool wet=false;
  if(c.natural>.3)for(int u=-3;u<=3&&!wet;u++)for(int v=-3;v<=3;v++)
   if(u*u+v*v<=9&&!a.cells[cell(x+u,z+v)].natural){wet=true;break;}
  if(c.crop>t&&!c.irrigated&&wet!=bool(c.wet)){
   U remaining=c.crop-t;c.crop=t+(wet?(remaining+2)/3:remaining*3);
  }
  c.wet=wet;
 }
}
// Each newly flooded cell is marked before enqueue, so at most 4096 entries.
D void settleWater(Task& a,U start,U t){
 Cell& c=a.cells[start];
 if(c.natural){
  if(!c.vacant||!waterSpace(c)||!twoSources(a,start))return;
  changeWater(a,start,true,t);
 }
 U head=0,tail=0;U* queue=a.world->flood;queue[tail++]=start;
 while(head<tail){
  U k=queue[head++];
  for(int dir=0;dir<4;dir++){
   int p=cardinal(k,dir);if(p<0)continue;
   Cell& v=a.cells[p];
   if(v.vacant&&v.natural&&waterSpace(v)&&twoSources(a,p)){
    changeWater(a,p,true,t);queue[tail++]=p;
   }
  }
 }
}
D bool waterNear(Task& a,Body& b){
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
  U k=cell(b.x+i,b.z+j);
  if(!a.cells[k].natural&&range(b,k)<1.65*1.65&&fabs(b.y-a.cells[k].height)<2.5)return true;
 }
 return false;
}
D bool emptyHand(Body& b){return !b.hand&&!b.tool.type;}
D U transferItem(Body& b,Tool& v,U cmd){
 if(cmd==WATER)return fits(v,Water)?U(Water):0u;
 if(cmd==STORE)return b.hand&&b.hand<=Seed&&fits(v,b.hand)?b.hand:0;
 if(emptyHand(b))for(U i=1;i<=Seed;i++)if(v.items[i])return i;
 return 0;
}
// Ground piles belong to the world. Check the complete recipe before committing.
D bool material(Task& a,Body& b,U item,U n,bool take=false){
 if(b.hand==item){if(take)b.hand=0;if(!--n)return true;}
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
  int x=nearInt(b.x)+i,z=nearInt(b.z)+j;
  if(x< -32||x>31||z< -32||z>31)continue;
  U k=cell(x,z);Cell& c=a.cells[k];
  if(range(b,k)>1.65*1.65||fabs(b.y-c.height)>=2.5)continue;
  U m=min(n,c.loose[item]);n-=m;if(take)c.loose[item]-=m;
  if(!n)return true;
 }
 return false;
}
D bool recipe(Task& a,Body& b,U item,U n){
 return !b.tool.type&&(!b.hand||b.hand==item)&&material(a,b,item,n);
}
D int nearby(Task& a,Body& b,U cmd,R radius,U t){
 int answer=-1;R best=radius*radius;U order=0xffffffffu;
 for(int i=nearInt(b.x)-2;i<=nearInt(b.x)+2;i++)for(int j=nearInt(b.z)-2;j<=nearInt(b.z)+2;j++){
  if(i< -32||i>31||j< -32||j>31)continue;
  U k=cell(i,j);Cell& c=a.cells[k];R d=dist(i,j,b.x,b.z);
  if(d>=best||fabs(b.y-c.height)>=2.5)continue;
  bool ok=false;
  switch(cmd){
   case 0:ok=c.station.type;break;
   case EAT:
    if(c.fruit&&c.fruitID<order&&fabs(b.y-c.height-.65)<1.65){answer=k;order=c.fruitID;}
    continue;
   case CARRY:for(U n=1;n<=Post;n++)if(c.loose[n])ok=true;break;
   case WATER:ok=!c.natural&&!c.station.type&&!c.node&&!c.crop&&!c.fence&&!c.tree&&!c.fruit&&!c.meat;break;
   case 92:ok=c.natural>0&&!c.tree&&!c.fence&&!c.node&&!c.crop&&!c.station.type&&!c.fruit&&!c.meat&&!c.stack&&!c.cleared;break;
   case 90:ok=c.meat&&fabs(b.y-c.height-.65)<1.65;break;
   case SOW:ok=k==cell(b.x,b.z)&&b.y-c.height<2.2&&available(a,k);break;
   case IRRIGATE:ok=c.crop&&!c.irrigated&&!c.wet&&fabs(b.y-c.height)<2.2;break;
   case DIG:ok=c.node==Soil&&!c.crop;break;
   case 91:ok=clear(c)&&(!c.cleared||c.stack);for(U n=1;n<=Post;n++)if(c.loose[n])ok=false;break;
   case CHOP:ok=c.tree&&!c.cleared;break;
   case STONE:case WOOD:case ORE:ok=!c.crop&&c.node==(cmd==STONE?Rock:cmd==WOOD?Timber:Mineral);break;
   case INSTALL:ok=b.hand>=Rock&&b.hand<=Mineral?blockSite(c):clear(c);break;
   case BUILD:case PLACE:ok=clear(c);break;
   case DISMANTLE:ok=c.fence;break;
   case OPEN:case CLOSE:case GATE:ok=c.fence&&((i-b.x)*sin(b.angle)-(j-b.z)*cos(b.angle)>=.5*sqrt(d));break;
  }
  if(ok){answer=k;best=d;}
 }
 return answer;
}
// Source tags are physical job kinds, never independent action requests.
D bool reservedGather(U cmd){return cmd==DRINK||cmd==DIG||cmd==CHOP||cmd==WOOD||cmd==STONE||cmd==ORE||cmd==HARVEST;}
D int gatherTarget(Task& a,Body& b,U &kind,U &item,U t){
 int target=-1;R best=2.25;
 for(int i=nearInt(b.x)-2;i<=nearInt(b.x)+2;i++)for(int j=nearInt(b.z)-2;j<=nearInt(b.z)+2;j++){
  if(i< -32||i>31||j< -32||j>31)continue;
  U k=cell(i,j);Cell& c=a.cells[k];R d=dist(i,j,b.x,b.z);
  if(d>=best||fabs(b.y-c.height)>=2.5)continue;
  bool nearFood=fabs(b.y-c.height-.65)<1.65;
  if(c.fruit&&nearFood&&d<1.15*1.15){kind=c.farm?HARVEST:COLLECT;item=Food;}
  else if(c.meat&&nearFood&&d<1.2*1.2){kind=COLLECT;item=Meat;}
  else if(c.node&&!c.crop){item=c.node;kind=item==Soil?DIG:item==Timber?WOOD:item==Rock?STONE:ORE;}
  else if(c.tree&&!c.cleared&&d<1.46*1.46){kind=CHOP;item=Timber;}
  else continue;
  target=int(k);best=d;
 }
 if(target<0){target=nearby(a,b,91,.87,t);if(target>=0){kind=DIG;item=Soil;}}
 return target;
}
D bool sustained(U c){
 return c==COLLECT||c==KILN||c==CHEST||c==BUCKET||c==FENCE||c==BUILD||c==GATE||c==INSTALL||c==DISMANTLE||c==SMELT||c==POTTERY;
}
D bool plan(Task& a,Body& b,U cmd,U t,bool probeOnly=false,U *costKey=nullptr){
 if(reservedGather(cmd))return false;
 U kind=cmd;
 World& s=*a.world;int k=-1;U item=0,uid=0;
 switch(cmd){
  case KILN:case BUCKET:case CHEST:
   if(!recipe(a,b,cmd==KILN?Rock:Timber,cmd==BUCKET?2u:4u))return false;
   break;
  case FENCE:if(!recipe(a,b,Timber,1))return false;break;
  case SOW:if(b.hand!=Seed)return false;k=nearby(a,b,cmd,1.,t);if(k<0)return false;break;
  case IRRIGATE:if(!waterInHand(b))return false;uid=b.tool.uid;k=nearby(a,b,cmd,1.5,t);if(k<0)return false;break;
  case DISMANTLE:
   if(!emptyHand(b))return false;
   k=nearby(a,b,cmd,1.5,t);if(k<0)return false;break;
  case COLLECT:
   if(!emptyHand(b))return false;
   k=gatherTarget(a,b,kind,item,t);if(k<0)return false;break;
  case PLACE:case INSTALL:case BUILD:
   if(cmd==PLACE&&b.tool.type==BUCKET&&b.tool.whole){
    k=nearby(a,b,92,1.12,t);if(k<0)return false;
    item=Water;uid=b.tool.uid;break;
   }
   if(cmd==PLACE&&b.tool.type){k=nearby(a,b,INSTALL,1.12,t);if(k<0)return false;break;}
   if(cmd==PLACE){
    if(!b.hand)return false;
    item=b.hand;k=cell(b.x,b.z);

    break;
   }
   if(cmd==INSTALL&&!b.tool.type){if(!b.hand||b.hand>Mineral)return false;item=b.hand;}
   if(cmd==BUILD&&b.hand!=Post)return false;
   k=nearby(a,b,cmd,1.12,t);if(k<0)return false;break;
  case GATE:case OPEN:case CLOSE:{
   k=nearby(a,b,cmd,1.35,t);if(k<0)return false;Cell& c=a.cells[k];
   if(cmd==GATE){if(c.gate||!material(a,b,Timber,1))return false;}
   else if(!c.gate||t<c.lock||(cmd==OPEN)==(c.gate==2))return false;
   break;}
  case CARRY:case STORE:case WITHDRAW:case WATER:case POTTERY:case SMELT:case UNLOAD:{
   if(cmd==CARRY||cmd==UNLOAD||cmd==WITHDRAW){
    if(!emptyHand(b))return false;
    if(cmd==CARRY){
     k=nearby(a,b,CARRY,1.5,t);
     if(k>=0){for(U n=1;n<=Post;n++)if(a.cells[k].loose[n]){item=n;break;}break;}
    }
   }
   if(cmd==WATER&&b.tool.type==BUCKET){
    if(volume(b.tool))return false;
    k=nearby(a,b,WATER,1.65,t);if(k<0)return false;
    item=Water;uid=b.tool.uid;break;
   }
   if(cmd==WATER&&b.tool.type==Pot){
    if(!fits(b.tool,Water)||!waterNear(a,b))return false;
    uid=b.tool.uid;item=Water;break;
   }
   k=nearby(a,b,0,1.95,t);
   if(cmd==STORE||cmd==WITHDRAW||cmd==WATER){
    if(k<0||a.cells[k].station.type==KILN)return false;
    Tool& v=a.cells[k].station;
    item=transferItem(b,v,cmd);if(!item||(cmd==WATER&&!waterNear(a,b)))return false;
    uid=v.uid;break;
   }
   if(k<0)return false;Tool& v=a.cells[k].station;uid=v.uid;
   if(cmd==CARRY){if(!portable(v))return false;break;}
   if(v.type!=KILN||v.ready)return false;
   if(cmd==UNLOAD){if(!v.product||(v.product==Pot&&b.tool.type))return false;break;}
   item=cmd==POTTERY?Soil:Mineral;if(v.product||!material(a,b,Timber,1)||!material(a,b,item,1))return false;
   break;}
  default:return false;
 }
 if(costKey)*costKey=kind;
 if(probeOnly)return true;
 Funnel& channel=a.flow[(&b-a.body)*48+cmd];
 R cost=s.costs[kind*2+1];
 if(b.energy+1e-8<cost){channel.denied++;s.denied++;b.cool=t+8;return false;}
 b.gather=kind;b.job=cmd;b.start=t;b.due=t+U(s.costs[2*kind]*20+.5);b.paid=0.;b.jobAnchor=b.read[cmd];
 b.maintainUntil=t+4;b.anchorCount=1;b.anchors[0]=b.jobAnchor;
 b.item=item;b.target=k+1;b.toolID=uid;b.version=k<0?0:(cmd==COLLECT&&item==Food?a.cells[k].fruitID:a.cells[k].rev);
 channel.started++;s.started++;return true;
}
D bool finish(Task& a,Body& b,U t){
 World& s=*a.world;U k=b.target?b.target-1:0,cmd=b.job,item=b.item;
 Cell& c=a.cells[k];Cell& floorCell=a.cells[cell(b.x,b.z)];
 if(b.target&&(range(b,k)>=2.05*2.05||fabs(b.y-c.height)>=2.5))return false;
 bool movingWater=(cmd==PLACE||cmd==WATER)&&b.tool.type==BUCKET&&b.toolID==b.tool.uid;
 Tool& v=movingWater||!b.target?b.tool:c.station;
 if(b.toolID&&b.toolID!=(cmd==IRRIGATE?b.tool.uid:v.uid))return false;
 if((cmd==COLLECT||cmd==HARVEST||cmd==DIG||cmd==STONE||cmd==ORE||cmd==WOOD||cmd==CHOP||cmd==DISMANTLE||cmd==UNLOAD||cmd==CARRY||cmd==WITHDRAW)&&!emptyHand(b))return false;
 if(cmd==COLLECT){
  const U source=b.gather;
  if(item==Food){
   if(!c.fruit||b.version!=c.fruitID||bool(c.farm)!=(source==HARVEST))return false;
   c.loose[Food]+=c.fruit;if(!c.farm)s.wild--;
   c.fruit=0;c.farm=0;c.fruitID=0;
  }else if(c.rev!=b.version)return false;
  else if(item==Meat){
   if(!c.meat)return false;
   c.loose[Meat]+=c.meat;c.meat=0;
  }else if(source==CHOP){
   if(!c.tree||c.cleared)return false;
   c.tree=0;c.cleared=1;c.stack=1;c.loose[Timber]+=3;
  }else{
   if(c.node==item&&item&&!c.crop)c.node=0;
   else if(source==DIG&&clear(c)&&(!c.cleared||c.stack)){if(c.stack)c.stack--;c.cleared=1;}
   else return false;
   c.height--;c.loose[item]++;
   if(source==DIG&&!c.stack)c.vacant=1;
   settleWater(a,k,t);
  }
  c.rev++;s.gathered[source]++;return true;
 }
 if(b.target&&c.rev!=b.version)return false;
 switch(cmd){
  case DIG:case STONE:case ORE:case WOOD:case CHOP:case HARVEST:return false;
  case PLACE:
   if(movingWater){
    if(!v.whole||v.items[Water]!=4||nearby(a,b,92,1.12,t)!=int(k))return false;
    changeWater(a,k,true,t);settleWater(a,k,t);v.items[Water]=v.whole=0;break;
   }
   if(!item&&b.tool.type){if(!clear(c))return false;c.station=b.tool;b.tool=Tool{};c.height++;c.rev++;break;}
   if(!item||b.hand!=item)return false;
   c.loose[item]++;
   b.hand=0;break;
  case SOW:
   if(!available(a,k)||b.hand!=Seed)return false;
   b.hand=0;s.wet+=c.wet;c.crop=t+(c.wet?167:500);s.crops[s.nc++]=k;c.rev++;break;
  case IRRIGATE:if(!c.crop||c.wet||c.irrigated||!waterInHand(b))return false;
   if(b.hand==Water)b.hand=0;else {b.tool.items[Water]--;b.tool.whole=0;}
   c.irrigated=1;c.crop=t+(c.crop-t+2)/3;break;
  case KILN:case CHEST:case BUCKET:{
   U r=cmd==KILN?Rock:Timber,n=cmd==BUCKET?2:4;
   if(!recipe(a,b,r,n))return false;
   material(a,b,r,n,true);b.tool=Tool{};b.tool.type=cmd;b.tool.uid=++s.serial;break;}
  case FENCE:if(!recipe(a,b,Timber,1))return false;material(a,b,Timber,1,true);b.hand=Post;floorCell.loose[Post]+=3;break;
  case INSTALL:
   if(item){if(!blockSite(c)||b.hand!=item||item>Mineral)return false;
    if(!c.natural)changeWater(a,k,false,t);
    c.node=item;c.height++;b.hand=0;c.rev++;break;}
   if(!clear(c)||!b.tool.type)return false;c.station=b.tool;b.tool=Tool{};c.height++;c.rev++;break;
  case CARRY:
   if(item){if(!c.loose[item])return false;c.loose[item]--;b.hand=item;break;}
   if(!portable(v))return false;b.tool=v;v=Tool{};c.height--;c.rev++;settleWater(a,k,t);break;
  case STORE:case WITHDRAW:case WATER:
   if(movingWater){
    if(volume(v)||nearby(a,b,WATER,1.65,t)!=int(k))return false;
    if(twoSources(a,k))c.rev++;else changeWater(a,k,false,t);
    v.items[Water]=4;v.whole=1;break;
   }
   if(cmd==WITHDRAW){if(!v.items[item])return false;v.items[item]--;v.whole=0;b.hand=item;}
   else{if(!fits(v,item))return false;
    if(cmd==WATER){if(!waterNear(a,b))return false;}
    else{if(b.hand!=item)return false;b.hand=0;}
    v.items[item]++;}
   break;
  case SMELT:case POTTERY:
   if(v.type!=KILN||v.product||v.ready||!material(a,b,Timber,1)||!material(a,b,item,1))return false;
   material(a,b,Timber,1,true);material(a,b,item,1,true);v.product=cmd==SMELT?Copper:Pot;v.ready=t+(cmd==SMELT?120:80);s.fixtures[s.nf++]=k;break;
  case UNLOAD:
   if(v.type!=KILN||v.ready||!v.product)return false;
   if(v.product==Pot){if(b.tool.type)return false;b.tool=Tool{};b.tool.type=Pot;b.tool.uid=++s.serial;}
   else b.hand=Copper;v.product=0;break;
  case BUILD:case CLOSE:
   for(U i=0;i<34;i++)if(s.mobs[i].hp&&cell(s.mobs[i].x,s.mobs[i].z)==k)return false;
   if(cmd==BUILD){
    if(!clear(c)||b.hand!=Post)return false;b.hand=0;c.fence=1;c.rev++;break;
   }
   // fall through to gate operation
  case OPEN:if(!c.gate||t<c.lock||(c.gate==2)==(cmd==OPEN)||nearby(a,b,cmd,1.35,t)!=int(k))return false;
   c.gate=cmd==OPEN?2:1;c.lock=t+17;break;
  case GATE:if(!c.fence||c.gate||!material(a,b,Timber,1))return false;material(a,b,Timber,1,true);c.gate=1;c.lock=t+17;c.rev++;break;
  case DISMANTLE:if(!c.fence)return false;b.hand=Post;if(c.gate)c.loose[Timber]++;c.fence=c.gate=c.lock=0;c.rev++;settleWater(a,k,t);break;
  default:return false;
 }
 return true;
}
D bool work(Task& a,U f,U t){
 Body& b=a.body[f];World& s=*a.world;
 if(!b.job)return false;
 R cost=s.costs[2*(b.job==COLLECT?b.gather:b.job)+1];
 if(b.dead||t<b.hurt||b.energy+1e-8<cost-b.paid){
  Funnel& u=a.flow[f*48+b.job];u.interrupted++;if(t<b.hurt)u.injury++;else u.exhausted++;
  b.job=0;b.cool=t+5;s.interrupted++;return false;
 }
 if(sustained(b.job)&&t>b.start){
  R strength=b.signal[b.job];
  bool conflict=(b.signal[HIT]&&t>=b.swing&&b.energy>=4.)||
   (b.signal[EAT]&&t>=b.rest&&(b.hand==Food||b.hand==Meat||nearby(a,b,EAT,1.2,t)>=0));
  for(U j=6;j<=37&&!conflict;j++)if(j!=b.job&&b.signal[j]>strength){
   U costKey=j;
   if(plan(a,b,j,t,true,&costKey)&&b.energy>=s.costs[costKey*2+1])conflict=true;
  }
  bool away=false;
  if(b.target){
   U site=b.target-1;
   R reach=b.job==COLLECT?(b.item==Food?1.15:b.item==Meat?1.2:b.gather==CHOP?1.46:1.5):2.05;
   away=range(b,site)>reach*reach||fabs(b.y-a.cells[site].height)>=2.5;
  }
  if(conflict||away||(!strength&&t>=b.maintainUntil)){
   a.flow[f*48+b.job].interrupted++;s.cancelled[f*48+b.job]++;s.interrupted++;
   b.job=0;b.cool=t;return false;
  }
  if(strength){
   b.maintainUntil=t+4;
   U anchor=b.read[b.job];
   if(anchor&&anchor!=b.anchors[b.anchorCount-1]){
    if(b.anchorCount>=64){s.failed=715;return false;}
    b.anchors[b.anchorCount++]=anchor;
   }
  }
 }
 R next=cost*(t-b.start)/(b.due-b.start);
 b.energy-=next-b.paid;s.labor+=next-b.paid;b.paid=next;
 b.speed=b.vy=0;b.secretion=b.openTicks=0;
 if(t>=b.due){
  if(finish(a,b,t)){
   U j=b.job==COLLECT?b.gather:b.job;
   if(b.target&&(j==DIG||j==STONE||j==ORE||j==WOOD||j==CHOP||j==PLACE||j==BUILD||j==DISMANTLE||j==INSTALL||j==GATE||j==OPEN||j==CLOSE)){
    U k=b.target-1;soundPulse(a,X(k),Z(k),.65,a.cells[k].height,t);
   }
   if(b.job==CARRY&&(b.hand==Food||b.hand==Meat))a.world->pickedFood[f]++;
   emit(a,f,b.job,b.jobAnchor,b.start);
  }else {s.invalid++;a.flow[f*48+b.job].invalid++;}
  b.job=0;b.cool=t+5;
 }
 return true;
}
