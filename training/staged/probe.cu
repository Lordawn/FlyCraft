// Snapshot before action arbitration. Dry planning must not start a job or alter state.
KERNEL(probe){
 U f=blockIdx.y,cmd=threadIdx.x;
 if(cmd==0||cmd>=C||reservedGather(cmd))return;
 Body& b=a.body[f];if(b.dead)return;
 World& s=*a.world;U t=s.tick+1;
 Funnel& u=a.flow[f*48+cmd];
 bool active=b.signal[cmd]>0;
 if(active)u.intent++;
 if(a.scene==9&&cmd!=CARRY&&cmd!=PLACE)return;
 bool env=false,ready=false;U op5=0,site5=0;
 if(cmd==SECRETE||cmd==MATING_OPEN||cmd==MATING_CLOSE){
  env=true;ready=!b.job&&!b.signal[HIT]&&t>=b.hurt&&!b.impact;
 }else if(cmd==HIT||cmd==DEFEND){
  for(U i=0;i<a.qty;i++)if(i!=f&&!a.body[i].dead){
   Body& p=a.body[i];R r=dist(b.x,b.z,p.x,p.z);
   env|=r<3.61&&fabs(b.y-p.y)<=1.65;
  }
  {
   for(U i=0;i<50;i++){
    Mob& m=s.mobs[i];env|=m.hp>0&&(i<34||s.night)&&dist(b.x,b.z,m.x,m.z)<3.61&&fabs(m.y+.45-b.y)<1.9;
   }
   ready=env&&(cmd==DEFEND||(!b.job&&t>=b.swing&&b.energy>=4));
  }
 }else if(cmd==LAY){
  Cell& c=a.cells[cell(b.x,b.z)];
  env=b.carrying.start&&t-1+b.eggOffset>=b.carrying.start+60&&c.natural>.3&&!c.fence&&!c.node&&!c.station.type&&b.y-c.height<2.2;
  ready=env&&!b.job&&t>=b.hurt&&!b.impact&&t+12>=b.swing;
 }else if(cmd==EAT){
  env=b.hand==Food||b.hand==Meat||nearby(a,b,EAT,1.2,t)>=0;
  ready=env&&!b.job&&t>=b.rest&&!b.impact;
 }else if(s.costs[cmd*2]>0){
  R kind=0;env=plan(a,b,cmd,t,true,&kind,&op5,&site5);
  ready=env&&!b.job&&t>=b.cool&&t>=b.hurt&&!b.impact&&!b.locked&&b.energy+1e-8>=kind;
 }
 if(cmd==EAT){
  if(active&&!env)atomicAdd(&s.emptyEat,1u);
  if(ready&&b.hunger>=40.){
   atomicAdd(&s.hungryReady,1u);
   if(active)atomicAdd(&s.hungryIntent,1u);
   if(!b.foodSince)b.foodSince=t;
  }else b.foodSince=0;
 }
 if(cmd==HIT){op5=39;site5=1;}
 if(env&&op5){
  U* row=measureOp(a,f,op5);
  row[Frames]++;
  if(b.previousOp[cmd]!=op5||b.previousTarget[cmd]!=site5)row[Segments]++;
  if(ready)row[ReadyFrames]++;
  if(active){row[IntentFrames]++;if(ready)row[ReadyIntent]++;}
 }
 b.previousOp[cmd]=env?op5:0;b.previousTarget[cmd]=site5;

 if(env)u.opportunity++;
 if(ready){u.ready++;if(active)u.both++;}
}
