D void provision(Task& a,U f,bool first){
 World& s=*a.world;Body& b=a.body[f];
 U j=a.scene,l=a.level,v=(f+a.variant)%8;
 if(j==11||j==10||(j==8&&l==5)||!j||(j==1&&l==4)||(j==2&&l==5)||(j==5&&l==5))return;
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
  if(l==1){give(b,Pot,s);b.tool.items[Water]=1;}
  if((l==2||l==3)&&first){Tool& bucket=a.cells[k+1].station;bucket.type=(f+a.variant)%2?Pot:BUCKET;bucket.uid=++s.serial;a.cells[k+1].height++;if(l==2)bucket.items[Water]=bucket.type==Pot?1:3;}
 }
 if(j==3&&first){
  if(l==1){b.hand=v%3==0?Rock:v%3==1?Timber:Board;}
  else if(l==2)c.loose[v%3==0?Rock:v%3==1?Timber:Board]=3;
  else if(l==3){
   Cell& near=a.cells[k+1];
   if(v<2){near.node=Rock;near.placed=1;near.height++;give(b,Chisel,s);}
   else if(v<4){
    Cell& second=a.cells[k+2];near.slab=second.slab=1;
    near.height+=.5;second.height+=.5;refreshRim(a,k+1);refreshRim(a,k+2);
    second.part=Board;b.hand=Board;
   }else{
    Tool& vat=near.station;vat.type=v==7?CHEST:KILN;vat.uid=++s.serial;near.height++;
    if(v==4)b.hand=Mineral;
    if(v==5){vat.charge=Soil;b.hand=Timber;}
    if(v==6){vat.fire=1;vat.charge=Mineral;}
    if(v==7){vat.bin[0]=Food;vat.qty[0]=2;b.hand=Food;}
   }
  }else for(int i=-1;i<=1;i++)for(int z=-1;z<=1;z++)if(i||z){
   Cell& p=a.cells[k+i+64*z];p.node=i<0?Timber:z==0?Mineral:Rock;p.height++;
  }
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
  // For the rolling curriculum rotate the starting positions exposed to bats.
  U slot=(a.recent&&a.qty==32)?(f+8*(a.variant%4))%32:f;
  if(first&&(l==1||(l==2&&slot<16)||(l==3&&slot<8))){
   U i=l==1?f:34+slot%16;
   Mob& m=s.mobs[i];m.x=b.x+(l==3?2.5:1.);m.z=b.z;m.y=1.4;
   if(l==3&&slot<8){Mob& second=s.mobs[42+slot];second.x=b.x-2.;second.z=b.z;second.y=1.4;}
  }
 }
}
KERNEL(setup){
 if(threadIdx.x||!a.scene)return;
 World& s=*a.world;
 // Transfer curriculum: real terrain and normal day/night. Only initial resources
 // and predator density change. No provisioning on revival, no scripted action.
 if(a.scene==11){
  U l=a.level;
  if(l<1||l>4||a.field||a.paired){s.failed=606;return;}
  for(U i=34+4*(l-1);i<50;i++)s.mobs[i].hp=0;
  for(U f=0;f<a.qty;f++){
   Body& b=a.body[f];
   U start=mix(a.seed^f)%4;
   for(U j=0;j<4;j++){
    U side=(start+j)%4;
    int r=int(l)-1,x=nearInt(b.x)+(side==0?r:side==1?-r:0),z=nearInt(b.z)+(side==2?r:side==3?-r:0);
    if(x< -31||x>31||z< -31||z>31)continue;
    Cell& c=a.cells[cell(x,z)];
    if(!clear(c)||c.loose[Food])continue;
    c.loose[Food]=1;break;
   }
  }
 }
 if(a.scene==10){
  U l=a.level;
  if(l<1||l>4||a.field||a.paired){s.failed=605;return;}
  for(U i=34+4*l;i<50;i++)s.mobs[i].hp=0;
  for(U f=0;f<a.qty;f++){
   if((f+a.variant)%2||l==4)continue;
   Body& b=a.body[f];
   U start=mix(a.seed^f)%4;
   for(U j=0;j<4;j++){
    U side=(start+j)%4;
    int r=int(l),x=nearInt(b.x)+(side==0?r:side==1?-r:0),z=nearInt(b.z)+(side==2?r:side==3?-r:0);
    if(x< -31||x>31||z< -31||z>31)continue;
    Cell& c=a.cells[cell(x,z)];
    if(!clear(c))continue;
    c.fruit=1;c.fruitID=++s.foodID;c.farm=0;break;
   }
  }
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
