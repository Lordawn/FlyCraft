// Ecological interactions and physical inventory. No reward or policy input.
const itemNames={fence:'栅栏',stone:'石头',ore:'铜矿',copper:'铜锭',wood:'木头',dirt:'泥土',water:'水',seed:'种子',food:'果实',meat:'肉',pot:'陶罐',bucket:'木桶',chest:'木箱',kiln:'石炉'}
const solids=['stone','wood','dirt','ore']
const stockKeys=[...solids,'copper','food','meat','water','seed']
const fixtures=new Set(),nodes=new Map(),grazed=new Set()
const ecologyLog={meatRabbit:0,meatFly:0,meatBat:0,meatEaten:0,meatCollected:0,installed:0,opened:0,closed:0,grass:0,fruit:0,retorts:0,rabbits:0,flyHits:0,mined:0,placed:0,lit:0,pot:0,copper:0,bucket:0,chest:0,kiln:0}
function emptyBag(){
 return {job:null,dead:null,stone:0,wood:0,dirt:0,ore:0,copper:0,food:0,meat:0,water:0,tool:null,cool:0,buildAt:0,last:'等待采集',recent:'',rabbits:0,flyHits:0,seedBalance:0,fence:0}
}
let pack=emptyBag()
const meatDropChance=Object.freeze({rabbit:.40,fly:.10,bat:.05})
const meatPiles=[]
function dropMeat(u,v,kind,roll=Math.random()){
 if(!Object.hasOwn(meatDropChance,kind)||roll>=meatDropChance[kind])return false
 ecologyLog[{rabbit:'meatRabbit',fly:'meatFly',bat:'meatBat'}[kind]]++
 return leaveGoods('meat',1,columns.get(key(u,v)))
}
function depositMeat(u,v){
 const existing=meatPiles.find(f=>key(f.position.x,f.position.z)===key(u,v))
 if(existing){existing.userData.portions++;return true}
 const f=new T.Group()
 f.userData.surface={protein:1,sugar:0,moisture:.25};f.userData.portions=1
 box(f,0,.18,0,.42,.24,.32,0xad493b)
 box(f,.11,.31,0,.12,.035,.25,0xffc1a2)
 f.position.set(u,ground(u,v),v);scene.add(f);meatPiles.push(f);return true
}

function takeMeat(f){
 const i=meatPiles.indexOf(f)
 if(i<0)return false
 if(--f.userData.portions===0){meatPiles.splice(i,1);retire(f)}
 return true
}
function consumeMeat(){
 eatFuel(80);gut=sat(gut+1.1);hydration=sat(hydration+.25*.35)
 meals++;rest=1.7;ecologyLog.meatEaten++
 restore(laborRules.mealRecovery)
 return true
}
function note(text){pack.last=text;message(text)}
const identity=()=>colony?colony[activeSlot].info.id:1
function eatFruit(f){
 const i=fruits.indexOf(f)
 if(i<0)return false
 if(f.userData.farmed)foodLedger.harvested++
 if(--f.userData.portions>0)return true
 fruits.splice(i,1);if(f.userData.farmed)auditField('depleted',columns.get(key(f.position.x,f.position.z)));scene.remove(f);f.traverse(m=>m.material?.dispose())
 return true
}
function graze(c){
 if(!c?.soil||c.cleared||c.crop||c.node||c.station||c.bareUntil)return false
 c.bareUntil=age+26;c.grassColor=new T.Color()
 terrain.getColorAt(c.start,c.grassColor)
 terrain.setColorAt(c.start,color.set(0xa07748))
 terrain.instanceColor.needsUpdate=true;grazed.add(c);ecologyLog.grass++
 return true
}
function forage(a,d,velocity){
 if(a.angryUntil>age&&a.attacker===identity()&&hp){
  a.dir=atan2(x-a.x,a.z-z)
  if(d<1.65&&abs(y-a.body.position.y-.55)<1.85){
   if(age>=a.nextHit){
    if(action?.defend&&typeof recordBlock==="function")recordBlock(activeSlot,action.tick)
    groundPulse(x,z,.35,y)
    hp=max(0,hp-(action?.defend?2.5:5));if(!hp){killed('rabbit');dropMeat(x,z,'fly')};hurt=.26;lastDamage=age;hits++;a.nextHit=age+1.25
    ecologyLog.retorts++;message('白兔反击 · 生命 −5')
   }
   return 0
  }
  return 1.5
 }
 if(age<a.grazeAt)return velocity
 let nearest=null,range=3.6
 for(const f of fruits){
  const l=hypot(f.position.x-a.x,f.position.z-a.z)
  if(l<range&&!fenceBetween(a.x,a.z,f.position.x,f.position.z)){range=l;nearest=f}
 }
 if(nearest&&range<.83&&abs(nearest.position.y-ground(a.x,a.z))<.8){
  eatFruit(nearest);ecologyLog.fruit++;a.grazeAt=age+36
  return 0
 }
 if(nearest&&age-a.grazeAt<4){
  a.dir=atan2(nearest.position.x-a.x,a.z-nearest.position.z);return .98
 }
 if(graze(columns.get(key(a.x,a.z))))a.grazeAt=age+17
 return velocity
}
// Swings are untargeted. Resolve against the closest living body in reach.
function resolveImpact(){
 if(age<impact)return
 impact=Infinity
 let victim=null,range=1.90
 for(const a of animals){
  if(a.health<=0||!a.body.visible||abs(a.body.position.y+.45-y)>=1.9)continue
  const d=hypot(a.x-x,a.z-z)
  if(d<range){victim=a;range=d}
 }
 if(colony)for(const p of colony){
  if(p.info.slot===activeSlot||!p.body.hp||abs(p.body.y-y)>1.65)continue
  const d=hypot(p.body.x-x,p.body.z-z)
  if(d<range){victim=p;range=d}
 }
 if(!victim)return
 groundPulse(victim.info?victim.body.x:victim.x,victim.info?victim.body.z:victim.z,.5,min(y,victim.info?victim.body.y:victim.body.position.y))
 if(victim.info){
  const b=victim.body
  if(b.action?.defend&&typeof recordBlock==="function")recordBlock(victim.info.slot,b.action.tick)
  b.hp=max(0,b.hp-(b.action?.defend?10:20));if(!b.hp){killed('fly',b.pack);dropMeat(b.x,b.z,'fly')};b.hurt=.3;b.hits++;b.lastDamage=age
  pack.flyHits++;ecologyLog.flyHits++
  message('击中同类 #'+victim.info.id);return
 }
 const a=victim
 a.health=max(0,a.health-20);a.flash=age+.2
 if(!a.bat&&a.health){
  a.attacker=identity();a.angryUntil=age+4;a.nextHit=age+.15
  message('白兔受击 · '+a.health+' / 35')
 }
 if(!a.health){
  dropMeat(a.x,a.z,a.bat?'bat':'rabbit')
  a.body.visible=false
  if(a.bat){wins++;if(foe===a)foe=null;message('击败夜蝠')}
  else {pack.rabbits++;ecologyLog.rabbits++;message('击败白兔')}
 }
}

function clearSite(c){
 return c&&!c.fence&&natural(c.x,c.z)>.3&&!c.crop&&!c.station&&!c.node&&
  !trees.some(t=>abs(t.x-c.x)<.6&&abs(t.z-c.z)<.6)&&
  !fruits.some(f=>f.position.x===c.x&&f.position.z===c.z)
}
const rockMats={stone:0x858d98,ore:0x546f71,dirt:0xad7249,wood:0xa76837}
function model(kind,c){
 const m=new T.Group()
 m.position.set(c.x,c.height,c.z);m.userData.surface={}
 const part=(u,h,v,w,l,d,col)=>box(m,u,h,v,w,l,d,col)
 if(solids.includes(kind)){
  const block=part(0,.5,0,.99,1,.99,rockMats[kind]);block.material.map=grain
  if(kind==='ore'){
   for(const k of [-1,1]){
    part(.18*k,1.008,.17*k,.27,.025,.22,0xff934c)
    part(.19*k,.5+.2*k,.501*k,.3,.21,.027,0xd77e48)
    part(.505*k,.47-.19*k,.15,.024,.25,.31,0x62dbb5)
   }
  }
  if(kind==='wood')part(0,1.01,0,.74,.03,.74,0xe5b272)
 }else if(kind==='kiln'){
  part(0,.51,0,1,1,1,0x606979).material.map=grain
  part(0,1.08,0,.64,.17,.64,0x353a42)
  part(0,.45,0,.75,.51,1.02,0x19191b)
  m.userData.fire=part(0,.34,0,.59,.23,1.04,0xff6d1e)
  const glow=new T.PointLight(0xff9027,0,3.6)
  glow.position.set(0,1.4,0);m.add(glow);m.userData.glow=glow
  m.userData.fire.material.emissive.set(0xff5613);m.userData.fire.visible=false
 }else if(kind==='chest'){
  part(0,.43,0,.98,.82,.76,0xb96928)
  part(0,.56,0,1,.09,.8,0x512814)
  part(0,.55,0,.16,.24,.85,0xffd35a)
  part(0,.85,0,1,.08,.8,0xe69442)
 }else{
  const pot=kind==='pot',tint=pot?0xd36b45:0xab773f
  part(0,.32,0,.68,.6,.68,tint)
  for(const h of [.12,.6])part(0,h,0,.73,.075,.73,pot?0x9d432d:0x48515c)
  part(0,.69,0,.58,.16,.58,tint)
  m.userData.lid=part(0,.778,0,.46,.02,.46,0x33221d)
 }
 scene.add(m);return m
}
function retire(m){scene.remove(m);m.traverse(p=>p.material?.dispose())}
function deposit(c,kind,placed=false){
 if(!(placed?blockSite(c):clearSite(c))||!solids.includes(kind))return false
 if(placed&&!natural(c.x,c.z))changeWaterCell(c,false)
 c.node={kind,mesh:model(kind,c),soil:c.soil};nodes.set(key(c.x,c.z),c)
 c.height++;c.soil=kind==='dirt'
 return true
}
function lift(c){
 if(hasLoad()||!c?.node||c.crop)return false
 const n=c.node
 const resource=n.kind
 retire(n.mesh);nodes.delete(key(c.x,c.z));c.height--;c.soil=n.soil;c.node=null;settleWater(c)
 dug++;ecologyLog.mined++;leaveGoods(resource,1,c);note('采集掉落 · '+itemNames[resource])
 return true
}
function place(c,kind){
 if(!pack[kind]||!deposit(c,kind,true))return false
 pack[kind]--;ecologyLog.placed++;note('放置 · '+itemNames[kind]);return true
}
function localCell(test,radius=1.5){
 let answer=null,best=radius
 for(let i=round(x)-2;i<=round(x)+2;i++)for(let j=round(z)-2;j<=round(z)+2;j++){
  const c=columns.get(key(i,j)),d=hypot(x-i,z-j)
  if(c&&d<best&&abs(y-c.height)<2.5&&test(c)){best=d;answer=c}
 }
 return answer
}
// Surface seams with a mix of stone, native wood and copper-bearing blocks.
for(const [u,v,t] of [[-2,-2,'ore'],[-1,-2,'stone'],[1,2,'wood'],[2,1,'stone'],[-2,3,'stone'],[-4,2,'ore']])deposit(columns.get(key(u,v)),t)
for(let i=0;i<95;i++){
 const u=round(r()*58-29),v=round(r()*58-29),timber=r()<.24
 for(let j=0;j<3;j++)deposit(columns.get(key(u+j%2,v+floor(j/2))),timber?'wood':j===2?'ore':'stone')
}
const recipes={kiln:['stone',4],bucket:['wood',2],chest:['wood',4]}
const capacity={bucket:4,pot:8,chest:24}
const goods=t=>t.kind==='bucket'?stockKeys:t.kind==='pot'?['water','food','meat','seed']:stockKeys.filter(k=>k!=='water')
const volumeOf=t=>Object.values(t.store).reduce((a,b)=>a+b,0)
function container(kind){
 return {kind,store:Object.fromEntries(stockKeys.map(k=>[k,0])),job:null,product:null}
}
// One occupied hand. Extra materials remain at world coordinates.
const groundGoods=new Set()
// Shared mesh for the rendered colony and the CUDA sensory mirror.
const heldKinds=['','stone','wood','dirt','ore','copper','food','meat','water','seed','fence','pot']
heldKinds[26]='kiln';heldKinds[27]='bucket';heldKinds[28]='chest'
const heldColors={stone:0x858d98,ore:0xd86e27,dirt:0x845536,wood:0xe0a65a,copper:0xff9863,food:0xff4723,meat:0xb22b3a,water:0x29d6ff,seed:0xffda67,fence:0x986134}
function syncHeld(mesh,kind,content='',count=0){
 const signature=[kind||'',content||'',count].join('/')
 if(mesh.userData.heldKey===signature)return
 mesh.userData.heldKey=signature
 const old=mesh.children.find(o=>o.userData.held)
 if(old){mesh.remove(old);old.traverse(p=>p.material?.dispose())}
 for(const leg of mesh.children)if(leg.userData.leg?.rear===0){
  leg.rotation.x=kind?.68:0
  leg.position.z=kind?(leg.userData.leg.x**2>.16?-.67:-.46):-.37
  leg.position.x=leg.userData.leg.x*(kind?.68:1)
 }
 if(!kind)return
 const shaped=solids.includes(kind)||['chest','kiln','bucket','pot'].includes(kind)
 const prop=shaped?model(kind,{x:0,z:0,height:0}):new T.Group()
 prop.userData.held=true;mesh.add(prop)
 prop.position.set(0,-.59,-.82);prop.rotation.x=-.08;prop.scale.setScalar(.53)
 const piece=(u,h,v,w,l,d,col)=>box(prop,u,h,v,w,l,d,col)
 if(kind==='pot'||kind==='bucket'){
  prop.scale.setScalar(.66)
  prop.userData.lid.material.color.set(content?heldColors[content]:0x34211d)
  if(kind==='bucket'){
   for(const s of [-1,1])piece(.36*s,.79,0,.045,.51,.055,0x4b3b35)
   piece(0,1.04,0,.77,.06,.06,0x583525)
  }
  if(content)piece(0,.8,0,.43,.035,.43,heldColors[content])
 }else if(kind==='food'){
  piece(0,.36,0,.72,.62,.68,0xfb4427);piece(0,.72,0,.09,.2,.09,0x642f0d)
  piece(.12,.8,0,.3,.12,.2,0x57b246).rotation.z=.36
 }else if(kind==='meat'){
  piece(0,.33,0,.77,.4,.5,0xb12a34);piece(.17,.54,0,.26,.04,.3,0xffb8a4)
 }else if(kind==='seed'){
  piece(0,.36,0,.34,.55,.29,0xffc95c).rotation.z=.46
  piece(.08,.6,0,.22,.14,.16,0xffffaa)
 }else if(kind==='fence'){
  for(const s of [-1,1]){piece(.36*s,.4,0,.14,.8,.16,0x864827);piece(0,.4+s*.18,0,.82,.13,.13,0xc58a4a)}
 }else if(kind==='copper'){
  piece(0,.28,0,.82,.34,.52,0xe07743);piece(0,.47,0,.69,.09,.44,0xffb475)
 }else if(kind==='water')piece(0,.36,0,.59,.59,.59,0x29c8fa)
}
function showHeld(mesh,b){
 const p=b.pack,t=p.tool,kind=t?.kind||(b.carried?'dirt':b.seeds?'seed':p.fence?'fence':stockKeys.find(k=>p[k]))
 const content=t&&stockKeys.find(k=>t.store[k])
 syncHeld(mesh,b.hp>0?kind:null,content,content?t.store[content]:0)
}
function heldKind(){
 return pack.tool?.kind||(carried?'dirt':seeds?'seed':pack.fence?'fence':stockKeys.find(k=>pack[k]))
}
function leaveGoods(k,n=1,c=columns.get(key(x,z))){
 if(!c)return false
 const same=[...groundGoods].find(p=>p.c===c&&p.k===k)
 if(same){same.n+=n;same.mesh.userData.portions=same.n;same.mesh.position.y=c.height;return true}
 const mesh=new T.Group()
 mesh.position.set(c.x,c.height,c.z);scene.add(mesh)
 mesh.userData.surface=k==='food'?{sugar:1,aroma:.48}:k==='meat'?{protein:1}:{};mesh.userData.portions=n
 const i=[...stockKeys,'fence'].indexOf(k)
 box(mesh,(i%3-1)*.25,.12,(Math.floor(i/3)-1)*.22,.21,.22,.2,[0x82878c,0x98552b,0x835735,0xab7456,0xd48a54,0xfcb043,0xa03529,0x4295ea,0xe8d694,0xbc7b38][i])
 groundGoods.add({c,k,n,mesh});return true
}
function takeGround(p,n=1){
 if(!groundGoods.has(p)||p.n<n)return false
 p.n-=n;p.mesh.userData.portions=p.n;if(!p.n){retire(p.mesh);groundGoods.delete(p)}return true
}
function nearGoods(k){
 return [...groundGoods].filter(p=>(!k||k===p.k)&&hypot(x-p.c.x,z-p.c.z)<1.65&&abs(y-p.c.height)<2.5)
}
function ingredients(k,n,take=false){
 const list=nearGoods(k)
 if((pack[k]||0)+list.reduce((sum,p)=>sum+p.n,0)<n)return false
 if(take){
  if(pack[k]){pack[k]--;n--}
  for(const p of list){if(!n)break;const m=min(n,p.n);takeGround(p,m);n-=m}
 }
 return true
}
function canMake(kind){
 const [k,n]=recipes[kind]
 return (!hasLoad()||pack[k])&&ingredients(k,n)
}
function dropHand(){
 const k=heldKind()
 if(!k||pack.tool)return false
 return startTask('place',columns.get(key(x,z)),()=>{
  if(heldKind()!==k||!leaveGoods(k))return false
  if(carried)carried=null
  else if(k==='seed')seeds--
  else pack[k]--
  return true
 })
}
function pickupGround(){
 if(hasLoad())return false
 const p=nearGoods()[0]
 return !!p&&startTask('carry',p.c,()=>{
  if(hasLoad()||!takeGround(p))return false
  if(p.k==='seed')seeds++;else pack[p.k]++
  if(p.k==='meat')ecologyLog.meatCollected++
  return true
 })
}
function craft(kind){
 if(pack.tool||!recipes[kind])return false
 const [k,n]=recipes[kind]
 if(!canMake(kind)||!ingredients(k,n,true))return false
 pack.tool=container(kind);ecologyLog[kind]++
 note('合成 · '+itemNames[kind]);return true
}
function install(c){
 if(!pack.tool||!clearSite(c))return false
 const t=pack.tool
 c.station={t,mesh:model(t.kind,c),c};fixtures.add(c.station);pack.tool=null
 c.height++;updateModel(c.station);note('放下 · '+itemNames[t.kind]);return true
}
function portableTool(t){
 return !!t&&!t.job&&!t.product&&(t.kind==='pot'||t.kind==='bucket'||!volumeOf(t))
}
function collectStation(c){
 if(!c?.station||hasLoad()||!portableTool(c.station.t))return false
 const f=c.station
 pack.tool=f.t;retire(f.mesh);fixtures.delete(f);c.station=null;c.height--;settleWater(c)
 note('拿起 · '+itemNames[pack.tool.kind]);return true
}
function updateModel(f){
 const d=f.mesh.userData,t=f.t
 if(d.lid)d.lid.material.color.set(t.store.water?0x36cff9:t.store.food?0xff7621:t.store.seed?0xf8d655:0x33221d)
 if(d.fire){
  d.fire.visible=!!t.job||!!t.product
  d.fire.material.emissive.set(t.job?0xff5010:0x158ba2)
  d.glow.visible=!!t.job;d.glow.intensity=t.job?3:0;d.surface.hot=!!t.job
 }
}
function fireKiln(f,material){
 const t=f?.t
 if(!t||t.kind!=='kiln'||t.job||t.product||!['ore','dirt'].includes(material)||!ingredients("wood",1)||!ingredients(material,1))return false
 ingredients("wood",1,true);ingredients(material,1,true)
 t.job={result:material==='ore'?'copper':'pot',end:age+(material==='ore'?6:4)}
 ecologyLog.lit++;updateModel(f);note('点火 · '+itemNames[material]);return true
}
function unload(f){
 const t=f.t
 if(!t.product||hasLoad())return false
 if(t.product==='pot'){
  if(pack.tool)return false
  pack.tool=container('pot')
 }else pack.copper++
 note('出炉 · '+itemNames[t.product]);t.product=null;updateModel(f);return true
}
function processWorld(){
 for(const f of meatPiles)f.position.y=ground(f.position.x,f.position.z)
 for(const f of fixtures){
  const t=f.t
  if(!t.job||age+1e-8<t.job.end)continue
  t.product=t.job.result;t.job=null;ecologyLog[t.product]++;updateModel(f)
 }
 for(const c of grazed)if(c.bareUntil<=age){
  if(!c.cleared){terrain.setColorAt(c.start,c.grassColor);terrain.instanceColor.needsUpdate=true}
  c.bareUntil=0;grazed.delete(c)
 }

}
function fits(t,k){
 return !!t&&capacity[t.kind]&&goods(t).includes(k)&&volumeOf(t)<(t.kind==='pot'&&k==='water'?1:capacity[t.kind])&&
  (t.kind==='chest'||!volumeOf(t)||t.store[k]>0)
}
function moveItem(t,k,store){
 if(!t||t===pack.tool||(!store&&hasLoad())||!capacity[t.kind]||!goods(t).includes(k))return false
 const amount=k==='seed'?seeds:pack[k]
 if(store?(!amount||!fits(t,k)):!t.store[k])return false
 const n=store?1:-1
 t.store[k]+=n;if(!store)t.whole=false
 if(k==='seed'){seeds-=n;pack.seedBalance+=n}else pack[k]-=n
 note((store?'存入':'取出')+' · '+itemNames[k]);return true
}
function bucketFill(){return pack.tool?.kind==='bucket'?volumeOf(pack.tool)/4:0}
function emptyWaterSpace(c){
 return !c.node&&!c.station&&!c.crop&&!c.fence&&!c.stack.length&&!trees.some(t=>t.x===c.x&&t.z===c.z)
}
function blockSite(c){
 return clearSite(c)||((!natural(c.x,c.z)||c.vacant)&&emptyWaterSpace(c)&&
  ![...fruits,...meatPiles].some(p=>key(p.position.x,p.position.z)===key(c.x,c.z)))
}
function cardinalCells(c){
 return [[1,0],[-1,0],[0,1],[0,-1]].map(([i,j])=>columns.get(key(c.x+i,c.z+j))).filter(Boolean)
}
function twoSources(c){return cardinalCells(c).filter(p=>!natural(p.x,p.z)).length>=2}
function settleWater(start){
 const queue=[]
 function visit(c){
  if(c.vacant&&natural(c.x,c.z)&&emptyWaterSpace(c)&&twoSources(c)){
   changeWaterCell(c,true);queue.push(c)
  }
 }
 if(!natural(start.x,start.z))queue.push(start);else visit(start)
 for(let i=0;i<queue.length;i++)for(const p of cardinalCells(queue[i]))visit(p)
}
function waterSpot(c,fill){
 return (natural(c.x,c.z)>0)===fill&&(!c.cleared||c.vacant||!natural(c.x,c.z))&&!c.crop&&!c.node&&!c.fence&&!c.station&&!c.stack.length&&
  !trees.some(p=>p.x===c.x&&p.z===c.z)&&![...fruits,...meatPiles].some(p=>key(p.position.x,p.position.z)===key(c.x,c.z))
}
function changeWaterCell(c,fill){
 c.vacant=!fill
 if(fill)c.dryBed=natural(c.x,c.z)
 else if(!c.dryBed)c.height=.23
 c.waterTerrain=fill?0:c.dryBed||.23
 if(c.cleared){
  if(c.waterSurface){retire(c.waterSurface);c.waterSurface=null}
  if(fill){
   c.waterSurface=box(scene,c.x,c.height+.015,c.z,1,.03,1,0x40c8ce)
   c.waterSurface.userData.surface={}
  }
 }
 const mat=new T.Matrix4()
 for(let i=c.start;i<c.end;i++)terrain.setMatrixAt(i,mat.makeScale(0,0,0))
 mat.makeScale(1,.24,1).setPosition(c.x,c.height-.12,c.z)
 if(!c.cleared)terrain.setMatrixAt(c.start,mat)
 terrain.instanceMatrix.needsUpdate=true
 for(const p of columns.values()){
  if(hypot(p.x-c.x,p.z-c.z)>3)continue
  const base=natural(p.x,p.z),wet=base>.3&&irrigated(p.x,p.z)
  if(c!==p&&wet===p.wet)continue
  p.soil=base>.3;p.wet=wet
  const tint=new T.Color(!base?0x40c8ce:wet?0x439568:p.soil?0x8ac953:0xf6d58e)
  terrain.setColorAt(p.start,tint)
  ctx.fillStyle='#'+tint.getHexString();ctx.fillRect(px(p.x)-1,px(p.z)-1,2.5,2.5)
  for(const bin of staticBins.values())for(const b of bin)if(b.owner===p)b.rgb=tint.getHex()
 }
 terrain.instanceColor.needsUpdate=true
 for(const bin of staticBins.values())for(let i=bin.length-1;i>=0;i--)if(bin[i].owner===c)bin.splice(i,1)
 terrain.getColorAt(c.start,surfaceColor)
 if(!c.cleared)indexBlock(bounds(mat,surfaceColor.getHex(),c),staticBins)
}
function bucketTransfer(fill){
 const t=pack.tool
 if(t?.kind!=='bucket'||(fill?!t.whole:volumeOf(t)))return false
 const c=localCell(p=>waterSpot(p,fill),fill?1.12:1.65)
 if(!c)return false
 const before=natural(c.x,c.z)
 return startTask(fill?'place':'water',c,()=>{
  if(t!==pack.tool||natural(c.x,c.z)!==before||!waterSpot(c,fill)||(fill?!t.whole||t.store.water!==4:volumeOf(t)))return false
  if(fill||!twoSources(c))changeWaterCell(c,fill)
  settleWater(c);t.whole=!fill;t.store.water=fill?0:4
  note(fill?'放下一格水':'取走一格水');return true
 })
}
function drawWater(t){
 if((t===pack.tool&&t.kind!=='pot')||!fits(t,'water'))return false
 const c=localCell(c=>natural(c.x,c.z)===0,1.65)
 if(!c)return false
 t.store.water++;note(itemNames[t.kind]+' · 取水');return true
}
function consumeStock(){
 if(pack.food>0){
  pack.food--;eatFuel(40);digest({sugar:1,moisture:.76});meals++;rest=1.7
  dropSeed()
  return true
 }
 if(pack.meat>0){pack.meat--;return consumeMeat()}
 if(pack.water>0){pack.water--;hydration=sat(hydration+.4);rest=.6;return true}
 return false
}
function hasLoad(){return !!(pack.handOccupied||carried||pack.fence||seeds||pack.tool||stockKeys.some(k=>pack[k]>0))}
function bagSummary(t){
 if(!t)return '无'
 const contents=stockKeys.filter(k=>t.store[k]).map(k=>itemNames[k]+t.store[k]).join(' ')
 return itemNames[t.kind]+' · '+(t.job?'烧制 '+Math.ceil(max(0,t.job.end-age))+'s':t.product?itemNames[t.product]+' 待取':(contents||'空')+(capacity[t.kind]?' '+volumeOf(t)+'/'+(t.kind==='pot'&&t.store.water?1:capacity[t.kind]):''))
}
function workshopHud(){
 $('bag').textContent=heldKind()?'手持 · '+itemNames[heldKind()]:'空手'
 $('holding').textContent=pack.job?workNames[pack.job.type]+' · '+Math.ceil((pack.job.steps-pack.job.done)*dt*10)/10+'s':pack.last
 if($('ledger').hidden)return
 const near=localCell(c=>c.station,1.95)?.station
 const rows=[
  ['完工 / 中断 / 失效',[economy.finished,economy.interrupted,economy.invalid].join(' / ')],
  ['携带器具',bagSummary(pack.tool)],['附近器具',bagSummary(near?.t)],['食物 / 水 / 种子',pack.food+' / '+pack.water+' / '+seeds],
  ['门 · 开启 / 总数',[...gates].filter(c=>c.gate.open).length+' / '+gates.size],
  ['掉肉 兔 / 蝇 / 蝠',[ecologyLog.meatRabbit,ecologyLog.meatFly,ecologyLog.meatBat].join(' / ')],
  ['拾肉 / 吃肉',ecologyLog.meatCollected+' / '+ecologyLog.meatEaten],
  ['开门 / 关门次数',ecologyLog.opened+' / '+ecologyLog.closed],
  ['围内作物 / 历史峰值',fieldTrace.enclosed+' / '+fieldTrace.maxEnclosed],
  ['围栏 · 携带 / 地图',pack.fence+' / '+fences.size],
  ['野果供给 / 农田产量',foodLedger.wild+' / '+farmProduced],
  ['全图拾取 / 放下',ecologyLog.mined+' / '+ecologyLog.placed],
  ['石炉 / 木桶 / 木箱',[ecologyLog.kiln,ecologyLog.bucket,ecologyLog.chest].join(' / ')],
  ['烧制铜锭 / 陶罐',ecologyLog.copper+' / '+ecologyLog.pot],
  ['兔吃草 / 吃果',ecologyLog.grass+' / '+ecologyLog.fruit],
  ['兔反击 / 同类受击',ecologyLog.retorts+' / '+ecologyLog.flyHits]]
 $('ledger').replaceChildren(...rows.map(([label,data])=>{
  const row=document.createElement('p'),value=document.createElement('i')
  value.textContent=data;row.append(label,value);return row
 }))
}
$('workTab').onclick=()=>{$('ledger').hidden=!$('ledger').hidden;workshopHud()}
// Wild production is a flow, never a population-dependent grant.
// At perfect utilization 0.2875 * 40 / 1.15 = 10 adult equivalents.
const foodLedger={wild:0,harvested:0,credit:0}
function advanceFood(){
 foodLedger.credit+=dt*(typeof trainingFood==='undefined'?.2875:trainingFood.rate)
 if(foodLedger.credit+1e-9<1)return
 foodLedger.credit-=1
 if(fruits.filter(f=>!f.userData.farmed).length>=(typeof trainingFood==='undefined'?28:trainingFood.cap))return
 const before=fruits.length
 spawn()
 if(fruits.length>before)foodLedger.wild++
}
const fences=new Set(),gates=new Set()
function fenceAt(u,v){
 const c=columns.get(key(u,v))
 return !!c?.fence&&!c.gate?.open
}
function fenceBetween(x0,z0,x1,z1){
 const steps=Math.ceil(hypot(x1-x0,z1-z0)*6)
 for(let j=0;j<=steps;j++){
  const k=j/(steps||1)
  if(fenceAt(x0+(x1-x0)*k,z0+(z1-z0)*k))return true
 }
 return false
}
// Read-only evidence. These counters never enter sense(), decode(), or learning.
const fieldTrace={events:[],enclosed:0,maxEnclosed:0}
function auditField(kind,c){
 const crops=[...sprouts.map(p=>p.c),...fruits.filter(f=>f.userData.farmed).map(f=>columns.get(key(f.position.x,f.position.z)))]
 let enclosed=0
 for(const tile of crops){
  if(fences.size<4)break
  const queue=[tile],seen=new Set(queue)
  let open=false
  for(let i=0;i<queue.length;i++){
   const b=queue[i]
   if(abs(b.x)>=R||abs(b.z)>=R){open=true;break}
   for(const offset of [1,-1,100,-100]){
    const nb=columns.get(key(b.x,b.z)+offset)
    if(nb&&!fenceAt(nb.x,nb.z)&&!seen.has(nb)){seen.add(nb);queue.push(nb)}
   }
  }
  if(!open)enclosed++
 }
 fieldTrace.enclosed=enclosed
 fieldTrace.maxEnclosed=max(fieldTrace.maxEnclosed,enclosed)
 const event={t:round(age*20),kind,x:c.x,z:c.z,enclosed,initiated:pack.job?.start??round(age*20)}
 if(kind!=='depleted')Object.assign(event,{id:identity(),motor:(pack.job?.motor??signal.motor).slice(),command:pack.job?.cmd??(action?{...action}:null)})
 fieldTrace.events.push(event)
 if(fieldTrace.events.length>256)fieldTrace.events.shift()
}
function makeFence(){
 if(pack.wood<1)return false
 pack.wood--;pack.fence=1;leaveGoods('fence',3);note('木料加工 · 栅栏 +4');return true
}
function joinFence(c){
 if(!c?.fence||c.gate)return
 const post=c.fence
 for(const rail of post.children.slice(1)){post.remove(rail);rail.material.dispose()}
 for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const other=columns.get(key(c.x+u,c.z+v))
  if(!other?.fence)continue
  for(const h of [.36,.8]){
   const dh=(other.height-c.height)/2
   const beam=box(post,.25*u,h+dh/2,.25*v,u?hypot(.5,dh):.12,.12,v?hypot(.5,dh):.12,0xbd854d)
   if(u)beam.rotation.z=u*atan2(dh,.5);else beam.rotation.x=-v*atan2(dh,.5)
  }
 }
}
function rebuildFence(c){
 for(const [u,v] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])joinFence(columns.get(key(c.x+u,c.z+v)))
}
function placeFence(c){
 if(!pack.fence||!clearSite(c)||animals.some(a=>!a.bat&&a.health>0&&round(a.x)===c.x&&round(a.z)===c.z))return false
 const post=new T.Group();post.position.set(c.x,c.height,c.z);post.userData.surface={}
 box(post,0,.54,0,.21,1.08,.21,0x88522a)
 c.fence=post;fences.add(c);scene.add(post);pack.fence--;rebuildFence(c)
 auditField('place',c);note('架设栅栏');return true
}
function removeFence(c){
 if(!c?.fence||hasLoad())return false
 if(c.gate){leaveGoods('wood',1,c);gates.delete(c);c.gate=null}
 retire(c.fence);c.fence=null;fences.delete(c);settleWater(c);pack.fence++;rebuildFence(c)
 auditField('remove',c);note('收回栅栏');return true
}

// A gate is a hinged upgrade to a single fence tile, never a layout planner.
function fitGate(c){
 if(!c?.fence||c.gate||pack.wood<1)return false
 const horizontal=Number(!!columns.get(key(c.x-1,c.z))?.fence)+Number(!!columns.get(key(c.x+1,c.z))?.fence)
 const vertical=Number(!!columns.get(key(c.x,c.z-1))?.fence)+Number(!!columns.get(key(c.x,c.z+1))?.fence)
 const frame=new T.Group()
 frame.position.set(c.x,c.height,c.z)
 frame.rotation.y=vertical>horizontal?PI/2:0
 frame.userData.surface={}
 for(const side of [-1,1]){
  box(frame,side*.454,.6,0,.13,1.2,.18,0x613624)
  box(frame,side*.454,1.2,0,.16,.09,.22,0xd79d51)
 }
 const leaf=new T.Group();leaf.position.x=-.39;frame.add(leaf)
 for(const h of [.28,.89])box(leaf,.39,h,0,.78,.11,.105,0xc98642)
 for(const u of [.09,.39,.69])box(leaf,u,.59,0,.095,.68,.085,0xe0a264)
 const latch=box(leaf,.69,.65,0,.14,.12,.16,0xffc454)
 retire(c.fence);c.fence=frame;scene.add(frame)
 c.gate={leaf,latch,open:false,next:age+.85}
 gates.add(c);pack.wood--;ecologyLog.installed++
 auditField('gate',c);note('栅栏改装 · 木门')
 return true
}
function gateInReach(){
 const facing=c=>(c.x-x)*sin(angle)-(c.z-z)*cos(angle)>=.5*hypot(c.x-x,c.z-z)
 return localCell(v=>v.fence&&facing(v),1.35)
}
function operateGate(a){
 if(!a.hinge&&!a.fitGate)return false
 const c=gateInReach()
 if(!c)return false
 if(!c.gate)return a.fitGate&&fitGate(c)
 const g=c.gate,open=a.hinge>0
 if(!a.hinge||open===g.open||age<g.next)return false
 if(!open&&animals.some(v=>!v.bat&&v.health>0&&round(v.x)===c.x&&round(v.z)===c.z))return false
 g.open=open;g.next=age+.85
 g.leaf.rotation.y=open?-PI/2:0
 g.latch.material.color.set(open?0x47eeb3:0xffc454)
 ecologyLog[open?'opened':'closed']++
 auditField(open?'open':'close',c);note(open?'打开栅栏门':'关闭栅栏门')
 return true
}
