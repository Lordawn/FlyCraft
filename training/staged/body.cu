D bool eligible(Body& b,U t){return !b.dead&&!b.job&&!b.carrying.start&&b.life>=300&&b.energy>=12.&&t>=b.hurt&&!b.impact&&t+12>=b.swing&&!b.signal[HIT];}
D U chanceBP(U n){return n==1?25:n==2?50:n==3?100:n>=27?2500:100*(n-2);}
D U drawBP(Task& a,U t,U f,U m,U steps){
 U h=mix(a.seed^0xbc89abcdu^mix(t)^mix((t-steps+1)*7919u)^mix(f+31*a.body[f].generation)^mix(1024+m+37*a.body[m].generation));
 while(h>=4294960000u)h=mix(h+1);
 return h%10000u;
}
// Immutable donor indices refer to the original full FP64 founder bank, even
// after a parent's physical slot has been reused. No genome or recombination.
D Life inheritLife(Task& a,Body& mother,Body& father,U t){
 Life u=mother.pedigree,v=father.pedigree;
 U h=mix(a.seed^mix(u.id)^mix(v.id+0x73bc1u)^mix(t));
 Life p=(h&1)?u:v;
 return Life{0,u.id,v.id,p.id,p.source,max(u.depth,v.depth)+1,mix(h^0x3c9fa17u)&1,0,0,0,0};
}
D void hatchField(Task& a,U t){
 Field& f=*a.field;
 for(U n=0;n<f.waiting;){
  Nest egg=f.eggs[n];if(t<egg.due){n++;continue;}
  f.eggs[n]=f.eggs[--f.waiting];
  U i=0;while(i<a.qty&&!a.body[i].dead)i++;
  if(i==a.qty){f.blocked++;continue;}
  if(f.total>=20000){a.world->failed=551;return;}
  Body& b=a.body[i];b=Body{};
  Life p=egg.child;p.id=++f.total;p.born=t;
  f.log[p.id-1]=b.pedigree=p;f.alive++;a.world->hatched++;
  b.generation=p.id;b.x=b.ax=egg.x;b.z=b.az=egg.z;
  b.y=a.cells[cell(b.x,b.z)].height+.64;
  b.angle=R(mix(a.seed^p.id))*0x1p-32*6.283185307179586;
  b.energy=72;b.hp=b.previous=100;b.hunger=32;
  for(U c=0;c<C;c++)b.width[c]=f.widths[p.source][c];
  for(U j=0;j<a.qty;j++)if(a.body[j].partner==i+1)a.body[j].steps=a.body[j].partner=0;
  for(U j=0;j<34;j++)if(a.world->mobs[j].attacker==i)a.world->mobs[j].angry=0;
 }
}
D void social(Task& a,U t,int forced=-1){
 World& s=*a.world;U now=t;
 for(U i=0;i<a.qty;i++)a.body[i].locked=0;
 if(t>=300)for(;;){
  U female=0,male=0,steps=0;R best=2.;
  for(U i=0;i<a.qty;i++){
   if(!(a.field?a.body[i].pedigree.sex:((a.females>>i)&1u)))continue;
   Body& b=a.body[i];if(b.locked||!eligible(b,t))continue;
   for(U j=0;j<a.qty;j++){
    if(a.field?a.body[j].pedigree.sex:((a.females>>j)&1u))continue;
    Body& m=a.body[j];if(m.locked||!eligible(m,t))continue;
    if(!b.openTicks||!m.openTicks)continue;
    R d=dist(b.x,b.z,m.x,m.z)+sq(b.y-m.y);if(d>1.)continue;
    U k=(b.partner==j+1?b.steps:0)+1;
    if(k>steps||(k==steps&&d<best)){best=d;steps=k;female=i;male=j;}
   }
  }
  if(!steps)break;
  Body& b=a.body[female];Body& m=a.body[male];
  b.partner=male+1;m.partner=female+1;b.steps=m.steps=steps;b.locked=m.locked=1;
  if(steps==1){s.contacts++;s.count[CONTACT]+=2;a.flow[female*48+CONTACT].completed++;a.flow[male*48+CONTACT].completed++;}
  s.trials++;s.peakContact=max(s.peakContact,steps);
  for(U j=0;j<2;j++){
   U k=j?male:female;Body& p=a.body[k];
   emit(a,k,MATING_STEP,p.openAnchor,p.openStart);
  }
  if((forced<0?drawBP(a,t,female,male,steps):U(forced))<chanceBP(steps)){
   lifeTrace(a,female)[9]=1;s.matings++;b.eggOffset=0;b.bank=(b.bank+1)%3;
   b.carrying={now,male,b.generation,m.generation,a.field?0u:6u*__popc(a.females&((1u<<female)-1u))+2*b.bank,0};
   if(a.field)b.child=inheritLife(a,b,m,now);
   for(U r=0;r<2;r++){
    U j=r?male:female;Body& p=a.body[j];
    emit(a,j,MATE,p.openAnchor,p.openStart,int(b.carrying.bank+r+1));
    p.openTicks=0;p.energy-=12;fuel(a,j,8);p.steps=0;p.locked=2;
   }
  }
 }
 for(U i=0;i<a.qty;i++){
  Body& b=a.body[i];if(b.locked!=1)b.steps=b.partner=b.locked=0;
  if(!(a.field?b.pedigree.sex:((a.females>>i)&1u)))continue;

  for(U slot=0;slot<3;slot++)if(b.egg[slot].hatch&&now>=b.egg[slot].hatch){
   Egg& e=b.egg[slot];s.hatched++;
   if(e.gen==b.generation)emit(a,i,HATCH,0,now,-int(e.bank+1));
   if(e.other==a.body[e.partner].generation)emit(a,e.partner,HATCH,0,now,-int(e.bank+2));
   e=Egg{};
  }
  Cell& c=a.cells[cell(b.x,b.z)];
  if(b.carrying.start&&now+b.eggOffset>=b.carrying.start+60&&b.signal[LAY]&&!b.dead&&!b.job&&t>=b.hurt&&!b.signal[HIT]&&!b.impact&&t+12>=b.swing&&c.natural>.3&&!c.fence&&!c.node&&!c.station.type&&b.y-c.height<2.2){
   if(lifeTrace(a,i)[9]){measureOp(a,i,127)[8]++;lifeTrace(a,i)[9]=0;}
   U anchor=b.read[LAY];emit(a,i,LAY,anchor,now,int(b.carrying.bank+1));
   if(a.field){
    Field& f=*a.field;if(f.waiting>=128){s.failed=552;return;}
    f.eggs[f.waiting++]={b.child,now+100,b.x,b.z};b.carrying=Egg{};s.laid++;continue;
   }
   if(b.egg[b.bank].hatch){s.failed=521;return;}b.egg[b.bank]=b.carrying;b.egg[b.bank].hatch=now+100;b.carrying=Egg{};s.laid++;
  }

 }
}
KERNEL(environment){
 if(threadIdx.x)return;
 World& s=*a.world;U t=s.tick+1;
 s.night=(t%2400>=1000&&t%2400<2200);if(a.scene==7&&a.level>=2&&a.level<4)s.night=1;
 if(a.scene==9){
  for(U f=0;f<a.qty;f++){Body& b=a.body[f];b.nev=0;b.life++;}
  return;
 }
 grow(a,t);
 for(U f=0;f<a.qty;f++){
  Body& b=a.body[f];b.nev=0;if(!b.dead)vital(a,f,t);
 }
 for(U i=0;i<50;i++)animal(a,i,t);
}
KERNEL(sense){
 U f=threadIdx.x;
 if(!f)a.world->np=0;
 if(f>=a.qty)return;
 Body& b=a.body[f];R* r=a.rates+1440*f;
 if(b.dead||a.scene==9)return;

 b.gut=r[88];b.pain=r[86];b.previous=b.hp;
}
KERNEL(pairing){if(!threadIdx.x)social(a,a.world->tick+1);}
D bool eat(Task& a,U f,U t){
 Body& b=a.body[f];World& s=*a.world;
 if(b.rest>t||b.impact)return false;

 if(!b.signal[EAT])return false;
 int p=nearby(a,b,EAT,1.2,t);bool meat=false;
 if(p>=0){
  eatFruit(s,a.cells[p]);
 }else{
  // Loose food and meat require a completed CARRY before EAT.
  if((b.hand==Food||b.hand==Meat)&&lifeTrace(a,f)[1]==b.hand){measureOp(a,f,127)[0]++;lifeTrace(a,f)[1]=0;}
  if(b.hand==Food){b.hand=0;s.handMeals++;s.heldEaten[f]++;}
  else if(b.hand==Meat){b.hand=0;s.handMeals++;s.heldEaten[f]++;meat=true;}
  else return false;
 }
 if(!meat&&rnd(s)<.65){if(emptyHand(b))b.hand=Seed;else a.cells[cell(b.x,b.z)].loose[Seed]++;s.seedDrops++;}
 if(b.foodSince){s.foodWait+=t-b.foodSince;s.foodResponses++;b.foodSince=0;}
 if(a.field)a.field->log[b.pedigree.id-1].meals=++b.pedigree.meals;
 s.meals++;s.meatMeals+=meat;b.gut=sat(b.gut+(meat?1.1:.55));
 R before=b.hunger;
 b.rest=t+34;fuel(a,f,meat?-80.:-40.);
 if(before>b.hunger){
  // Scale by hunger and the fraction of one fruit actually absorbed.
  R factor=(.1+1.4*sat(before/100.))*sat((before-b.hunger)*((a.field?b.pedigree.sex:((a.females>>f)&1u))?1.6:1.)/40.);
  emit(a,f,EAT,b.read[EAT],t,0,factor);s.mealRewards++;
 }else{a.flow[f*48+EAT].completed++;s.count[EAT]++;}
 b.energy=fmin(100.,b.energy+(meat?18.:9.));return true;
}
D void move(Task& a,U f,U t){
 World& s=*a.world;Body& b=a.body[f];R* m=b.trace;
 bool idle=b.signal[REST],strike=b.signal[HIT];
 b.angle+=.05*(idle?0.:fmin(3.,fmax(-3.,(m[RIGHT]*.83-m[LEFT])*2.7)));
 if(!b.impact&&!b.locked)b.energy=fmin(100.,b.energy+.08*(b.hunger>=90?.45:1.));
 if(a.paired||(a.scene==8&&a.level==1)){b.speed=b.vy=0;return;}
 R thrust=idle?0.:b.signal[REVERSE]?-2.:fmin(3.5,m[WING]*10.);
 R fill=bucketLoad(b);b.speed+=(thrust*(1.-.30*fill)-b.speed)*.18;
 R ds=b.speed*.05*(b.energy<5?.4:1.)*(b.locked?.02:1.)*(strike||b.signal[EAT]?.12:1.);
 R x=bound(b.x+sin(b.angle)*ds),z=bound(b.z-cos(b.angle)*ds);
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  U k=cell(x+i,z+j);if(a.cells[k].tree<=b.y)continue;
  R d=sqrt(dist(x,z,X(k),Z(k)));if(d>0&&d<.62){x=X(k)+.62*(x-X(k))/d;z=Z(k)+.62*(z-Z(k))/d;}
 }
 x=bound(x);z=bound(z);
 if(a.scene==5&&a.level==3){x=fmin(b.ax+1.,fmax(b.ax-1.,x));z=fmin(b.az+1.,fmax(b.az-1.,z));}
 bool loaded=!emptyHand(b);
 R paid=fmin(b.energy,sqrt(dist(b.x,b.z,x,z))*.24*(loaded?1.35+.65*fill:1.));
 b.energy-=paid;s.flight+=paid;b.x=x;b.z=z;
 b.vy=(b.vy+.05*((b.signal[DESCEND]?0.:fmin(1.,m[LIFT]))*9.-4.5))*.82;
 R bottom=a.cells[cell(x,z)].height+.64;if(b.y>bottom+.001&&b.y+b.vy*.05<=bottom)soundPulse(a,x,z,fmin(.25,fabs(b.vy)*.1),bottom-.64,t);b.y=fmax(bottom,b.y+b.vy*.05);if(b.y==bottom)b.vy=fmax(0.,b.vy);
}
D void reproductiveSignals(Task& a,U f,U t){
 Body& b=a.body[f];
 if(b.job||b.signal[HIT]||t<b.hurt||b.impact){b.secretion=b.openTicks=b.locked=0;return;}
 if(b.signal[SECRETE]){a.flow[f*48+SECRETE].started++;b.secretion=11;}
 else if(b.secretion)b.secretion--;
 if(b.signal[MATING_CLOSE]&&b.signal[MATING_CLOSE]>=b.signal[MATING_OPEN]){
  a.flow[f*48+MATING_CLOSE].started++;b.openTicks=b.locked=0;
 }else if(b.signal[MATING_OPEN]){
  a.flow[f*48+MATING_OPEN].started++;b.openTicks=60;b.openStart=t;b.openAnchor=b.read[MATING_OPEN];
 }else if(b.openTicks)b.openTicks--;
}
D void actOne(Task& a,U f,U t){
 World& s=*a.world;Body& b=a.body[f];if(b.dead)return;
 reproductiveSignals(a,f,t);
 // A stronger flight command can move the worker outside reach.
 bool moved=sustained(b.job)&&b.target&&!b.signal[REST]&&
  fmax(b.signal[WING],fmax(b.signal[REVERSE],b.signal[LIFT]))>b.signal[b.job];
 if(moved)move(a,f,t);
 if(work(a,f,t))return;
 if(b.impact&&t>=b.impact)impact(a,f,t);
 if(b.signal[HIT]&&t>=b.swing&&b.energy>=4){
  measureOp(a,f,39)[Chosen]++;measureOp(a,f,39)[StartJobs]++;a.flow[f*48+HIT].started++;b.swing=t+17;b.impact=t+4;b.swingTool=b.tool.type==Chisel?b.tool.uid:0;b.hitAnchor=b.read[HIT];s.combat+=4;b.energy-=4;
 }
 if(!eat(a,f,t)&&t>=b.cool&&t>=b.hurt&&!b.locked&&!b.impact){
  U tasks[32],n=0;
  for(U i=6;i<=37;i++)if(b.signal[i]&&i!=8&&!(i>=9&&i<=12)){
   U j=n++;while(j&&b.signal[tasks[j-1]]<b.signal[i]){tasks[j]=tasks[j-1];--j;}tasks[j]=i;
  }
  if(n&&t>=b.cool)plan(a,b,tasks[0],t);
 }
 if(!work(a,f,t)&&!moved)move(a,f,t);
}
KERNEL(decode){
 U f=threadIdx.x;
 if(f<a.qty){
  Body& b=a.body[f];
  if(a.field&&b.dead)return;
  // Two independent descending ensembles. No vocal action reward.
  bool voiced=false;
  for(U k=0;k<20;k++){
   U j=f*N+a.voice[(a.field?b.pedigree.source:f)*20+k],top=a.top[j];
   U count=0;for(U z=0;z<top&&z<5;z++){
    if(a.hist[((top-1-z)%H)*a.n+j]<=a.world->tick*5)break;
    count++;
   }
   b.vocal[k]=fmin(1.,.78*b.vocal[k]+.25*count);
   voiced|=k>=10&&b.vocal[k]>0.&&b.vocal[k-10]>=.15;
  }
  if(voiced)a.world->actors++;
  for(U c=1;c<C;c++){
   a.flow[f*48+c].output+=b.count[c];
   b.trace[c]=.78*b.trace[c]+R(b.count[c])/b.width[c];
   b.signal[c]=!reservedGather(c)&&b.count[c]&&b.trace[c]>=((c<4||c==8)?.45:.15)?b.trace[c]:0.;
   b.count[c]=0;
  }
  if(b.signal[DEFEND]&&!(b.signal[HIT]>b.signal[DEFEND]))b.signal[HIT]=0;
  else b.signal[DEFEND]=0;
 }
}
KERNEL(act){
 World& s=*a.world;U t=s.tick+1;
 if(threadIdx.x)return;
 for(U i=0;i<a.qty;i++){
  Body& b=a.body[i];b.defend=b.signal[DEFEND]>0;b.defendTime=t;b.defendAnchor=b.read[DEFEND];
  if(a.scene==9){
   if(!work(a,i,t)){
    U action=b.hand?PLACE:CARRY;
    if(t>=b.cool&&b.signal[action])plan(a,b,action,t);
    if(!work(a,i,t)){
     b.signal[HIT]=b.signal[EAT]=0;move(a,i,t);
    }
   }
   b.energy=100.;b.hp=b.previous=100.;b.hunger=0.;b.defend=0;
  }else actOne(a,i,t);
 }
 if(a.scene==9){s.fired+=a.digest[4*s.tick];s.tick++;return;}
 social(a,t);
 for(U i=0;i<a.qty;i++){
  Body& b=a.body[i];if(!b.dead||(a.field&&b.pedigree.died!=t))continue;
  if(b.carrying.start){s.lost++;if(b.dead==Starve)s.eggStarved++;}
  emit(a,i,DEATH,t*5,t);
 }
 s.fired+=a.digest[4*s.tick];s.tick++;
}
KERNEL(resetCells){
 U f=blockIdx.y;
 if(!a.body[f].dead||(a.field&&a.body[f].pedigree.died!=a.world->tick))return;
 for(U i=blockIdx.x*T+threadIdx.x;i<N;i+=gridDim.x*T){
  U j=f*N+i;a.v[j]=0.;a.until[j]=0;a.top[j]=0;a.lastFire[j]=0;
  for(U k=a.offset[i];k<a.offset[i+1];k++)a.bits[f*a.words+k]=0;
 }
}
KERNEL(revive){
 if(threadIdx.x)return;
 if(a.field){hatchField(a,a.world->tick);return;}
 for(U f=0;f<a.qty;f++){
  Body& b=a.body[f];if(!b.dead)continue;
  Egg eggs[3];for(U r=0;r<3;r++)eggs[r]=b.egg[r];U bank=b.bank,width[C];
  for(U i=0;i<C;i++)width[i]=b.width[i];
  birth(a,f,false);provision(a,f,false);for(U r=0;r<3;r++)b.egg[r]=eggs[r];b.bank=bank;
  for(U i=0;i<C;i++)b.width[i]=width[i];
  for(U i=0;i<a.qty;i++)if(a.body[i].partner==f+1)a.body[i].partner=a.body[i].steps=0;
  a.world->revived++;
 }
}
