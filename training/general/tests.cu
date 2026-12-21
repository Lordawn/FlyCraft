// Isolated check: actual pregnancy and lay, two founders, child enters an empty slot.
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
 m.nev=b.nev=0;Cell& pile=a.cells[cell(0,0)];pile.loose[Rock]=4;m.energy=72;
 CHECK(plan(a,m,KILN,100)&&m.due==160,110)
 for(U t=100;t<=160;t++){m.signal[KILN]=t%4==0?1.:0.;m.read[KILN]=5*t;work(a,0,t);}
 CHECK(m.anchorCount==16,710)
 m.signal[KILN]=0;
 CHECK(m.tool.type==KILN&&fabs(m.energy-60)<1e-8&&!pile.loose[Rock],111)
 m.job=INSTALL;m.target=cell(0,0)+1;m.version=0;CHECK(finish(a,m,200),112)
 pile.loose[Timber]=3;pile.loose[Mineral]=1;pile.loose[Soil]=1;
 m.job=0;CHECK(plan(a,m,SMELT,210),113)
 CHECK(finish(a,m,240),114)
 grow(a,359);CHECK(!s.copper,115)
 grow(a,360);CHECK(s.copper==1,116)
 m.job=0;CHECK(plan(a,m,UNLOAD,361)&&finish(a,m,371)&&m.hand==Copper,117)
 CHECK(!plan(a,m,CARRY,372,true)&&plan(a,m,PLACE,372)&&finish(a,m,379)&&!m.hand&&pile.loose[Copper]==1,150)
 m.job=0;CHECK(plan(a,m,POTTERY,380)&&finish(a,m,410),118)
 grow(a,490);m.job=0;CHECK(plan(a,m,UNLOAD,491)&&finish(a,m,501)&&m.tool.type==Pot,119)
 m.job=0;CHECK(fits(m.tool,Water),120)
 m.tool.items[Water]=1;CHECK(!fits(m.tool,Food)&&!transferItem(m,m.tool,WITHDRAW),121)
 m.tool=Tool{};pile.loose[Timber]=2;m.job=0;CHECK(plan(a,m,BUCKET,510),122)
 m.hurt=520;CHECK(!work(a,0,511)&&!m.tool.type&&pile.loose[Timber]==2,123)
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
 m.job=GATE;m.target=cell(2,-1)+1;m.version=0;m.hand=Timber;m.toolID=0;m.angle=0;
 Cell& fence=a.cells[m.target-1];fence.fence=1;
 CHECK(finish(a,m,610)&&fence.lock==627,135)
 CHECK(!plan(a,m,OPEN,626)&&plan(a,m,OPEN,627),136)
 CHECK(finish(a,m,631)&&fence.gate==2,137)
 m.job=0;Tool& bucket=a.cells[cell(2,1)].station;bucket.type=BUCKET;bucket.uid=800;
 Cell& pool=a.cells[cell(3,0)];pool.natural=0;
 CHECK(plan(a,m,WATER,700)&&finish(a,m,711)&&bucket.items[Water]==1&&emptyHand(m),138)
 CHECK(plan(a,m,WITHDRAW,716)&&finish(a,m,723)&&m.hand==Water,139)
 CHECK(!plan(a,m,WITHDRAW,724,true)&&plan(a,m,PLACE,724)&&finish(a,m,729),153)
 m.job=0;m.hand=Seed;
 CHECK(plan(a,m,SOW,730)&&finish(a,m,743),140)
 Cell& soil=a.cells[cell(m.x,m.z)];
 CHECK(soil.crop==1243&&plan(a,m,CARRY,744)&&finish(a,m,747)&&m.hand==Water&&plan(a,m,IRRIGATE,748)&&finish(a,m,759),141)
 CHECK(soil.crop==921&&soil.irrigated&&emptyHand(m),142)
 grow(a,921);CHECK(soil.fruit>=3&&soil.fruit<=5&&soil.farm,143)
 // A filled pot remains one held object. Recheck crop and source on commit.
 m.job=0;bucket.items[Water]=1;
 CHECK(portable(bucket),154)
 bucket.type=Pot;
 CHECK(plan(a,m,CARRY,930)&&finish(a,m,939)&&m.tool.uid==800&&!bucket.type&&!m.hand,155)
 CHECK(!plan(a,m,WATER,940,true)&&m.tool.items[Water]==1,156)
 CHECK(!plan(a,m,WITHDRAW,952,true)&&!plan(a,m,CARRY,952,true),157)
 Cell& bed=a.cells[cell(1,0)];bed.crop=1400;bed.irrigated=bed.wet=0;
 CHECK(plan(a,m,IRRIGATE,953),158)
 bed.irrigated=1;
 CHECK(!finish(a,m,964)&&m.tool.items[Water]==1,159)
 bed.irrigated=0;
 CHECK(plan(a,m,IRRIGATE,965)&&finish(a,m,976)&&bed.irrigated&&m.tool.items[Water]==0,160)
 CHECK(plan(a,m,WATER,977)&&finish(a,m,988),164)
 CHECK(plan(a,m,PLACE,989)&&finish(a,m,989)&&emptyHand(m),161)
 Tool& placed=a.cells[m.target-1].station;
 CHECK(placed.uid==800&&placed.items[Water]==1&&placed.type==Pot,162)
 placed.items[Water]=0;placed.items[Seed]=4;
 CHECK(portable(placed)&&!fits(placed,Water),163)
 m.tool=Tool{};m.tool.type=BUCKET;m.tool.uid=901;m.job=0;
 CHECK(plan(a,m,WATER,990)&&finish(a,m,1001)&&pool.natural>0&&m.tool.whole&&bucketLoad(m)==1.,165)
 CHECK(!plan(a,m,WATER,1002,true)&&fits(m.tool,Water)==false,166)
 m.x=-2;m.z=-2;m.y=1.64;
 Cell& field=a.cells[cell(-1,-2)];field.crop=1300;field.wet=0;
 CHECK(plan(a,m,PLACE,1003)&&finish(a,m,1015)&&!m.tool.whole&&!volume(m.tool)&&!a.cells[cell(-2,-2)].natural,167)
 CHECK(field.wet&&field.crop==1110,168)
 CHECK(plan(a,m,WATER,1016)&&finish(a,m,1027)&&m.tool.whole&&a.cells[cell(-2,-2)].natural==1.,169)
 CHECK(!field.wet&&field.crop==1276,170)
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
 m.hand=Soil;
 CHECK(plan(a,m,INSTALL,1115)&&finish(a,m,1135)&&hole.natural>0&&hole.node==Soil&&!m.hand,174)
 settleWater(a,mid,1135);CHECK(hole.natural>0,175)
 CHECK(plan(a,m,COLLECT,1136)&&finish(a,m,1151)&&!hole.natural&&!hole.node&&!m.hand&&hole.loose[Soil]==1,176)
 m.hand=0;m.tool.type=BUCKET;m.tool.uid=998;
 CHECK(plan(a,m,WATER,1152)&&finish(a,m,1163)&&!hole.natural&&m.tool.whole,177)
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
