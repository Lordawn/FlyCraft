// Only these descending population traces command the virtual actuators.
function decode([left,right,wing,claw,mouth,dig,release,lift]){
 return {secrete:wing>.26&&lift>.3&&claw<.6,matingOpen:left+right>.25&&claw<.55,matingClose:claw>=.55,
  lay:release>.36||dig>.22||lift>.65,
  yaw:clamp((right*.83-left)*2.7,-3,3),thrust:min(3.5,wing*10),
  lift:min(1,lift),strike:claw>.55||(wing>.48&&left+right>1.35&&lift>.65),
  grip:dig>.45||(wing>.46&&lift>.7),drop:release>.46&&wing<.33,
  build:release>.54&&left+right>.75,use:release>.35||dig>.35,store:right>left,
  fitGate:release>.54&&left>.55,
  hinge:release>.42&&left>right+.15?1:release>.42&&right>left+.15?-1:0,
  variant:Math.floor(13*left+11*right+7*wing+5*release),bite:mouth>.45,scoop:dig>.45,plant:release>.65}
}
let velocity=0,vertical=0,action=null
let court={secretion:0,openTicks:0,locked:false,gravid:false}
function displaySignals(a){
 const interrupted=pack.job||a.strike||hurt>0||impact!==Infinity
 court.secretion=interrupted?0:a.secrete?11:max(0,court.secretion-1)
 if(interrupted||a.matingClose){
  court.openTicks=0;court.locked=false
 }else if(a.matingOpen){
  court.openTicks=60;court.openTick=round(age/dt)
 }else court.openTicks=max(0,court.openTicks-1)
}
function lifeSignal(p){
 const land=columns.get(key(x,z))
 return {x,y,z,energy,openTick:court.openTick,matingOpen:!pack.job&&court.openTicks>0,secreting:court.secretion>0,
  lay:!pack.job&&!!action?.lay,land:!!land?.soil&&!land.fence&&!land.node&&!land.station&&y-land.height<2.2,
  hurt:hurt>0,attack:!!action?.strike||impact!==Infinity||age<strikeUntil}
}
function step(){
 if(hp<=0)return
 age+=dt
 ecology()
 if(hp<=0)return
 const output=neural(sense())
 if(output instanceof Promise)return output.then(applyNeural)
 applyNeural(output)
}
function applyNeural(output){
 signal=output
 action=signal.active?decodeDirect(signal.motor,signal.active):decode(signal.motor)
 const a=action
 if(!signal.active&&signal.reproductive){
  const r=signal.reproductive
  a.secrete=!!r.secrete
  a.matingClose=!!r.matingClose&&r.matingClose>=(r.matingOpen||0)
  a.matingOpen=!!r.matingOpen&&!a.matingClose
 }
 displaySignals(a)
 rest=max(0,rest-dt)
 if(workTick())return
 resolveImpact()
 if(a.strike)strike()
 let ate=false
 if(a.drink&&!rest&&impact===Infinity&&pack.water>0){pack.water--;hydration=sat(hydration+.4);rest=.6;ate=true}
 if(a.bite&&!rest&&impact===Infinity){
  const food=fruits.find(f=>hypot(x-f.position.x,z-f.position.z)<1.2&&abs(y-f.position.y-.65)<1.65)
  if(food){
   eatFruit(food);ate=true
   rest=1.7;meals++;eatFuel(40);digest(food.userData.surface)
   dropSeed()
   if(a.scoop&&!hasLoad()){
    const tile=columns.get(key(food.position.x,food.position.z))
    if(!fruits.includes(food)&&tile?.soil&&!tile.node&&!tile.station)
     startTask('dig',tile,()=>clearSite(tile)&&harvest(food))
   }
  }else{
   const meat=nearbyMeat()
   if(meat&&takeMeat(meat))ate=consumeMeat()
   else if(!a.direct||pack.food||pack.meat)ate=consumeStock()
  }
 }
 if(ate)restore(laborRules.mealRecovery)
 if(!ate&&!pack.job)work(a)
 if(workTick())return
 angle+=dt*a.yaw
 if(impact===Infinity&&!court.locked)restore(dt*laborRules.recovery*(hunger>=90?.45:1))
 // Fixed training rounds allow yaw and all interactions but no translation.
 if(court.fixedPosition){velocity=0;vertical=0;return}
 // Drag, inertia, ground contact and solid world boundaries.
 const fill=bucketFill()
 velocity+=(a.thrust*(1-.30*fill)-velocity)*.18
 const ds=velocity*dt*(energy<5?.4:1)*(court.locked?.02:1)*(a.strike||a.bite?.12:1)
 let nx=clamp(x+sin(angle)*ds,-31,31),nz=clamp(z-cos(angle)*ds,-31,31)
 for(const t of trees){
  const du=nx-t.x,dv=nz-t.z,d=hypot(du,dv)
  if(y<t.h&&d<.62&&d>0){nx=t.x+.62*du/d;nz=t.z+.62*dv/d}
 }
 nx=clamp(nx,-31,31);nz=clamp(nz,-31,31)
 const traveled=hypot(x-nx,z-nz)
 pay('flight',traveled*laborRules.flightPerCell*(hasLoad()?laborRules.loadFactor+.65*fill:1))
 distance+=traveled;x=nx;z=nz
 vertical=(vertical+dt*(a.lift*9-4.5))*.82
 const bottom=ground(x,z)+.64
 if(y>bottom+.001&&y+vertical*dt<=bottom)groundPulse(x,z,min(.25,abs(vertical)*.1))
 y=max(bottom,y+vertical*dt)
 if(y===bottom)vertical=max(0,vertical)
 status=age<strikeUntil?'挥击':rest?'消化中':a.plant&&seeds?'播种动作':abs(a.yaw)>.8?'转向':velocity>.1?'飞行中':'停留'
 if(!trail.length||hypot(trail.at(-1)[0]-x,trail.at(-1)[1]-z)>.45){trail.push([x,z]);if(trail.length>480)trail.shift()}
}


function decodeDirect(m,s){
 const [left,right,wing,,,,,lift]=m
 const active=k=>!!s[k]
 const defend=active('defend')&&!(s.hit>s.defend)
 const matingClose=active('reject')&&(s.reject>=(s.accept||0))
 const idle=active('rest')
 return {tick:round(age/dt),direct:s,defend,matingClose,secrete:active('call'),matingOpen:!matingClose&&active('accept'),lay:active('lay'),
  yaw:idle?0:clamp((right*.83-left)*2.7,-3,3),thrust:idle?0:active('reverse')?-2:min(3.5,wing*10),
  lift:active('descend')?0:min(1,lift),strike:!defend&&active('hit'),bite:active('eat'),drink:active('drink'),
  plant:active('sow'),fitGate:active('gate'),hinge:active('open')||active('close')?(s.open||0)>(s.close||0)?1:-1:0}
}
