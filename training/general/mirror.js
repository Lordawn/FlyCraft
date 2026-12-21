// Loaded in the scope of the canonical world scripts. Physics is authoritative
// on CUDA. This scene has no policy, no independent physics and no renderer.
for(const name of ['fruit','leaves','volatile','bat','rabbit','meat',...new Set(slots.flatMap(p=>['M','F'].map(sex=>pheromoneKey(p.species,sex))))]){
 const v=odorProfile(name)
 if(v.length!==64||!v.every(x=>Number.isFinite(x)&&x>=0)||Math.abs(Math.hypot(...v)-1)>1e-12)throw Error('Invalid distributed odor profile '+name)
}
startPopulation(slots,false,slots.length)
const slotsN=slots.length

const frameRates=new Float64Array(1440*slotsN)
const activePorts=new Uint8Array(1440)
const band=acoustics.range(null,'training')
const bandUses=Array(10).fill(0)
let voiced=0,multiTone=0
const historyEpoch=new Uint32Array(slotsN)
let frameTick=0,liveSamples=0,eventsSeen=0
const coord=(x,z)=>x+32+(z+32)*64
const terrainView=Array.from({length:4096},(_,k)=>{
 const c=columns.get(key(k%64-32,(k>>6)-32))
 return {c,base:c.height-(c.node?1:0),tree:trees.find(v=>v.x===c.x&&v.z===c.z),object:c.node?.mesh,kind:c.node?.kind}
})
for(const f of fruits)terrainView[coord(f.position.x,f.position.z)].fruit=f
const nodeNames=['','stone','wood','dirt','ore'],toolNames={11:'pot',26:'kiln',27:'bucket',28:'chest'}
const growing=new Set(),looseFruit=new Set()
function forget(view,k){
 if(view[k]){retire(view[k]);view[k]=null}
}
function terrainChange(a,j,changed){
 const v=terrainView[a[j]],c=v.c,h=a[j+1],nat=a[j+2],tree=a[j+3],wet=!!a[j+4],node=a[j+5],fruitN=a[j+6],farm=a[j+7],meat=a[j+8],crop=a[j+9],irrigated=a[j+10],cleared=a[j+11],stack=a[j+12],fence=a[j+13],gate=a[j+14],station=a[j+15],lit=a[j+16],product=a[j+17],storedWater=a[j+18]
 const mask=a[j+19]
 const state=a.subarray(j+22,j+43),[slab,rim,part,qty,packageType,fire,charge,progress]=state
 materialSources(a[j],c,mask,node,wet,state,lit,tree)
 const signature=[h,...state,station,lit,product,storedWater].join('/')
 if(signature!==v.extraSig){
  v.extraSig=signature;forget(v,'extra')
  if(slab||packageType||station||state[20]){
   const o=v.extra=new T.Group();o.userData.surface={};o.userData.contactSurface=true;o.position.set(c.x,h,c.z);scene.add(o)
   if(slab){
    box(o,0,-.25,0,1,.48,1,0x89929e)
    for(const [bit,dx,dz] of [[1,1,0],[2,-1,0],[4,0,1],[8,0,-1]])if(rim&bit)box(o,dx*.465,.025,dz*.465,dx?.07:1,.09,dz?.07:1,0xc8d0ce)
    if(part)craftIcon(o,part,0,.02,0,.67,qty||1)
   }
   if(packageType)craftIcon(o,packageType,.13,.08,.08,.48,1)
   if(state[20])box(o,0,.015,0,.95,.035,.12,0xe1d5ab)
   if(station===28)for(let s=0;s<4;s++){
    const u=[0,.28,0,-.28][s],w=[-.28,0,.28,0][s]
    box(o,u,.04,w,.29,.07,.29,0x4d321d)
    if(state[8+s*2])craftIcon(o,state[8+s*2],u,.1,w,.24,state[9+s*2])
   }
   if(station===26){
    for(const [dx,dz,color,id] of [[0,-1,0x738998,charge],[1,0,0x84bf98,product],[0,1,0x9f6635,fire?2:0],[-1,0,lit?0xff7330:0x272326,0]]){
     box(o,dx*.41,-.09,dz*.41,.23,.23,.23,color)
     if(id)craftIcon(o,id,dx*.39,.03,dz*.39,.28,1)
    }
    if(progress)box(o,0,.07,0,.13,.05+progress*.002,.13,0xff9942)
   }
  }
 }

 const stacks=state.subarray(16,20).join(",");if(v.stacks!==stacks||(v.mask||0)!==mask||v.loose&&v.loose.position.y!==h){
  forget(v,'loose');v.mask=mask;v.stacks=stacks
  if(mask){
   v.loose=new T.Group();v.loose.userData.surface={};v.loose.userData.contactSurface=true;v.loose.position.set(c.x,h,c.z);scene.add(v.loose)
   for(let i=1;i<=13;i++)if(mask&(1<<i))craftIcon(v.loose,i,(i%3-1)*.26,0,(Math.floor(i/3)-1)*.22,.22,({1:state[17],2:state[16],12:state[18],13:state[19]})[i]||1)
  }
 }
 if(v.loose){
  const meta=v.loose.userData
  meta.portions=a[j+20];meta.meatCount=a[j+21]
  meta.surface=Object.assign({},a[j+20]?{sugar:1,aroma:.48}:{},a[j+21]?{protein:1}:{})
 }
 if(a[j+20])looseFruit.add(v);else looseFruit.delete(v)
 const surface=h-(slab?.5:node||station?1:0)
 c.height=h;c.wet=wet;c.soil=nat>.3;c.waterTerrain=nat
 if(!tree&&v.tree){trees.splice(trees.indexOf(v.tree),1);v.tree=null;v.treeRemoved=true}
 const shade=nat===0?0x40c8ce:wet?0x439568:nat<=.3?0xf6d58e:0x8ac953
 if((cleared||surface!==v.base||!tree&&v.treeRemoved||v.replacement||v.lastWet!==undefined&&v.lastWet!==wet||nat===0&&v.base!==0)&&(v.newHeight!==surface||shade!==v.shade)){
  v.shade=shade
  c.cleared=true;forget(v,'replacement')
  v.replacement=new T.Group();v.replacement.userData.surface={}
  v.replacement.position.set(c.x,surface,c.z);scene.add(v.replacement)
  box(v.replacement,0,-.12,0,1,.24,1,shade)
  if(surface>0)box(v.replacement,0,-(surface+2)/2,0,1,surface+2,1,0xad7249)
  v.newHeight=surface
 }
 v.lastWet=wet
 const kind=nodeNames[node]||toolNames[station]
 if(v.kind!==kind){
  forget(v,'object');v.kind=kind
  if(kind)v.object=model(kind,{x:c.x,z:c.z,height:h-1})
 }
 if(v.object){
  v.object.position.y=h-1
  if(station)updateModel({mesh:v.object,t:{kind,job:!!lit,product:!lit&&product,store:{water:storedWater}}})
 }
 if(fruitN){
  if(!v.fruit){fruit(c.x,c.z,false);v.fruit=fruits.at(-1)}
  v.fruit.position.y=h;v.fruit.userData.portions=fruitN;v.fruit.userData.farmed=!!farm
 }else if(v.fruit){fruits.splice(fruits.indexOf(v.fruit),1);forget(v,'fruit')}
 if(meat){
  if(!v.meat){depositMeat(c.x,c.z);v.meat=meatPiles.at(-1)}
  v.meat.userData.portions=meat;v.meat.position.y=h
 }else if(v.meat){meatPiles.splice(meatPiles.indexOf(v.meat),1);forget(v,'meat')}
 if(crop){
  if(!v.plant){
   const p=v.plant=new T.Group();p.userData.surface={bitter:.32,aroma:.014}
   p.position.set(c.x,h,c.z);scene.add(p)
   box(p,0,.022,0,.94,.045,.94,wet?0x513d34:0x9a673b)
   v.stem=new T.Group();p.add(v.stem)
   box(v.stem,0,.4,0,.11,.79,.11,0x4e9635)
   for(const sign of [-1,1])box(v.stem,sign*.19,.43,0,.41,.12,.25,0xa9e940).rotation.z=sign*.48
   v.bud=box(v.stem,0,.84,0,.38,.32,.38,0xffc347)
   growing.add(v)
  }
  v.due=crop;v.wet=irrigated||wet
 }else if(v.plant){forget(v,'plant');growing.delete(v)}
 if(fence&&!c.fence){
  c.fence=new T.Group();c.fence.userData.surface={};c.fence.position.set(c.x,h,c.z);scene.add(c.fence)
  box(c.fence,0,.54,0,.21,1.08,.21,0x88522a);changed.add(c)
 }
 if(!fence&&c.fence){
  // fitGate replaces c.fence with the frame. The leaf belongs to it.
  if(c.gate){gates.delete(c);c.gate=null}
  retire(c.fence);c.fence=null;changed.add(c)
 }
 if(gate&&!c.gate){
  const prior=pack;pack=emptyBag();pack.wood=1
  try{fitGate(c)}finally{pack=prior}
  changed.add(c)
 }
 if(c.fence)c.fence.userData.contactSurface=true;
 if(v.object&&station)v.object.userData.contactSurface=true;
 if(c.gate){c.gate.open=gate===2;c.gate.leaf.rotation.y=gate===2?-PI/2:0}
}
function encode(a){
 if(a[0]!==++frameTick)throw Error('Sensor frame out of order')
 age+=dt
 const nightNow=!!a[1],np=a[2]
 if(job.scene===7&&job.level>=2&&job.level<4)phaseOffset=60-age
 let p=3
 for(const actor of colony){
  const b=actor.body,mesh=actor.mesh
  if(b.generation!==a[p+16]){
   historyEpoch[actor.info.slot]++
   if(job.field){
    actor.info.sex=a[p+45]?'F':'M'
    actor.info.species=slots[a[p+46]].species
    setFlySex(mesh,actor.info.sex)
    b.signal={};b.lastSense=null
   }
   b.generation=a[p+16];b.receptorState={slow:[],previous:[]};b.prior=new Float64Array(288);b.retina=Array(864).fill(0)
  }
  Object.assign(b,{x:a[p],z:a[p+1],y:a[p+2],angle:a[p+3],velocity:a[p+4],vertical:a[p+5],energy:a[p+6],hp:a[p+7],hunger:a[p+8],gut:a[p+10],pain:a[p+11],previousHp:a[p+12]})
  b.court.secretion=a[p+13];b.court.gravid=!!a[p+14];b.court.eggSince=(a[p+14]+1-a[p+15])*dt
  b.pack.job=a[p+17];b.pack.handOccupied=!!a[p+18];b.action={yaw:a[p+19],lift:a[p+20]}
  const tones=mesh.userData.surface.tones=b.hp>0?acoustics.emit(band,a.subarray(p+22,p+32),a.subarray(p+32,p+42)):[]
  if(tones.length)voiced++
  if(tones.length>1)multiTone++
  for(const tone of tones)bandUses[band.centers.indexOf(tone.hz)]++
  mesh.scale.setScalar(.54+.46*min(1,max(0,a[p+21]*dt)/15))
  const held=a[p+42]
  if(b.hp>0){
   actor.signature=job.field?identityOdor(a[p+46],a[p+47],a[p+48],a[p+49]):identityOdor(actor.info.slot)
   actor.heldOdor=({2:'wood',3:'soil',4:'ore',6:'fruit',7:'meat',9:'seed',12:'board',13:'rod'})[held]
  }
  syncHeld(mesh,heldKinds[held]||(held?'crafted'+held:''),heldKinds[a[p+43]],a[p+44])
  if(held>=12&&held<=18){
   const o=mesh.children.find(n=>n.userData.held)
   if(o&&!o.userData.crafted){craftIcon(o,held,0,0,0,.88,1);o.userData.crafted=true}
  }
  let wingIndex=0
  for(const part of mesh.children)if(part.isGroup&&!part.userData.held)part.rotation.z=(wingIndex++?1:-1)*(.32+.51*min(1,b.velocity)*sin(age*28))
  mesh.userData.surface.vibration=b.hp>0&&!b.pack.job?.07*min(1,(abs(b.velocity)+abs(b.vertical))*.6+b.action.lift):0
  bodyShape(mesh,b.court,age);mesh.position.set(b.x,b.y,b.z);mesh.rotation.y=-b.angle
  p+=job.field?50:45
 }
 for(const m of animals){
  m.x=a[p];m.z=a[p+1];m.dir=a[p+3];m.health=a[p+5]
  m.body.position.set(m.x,a[p+2],m.z);m.body.rotation.y=-m.dir
  m.body.visible=m.health>0&&(!m.bat||nightNow)
  m.parts.forEach((part,i)=>part.rotation.z=(i?1:-1)*sin((age+a[p+4])*17)*.64)
  p+=6
 }
 eventsSeen+=np
 for(let j=0;j<np;j++,p+=6)impactWaves.push({u:a[p],v:a[p+1],power:a[p+2],h:a[p+3],t:a[p+4]*dt,solid:!!a[p+5]})
 if((a.length-p)%43)throw Error('Truncated sensory geometry')
 const changed=new Set()
 for(;p<a.length;p+=43){terrainChange(a,p,changed);if(job.cudaVision&&frameTick>1)refreshColumn(terrainView[a[p]].c)}
 for(const c of changed)rebuildFence(c)
 for(const v of growing){
  const done=sat(1-(v.due-frameTick)*(v.wet?3:1)/500)
  v.stem.scale.setScalar(.35+.65*done);v.bud.visible=done>=.66
 }
 for(const p of colony)p.mesh.visible=p.body.hp>0
 movingGeometry(scene.children.filter(o=>o.visible&&o.userData.surface))
 if(job.cudaVision)resetPackets()
 let first=true
 frameRates.fill(0)
 for(const actor of colony){
  if(actor.body.hp<=0)continue
  const i=actor.info.slot;useBody(i)
  for(const other of colony)other.mesh.visible=other!==actor&&other.body.hp>0
  const s=sense(first);first=false;const epoch=actor.body.generation;saveBody()
  if(job.keepHistory)actor.body.generation=epoch
  if(!job.cudaVision&&(s.condition.length!==4||s.spectrum.length!==32||(!job.cudaVision&&(!s.eye||s.eye.length!==864))||s.odor.length!==16||s.touch.length!==8||s.footWave.length!==6))throw Error('Incomplete sense packet')
  const r=frameRates.subarray(1440*i,1440*i+1440)
  if(!job.cudaVision)encodeRates(s,r);liveSamples++
  if(!job.cudaVision)for(let j=0;j<1440;j++)if(r[j])activePorts[j]=1
 }
 return job.cudaVision?visionPacket():frameRates
}
return {encode,get fixedTable(){return fixedTable},get tick(){return frameTick},summary:()=>({version:'V7-R12',frames:frameTick,voiced,multiTone,bandUses,liveSamples,eventsSeen,activePorts:Array.from(activePorts.keys()).filter(j=>activePorts[j])})}
function craftIcon(o,i,x,y,z,size,n){
 const color=[0,0x82878c,0x98552b,0x835735,0xab7456,0xd48a54,0xfcb043,0xa03529,0x4295ea,0xe8d694,0xbc7b38,0xb5542f,0xe0a456,0xae7628][i]||0x909ba6
 const part=(u,h,v,w,l,d,col)=>box(o,x+u*size,y+h*size,z+v*size,w*size,l*size,d*size,col)
 if(i>=14&&i<=18){
  if(i===14){part(0,.44,0,.25,.88,.25,0x767f90);part(0,.93,0,.4,.15,.3,0xc9d5da)}
  else {part(0,.46,0,.14,.92,.14,0x875434);const axe=i===15||i===17;part(axe?.2:0,.88,0,axe?.56:1,axe?.48:.21,.22,i>=17?0xeb874a:0x8f9fab)}
 }else if(i===26||i===27||i===28||i===11){
  part(0,.38,0,.9,.76,.9,i===26?0x505861:i===11?0xc6643c:0xbe8139)
  part(0,.78,0,.68,.05,.68,i===28?0xedc078:0x271814)
 }else{
  const stick=i===13||i===10,plank=i===12
  for(let j=0;j<Math.min(4,n);j++)part(0,(j+.5)*(plank?.19:stick?.21:.53),0,stick?.18:.94,plank?.16:stick?.18:.49,stick?1:plank?.63:.82,color)
 }
}
