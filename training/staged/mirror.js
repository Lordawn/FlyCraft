// Loaded in the scope of the canonical world scripts. Physics is authoritative
// on CUDA. This scene has no policy, no independent physics and no renderer.
for(const name of ['fruit','leaves','volatile','bat','rabbit','meat',...new Set(slots.flatMap(p=>['M','F'].map(sex=>pheromoneKey(p.species,sex))))]){
 const v=odorProfile(name)
 if(v.length!==8||!v.every(x=>Number.isFinite(x)&&x>0)||Math.abs(v.reduce((a,b)=>a+b)-1)>1e-12)throw Error('Invalid distributed odor profile '+name)
}
startPopulation(slots,false,slots.length)
const slotsN=slots.length

const frameRates=new Float64Array(1312*slotsN)
const activePorts=new Uint8Array(1312)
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

 if((v.mask||0)!==mask||v.loose&&v.loose.position.y!==h){
  forget(v,'loose');v.mask=mask
  if(mask){
   v.loose=new T.Group();v.loose.userData.surface={};v.loose.position.set(c.x,h,c.z);scene.add(v.loose)
   const colors=[0,0x82878c,0x98552b,0x835735,0xab7456,0xd48a54,0xfcb043,0xa03529,0x4295ea,0xe8d694,0xbc7b38]
   for(let i=1;i<=10;i++)if(mask&(1<<i))box(v.loose,(i%3-1)*.26,.12,(Math.floor(i/3)-1)*.22,.21,.22,.2,colors[i])
  }
 }
 if(v.loose){
  const meta=v.loose.userData
  meta.portions=a[j+20]
  meta.surface=Object.assign({},a[j+20]?{sugar:1,aroma:.48}:{},a[j+21]?{protein:1}:{})
 }
 if(a[j+20])looseFruit.add(v);else looseFruit.delete(v)
 const surface=h-(node||station?1:0)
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
  Object.assign(b,{x:a[p],z:a[p+1],y:a[p+2],angle:a[p+3],velocity:a[p+4],vertical:a[p+5],energy:a[p+6],hp:a[p+7],hunger:a[p+8],hydration:a[p+9],gut:a[p+10],pain:a[p+11],previousHp:a[p+12]})
  b.court.secretion=a[p+13];b.court.gravid=!!a[p+14];b.court.eggSince=(a[p+14]+1-a[p+15])*dt
  b.pack.job=a[p+17];b.pack.handOccupied=!!a[p+18];b.action={yaw:a[p+19],lift:a[p+20]}
  const tones=mesh.userData.surface.tones=b.hp>0?acoustics.emit(band,a.subarray(p+22,p+32),a.subarray(p+32,p+42)):[]
  if(tones.length)voiced++
  if(tones.length>1)multiTone++
  for(const tone of tones)bandUses[band.centers.indexOf(tone.hz)]++
  mesh.scale.setScalar(.54+.46*min(1,max(0,a[p+21]*dt)/15))
  syncHeld(mesh,heldKinds[a[p+42]],heldKinds[a[p+43]],a[p+44])
  let wingIndex=0
  for(const part of mesh.children)if(part.isGroup&&!part.userData.held)part.rotation.z=(wingIndex++?1:-1)*(.32+.51*min(1,b.velocity)*sin(age*28))
  mesh.userData.surface.vibration=b.hp>0&&!b.pack.job?.07*min(1,(abs(b.velocity)+abs(b.vertical))*.6+b.action.lift):0
  bodyShape(mesh,b.court,age);mesh.position.set(b.x,b.y,b.z);mesh.rotation.y=-b.angle
  p+=job.field?47:45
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
 if((a.length-p)%22)throw Error('Truncated sensory geometry')
 const changed=new Set()
 for(;p<a.length;p+=22){terrainChange(a,p,changed);if(job.cudaVision&&frameTick>1)refreshColumn(terrainView[a[p]].c)}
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
  const r=frameRates.subarray(1312*i,1312*i+1312)
  if(!job.cudaVision)encodeRates(s,r);liveSamples++
  if(!job.cudaVision)for(let j=0;j<1312;j++)if(r[j])activePorts[j]=1
 }
 return job.cudaVision?visionPacket():frameRates
}
return {encode,get fixedTable(){return fixedTable},get tick(){return frameTick},summary:()=>({version:'senses-1',frames:frameTick,voiced,multiTone,bandUses,liveSamples,eventsSeen,activePorts:Array.from(activePorts.keys()).filter(j=>activePorts[j])})}
