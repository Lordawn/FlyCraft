// Each terrain cell owns its original instances and a stack of fly-planted blocks.
const pixels=new Uint8Array(16*16*4)
for(let i=0;i<pixels.length;i+=4){
 const c=round(180+75*r());pixels.set([c,c,c,255],i)
}
const grain=new T.DataTexture(pixels,16,16)
grain.needsUpdate=true
terrain.material.map=grain
const materials=[0x84c855,0x9098a4,0xbd8145,0x986238,0x439568].map(color=>new T.MeshLambertMaterial({color,map:grain}))
canvas.oncontextmenu=e=>e.preventDefault()
let dug=0,planted=0,carried=null

const seedChance=.65, drySeconds=25, sprouts=[]
let seeds=0,drops=0,ripe=0,wetPlanted=0
// Water cells can move. Digging alone never creates a water source.
function irrigated(u,v,water=(i,j)=>columns.has(key(i,j))&&natural(i,j)===0){
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  if(i*i+j*j<=9&&water(u+i,v+j))return true
 }
 return false
}
for(const c of columns.values()){
 c.soil=natural(c.x,c.z)>.3
 c.wet=c.soil&&irrigated(c.x,c.z)
 if(c.wet){
  terrain.getColorAt(c.start,color)
  terrain.setColorAt(c.start,color.multiply(new T.Color(0x87d1c4)))
 }
}
terrain.instanceColor.needsUpdate=true
function dropSeed(roll=Math.random()){
 if(roll>=seedChance)return false
 if(hasLoad())leaveGoods('seed');else seeds++
 drops++
 message('采食 · 获得 1 粒种子')
 return true
}
function harvest(f){
 const c=columns.get(key(f.position.x,f.position.z))
 if(hasLoad()||!c||c.node||c.station||!c.soil||(!c.stack.length&&c.cleared))return
 editCell(c,false)
 carried=c;dug++;return true
}
function available(c){
 return c?.soil&&!c.fence&&!c.node&&!c.station&&!sprouts.some(p=>p.c===c)&&
  !trees.some(t=>hypot(t.x-c.x,t.z-c.z)<2.5)&&
  !fruits.some(f=>hypot(f.position.x-c.x,f.position.z-c.z)<1.5)
}
function sow(c){
 if(!seeds||!available(c))return false
 c.crop=true;seeds--;planted++;if(c.wet)wetPlanted++
 const sprout=new T.Group()
 sprout.userData.surface={bitter:.32,aroma:.014}
 sprout.position.set(c.x,c.height,c.z);scene.add(sprout)
 box(sprout,0,.022,0,.94,.045,.94,c.wet?0x513d34:0x9a673b)
 const stem=new T.Group();sprout.add(stem)
 box(stem,0,.4,0,.11,.79,.11,0x4e9635)
 for(const k of [-1,1])box(stem,k*.19,.43,0,.41,.12,.25,0xa9e940).rotation.z=k*.48
 const bud=box(stem,0,.84,0,.38,.32,.38,0xffc347)
 bud.visible=false;stem.scale.setScalar(.35)
 sprouts.push({c,sprout,stem,bud,progress:0});auditField('sow',c)
 message(c.wet?'播种 · 湿土 3×':'播种 · 干土 1×')
 return true
}
function grow(){
 advanceFood()
 processWorld()
 for(let i=sprouts.length-1;i>=0;i--){
  const p=sprouts[i],{c,sprout,stem,bud}=p
  p.progress+=dt*(c.wet||p.watered?3:1)
  stem.scale.setScalar(.35+.65*min(1,p.progress/drySeconds))
  bud.visible=p.progress>=drySeconds*.66
  if(p.progress+1e-9<drySeconds)continue
  scene.remove(sprout);sprout.traverse(m=>m.material?.dispose())
  c.crop=false;fruit(c.x,c.z,true);sprouts.splice(i,1);ripe++
 }
}
function editCell(c,build){
 if(!c||!hp)return
 if(build&&c.stack.length>=8)return message('此处已达八层上限')
 if(!build&&!c.stack.length&&c.cleared)return message('已到基岩')
 if(!c.cleared){
  const empty=new T.Matrix4().makeScale(0,0,0)
  for(let j=c.start;j<c.end;j++)terrain.setMatrixAt(j,empty)
  terrain.instanceMatrix.needsUpdate=true
  const idx=trees.findIndex(t=>t.x===c.x&&t.z===c.z)
  if(idx>=0)trees.splice(idx,1)
  c.cleared=true
  c.height-=1
  const baseBlock=new T.Mesh(cube,materials[3])
  baseBlock.scale.y=c.height+2
  baseBlock.position.set(c.x,(c.height-2)/2,c.z)
  baseBlock.userData.cell=c;baseBlock.userData.surface={};scene.add(baseBlock)
  if(build)addBlock(c,natural(c.x,c.z)>.3?0:1)
 }else if(!build){
  const m=c.stack.pop();scene.remove(m);c.height--
 }
 if(build)addBlock(c,0)
 c.vacant=!build&&!c.stack.length
 if(c.vacant)settleWater(c)
 for(const f of fruits)if(f.position.x===c.x&&f.position.z===c.z)f.position.y=c.height
 ctx.fillStyle='#'+(c.stack.at(-1)?.material??materials[3]).color.getHexString()
 ctx.fillRect(px(c.x)-1,px(c.z)-1,2.5,2.5)
 
}
function addBlock(c,i){
 const m=new T.Mesh(cube,materials[c.wet&&i===0?4:i]);m.position.set(c.x,c.height+.5,c.z)
 m.userData.cell=c;m.userData.surface={};scene.add(m);c.stack.push(m);c.height++
}
// Hunger is percent deficit. A larger reservoir costs the same absolute fuel.
const femaleCapacity=typeof trialCapacity==='number'?trialCapacity:1.6
function fuelScale(){return colony?.[activeSlot]?.info.sex==='F'?femaleCapacity:1}
function spendFuel(amount){
 if(court.fixedPosition){
  // External continuous food supply, no neural eating reward or seed drops.
  economy.rationFuel+=amount
  hunger=0
 }else hunger=min(100,hunger+amount/fuelScale())
}
function eatFuel(amount){hunger=max(0,hunger-amount/fuelScale())}
let hp=100,hunger=32,phaseOffset=0,hurt=0,hits=0
const cycle=120,animals=[]
function hour(){return (8+(age+phaseOffset)*24/cycle)%24}
function night(){return hour()<6||hour()>=18}

const daySky=new T.Color(0x93d8f8),darkSky=new T.Color(0x101939),dusk=new T.Color(0xff9966)
const lantern=new T.PointLight(0xffda91,0,9);scene.add(lantern)
const dots=[]
for(let j=0;j<600;j++)dots.push((r()-.5)*140,28+r()*24,(r()-.5)*140)
const stars=new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(dots,3)),new T.PointsMaterial({color:0xffffff,size:.16,fog:false}))
scene.add(stars)
function lighting(){
 const a=(hour()-6)*PI/12,h=sin(a),day=clamp(.5+2*h,0,1)
 scene.background.copy(darkSky).lerp(daySky,day).lerp(dusk,max(0,1-abs(h)*5)*.75)
 scene.fog.color.copy(scene.background)
 sun.position.set(12*cos(a),max(.5,h*12),4);sun.intensity=day*2.2
 skyLight.intensity=.67+1.32*day
 skyLight.color.set(0x889fff).lerp(daySky,day).lerp(new T.Color(0xffffff),day)
 lantern.position.set(x,y+1,z);lantern.intensity=14*(1-day)
 stars.visible=!over&&night();clouds.visible=!over&&!night()
}
function animal(bat,u,v){
 const body=new T.Group(),parts=[]
 scene.add(body)
 const fur=bat?0x382755:0xffedce
 box(body,0,.35,0,.54,.46,.72,fur)
 box(body,0,.59,-.34,.48,.46,.4,fur)
 for(const k of [-1,1]){
  box(body,k*.14,bat?.84:1,-.34,.13,bat?.22:.49,.14,fur)
  const eye=box(body,k*.135,.62,-.55,.09,.1,.04,bat?0xff312e:0x241a20)
  if(bat){
   eye.material.emissive.set(0xff3010)
   const wing=new T.Group();body.add(wing);wing.position.set(k*.2,.47,0)
   box(wing,.37*k,0,0,.74,.09,.58,0x713d91)
   box(wing,.86*k,.1,0,.29,.09,.38,0x482568)
   parts.push(wing)
  }else{
   box(body,k*.14,1,-.416,.06,.34,.02,0xff9799)
   box(body,k*.2,.1,.08,.16,.22,.53,0xffcc9c)
  }
 }
 if(!bat)box(body,0,.54,-.56,.09,.06,.05,0xff9488)
 body.userData.surface={bitter:.14,volatile:.035,batOdor:bat,rabbitOdor:!bat,span:bat?1.15:.31,vibration:bat?.85:0,frequency:bat?17:5}
 const a={body,bat,parts,x:u,z:v,dir:r()*6,seed:r()*50,health:bat?60:35,attacker:0,angryUntil:0,grazeAt:4+r()*12,nextHit:0,flash:0}
 animals.push(a);body.position.set(u,ground(u,v),v);body.visible=!bat||night()
}
animal(false,-2,2);animal(false,-3,-1)
for(let i=0;i<32;i++)animal(false,r()*54-27,r()*54-27)
for(let i=0;i<16;i++)animal(true,(i%4-1.5)*14,(floor(i/4)-1.5)*14)

let foe=null,wins=0,retaliate=0,strikeUntil=0,lastDamage=-Infinity

let impact=Infinity
function strike(){
 if(age<retaliate||energy<laborRules.swing||pack.job||!hp)return
 retaliate=age+.85-1e-8
 strikeUntil=age+.23;impact=age+.2-1e-8
 pay('combat',laborRules.swing)
}
// One clock per body. An ungenotyped body uses the 15 minute reference.
let lifeTicks=0
function lifeLimit(){return colony?.[activeSlot]?.info.lifespanTicks??round(900/dt)}
function lifeTime(ticks){
 const seconds=floor(ticks*dt)
 return floor(seconds/60)+'分'+String(seconds%60).padStart(2,'0')+'秒'
}
// Hunger is a percentage. Healing costs absolute food units, not stamina.
const healing=Object.freeze({cooldown:5,foodPerHP:.1,rates:Object.freeze([2,1.2,.6,.2,0])})
function healRate(deficit){
 return deficit>=80?0:healing.rates[floor(max(0,deficit)/20)]
}
function recoverHealth(){
 if(hp<=0||hp>=100||foe||age-lastDamage+1e-9<healing.cooldown)return
 const gain=min(100-hp,dt*healRate(hunger))
 if(gain<=0)return
 const cost=gain*healing.foodPerHP
 hp+=gain
 spendFuel(cost)
 economy.healedHP+=gain
 economy.healingFuel+=cost
}
function vitals(){
 if(++lifeTicks>=lifeLimit()){hp=0;killed('oldAge');return}
 sampleVitals()
 spendFuel(dt*1.15)
 hurt=max(0,hurt-dt)
 if(!night()||(foe&&hypot(foe.x-x,foe.z-z)>5))foe=null
 if(hunger>=100)hp=max(0,hp-5*dt)
 else recoverHealth()
 if(!hp)killed("starvation")
}
function moveCreature(a){
  const {body,bat}=a
  body.visible=a.health>0&&(!bat||night())
  if(!body.visible)return
  const l=hypot(a.x-x,a.z-z),phase=age+a.seed
  let velocity=bat?1.25:.57
  a.dir+=sin(phase*1.6)*.07
  if(!bat)velocity=forage(a,l,velocity)
  if(bat&&l<5){
   a.dir=atan2(x-a.x,a.z-z);velocity=1.85
   if(l<2.8&&!foe&&hp){
    foe=a
   }
   if(foe===a&&l<=1.55){
    velocity=0
    
    if(hp&&age>=a.nextHit&&abs(body.position.y+.4-y)<1.8){
     if(action?.defend&&typeof recordBlock==="function")recordBlock(activeSlot,action.tick)
     groundPulse(x,z,.45,y)
     hp=max(0,hp-(action?.defend?6:12));if(!hp){killed('bat');dropMeat(x,z,'fly')};hits++;hurt=.3;lastDamage=age;a.nextHit=age+.9-1e-8
    }
   }else if(foe&&foe!==a&&l<3){a.dir+=PI/2;velocity=.95}
  }else if(max(abs(a.x),abs(a.z))>29)a.dir=atan2(-a.x,a.z)
  const u=a.x+sin(a.dir)*velocity*dt,v=a.z-cos(a.dir)*velocity*dt
  const priorX=a.x,priorZ=a.z
  if(!bat&&(fenceBetween(a.x,a.z,u,v)||ground(u,v)<=0||ground(u,v)-ground(a.x,a.z)>.7))a.dir+=PI
  else {a.x=clamp(u,-31,31);a.z=clamp(v,-31,31)}
  const h=ground(a.x,a.z)
  const surface=body.userData.surface
  surface.vibration=bat?.85:0
  if(!bat&&(a.x!==priorX||a.z!==priorZ)&&age>=(a.nextStep??0)){
   groundPulse(a.x,a.z,.13)
   a.nextStep=age+.34/max(.3,velocity)
  }
  body.position.set(a.x,bat?max(h+.9,y-.4+.24*sin(phase*5)):h+.28*max(0,sin(phase*5)),a.z)
  body.rotation.y=-a.dir
  body.children[0].material.emissive.set(age<a.flash?0xff5430:0x000000)
  a.parts.forEach((w,i)=>w.rotation.z=(i?1:-1)*sin(phase*17)*.64)
 }
function ecology(){
 grow();vitals()
 for(const a of animals)moveCreature(a)
 if(!hp){status=pack.dead==='oldAge'?'自然寿终':hunger>=100?'饥饿死亡':'战斗阵亡';y=ground(x,z)+.5;message(status+' · 点击重生')}
 return foe
}
function survivalHud(){
 if(odorView)odorHud()
 else drawMapObjects()
 commonHud()
}
function drawMapObjects(){
 for(const c of fences){map.fillStyle="#ffd297";map.fillRect(px(c.x)-1,px(c.z)-1,2,2)}
 for(const {c} of fixtures){map.fillStyle="#fbb24e";map.fillRect(px(c.x)-2,px(c.z)-2,4,4)}
 for(const {c} of sprouts){map.fillStyle=c.wet?'#54edff':'#bdff59';map.fillRect(px(c.x)-2,px(c.z)-2,4,4)}
 for(const a of animals)if(a.body.visible){map.fillStyle=a.bat?'#ff3544':'#fff';map.fillRect(px(a.x)-1,px(a.z)-1,a.bat?4:2,a.bat?4:2)}
}
function commonHud(){
 $('lifeAge').textContent=lifeTime(lifeTicks)+' / '+lifeTime(lifeLimit())
 $('seedCount').textContent=seeds+' / '+drops
 $('cropCount').textContent=sprouts.length+' / '+ripe
 const below=columns.get(key(x,z))
 $('moisture').textContent=below?.soil?(below.wet?'湿润 3×':'干燥 1×'):'不可种植'
 $('clock').textContent=(night()?'☾ 夜晚':'☀ 白昼')+'  '+[floor(hour()),floor(hour()*60)%60].map(q=>String(q).padStart(2,'0')).join(':')+'  ·  第 '+(1+floor((age+phaseOffset+40)/cycle))+' 天'
 $('hp').textContent=Math.ceil(hp)+'/100';$('life').value=hp
 $('hunger').title='食物储备容量 ×'+fuelScale().toFixed(2)+(court.fixedPosition?' · 固定轮持续供食':'')
 $('hunger').textContent=round(hunger)+'/100';$('hungry').value=hunger
 document.body.classList.toggle('hurt',hurt>0&&hp>0)
 $('reset').hidden=hp>0||eggList.length>0
 $('soil').textContent=dug+' / '+planted
 $('wins').textContent=wins
 $('event').classList.toggle('fight',!!foe)
 $('event').textContent=!hp?'生存结束 · 击败 '+wins+' 只夜蝠':foe?'果蝇 '+Math.ceil(hp)+' / 100　⚔　夜蝠 '+foe.health+' / 60':carried?'携带土壤 · '+status:'神经驱动 · '+status
}
