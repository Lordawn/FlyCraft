
KERNEL(fieldFixture){
 if(threadIdx.x)return;
 if(a.founders!=2){a.world->failed=553;return;}
 Body& f=a.body[1];Body& m=a.body[0];
 m.life=f.life=300;m.openTicks=f.openTicks=1;
 m.x=f.x=0;m.y=f.y=1.64;m.z=f.z=0;
 Cell& c=a.cells[cell(0,0)];c.natural=c.height=1;c.fence=c.node=c.station.type=0;
 social(a,300,0);f.signal[LAY]=1;social(a,360);f.signal[LAY]=0;
 if(!a.field->waiting){a.world->failed=554;return;}
 a.field->eggs[0].due=2;
}
// Deterministic device-only fixtures. No test state enters a measured world.
#define CHECK(expr,num) if(!(expr)){s.failed=num;return;}
KERNEL(tests){
 if(threadIdx.x)return;
 World& s=*a.world;
 Body& m=a.body[0];Body& b=a.body[1];
 a.flow[CARRY].completed=13;a.flow[48+CARRY].completed=1;
 CHECK(fabs(personalScale(a,0,CARRY)-sqrt(.5))<1e-12&&personalScale(a,1,CARRY)==1.,701)
 a.flow[48+CARRY].completed=400;
 CHECK(fabs(personalScale(a,0,CARRY)-sqrt(.5))<1e-12&&personalScale(a,1,CARRY)==.5&&personalScale(a,1,PLACE)==1.,702)
 U history5[96]={};
 history5[CARRY]=299;history5[PLACE]=312;
 R mature=rollingScale(a,0,CARRY,history5);
 CHECK(mature==0.&&rollingScale(a,0,DEATH,history5)==1.,703)
 history5[48+CARRY]=150;
 CHECK(rollingScale(a,0,CARRY,history5)==mature,704)
 history5[PLACE]=0;CHECK(rollingScale(a,0,CARRY,history5)==0.,705)
 history5[CARRY]=2;history5[PLACE]=11;CHECK(rollingScale(a,0,CARRY,history5)==0.,707)
 history5[PLACE]=12;CHECK(rollingScale(a,0,CARRY,history5)>0.,708)
 history5[PLACE]=0;
 a.flow[CARRY].completed=1;history5[CARRY]=0;
 CHECK(rollingScale(a,0,CARRY,history5)>1.93&&rollingScale(a,0,CARRY,history5)<2.,706)
 a.flow[CARRY].completed=a.flow[48+CARRY].completed=0;
 for(U i=2;i<a.qty;i++)a.body[i].dead=1;
 for(U i=0;i<50;i++)s.mobs[i].hp=0;
 for(int x=-4;x<=4;x++)for(int z=-4;z<=4;z++){Cell& c=a.cells[cell(x,z)];c=Cell{};c.height=c.natural=1.;}
 m.x=b.x=m.z=b.z=0;m.y=b.y=1.64;b.x=.8;
 m.hp=b.hp=100;m.hunger=b.hunger=0;fuel(a,0,16);fuel(a,1,16);
 CHECK(m.hunger==16&&b.hunger==10,101)
 m.hunger=100;vital(a,0,1);CHECK(m.hp==99.75,102)
 m.hp=90;m.hunger=0;m.lastDamage=1;vital(a,0,100);CHECK(m.hp==90,103)
 vital(a,0,101);CHECK(fabs(m.hp-90.1)<1e-8&&fabs(s.fuel-.01)<1e-8,104)
 m.hp=100;m.defend=1;damage(a,0,Bat,12);CHECK(m.hp==94,105)
 m.defend=0;damage(a,0,Rabbit,5);CHECK(m.hp==89,106)
 m.hurt=0;impact(a,0,50);CHECK(b.hp==80&&s.count[HIT]==1,107)
 a.paired=1;impact(a,0,51);CHECK(b.hp==60&&s.blockedHits==1,108)
 fuel(a,1,11);CHECK(!b.hunger,109)
 a.paired=0;b.hurt=0;
 m.nev=b.nev=0;m.energy=72;
 m.hurt=0;m.x=2;b.x=2.8;m.nev=b.nev=0;
 CHECK(coupled(SECRETE,MATING_OPEN)&&coupled(MATING_OPEN,SECRETE)&&!coupled(SECRETE,MATING_CLOSE)&&!coupled(MATING_OPEN,MATING_OPEN),179)
 m.signal[SECRETE]=1;reproductiveSignals(a,0,299);CHECK(m.secretion==11&&!m.openTicks,180)
 m.signal[SECRETE]=1;m.signal[MATING_CLOSE]=m.signal[MATING_OPEN]=1;
 reproductiveSignals(a,0,300);CHECK(m.secretion==11&&!m.openTicks,145)
 m.signal[SECRETE]=m.signal[MATING_CLOSE]=0;m.secretion=0;
 m.read[MATING_OPEN]=b.read[MATING_OPEN]=1500;b.signal[MATING_OPEN]=1;
 reproductiveSignals(a,0,300);reproductiveSignals(a,1,300);
 CHECK(m.openTicks==60&&b.openTicks==60&&!m.secretion&&!b.secretion,146)
 m.signal[MATING_OPEN]=b.signal[MATING_OPEN]=0;
 b.life=m.life=300;
 CHECK(chanceBP(1)==25&&chanceBP(2)==50&&chanceBP(3)==100&&chanceBP(4)==200&&chanceBP(27)==2500&&chanceBP(10000)==2500,150)
 social(a,300,25);CHECK(s.contacts==1&&!s.matings&&s.trials==1,124)
 R feedback[88]={};feedback[87]=1.;stateFeedback(m,300,feedback);
 CHECK(feedback[17]==1.&&feedback[19]==1.&&feedback[87]==0.,720)
 m.signal[MATING_CLOSE]=1;reproductiveSignals(a,0,301);social(a,301,0);
 CHECK(!s.matings&&!m.steps&&s.trials==1,125)
 stateFeedback(m,301,feedback);CHECK(feedback[17]==0.&&feedback[19]==0.,721)
 m.signal[MATING_CLOSE]=0;m.openTicks=60;social(a,302,24);
 CHECK(s.matings==1&&b.carrying.start==302&&s.count[MATING_STEP]==4,126)
 CHECK(!m.openTicks&&!b.openTicks&&eligible(m,303),147)
 b.signal[LAY]=1;b.read[LAY]=1800;social(a,361);CHECK(!s.laid,127)
 social(a,362);CHECK(s.laid==1&&!b.carrying.start,128)
 b.openTicks=m.openTicks=60;social(a,363,0);CHECK(s.matings==2,148)
 social(a,423);CHECK(s.laid==2,149)
 social(a,462);CHECK(s.hatched==1,130)
 social(a,523);CHECK(s.hatched==2,131)
 m.nev=b.nev=0;
 CHECK(emptyHand(m)&&emptyHand(b),133)

 // Inventory seed drop and gate cooldown regressions.
 m.hunger=100;m.read[EAT]=2999;m.signal[EAT]=1;m.hand=Food;s.z=0;m.rest=0;
 CHECK(eat(a,0,600)&&m.hand==Seed&&s.seedDrops==1,134)
 CHECK(m.nev==1&&m.ev[0].kind==EAT&&m.ev[0].anchor==2999&&fabs(m.ev[0].gain-.009)<1e-10&&s.mealRewards==1,145)
 CHECK(!plan(a,m,CARRY,620,true)&&plan(a,m,PLACE,620)&&finish(a,m,630)&&emptyHand(m),151)
 CHECK(plan(a,m,CARRY,631)&&finish(a,m,633)&&m.hand==Seed,152)
 m.hand=Meat;m.hunger=0;
 CHECK(eat(a,0,635)&&m.nev==1&&s.mealRewards==1&&s.handMeals==2,146)
 CHECK(!eat(a,0,670)&&m.nev==1,147)
 m.nev=0;

 {
  for(int x=-5;x<=5;x++)for(int z=-5;z<=5;z++){
   Cell& r=a.cells[cell(x,z)];r=Cell{};r.height=r.natural=1.;
  }
  m=Body{};m.energy=m.hp=100;m.y=1.64;
  U k=cell(0,0);Cell& tile=a.cells[k];BuildPlan p={};
  tile.loose[Rock]=2;
  CHECK(!plan(a,m,KILN,100)&&!plan(a,m,COLLECT,100),801)
  CHECK(plan(a,m,CARRY,100)&&finish(a,m,106)&&m.hand==Rock,850)
  CHECK(plan(a,m,COLLECT,107)&&m.op==MAKE_CHISEL&&m.due==131,851)
  m.hand=Board;CHECK(!finish(a,m,131)&&!tile.package.type&&tile.loose[Rock]==1,852)
  m.hand=Rock;
  CHECK(finish(a,m,131)&&tile.package.type==Chisel&&tile.loose[Rock]==1&&emptyHand(m),802)
  CHECK(!finish(a,m,131)&&plan(a,m,CARRY,132)&&finish(a,m,140)&&m.tool.type==Chisel,803)
  tile.loose[Rock]=0;
  tile.node=Rock;tile.placed=1;tile.height=2;
  CHECK(plan(a,m,COLLECT,141)&&m.op==CARVE&&finish(a,m,190)&&tile.slab&&tile.rim==15,804)
  for(U j=0;j<5;j++){Cell& c=a.cells[k+j];c.slab=1;c.height=1.5;}
  Cell& sixth=a.cells[k+5];sixth.height=2;
  CHECK(!surface(a,k+5,p,true,true),805)
  for(U j=0;j<4;j++)a.cells[k+j].part=Board;
  CHECK(resolve(a,k,p)&&p.recipe==BUCKET&&p.count==2,806)
  CHECK(!surface(a,k,p,false,true),807)
  m.tool=Tool{};m.job=0;
  CHECK(plan(a,m,COLLECT,200)&&b.job==0,808)
  CHECK(busy(a,b,k)&&commitUnit(a,m)&&m.unit==1&&tile.part==BUCKET,809)
  CHECK(commitUnit(a,m)&&!commitUnit(a,m)&&a.cells[k+2].part==BUCKET,810)
  m.job=0;
  for(U j=0;j<5;j++){a.cells[k+j]=Cell{};a.cells[k+j].height=a.cells[k+j].natural=1;}
  for(U j=0;j<4;j++){Cell& c=a.cells[k+(j%2)+64*(j/2)];c.slab=1;c.part=Board;c.height=1.5;}
  CHECK(resolve(a,k,p)&&p.recipe==CHEST&&p.count==1,811)
  tile.part=a.cells[k+1].part=Rod;a.cells[k+64].part=a.cells[k+65].part=Rock;
  CHECK(resolve(a,k,p)&&p.recipe==Axe,812)
  a.cells[k+1].part=Rock;a.cells[k+65].part=Rod;
  CHECK(resolve(a,k,p)&&p.recipe==Pickaxe,813)
  for(U j=0;j<4;j++){Cell& c=a.cells[k+j+1];c.slab=1;c.height=1.5;if(j>0)c.part=j==1?0:Board;}
  CHECK(!resolve(a,k,p),814)
  for(int x=-5;x<=5;x++)for(int z=-5;z<=5;z++){
   Cell& r=a.cells[cell(x,z)];r=Cell{};r.height=r.natural=1.;
  }
  tile.loose[Timber]=1;
  CHECK(!plan(a,m,COLLECT,280)&&plan(a,m,CARRY,281)&&finish(a,m,290)&&m.hand==Timber,853)
  CHECK(plan(a,m,COLLECT,291)&&m.op==RAWBOARD&&m.due==311,854)
  m.signal[COLLECT]=0;
  CHECK(!work(a,0,295)&&!m.job&&m.hand==Timber&&!tile.loose[Board],855)
  CHECK(plan(a,m,COLLECT,300)&&finish(a,m,320)&&tile.loose[Board]==4&&emptyHand(m),815)
  CHECK(!plan(a,m,COLLECT,321)&&plan(a,m,CARRY,322)&&finish(a,m,329)&&m.hand==Board,856)
  CHECK(plan(a,m,COLLECT,330)&&m.op==RAWROD&&finish(a,m,350)&&tile.loose[Rod]==2&&tile.loose[Board]==3&&emptyHand(m),816)
  tile=Cell{};tile.height=tile.natural=1;tile.node=Rock;m.job=0;
  give(m,Chisel,s);
  CHECK(plan(a,m,COLLECT,355)&&m.due==385&&finish(a,m,385)&&m.tool.life==23,817)
  m.swingTool=m.tool.uid;b.hp=100;b.x=.6;b.y=m.y;b.z=0;b.dead=0;b.defend=0;
  impact(a,0,391);CHECK(b.hp==79&&m.tool.life==22,818)
  m.swingTool=0;impact(a,0,395);CHECK(b.hp==59&&m.tool.life==22,819)
  tile=Cell{};tile.height=tile.natural=1;tile.fence=1;m.tool=Tool{};m.hand=Timber;
  CHECK(plan(a,m,COLLECT,400)&&finish(a,m,421)&&tile.gate==1,820)
  CHECK(!plan(a,m,COLLECT,422)&&plan(a,m,COLLECT,440)&&finish(a,m,450)&&tile.gate==2,821)
  tile=Cell{};tile.height=tile.natural=1;Tool& oven=tile.station;oven.type=KILN;oven.uid=900;
  m.z=-.9;m.angle=3.14159265;m.hand=Mineral;
  CHECK(plan(a,m,STORE,460)&&finish(a,m,470)&&oven.charge==Mineral,822)
  m.z=.9;m.angle=0;m.hand=Timber;
  CHECK(plan(a,m,STORE,471)&&finish(a,m,480)&&oven.fire,823)
  m.x=-.9;m.z=0;m.angle=1.57079632679;
  CHECK(plan(a,m,COLLECT,481)&&finish(a,m,511)&&oven.ready==651,824)
  for(U t=512;t<=630;t++)tickKilns(a,t);
  CHECK(!oven.product,825)
  tickKilns(a,631);CHECK(oven.product==Copper,826)
  m.x=.9;m.angle=-1.57079632679;
  CHECK(plan(a,m,WITHDRAW,633)&&finish(a,m,640)&&m.hand==Copper,827)
  tickKilns(a,651);CHECK(!oven.ready&&!s.nf,828)
  m=Body{};m.energy=m.hp=100;m.y=1.64;tile=Cell{};tile.height=tile.natural=1;
  m.z=.9;tile.station.type=CHEST;tile.station.uid=101;m.hand=Food;
  CHECK(plan(a,m,STORE,670)&&finish(a,m,680)&&volume(tile.station)==1,829)
  CHECK(!plan(a,m,CARRY,690)&&plan(a,m,WITHDRAW,700)&&finish(a,m,710)&&m.hand==Food,830)
  m.z=0;m.hand=0;tile.station=Tool{};tile.natural=0;give(m,BUCKET,s);
  CHECK(plan(a,m,COLLECT,720)&&finish(a,m,730)&&m.tool.whole&&bucketLoad(m)==1.,831)
  CHECK(plan(a,m,COLLECT,731)&&finish(a,m,742)&&!m.tool.whole,832)
  tile.natural=0;m.tool=Tool{};give(m,Pot,s);
  CHECK(plan(a,m,COLLECT,760)&&finish(a,m,770)&&volume(m.tool)==1&&!fits(m.tool,Water),833)
  tile.height=tile.natural=1;tile.crop=1400;
  CHECK(plan(a,m,COLLECT,780)&&finish(a,m,800)&&tile.crop==1000&&!volume(m.tool),834)
  m=Body{};m.energy=m.hp=100;m.y=1.64;
 }


 // Two true cardinal neighbors create a source. Loose items never plug it.
 for(int i=-4;i<=4;i++)for(int j=-4;j<=4;j++){Cell& p=a.cells[cell(i,j)];p=Cell{};p.natural=p.height=1.;}
 U mid=cell(0,0);Cell& hole=a.cells[mid];hole.vacant=1;
 changeWater(a,mid-1,true,1100);changeWater(a,mid-65,true,1100);
 settleWater(a,mid,1100);CHECK(hole.natural>0,171)
 a.cells[mid+1].vacant=1;changeWater(a,mid+2,true,1101);
 changeWater(a,mid-64,true,1101);settleWater(a,mid-64,1101);
 CHECK(!hole.natural&&!a.cells[mid+1].natural&&a.cells[mid+65].natural>0,172)
 m.x=m.z=0;m.y=1.64;m.tool=Tool{};m.hand=Rock;m.job=0;m.energy=72;
 CHECK(plan(a,m,PLACE,1102)&&finish(a,m,1114)&&!hole.natural&&hole.loose[Rock]==1,173)
 m.hand=Soil;m.z=.9;m.angle=0;
 CHECK(plan(a,m,INSTALL,1115)&&finish(a,m,1135)&&hole.natural>0&&hole.node==Soil&&!m.hand,174)
 settleWater(a,mid,1135);CHECK(hole.natural>0,175)
 m.job=0;CHECK(plan(a,m,DISMANTLE,1136)&&finish(a,m,1151)&&!hole.natural&&!hole.node&&!m.hand&&hole.loose[Soil]==1,176)
 m.z=0;m.hand=0;m.tool.type=BUCKET;m.tool.uid=998;
 CHECK(plan(a,m,COLLECT,1152)&&finish(a,m,1163)&&!hole.natural&&m.tool.whole,177)
 CHECK(cardinal(63,0)<0&&cardinal(64,1)<0&&cardinal(0,3)<0,178)
 m.hp=1;m.hunger=100;m.life=0;m.job=0;
 for(U t=1000;t<1004;t++)vital(a,0,t);
 CHECK(m.dead==Starve&&s.death[Starve]==1,144)
 for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){Cell& p=a.cells[cell(i,j)];p=Cell{};p.natural=p.height=1.;}
 m=Body{};m.hp=m.energy=100;m.y=1.64;
 for(U kind=1;kind<=4;kind++){
  hole=Cell{};hole.natural=1;hole.height=2;hole.node=kind;m.hand=0;
  CHECK(plan(a,m,COLLECT,1300)&&m.job==COLLECT&&finish(a,m,1400)&&!m.hand&&!hole.node&&hole.loose[kind]==1,601)
  CHECK(plan(a,m,CARRY,1410)&&finish(a,m,1420)&&m.hand==kind&&!hole.loose[kind],602)
 }
 m.hand=0;hole=Cell{};hole.height=hole.natural=1;hole.fruit=5;hole.fruitID=500;hole.farm=1;
 CHECK(!plan(a,m,HARVEST,1500)&&!plan(a,m,ORE,1500)&&!plan(a,m,CHOP,1500)&&!plan(a,m,WOOD,1500)&&!plan(a,m,STONE,1500)&&!plan(a,m,DIG,1500),603)
 CHECK(plan(a,m,COLLECT,1500)&&m.gather==HARVEST&&!hole.loose[Food]&&finish(a,m,1510)&&!hole.fruit&&!m.hand&&hole.loose[Food]==5,604)
 CHECK(!finish(a,m,1510)&&plan(a,m,CARRY,1520)&&finish(a,m,1530)&&m.hand==Food&&hole.loose[Food]==4,606)
 m.hand=0;hole=Cell{};hole.height=hole.natural=1;hole.tree=3;
 CHECK(plan(a,m,COLLECT,1540)&&m.due==1588&&finish(a,m,1588)&&!m.hand&&!hole.tree&&hole.loose[Timber]==3,607)
 hole=Cell{};hole.height=hole.natural=1;hole.meat=1;
 CHECK(plan(a,m,COLLECT,1600)&&finish(a,m,1607)&&!hole.meat&&!m.hand&&hole.loose[Meat]==1,608)
 hole=Cell{};hole.height=hole.natural=1;hole.fruit=1;hole.fruitID=501;s.wild=1;
 CHECK(plan(a,m,COLLECT,1620)&&finish(a,m,1627)&&!hole.fruit&&!m.hand&&hole.loose[Food]==1&&!s.wild,609)
 m.job=0;m.rest=0;m.nev=0;m.hunger=96;m.signal[EAT]=1;
 U mealsBefore=s.meals,handBefore=s.handMeals;
 CHECK(!eat(a,0,1700)&&s.meals==mealsBefore&&hole.loose[Food]==1&&m.hunger==96,610)
 CHECK(plan(a,m,CARRY,1701)&&finish(a,m,1710)&&m.hand==Food,611)
 CHECK(plan(a,m,PLACE,1711)&&finish(a,m,1723)&&!m.hand&&!hole.fruit&&hole.loose[Food]==1,612)
 CHECK(!eat(a,0,1724)&&plan(a,m,CARRY,1725)&&finish(a,m,1734)&&eat(a,0,1735)&&s.handMeals==handBefore+1,613)
 m.hand=m.rest=m.job=m.nev=0;m.hunger=100;s.z=0;
 drop(a,0,0,Rabbit);
 CHECK(hole.loose[Meat]==1&&!hole.meat&&!eat(a,0,1800),614)
 CHECK(plan(a,m,CARRY,1801)&&finish(a,m,1810)&&m.hand==Meat,615)
 CHECK(plan(a,m,PLACE,1811)&&finish(a,m,1823)&&!hole.meat&&!eat(a,0,1824),616)
 CHECK(plan(a,m,CARRY,1825)&&finish(a,m,1834)&&eat(a,0,1835)&&s.handMeals==handBefore+2,617)
 CHECK(!m.hand&&!hole.loose[Meat]&&m.hunger==20.,618)
 m.job=m.rest=m.nev=0;hole.fruit=1;hole.fruitID=502;s.wild=1;
 CHECK(eat(a,0,1900)&&!hole.fruit&&s.handMeals==handBefore+2,619)
 m=Body{};m.energy=m.hp=100;m.y=1.64;hole=Cell{};hole.height=hole.natural=1.;hole.node=Rock;
 m.hand=Water;m.signal[DRINK]=1;CHECK(!eat(a,0,2000)&&m.hand==Water&&reservedGather(DRINK),711)
 m.hand=0;m.read[COLLECT]=10000;CHECK(plan(a,m,COLLECT,2000),712)
 for(U j=1;j<4;j++)CHECK(work(a,0,2000+j),713)
 CHECK(!work(a,0,2004)&&!m.job&&hole.node==Rock&&m.energy<100.,714)
 CHECK(plan(a,m,COLLECT,2010),716)
 stateFeedback(m,2026,feedback);CHECK(feedback[21]==1.&&feedback[23]==.5,722)
 m.signal[HIT]=1;CHECK(!work(a,0,2011)&&!m.job&&hole.node==Rock,717)
 stateFeedback(m,2011,feedback);CHECK(feedback[21]==0.&&feedback[23]==0.,723)
 // A causal pair late in a job contributes even with an empty onset trace.
 a.top[0]=a.top[1]=1;a.hist[0]=259;a.hist[1]=260;
 CHECK(eligibility(a,0,1,1,100,100,false)==0.&&eligibility(a,0,1,161,260,260,false)>0.,724)
}
