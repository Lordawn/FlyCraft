
// Wire IDs retained for weight-bank compatibility: PLACE=Drop, INSTALL=Place,

D bool reservedGather(U c){return c==6||c==14||c==15||c==16||c==17||c==22||c==23||c==24||c==25||c==26||c==27||c==28||c==29||c==31||c==32||c==33||c==34||c==35||c==36||c==37||c==41;}
D bool sustained(U c){return c==COLLECT||c==INSTALL||c==DISMANTLE;}
D bool implement(U x){return x>=Chisel&&x<=BronzePick;}
D bool axe(U x){return x==Axe||x==BronzeAxe;}
D bool pickaxe(U x){return x==Pickaxe||x==BronzePick;}
D void wear(Body& b){if(implement(b.tool.type)&&b.tool.life&&!--b.tool.life)b.tool=Tool{};}
D void give(Body& b,U id,World& w){
 if(id==KILN||id==CHEST||id==BUCKET||id==Pot||implement(id)){
  b.tool=Tool{};b.tool.type=id;b.tool.uid=++w.serial;
  if(implement(id))b.tool.life=id==Chisel?24:id>=BronzeAxe?100:40;
 }else b.hand=id;
}
D bool looseItem(U i){return i>0&&i<=Rod&&i!=Pot;}
D U volume(Tool& v){U n=0;for(U j=1;j<=Rod;j++)n+=v.items[j];for(U j=0;j<4;j++)n+=v.qty[j];return n;}
D bool portable(Tool& v){
 return v.type&&!v.ready&&!v.product&&!v.fire&&!v.charge&&!v.firing&&
  (v.type==Pot||v.type==BUCKET||!volume(v));
}
D bool fits(Tool& v,U i){
 U n=volume(v);
 if(v.type==BUCKET)return i>=Rock&&i<=Seed&&n<4&&(!n||v.items[i]);
 if(v.type==CHEST)return looseItem(i)&&i!=Water&&n<24;
 return v.type==Pot&&(i==Water||i==Food||i==Meat||i==Seed)&&n<(i==Water?1u:8u)&&(!n||v.items[i]);
}
D U uniqueContent(Tool& v){for(U j=1;j<=Rod;j++)if(v.items[j])return j;return 0;}
D U compartment(Body& b,U k){
 R dx=b.x-X(k),dz=b.z-Z(k);
 return fabs(dx)>fabs(dz)?(dx>0?1:3):(dz>0?2:0);
}
D bool waterInHand(Body& b){return b.hand==Water||((b.tool.type==Pot||b.tool.type==BUCKET)&&b.tool.items[Water]);}
D R bucketLoad(Body& b){return b.tool.type==BUCKET?volume(b.tool)/4.:0.;}
D bool waterSpace(Cell& c){
 return !c.slab&&!c.node&&!c.station.type&&!c.tree&&!c.crop&&!c.fence&&!c.stack;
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


// A table has one continuous surface. Grid coordinates exist only for material placement.
D bool connected(Cell& a,Cell& b){return a.slab&&b.slab&&fabs(a.height-b.height)<1e-7;}
D bool debris(Cell& c){
 if(c.package.type)return true;
 for(U i=1;i<=Rod;i++)if(c.loose[i])return true;
 return false;
}
D bool occupied(Cell& c){return c.part||c.productCount||debris(c);}
D void rim(Task& a,U k){
 Cell& c=a.cells[k];c.rim=0;
 if(!c.slab)return;
 for(int d=0;d<4;d++){
  int j=cardinal(k,d);if(j<0||!connected(c,a.cells[j]))c.rim|=1u<<d;
 }
}
D void refreshRim(Task& a,U k){
 rim(a,k);
 for(int d=0;d<4;d++){int j=cardinal(k,d);if(j>=0)rim(a,j);}
}
// Simulation of a bridge at the final working height without mutating the world.
D __noinline__ bool surface(Task& a,U k,BuildPlan& p,bool adding,bool empty){
 Cell& c=a.cells[k];if(!adding&&!c.slab)return false;
 const R height=c.height-(adding?.5:0.);
 U loX=k%64,hiX=loX,loZ=k/64,hiZ=loZ;
 p.size=1;p.site[0]=k;p.root=k;p.count=p.recipe=0;
 for(U head=0;head<p.size;head++){
  U u=p.site[head];
  if(empty&&occupied(a.cells[u]))return false;
  for(int d=0;d<4;d++){
   int v=cardinal(u,d);if(v<0)continue;
   Cell& q=a.cells[v];if(!q.slab||fabs(q.height-height)>=1e-7)continue;
   U j=0;while(j<p.size&&p.site[j]!=U(v))j++;if(j<p.size)continue;
   loX=min(loX,U(v)%64);hiX=max(hiX,U(v)%64);loZ=min(loZ,U(v)/64);hiZ=max(hiZ,U(v)/64);
   if(hiX-loX>=5||hiZ-loZ>=5||p.size>=25)return false;
   p.site[p.size++]=v;p.root=min(p.root,U(v));
  }
 }
 for(U i=1;i<p.size;i++){
  U j=i,v=p.site[i];while(j&&p.site[j-1]>v){p.site[j]=p.site[j-1];j--;}p.site[j]=v;
 }
 p.stamp=a.cells[p.root].rev;
 return true;
}
D void edited(Task& a,BuildPlan& p){
 for(U i=0;i<p.size;i++)a.cells[p.site[i]].resume=0;
 a.cells[p.root].rev++;
}
D U form(Task& a,BuildPlan& p,U bits){
 U size=__popc(bits);if(size<2||size>4)return 0;
 U origin=p.site[__ffs(bits)-1],shape=0,sticks=0,rock=0,copper=0,board=0;
 for(U b=bits;b;b&=b-1){
  U k=p.site[__ffs(b)-1],d=k-origin;
  U t=a.cells[k].part;
  if(d%64>2||d/64>2)return 0;
  U bit=1u<<(d%64+3*(d/64));shape|=bit;
  if(t==Rod)sticks|=bit;else if(t==Rock)rock|=bit;else if(t==Copper)copper|=bit;else if(t==Board)board|=bit;
 }
 if((shape==3||shape==9)&&board==shape)return BUCKET;
 if((shape==7||shape==73)&&__popc(sticks)==2&&__popc(board)==1)return FENCE;
 if(shape!=27)return 0; // 2x2 in a three-column local mask
 if(board==shape)return CHEST;
 if(rock==shape)return KILN;
 if(__popc(sticks)!=2)return 0;
 bool diagonal=sticks==17||sticks==10;
 if(__popc(rock)==2)return diagonal?Pickaxe:Axe;
 if(__popc(copper)==2)return diagonal?BronzePick:BronzeAxe;
 return 0;
}
// Five canonical placements at the first uncovered occupied cell.
// No rotation duplicates. Count exact covers up to two, including mixed covers.
D __noinline__ bool resolve(Task& a,U target,BuildPlan& p){
 if(!surface(a,target,p,false,false))return false;
 U left=0,expected=0;
 for(U i=0;i<p.size;i++){
  Cell& c=a.cells[p.site[i]];
  if(c.productCount||debris(c))return false;
  if(c.part)left|=1u<<i;
  if(c.resume){if(expected&&expected!=c.resume)return false;expected=c.resume;}
 }
 if(!left)return false;
 U options[25][5]={},num[25]={},adj[25]={};
 for(U i=0;i<p.size;i++)if(left&(1u<<i)){
  U u=p.site[i],east=0,south=0,se=0,ee=0,ss=0;
  for(U j=i+1;j<p.size;j++)if(left&(1u<<j)){
   U v=p.site[j],bit=1u<<j;
   if(v==u+1&&u%64<63)east=bit;
   if(v==u+2&&u%64<62)ee=bit;
   if(v==u+64)south=bit;
   if(v==u+128)ss=bit;
   if(v==u+65&&u%64<63)se=bit;
   if(bit==east||bit==south){adj[i]|=bit;adj[j]|=1u<<i;}
  }
  U self=1u<<i,patterns[5]={self|east,self|south,self|east|south|se,self|east|ee,self|south|ss};
  for(U j=0;j<5;j++){
   U mask=patterns[j];
   if(__popc(mask)!=(j<2?2:j==2?4:3))continue;
   if(form(a,p,mask))options[i][num[i]++]=mask;
  }
 }
 // A whole connected four-board square means one chest, not two buckets.
 for(U unseen=left;unseen;){
  U i=__ffs(unseen)-1,component=1u<<i,queue=component;
  while(queue){int j=__ffs(queue)-1;queue&=queue-1;queue|=adj[j]&~component;component|=adj[j];}
  unseen&=~component;
  if(form(a,p,component)==CHEST){num[i]=1;options[i][0]=component;}
 }
 U remain[14]={},cursor[14]={},chosen[14]={},depth=0;
 remain[0]=left;
 for(;;){
  if(!remain[depth]){
   if(p.count)return false;
   for(U j=0;j<depth;j++){
    U r=form(a,p,chosen[j]);
    if(!r||(expected&&expected!=r)||(p.recipe&&p.recipe!=r))return false;
    p.recipe=r;p.mask[j]=chosen[j];
   }
   p.count=depth;
  }else{
   U i=__ffs(remain[depth])-1;
   bool forward=false;
   while(cursor[depth]<num[i]){
    U bits=options[i][cursor[depth]++];
    if((bits&remain[depth])!=bits)continue;
    chosen[depth]=bits;remain[depth+1]=remain[depth]^bits;
    depth++;cursor[depth]=0;forward=true;break;
   }
   if(forward)continue;
  }
  if(!depth)break;
  depth--;
 }
 return p.count!=0;
}
D bool busy(Task& a,Body& b,U root){
 for(U i=0;i<a.qty;i++){Body& v=a.body[i];if(&v!=&b&&!v.dead&&v.job&&v.op==ASSEMBLE&&v.batch.root==root)return true;}
 return false;
}
D bool commitUnit(Task& a,Body& b){
 BuildPlan& p=b.batch;
 if(b.unit>=p.count||a.cells[p.root].rev!=p.stamp)return false;
 U mask=p.mask[b.unit];if(form(a,p,mask)!=p.recipe)return false;
 for(U j=0;j<p.size;j++)if(mask&(1u<<j)){
  Cell& c=a.cells[p.site[j]];if(!c.slab||!c.part||c.productCount)return false;
 }
 for(U j=0;j<p.size;j++){
  Cell& c=a.cells[p.site[j]];
  if(mask&(1u<<j))c.part=0;
  if(c.part&&!c.productCount)c.resume=p.recipe;
 }
 Cell& first=a.cells[p.site[__ffs(mask)-1]];
 first.part=p.recipe;first.productCount=p.recipe==FENCE?4:1;
 p.stamp=++a.cells[p.root].rev;b.unit++;
 a.world->products[p.recipe]+=first.productCount;
 return true;
}


D U looseAt(Cell& c,Body& b,U k){
 R best=1.e10;U item=0;
 for(U i=1;i<=Rod;i++)if(c.loose[i]){
  R x=X(k)+(int(i%3)-1)*.26-b.x,z=Z(k)+(int(i/3)-1)*.22-b.z;
  R front=x*sin(b.angle)-z*cos(b.angle);
  R side=fabs(x*cos(b.angle)+z*sin(b.angle));
  R score=side+.1*sqrt(x*x+z*z)+(front<0?.6:0.);
  if(score<best){best=score;item=i;}else if(score==best)item=0;
 }
 return item;
}
D int focus(Task& a,Body& b,U cmd){
 if(cmd==PLACE){
  U at=cell(b.x,b.z);
  if(a.cells[at].slab)at=cell(b.x+sin(b.angle),b.z-cos(b.angle));
  return at;
 }
 if(a.scene==9&&cmd==CARRY)return nearby(a,b,CARRY,1.5,a.world->tick);
 R dx=sin(b.angle),dz=-cos(b.angle);
 U here=cell(b.x,b.z),target=cell(b.x+.92*dx,b.z+.92*dz);
 // First occupied tile along the forward contact ray. Do not scan for a valid recipe.
 for(int i=0;i<=15;i++){
  R x=b.x+.10*i*dx,z=b.z+.10*i*dz;
  if(x< -32.5||x>=31.5||z< -32.5||z>=31.5)break;
  U k=cell(x,z);Cell& c=a.cells[k];
  if(fabs(b.y-c.height)>=2.5)continue;
  if(k==here&&target!=here&&(cmd==INSTALL||cmd==STORE||cmd==WITHDRAW||cmd==DISMANTLE)&&i<5)continue;
  if(k==here&&i>=5&&target!=here)continue;
  if(c.slab||c.node||c.tree||c.fence||c.station.type||c.crop||c.fruit||c.meat||c.package.type||!c.natural)return k;
  if(cmd==COLLECT||cmd==CARRY)for(U j=1;j<=Rod;j++)if(c.loose[j])return k;
 }
 return fabs(b.y-a.cells[target].height)<2.5?int(target):-1;
}
D void tickKilns(Task& a,U t){
 World& s=*a.world;
 for(U j=s.nf;j>0;j--){
  Cell& c=a.cells[s.fixtures[j-1]];Tool& v=c.station;
  if(v.type==KILN&&v.ready&&v.charge&&!v.product&&++v.firing>=(v.charge==Mineral?120u:80u)){
   v.product=v.charge==Mineral?Copper:Pot;
   if(v.product==Copper)s.copper++;else s.pots++;
   v.charge=v.firing=0;c.rev++;
  }
  if(v.type!=KILN||!v.ready||t>=v.ready){v.ready=0;s.fixtures[j-1]=s.fixtures[--s.nf];c.rev++;}
 }
}
D __noinline__ bool plan(Task& a,Body& b,U cmd,U t,bool probeOnly=false,R *costKey=nullptr,U *outOp=nullptr,U *outSite=nullptr){
 if(reservedGather(cmd))return false;
 int at=focus(a,b,cmd);
 // Hand processing uses the body cell only for delivery. Keep targeted gate construction.
 bool handwork=cmd==COLLECT&&!b.tool.type&&(b.hand==Rock||b.hand==Timber||b.hand==Board);
 if(handwork&&b.hand==Timber&&at>=0&&a.cells[at].fence&&!a.cells[at].gate)handwork=false;
 if(handwork)at=cell(b.x,b.z);
 if(at<0)return false;
 U k=U(at),op=0,id=0,kind=cmd,held=b.tool.type,slot=compartment(b,k),steps=0;
 R cost=0;
 World& w=*a.world;Cell& c=a.cells[k];Tool& v=c.station;
 U loose=looseAt(c,b,k);
 bool free=emptyHand(b);
 BuildPlan p;
 if(handwork){
  if(fabs(b.y-c.height)>=2.5)return false;
  if(c.slab&&(!surface(a,k,p,false,false)||busy(a,b,p.root)||c.part))return false;
  id=b.hand;
  op=id==Rock?MAKE_CHISEL:id==Timber?RAWBOARD:RAWROD;
 }else if(cmd==PLACE){
  if(c.slab&&(!surface(a,k,p,false,false)||busy(a,b,p.root)||c.part))return false;
  if(free||(held&&c.package.type))return false;
  op=held?PORTABLE_DROP:DROP_LOOSE;id=b.hand;
 }else if(c.slab){
  if(!surface(a,k,p,false,false)||busy(a,b,p.root))return false;
  if(cmd==CARRY&&free){
   if(c.package.type)op=TAKE_TOOL;
   else if(loose){op=GET_LOOSE;id=loose;}
   else if(c.part){op=TAKE_PART;id=c.part;}
  }
  if(cmd==INSTALL&&looseItem(b.hand)&&!c.part){
   for(U i=0;i<p.size;i++)if(a.cells[p.site[i]].productCount)return false;
   op=PUT_PART;id=b.hand;
  }
  if(cmd==DISMANTLE&&free&&surface(a,k,p,false,true))op=REMOVE_TABLE;
  if(cmd==COLLECT&&free&&resolve(a,k,p)){
   op=ASSEMBLE;id=p.recipe;steps=(id==KILN?60:id==CHEST?40:id==FENCE?16:32);cost=steps*.2;
  }
 }else if(cmd==CARRY&&free){
  if(c.package.type)op=TAKE_TOOL;
  else if(loose){op=GET_LOOSE;id=loose;}
  else if(portable(v))op=PUT_TOOL;
 }else if(cmd==INSTALL){
  if(held&&!implement(held)&&clear(c))op=PLACE_STATION;
  if(b.hand>=Rock&&b.hand<=Mineral&&blockSite(c)){op=PUT_BLOCK;id=b.hand;}
  if(b.hand==Post&&clear(c))op=PLACE_POST;
 }else if(cmd==DISMANTLE&&free){
  if(c.placed&&c.node)op=REMOVE_BLOCK;
  else if(c.fence)op=REMOVE_POST;
  else if(portable(v)&&!volume(v))op=REMOVE_STATION;
 }else if(cmd==STORE&&b.hand){
  id=b.hand;
  if(v.type==KILN&&!v.product){
   if(slot==0&&!v.charge&&(id==Mineral||id==Soil))op=CHARGE;
   if(slot==2&&!v.fire&&id==Timber)op=STOKE;
  }else if(fits(v,id)&&(v.type!=CHEST||(!v.qty[slot]||v.bin[slot]==id)&&v.qty[slot]<6))op=PUT_STORE;
 }else if(cmd==WITHDRAW&&free){
  if(v.type==KILN){
   if(slot==1&&v.product){op=TAKE_FROM_KILN;id=v.product;}
   else if(slot==0&&v.charge&&!v.ready){op=GET_STORE;id=v.charge;}
   else if(slot==2&&v.fire){op=GET_STORE;id=Timber;}
  }else if(v.type){
   id=v.type==CHEST?v.bin[slot]:uniqueContent(v);if(id)op=GET_STORE;
  }
 }else if(cmd==COLLECT){
  if(v.type==KILN&&free&&slot==3&&v.fire&&!v.ready&&!v.product)op=IGNITE;
  else if(c.fence){
   if(b.hand==Timber&&!c.gate)op=MAKE_GATE;
   else if(free&&c.gate&&t>=c.lock)op=TURN_GATE;
  }else if(c.node==Rock&&c.placed&&held==Chisel){
   if(!surface(a,k,p,true,true))return false;
   op=CARVE;steps=36;cost=6;
  }else if(c.placed||v.type||c.package.type)return false;
  else if(b.hand==Seed&&available(a,k))op=PLANT;
  else if(waterInHand(b)&&c.crop>t&&!c.wet&&!c.irrigated)op=IRRIGATE_FIELD;
  else if((held==Pot||held==BUCKET)&&!c.natural&&volume(b.tool)==0)op=FILL;
  else if(held==BUCKET&&b.tool.whole&&clear(c))op=POUR;
  else if(free||implement(held)){
   if(!loose){
    if(c.fruit&&range(b,k)<1.15*1.15){kind=c.farm?HARVEST:COLLECT;id=Food;}
    else if(c.meat&&range(b,k)<1.44)id=Meat;
    else if(c.tree&&!c.cleared){kind=CHOP;id=Timber;}
    else if(c.node&&!c.crop){id=c.node;kind=id==Rock?STONE:id==Timber?WOOD:id==Soil?DIG:ORE;}
    else if(clear(c)&&(!c.cleared||c.stack)){id=Soil;kind=DIG;}
    if(id)op=HARVEST_RAW;
   }
  }
 }
 if(!op)return false;
 if(op==MAKE_CHISEL&&c.package.type)return false;
 if(op==CARVE&&(c.package.type||loose))return false;

 if(op==HARVEST_RAW){
  R efficiency=held==Chisel?1.1:(axe(held)&&id==Timber||pickaxe(held)&&(id==Mineral||id==Rock))?(held>=BronzeAxe?3.2:2.):1.;
  steps=U(ceil(fmax(1.,floor(w.costs[kind*2]*20+.5))/efficiency));cost=w.costs[kind*2+1];
 }else if(!steps){
  steps=op==IGNITE?30:op==MAKE_CHISEL?24:op==RAWBOARD||op==RAWROD?20:cmd==DISMANTLE?18:op==MAKE_GATE?20:cmd==INSTALL?8:cmd==COLLECT?8:4;
  cost=steps*.12;
  // Existing world tariffs are indexed by physical operation, not neural intent.
  U tariff=op==PLANT?SOW:op==IRRIGATE_FIELD?IRRIGATE:op==FILL?WATER:op==TURN_GATE?OPEN:
   op==MAKE_GATE?GATE:op==PLACE_POST?BUILD:op==IGNITE?SMELT:op==TAKE_FROM_KILN?UNLOAD:
   cmd==COLLECT?0:cmd;
  if(tariff&&w.costs[2*tariff]>0){
   steps=U(w.costs[2*tariff]*20+.5);cost=w.costs[2*tariff+1];
  }
 }
 if(costKey)*costKey=cost;
 if(outOp)*outOp=opRow(op,kind,id);if(outSite)*outSite=k+1;
 if(probeOnly)return true;
 measureOp(a,U(&b-a.body),opRow(op,kind,id))[Chosen]++;
 if(b.energy+1.e-8<cost){w.denied++;a.flow[(&b-a.body)*48+cmd].denied++;b.cool=t+8;return false;}
 if(op==ASSEMBLE){b.batch=p;b.unit=0;}
 b.job=cmd;b.op=op;b.fruitKey=c.fruitID;b.renew=0;b.item=id;b.gather=kind;b.target=k+1;b.version=c.rev;b.slot=slot;b.toolID=b.tool.uid;b.stationID=v.uid;
 b.due=t+steps;b.start=t;b.paid=0;b.price=cost;b.jobAnchor=b.read[cmd];b.maintainUntil=t+4;b.anchors[0]=b.jobAnchor;b.anchorCount=1;
 activeOp(a,b)[StartJobs]++;w.started++;a.flow[(&b-a.body)*48+cmd].started++;return true;
}

D __noinline__ bool finish(Task& a,Body& b,U t){
 if(!b.job||!b.target)return false;
 World& s=*a.world;U k=b.target-1,item=b.item;Cell& c=a.cells[k];Tool& v=c.station;
 if(b.dead||range(b,k)>2.05*2.05||fabs(b.y-c.height)>=2.5||b.tool.uid!=b.toolID)return false;
 if(b.op==ASSEMBLE)return emptyHand(b)&&commitUnit(a,b);
 if(c.slab){BuildPlan room;
  if(!surface(a,k,room,false,false)||busy(a,b,room.root))return false;
 }
 if(b.version!=c.rev||v.uid!=b.stationID)return false;
 BuildPlan p;
 switch(b.op){
 case DROP_LOOSE:
 case GET_LOOSE:
  if(!looseItem(item))return false;
  if(b.job==PLACE){if(b.hand!=item)return false;b.hand=0;c.loose[item]++;}
  else {if(!c.loose[item]||!emptyHand(b))return false;c.loose[item]--;b.hand=item;}
  break;
 case PORTABLE_DROP:if(c.package.type||!b.tool.type)return false;c.package=b.tool;b.tool=Tool{};break;
 case TAKE_TOOL:if(!emptyHand(b)||!c.package.type)return false;b.tool=c.package;c.package=Tool{};break;
 case PUT_TOOL:if(!emptyHand(b)||!portable(v))return false;b.tool=v;v=Tool{};c.height--;settleWater(a,k,t);break;
 case RAWBOARD:case RAWROD:case MAKE_CHISEL:
  if(!item||b.hand!=item||b.tool.type||cell(b.x,b.z)!=k)return false;
  if(item!=(b.op==MAKE_CHISEL?Rock:b.op==RAWBOARD?Timber:Board))return false;
  if((b.op==MAKE_CHISEL&&c.package.type)||(c.slab&&c.part))return false;
  b.hand=0;
  if(b.op==MAKE_CHISEL){c.package.type=Chisel;c.package.life=24;c.package.uid=++s.serial;}
  else{c.loose[item==Timber?Board:Rod]+=item==Timber?4:2;}
  break;
 case CARVE:
  if(!c.placed||c.node!=Rock||b.tool.type!=Chisel||!surface(a,k,p,true,true))return false;
  c.node=c.placed=0;c.slab=1;c.height-=.5;refreshRim(a,k);wear(b);break;
 case REMOVE_TABLE:
  if(!surface(a,k,p,false,true))return false;
  c.height-=.5;c.slab=0;c.loose[Rock]++;refreshRim(a,k);settleWater(a,k,t);break;
 case PUT_PART:case TAKE_PART:
  if(!surface(a,k,p,false,false)||busy(a,b,p.root))return false;
  if(b.op==PUT_PART){
   if(c.part||b.hand!=item||c.package.type||looseAt(c,b,k))return false;
   for(U i=0;i<p.size;i++)if(a.cells[p.site[i]].productCount)return false;
   c.part=item;b.hand=0;edited(a,p);
  }else{
   if(!emptyHand(b)||!item||c.part!=item)return false;
   if(c.productCount){if(!--c.productCount)c.part=0;a.cells[p.root].rev++;}
   else{c.part=0;edited(a,p);}
   give(b,item==FENCE?Post:item,s);
  }
  break;
 case PUT_BLOCK:
  if(b.hand!=item||!blockSite(c))return false;
  if(!c.natural)changeWater(a,k,false,t);
  c.node=item;c.placed=1;c.height++;b.hand=0;break;
 case REMOVE_BLOCK:
  if(!c.placed||!c.node)return false;
  c.loose[c.node]++;c.node=c.placed=0;c.height--;settleWater(a,k,t);break;
 case PLACE_STATION:
  if(!clear(c)||!b.tool.type)return false;
  v=b.tool;b.tool=Tool{};c.height++;break;
 case REMOVE_STATION:
  if(!portable(v)||volume(v))return false;
  if(v.type==KILN)c.loose[Rock]+=4;
  else if(v.type==Pot)c.loose[Soil]++;
  else c.loose[Board]+=v.type==BUCKET?2:4;
  v=Tool{};c.height--;settleWater(a,k,t);break;
 case PLACE_POST:
  if(b.hand!=Post||!clear(c))return false;
  for(int i=0;i<34;i++)if(s.mobs[i].hp&&cell(s.mobs[i].x,s.mobs[i].z)==k)return false;
  c.fence=1;b.hand=0;break;
 case REMOVE_POST:if(!c.fence)return false;c.loose[Post]++;if(c.gate)c.loose[Timber]++;c.fence=c.gate=c.lock=0;settleWater(a,k,t);break;
 case TURN_GATE:if(!c.gate||t<c.lock)return false;c.gate=3-c.gate;c.lock=t+17;break;
 case MAKE_GATE:if(!c.fence||c.gate||b.hand!=Timber)return false;b.hand=0;c.gate=1;c.lock=t+17;break;
 case PUT_STORE:
  if(!fits(v,item)||b.hand!=item)return false;
  if(v.type==CHEST){if(v.qty[b.slot]>=6||(v.qty[b.slot]&&v.bin[b.slot]!=item))return false;v.bin[b.slot]=item;v.qty[b.slot]++;}
  else v.items[item]++;
  b.hand=0;break;
 case GET_STORE:
  if(!emptyHand(b)||!item)return false;
  if(v.type==KILN){
   if(b.slot==2&&v.fire)v.fire=0;
   else if(!v.ready&&v.charge==item){v.charge=v.firing=0;}else return false;
  }else if(v.type==CHEST){
   if(v.bin[b.slot]!=item||!v.qty[b.slot])return false;
   if(!--v.qty[b.slot])v.bin[b.slot]=0;
  }else{if(!v.items[item])return false;v.items[item]--;v.whole=0;}
  b.hand=item;break;
 case CHARGE:if(v.charge||v.product||b.hand!=item)return false;v.charge=item;b.hand=0;break;
 case STOKE:if(v.fire||b.hand!=Timber)return false;v.fire=1;b.hand=0;break;
 case IGNITE:
  if(!v.fire||v.ready||v.product||s.nf>=4096)return false;
  v.fire=0;v.ready=t+140;s.fixtures[s.nf++]=k;break;
 case TAKE_FROM_KILN:
  if(!emptyHand(b)||v.product!=item)return false;
  give(b,item,s);v.product=0;break;
 case PLANT:if(!available(a,k)||b.hand!=Seed)return false;
  b.hand=0;s.wet+=c.wet;c.crop=t+(c.wet?167:500);s.crops[s.nc++]=k;break;
 case IRRIGATE_FIELD:
  if(c.crop<=t||c.wet||c.irrigated||!waterInHand(b))return false;
  if(b.hand==Water)b.hand=0;else {b.tool.items[Water]--;b.tool.whole=0;}
  c.irrigated=1;c.crop=t+(c.crop-t+2)/3;break;
 case FILL:
  if(c.natural||volume(b.tool))return false;
  if(b.tool.type==BUCKET){
   if(!twoSources(a,k)){changeWater(a,k,false,t);settleWater(a,k,t);}
   b.tool.items[Water]=4;b.tool.whole=1;
  }else b.tool.items[Water]=1;
  break;
 case POUR:
  if(!b.tool.whole||!clear(c))return false;
  changeWater(a,k,true,t);settleWater(a,k,t);b.tool.items[Water]=b.tool.whole=0;break;
 case HARVEST_RAW:{
  if(!emptyHand(b)&&!implement(b.tool.type))return false;
  const U source=b.gather;
  if(item==Food){
   if(!c.fruit||b.fruitKey!=c.fruitID||bool(c.farm)!=(source==HARVEST))return false;
   c.loose[Food]+=c.fruit;if(!c.farm)s.wild--;
   c.fruit=0;c.farm=0;c.fruitID=0;
  }else if(item==Meat){
   if(!c.meat)return false;
   c.loose[Meat]+=c.meat;c.meat=0;
  }else if(source==CHOP){
   if(!c.tree||c.cleared)return false;
   c.tree=0;c.cleared=1;c.stack=1;c.loose[Timber]+=3;
  }else{
   if(c.node==item&&item&&!c.crop&&!c.placed)c.node=0;
   else if(source==DIG&&clear(c)&&(!c.cleared||c.stack)){if(c.stack)c.stack--;c.cleared=1;}
   else return false;
   c.height--;c.loose[item]++;
   if(source==DIG&&!c.stack)c.vacant=1;
   settleWater(a,k,t);
  }
  s.gathered[source]++;wear(b);break;
 }
 default:return false;
 }
 c.rev++;return true;
}
// Rows 126/127 are telemetry only. Counters outlive the life-local state.
D U* lifeTrace(Task& a,U f){
 U *p=measureOp(a,f,126);
 if(p[0]!=a.body[f].generation){for(U j=0;j<OpFields;j++)p[j]=0;p[0]=a.body[f].generation;}
 return p;
}
D void traceDone(Task& a,U f,U oldTool){
 Body& b=a.body[f];U* p=lifeTrace(a,f);U* n=measureOp(a,f,127);
 U op=b.op,k=b.target;
 if(op==GET_LOOSE){
  p[1]=b.hand;
  if(p[2]==b.hand&&p[3]==k){n[2]++;p[2]=0;}
 }else{
  if(op==RAWBOARD||op==RAWROD||op==MAKE_CHISEL){
   if(p[1]==b.item){n[1]++;p[2]=op==RAWBOARD?Board:op==RAWROD?Rod:Chisel;p[3]=k;}
  }
  if(op==TAKE_TOOL&&b.tool.type==Chisel){
   p[4]=b.tool.uid;
   if(p[2]==Chisel&&p[3]==k){n[2]++;p[2]=0;}
  }
  if(op==CARVE&&oldTool&&oldTool==p[4]){n[3]++;p[4]=0;}
  if(op==PLANT&&p[1]==Seed)p[5]=k;
  if(op==HARVEST_RAW&&b.gather==HARVEST&&p[5]==k){n[4]++;p[5]=0;}
  if(op==FILL)p[6]=b.tool.uid;
  if(op==IRRIGATE_FIELD&&oldTool&&oldTool==p[6]){n[5]++;p[6]=0;}
  if(op==PUT_PART&&p[1]==b.item)p[7]=k;
  if(op==ASSEMBLE&&p[7]){
   for(U j=0;j<b.batch.size;j++)if(b.batch.site[j]+1==p[7]){p[8]=b.item;p[7]=0;n[6]++;break;}
  }
  if(op==TAKE_PART&&p[8]&&p[8]==b.item){n[7]++;p[8]=0;}
  p[1]=0;
 }
 if(op==PORTABLE_DROP||op==PLACE_STATION||op==POUR){p[4]=0;p[6]=0;}
}
D bool work(Task& a,U f,U t){
 Body& b=a.body[f];World& s=*a.world;
 if(!b.job)return false;
 R cost=b.price;
 if(b.renew){
  b.renew=0;
  if(!b.signal[COLLECT]&&t<b.maintainUntil&&t>=b.hurt&&!b.signal[HIT]&&!b.signal[EAT]&&b.energy>=cost){b.renew=1;return true;}
  if(!b.signal[COLLECT]||b.energy+1e-8<cost){
   activeOp(a,b)[Stops]++;b.job=0;b.cool=t;return false;
  }
  b.start=t;b.due=t+b.unitTicks;b.paid=0.;b.jobAnchor=b.read[COLLECT];b.anchors[0]=b.jobAnchor;
  b.anchorCount=1;b.maintainUntil=t+4;
  activeOp(a,b)[ResumeJobs]++;s.started++;a.flow[f*48+COLLECT].started++;
 }
 if(b.dead||t<b.hurt||b.energy+1e-8<cost-b.paid){
  Funnel& u=a.flow[f*48+b.job];u.interrupted++;if(t<b.hurt)u.injury++;else u.exhausted++;
  activeOp(a,b)[Stops]++;b.job=0;b.cool=t+5;s.interrupted++;return false;
 }
 if(sustained(b.job)&&t>b.start){
  R strength=b.signal[b.job];
  bool conflict=(b.signal[HIT]&&t>=b.swing&&b.energy>=4.)||
   (b.signal[EAT]&&t>=b.rest&&(b.hand==Food||b.hand==Meat||nearby(a,b,EAT,1.2,t)>=0));
  for(U j=6;j<=37&&!conflict;j++)if(j!=b.job&&b.signal[j]>strength){
   R costKey=0;
   if(plan(a,b,j,t,true,&costKey)&&b.energy>=costKey)conflict=true;
  }
  bool away=false;
  if(b.target){
   U site=b.target-1;
   R reach=b.op==HARVEST_RAW?(b.item==Food?1.15:b.item==Meat?1.2:b.gather==CHOP?1.46:1.5):2.05;
   away=range(b,site)>reach*reach||fabs(b.y-a.cells[site].height)>=2.5;
  }
  if(b.op==ASSEMBLE){
   if(a.cells[b.batch.root].rev!=b.batch.stamp)conflict=true;
   R dx=X(b.target-1)-b.x,dz=Z(b.target-1)-b.z;
   if(dx*dx+dz*dz>.49&&dx*sin(b.angle)-dz*cos(b.angle)<0.)away=true;
  }
  if(conflict||away||(!strength&&t>=b.maintainUntil)){
   activeOp(a,b)[conflict?Conflicts:away?LostContact:Timeouts]++;a.flow[f*48+b.job].interrupted++;s.cancelled[f*48+b.job]++;s.interrupted++;
   activeOp(a,b)[Stops]++;b.job=0;b.cool=t;return false;
  }
  if(strength){
   b.maintainUntil=t+4;
   U anchor=b.read[b.job];
   if(anchor&&anchor!=b.anchors[b.anchorCount-1]){
    if(b.anchorCount>=128){s.failed=715;return false;}
    b.anchors[b.anchorCount++]=anchor;
   }
  }
 }
 R next=cost*(t-b.start)/(b.due-b.start);
 b.energy-=next-b.paid;s.labor+=next-b.paid;b.paid=next;
 b.speed=b.vy=0;b.secretion=b.openTicks=0;
 if(t>=b.due){
  U oldTool=b.tool.uid;
  if(finish(a,b,t)){
   traceDone(a,f,oldTool);
   U j=b.job==COLLECT?b.gather:b.job;
   if(b.target&&(j==DIG||j==STONE||j==ORE||j==WOOD||j==CHOP||j==PLACE||j==BUILD||j==DISMANTLE||j==INSTALL||j==GATE||j==OPEN||j==CLOSE)){
    U k=b.target-1;soundPulse(a,X(k),Z(k),.65,a.cells[k].height,t);
   }
   if(b.job==CARRY&&(b.hand==Food||b.hand==Meat))a.world->pickedFood[f]++;
   s.operations[b.op]++;s.byFly[f*40+b.op]++;
   emit(a,f,b.job,b.jobAnchor,b.start);
   if(b.op==ASSEMBLE&&b.unit<b.batch.count){b.unitTicks=b.due-b.start;b.renew=1;return true;}
  }else {activeOp(a,b)[Expired]++;s.invalid++;a.flow[f*48+b.job].invalid++;}
  b.job=0;b.cool=t+5;
 }
 return true;
}
