D void provision(Task& a,U f,bool first){
 World& s=*a.world;Body& b=a.body[f];
 U j=a.scene,l=a.level,v=(f+a.variant)%8;
 if((j==8&&l==5)||!j||(j==1&&l==4)||(j==2&&l==5)||(j==5&&l==5))return;
 U pos=88+4096*6+300+4*f;
 if(!first&&!(j==5&&l==4)){
  b.x=a.input[pos];b.z=a.input[pos+1];b.y=a.cells[cell(b.x,b.z)].height+.64;
 }
 U k=cell(b.x,b.z);
 Cell& c=a.cells[k];
 if(j==8){
  b.hunger=60.+mix(f^a.seed^b.generation)%21;
  if(l==2)b.hand=Food;
  if(l==1||((l==3||l==4)&&first)){
   U h=mix(a.seed+f);
   int r=l==1?0:l==3?1+int(h%2):3+int(h%3);
   int sign=h&8?1:-1;
   Cell& p=a.cells[int(k)+sign*r*(h&16?64:1)];
   if(!p.fruit&&!p.node&&!p.station.type&&!p.fence&&!p.crop&&p.natural>.3){
    p.fruit=l==1?6:2;p.fruitID=++s.foodID;p.farm=0;
    if(!first)s.wild++;
   }
  }
 }
 if(j==1){
  if(l==1)b.hand=Seed;
  else if(l==2&&first){Cell& p=a.cells[k+1];p.farm=1;p.fruit=4;p.fruitID=++s.foodID;b.hand=Seed;}
  else if(l==3&&first){a.cells[k+2].natural=0;a.cells[k+2].height=0;}
 }
 if(j==2){
  if(first){
   c.crop=500;s.crops[s.nc++]=k;
   if(l>=3){Cell& w=a.cells[k+4];w.natural=w.height=0;}
   if(l==4){a.cells[k-1].node=Timber;a.cells[k-1].height++;a.cells[k-64].node=Timber;a.cells[k-64].height++;}
  }
  if(l==1)b.hand=Water;
  if((l==2||l==3)&&first){Tool& bucket=a.cells[k+1].station;bucket.type=(f+a.variant)%2?Pot:BUCKET;bucket.uid=++s.serial;a.cells[k+1].height++;if(l==2)bucket.items[Water]=bucket.type==Pot?1:3;}
 }
 if(j==3&&first){
  if(l<=2){
   if(v==0)c.loose[Rock]=l==1?5:4;
   if(v==1||v==2)c.loose[Timber]=l==1?5:4;
   if(v>=3&&v<=5){
    c.loose[Timber]=3;c.loose[Mineral]=2;c.loose[Soil]=2;
    if(first){U spot=k+(l==1?1:65);Tool& kiln=a.cells[spot].station;kiln.type=KILN;kiln.uid=++s.serial;a.cells[spot].height++;if(v==5&&l==1)kiln.product=a.variant%2?Pot:Copper;}
   }
   if(v>=6){
    Tool& bin=a.cells[k+1].station;bin.type=v==6?CHEST:Pot;bin.uid=++s.serial;if(bin.type==CHEST){bin.bin[0]=Food;bin.qty[0]=2;}else bin.items[Food]=2;a.cells[k+1].height++;b.hand=Food;
   }
  }else if(l==3){c.loose[Rock]=4;c.loose[Timber]=4;c.loose[Mineral]=2;c.loose[Soil]=2;}
  else if(first){for(int i=-1;i<=1;i++)for(int z=-1;z<=1;z++)if(i||z){
   Cell& p=a.cells[k+i+64*z];p.node=i<0?Timber:z==0?Mineral:Rock;p.height++;
  }}
 }
 if(j==4&&first){
  if(l<4)c.loose[Timber]=4;
  if(l<=2){b.hand=Post;c.loose[Post]=2;c.loose[Rock]=1;c.loose[Soil]=2;}
  if(first){
   Cell& p=a.cells[k+1];if(v<6){p.fence=1;p.gate=v%3;}
   else {p.node=Timber;p.height++;}
   if(l>=3){a.cells[k-1].fruit=2;a.cells[k-1].fruitID=++s.foodID;a.cells[k-1].farm=1;}
  }
 }
 if(j==6&&((a.females>>f)&1u)&&first){
  b.bank=1;b.carrying={1,f,b.generation,0,6u*__popc(a.females&((1u<<f)-1u))+2,0};
  b.eggOffset=mix(f^a.seed)%61;b.hunger=R(mix(f+a.seed)%U(15+18*l));s.injected++;
  if(l>=2&&f%4==1)c.natural=.23;
  U loc=k+(l<=2?1:2);a.cells[loc].fruit=2;a.cells[loc].fruitID=++s.foodID;a.cells[loc].farm=1;
 }
 if(j==7){
  b.hp=b.previous=R(45+mix(f+a.seed)%56);b.hunger=R(mix(f^a.seed)%80);
  if(first&&(l==1||(l==2&&f<16)||(l==3&&f<8))){
   U i=l==1?f:34+f%16;
   Mob& m=s.mobs[i];m.x=b.x+(l==3?2.5:1.);m.z=b.z;m.y=1.4;
   if(l==3&&f<8){Mob& second=s.mobs[42+f];second.x=b.x-2.;second.z=b.z;second.y=1.4;}
  }
 }
}
KERNEL(setup){
 if(threadIdx.x||!a.scene)return;
 World& s=*a.world;
 if(a.scene==9){
  for(U i=0;i<50;i++)s.mobs[i]=Mob{};
  s.wild=0;s.night=0;
  for(U k=0;k<4096;k++){
   Cell& c=a.cells[k];c=Cell{};c.height=c.natural=1;
   if(k%8==4&&(k/64)%8==0)c.loose[1+mix(a.seed^k)%10]=1;
  }
  for(U i=0;i<a.qty;i++){
   Body& b=a.body[i];U pos=(i+mix(a.seed)%32)%32;
   b.x=b.ax=R(int(pos%8)*8-28);b.z=b.az=R(int(pos/8)*16-24);b.y=1.64;
   if(!a.cells[cell(b.x,b.z)].loose[1+mix(a.seed^cell(b.x,b.z))%10]){s.failed=902;return;}b.hp=b.previous=b.energy=100.;b.hunger=b.pain=0.;b.gut=.5;
  }
  return;
 }
 if((a.scene==5&&a.level==1)||(a.scene==8&&a.level<=2))for(int i=0;i<50;i++)s.mobs[i].hp=0;
 if(a.scene==7&&a.level==1)for(int i=34;i<50;i++)s.mobs[i].hp=0;
 for(U f=0;f<a.qty;f++)provision(a,f,true);
 s.wild=0;
 for(int k=0;k<4096;k++){
  Cell& c=a.cells[k];
  if(a.scene==1&&a.level==3&&c.fruit&&!c.farm&&k%3)c.fruit=0;
  if(c.fruit&&!c.farm)s.wild++;
  if((a.scene==1&&a.level==3)||(a.scene==2&&a.level>=3&&a.level<5)){
   c.wet=0;
   for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++)if(i*i+j*j<=9&&!a.cells[cell(X(k)+i,Z(k)+j)].natural&&c.natural>.3)c.wet=1;
  }
 }
}
