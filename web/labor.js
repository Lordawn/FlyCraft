// Values are simulated seconds and stamina units, not measured insect physiology.
const laborRules={
 version:'labor-1',
 costs:{
  dig:[.75,3],stone:[1.6,7],ore:[2.2,10],wood:[1.3,6],chop:[2.4,11],
  carry:[.45,1.5],harvest:[.35,1],irrigate:[.55,1.5],collect:[.35,1],store:[.35,1],water:[.55,1.5],
  kiln:[3,12],chest:[1.8,7],bucket:[1.2,5],fence:[1,4],
  ignite:[1.5,6],unload:[.5,2],install:[1,4],gate:[1.2,5],hinge:[.2,.5],
  dismantle:[.6,2],buildFence:[.65,2.5],place:[.6,2],sow:[.65,2]
 },
 recovery:1.6,flightPerCell:.24,loadFactor:1.35,swing:4,workScale:1,
 refractory:.25,mealRecovery:9
}
const workNames={dig:'挖土',stone:'采石',ore:'采铜矿',wood:'收木',chop:'伐木',carry:'搬运',harvest:'收获',irrigate:'浇水',collect:'收集',store:'存取',water:'取水',kiln:'制炉',chest:'制箱',bucket:'制桶',fence:'制栅栏',ignite:'点火',unload:'出炉',install:'安装',gate:'改装门',hinge:'开关门',dismantle:'拆除',buildFence:'架栅栏',place:'放置',sow:'播种'}
const economy={rationFuel:0,healedHP:0,healingFuel:0,
 started:0,finished:0,interrupted:0,invalid:0,denied:0,personTicks:0,workingTicks:0,lowTicks:0,
 totalEnergy:0,spent:{work:0,flight:0,combat:0,reproduction:0},recovered:0,
 deaths:{oldAge:0,starvation:0,bat:0,rabbit:0,fly:0},tasks:{},adultTicks:0,readyTicks:0
}
const laborEvents=[]
function laborLog(kind,job){
 if(!headless)return
 laborEvents.push({event:'work',tick:round(age/dt),id:identity(),kind,task:job.type,source:job.source,intent:job.cmd?.intent,
  start:job.start,steps:job.steps,done:job.done,cost:job.cost,paid:job.paid,
  cell:job.c?[job.c.x,job.c.z]:null,energy})
 if(laborEvents.length>1024)laborEvents.shift()
}
function pay(k,amount){
 const used=Math.min(energy,amount)
 energy-=used;economy.spent[k]+=used
 return used
}
function restore(amount){
 const diff=Math.min(100-energy,amount)
 economy.recovered+=diff;energy+=diff
}
function sampleVitals(){
 economy.personTicks++
 economy.totalEnergy+=energy
 if(energy<10)economy.lowTicks++
 if(colony&&age-colony[activeSlot].info.born*dt>=15){
  economy.adultTicks++
  if(energy>=12)economy.readyTicks++
 }
}
function finishTask(result,bag=pack){
 const j=bag.job
 if(!j)return
 economy[result]++;economy.tasks[j.type][result]++
 if(result==='finished'&&j.type==='collect'){
   const log=economy.gathered??={};log[j.source]=(log[j.source]||0)+1
 }
 if(result==='finished'&&j.c&&['dig','stone','ore','wood','chop','place','buildFence','dismantle','install','gate','hinge'].includes(j.source))
  groundPulse(j.c.x,j.c.z,.65)
 if(bag===pack)laborLog(result,j)
 else if(headless)laborEvents.push({event:'work',tick:round(age/dt),id:j.id,kind:result,task:j.type,paid:j.paid,done:j.done,steps:j.steps})
 bag.job=null;bag.cool=age+laborRules.refractory
}
function killed(source,bag=pack){
 if(bag.dead)return
 bag.dead=source;economy.deaths[source]++
 finishTask('interrupted',bag)
}
function startTask(type,c,commit,source=type){
 if(['stone','wood','dig','ore','chop','unload','collect','harvest','dismantle','carry'].includes(type)&&hasLoad())return false
 const [seconds,raw]=laborRules.costs[source]
 const cost=raw*laborRules.workScale
 if(pack.job||!hp||hurt>0||age<pack.cool||impact!==Infinity||court.locked)return false
 if(energy+1e-8<cost){economy.denied++;pack.cool=age+.4;return false}
 const j={id:identity(),type,source,c,commit,start:round(age/dt),steps:round(seconds/dt),done:0,cost,paid:0,cmd:{...action},motor:signal.motor.slice()}
 j.maintained=['collect','kiln','chest','bucket','fence','buildFence','gate','install','dismantle','ignite'].includes(type)
 j.command=type;j.until=j.start+4
 pack.job=j
 economy.started++
 const row=economy.tasks[type]??={started:0,finished:0,interrupted:0,invalid:0,spent:0}
 row.started++
 laborLog('started',j)
 return true
}
function workTick(a={}){
 const j=pack.job
 if(!j)return false
 if(!hp||hurt>0||energy+1e-8<j.cost-j.paid){
  finishTask('interrupted');return false
 }
 const now=round(age/dt)
 if(j.maintained&&now>j.start){
  const drive=a.direct?.[j.command]??(a.direct?0:
   j.type==='collect'?a.collect:j.type==='ignite'?a.use:j.type==='gate'?a.fitGate:
   ['buildFence','install'].includes(j.type)?a.drop:j.type==='dismantle'?a.grip:
   a.build&&['kiln','bucket','chest','fence'][a.variant%4]===j.type)
  const reach=j.type!=='collect'?2.05:j.source==='chop'?1.46:['collect','harvest'].includes(j.source)?1.2:1.5
  const away=j.c&&(hypot(x-j.c.x,z-j.c.z)>reach||abs(y-j.c.height)>=2.5)
  const eating=a.bite&&!rest&&(pack.food||pack.meat||fruits.some(f=>hypot(x-f.position.x,z-f.position.z)<1.2&&abs(y-f.position.y-.65)<1.65))
  if(drive)j.until=now+4
  if(away||a.strike||eating||now>=j.until){
   finishTask('interrupted');pack.cool=age;return false
  }
  if(a.direct){
   const site=localCell(c=>c.station,1.95)?.station
   for(const k of Object.keys(a.direct).sort((l,r)=>a.direct[r]-a.direct[l])){
    if(k===j.command||a.direct[k]<=drive)continue
    pack.job=null
    if(directTask(k,a,site)){
     const next=pack.job;pack.job=j;finishTask('interrupted')
     pack.job=next;next.command=k;pack.cool=age;return true
    }
    pack.job=j
   }
  }
 }
 if(round(age/dt)>j.start+j.done){
  const paid=pay('work',j.cost*(j.done+1)/j.steps-j.paid)
  economy.workingTicks++;economy.tasks[j.type].spent+=paid
  j.paid+=paid;j.done++
 }
 status=workNames[j.type]+' '+Math.floor(100*j.done/j.steps)+'%'
 velocity=0;vertical=0;court.secretion=court.openTicks=0
 if(j.done===j.steps){
  const valid=!j.c||(hypot(x-j.c.x,z-j.c.z)<2.05&&abs(y-j.c.height)<2.5)
  const success=valid&&j.commit()
  finishTask(success?'finished':'invalid')
 }
 return true
}
function planGate(a){
 if(!a.fitGate&&!a.hinge)return false
 const c=gateInReach()
 if(!c)return false
 const gate=c.gate,post=c.fence
 if(!gate&&a.fitGate&&pack.wood>0)return startTask('gate',c,()=>c.fence===post&&fitGate(c))
 if(gate&&a.hinge&&gate.open!==(a.hinge>0)&&age>=gate.next)
  return startTask('hinge',c,()=>c.gate===gate&&gateInReach()===c&&operateGate(a))
 return false
}
function planStore(t,store,choice,f=null,intent=null){
 if(!t||!capacity[t.kind]||(!store&&hasLoad()))return false
 if(!f&&(t!==pack.tool||t.kind!=='pot'||intent!=='water'))return false
 const valid=()=>f?f.c.station===f:pack.tool===t
 if((!intent||intent==='water')&&store&&fits(t,'water')&&localCell(c=>natural(c.x,c.z)===0,1.65)){
  return startTask('water',f?.c,()=>{
   if(!valid()||!drawWater(t))return false
   if(f)updateModel(f)
   return true
  })
 }
 if(intent==='water')return false
 const options=goods(t)
 for(let j=0;j<options.length;j++){
  const k=options[(choice+j)%options.length]
  if(store?(!fits(t,k)||!(k==='seed'?seeds:pack[k])):!t.store[k])continue
  return startTask('store',f?.c,()=>{
   if(!valid()||!moveItem(t,k,store))return false
   if(f)updateModel(f)
   return true
  })
 }
 return false
}
function planCollection(){
 if(hasLoad())return false
 let target=null,best=1.5
 function consider(c,kind,ref,d,limit){
  if(!c||d>=best||d>=limit||abs(y-c.height)>=2.5)return
  target={c,kind,ref};best=d
 }
 for(const f of [...fruits,...meatPiles]){
  const p=f.position,meat=!!f.userData.surface.protein
  if(abs(y-p.y-.65)>=1.65)continue
  consider(columns.get(key(p.x,p.z)),meat?'meat':f.userData.farmed?'harvest':'food',f,hypot(x-p.x,z-p.z),meat?1.2:1.15)
 }
 const block=localCell(c=>c.node&&!c.crop)
 if(block)consider(block,block.node.kind,block.node,hypot(x-block.x,z-block.z),1.5)
 const tree=localCell(c=>!c.cleared&&trees.some(t=>t.x===c.x&&t.z===c.z),1.46)
 if(tree)consider(tree,'chop',null,hypot(x-tree.x,z-tree.z),1.46)
 if(!target){
  const c=localCell(c=>clearSite(c)&&(!c.cleared||c.stack.length)&&![...groundGoods].some(g=>g.c===c),.87)
  if(!c)return false
  target={c,kind:'dig',ref:c.height}
 }
 const {c,kind,ref}=target
 const source=kind==='food'||kind==='meat'?'collect':kind==='dirt'?'dig':kind
 return startTask('collect',c,()=>{
  if(hasLoad())return false
  if(kind==='food'||kind==='meat'||kind==='harvest'){
   const meat=kind==='meat'
   if(!(meat?meatPiles:fruits).includes(ref))return false
   const n=ref.userData.portions
   for(let i=0;i<n;i++)if(!(meat?takeMeat(ref):eatFruit(ref)))return false
   return leaveGoods(meat?'meat':'food',n,c)
  }
  if(kind==='chop'){
   if(c.cleared||!trees.some(t=>t.x===c.x&&t.z===c.z))return false
   editCell(c,true);editCell(c,false);dug++;ecologyLog.mined++
   return leaveGoods('wood',3,c)
  }
  if(kind!=='dig')return c.node===ref&&lift(c)
  if(c.height!==ref||!clearSite(c)||(c.cleared&&!c.stack.length))return false
  editCell(c,false);dug++;ecologyLog.mined++
  return leaveGoods('dirt',1,c)
 },source)
}
function planGrip(a,site){
 if(hasLoad())return false
 if(pickupGround())return true
 if(!a.hinge&&!a.fitGate&&a.variant%3===1){
  const c=localCell(c=>c.fence)
  if(c){const ref=c.fence;return startTask('dismantle',c,()=>c.fence===ref&&removeFence(c))}
 }
 return !!site&&portableTool(site.t)&&startTask('carry',site.c,()=>site.c.station===site&&collectStation(site.c))
}
function work(a){
 if(age<pack.cool||!hp||hurt>0||court.locked||impact!==Infinity||pack.job)return false
 if(a.direct)return directWork(a)
 if(planGate(a))return true
 const site=localCell(c=>c.station,1.95)?.station
 if(pack.tool?.kind==='bucket'){
  if(a.drop&&pack.tool.whole&&!a.build)return bucketTransfer(true)
  if(a.use&&a.store&&bucketTransfer(false))return true
  if(a.use&&!a.store&&planIrrigation())return true
 }
 if(a.use&&pack.tool?.kind==='pot'){
  if(a.store&&planStore(pack.tool,true,0,null,'water'))return true
  if(!a.store&&planIrrigation())return true
 }
 if(site&&a.use){
  if(site.t.kind==='kiln'){
   const m=a.variant%2?'ore':'dirt'
   if(site.t.product&&!(site.t.product==='pot'&&pack.tool)){
    const product=site.t.product
    return startTask('unload',site.c,()=>site.c.station===site&&site.t.product===product&&unload(site))
   }
   if(!site.t.product&&!site.t.job&&ingredients('wood',1)&&ingredients(m,1))return startTask('ignite',site.c,()=>site.c.station===site&&fireKiln(site,m))
  }else if(planStore(site.t,a.store,a.variant,site))return true
 }
 if(a.build){
  const kind=['kiln','bucket','chest','fence'][a.variant%4]
  if(kind==='fence'&&pack.wood)return startTask('fence',null,makeFence)
  if(kind!=='fence'&&canMake(kind))return startTask(kind,null,()=>craft(kind))
 }
 if(a.plant&&(seeds||carried)){
  const c=columns.get(key(x,z))
  if(available(c)&&y-c.height<2.2&&(!carried||hypot(c.x-carried.x,c.z-carried.z)>=2.5)){
   if(carried&&!c.cleared)return startTask('place',c,()=>{
    if(!available(c)||c.cleared)return false
    editCell(c,true);carried=null;return true
   })
   if(seeds)return startTask('sow',c,()=>sow(c))
  }
 }
 if(a.grip&&planGrip(a,site))return true
 if(a.collect&&planCollection())return true
 if(a.drop){
  if(!pack.tool&&(!pack.fence||a.variant%2)&&(!solids.includes(heldKind())||a.variant%3))return dropHand()
  const c=localCell(solids.includes(heldKind())?blockSite:clearSite,1.12)
  if(c){
   if(pack.fence&&a.variant%2===0)return startTask('buildFence',c,()=>placeFence(c))
   if(pack.tool)return startTask('install',c,()=>install(c))
   if(a.variant%3===0){
    const options=solids.filter(k=>pack[k]>0)
    if(options.length){
     const kind=options[Math.floor(a.variant/3)%options.length]
     return startTask('place',c,()=>place(c,kind))
    }
   }
  }
 }
 return false
}

// Training v3 only. Try active commands in order of signal strength.
// Each branch can start only its own task. Preserve the selected intent until commit.
function directWork(a){
 const site=localCell(c=>c.station,1.95)?.station
 const signals=a.direct
 for(const k of Object.keys(signals).sort((l,r)=>signals[r]-signals[l])){
  a.intent=k
  if(directTask(k,a,site)){pack.job.command=k;return true}
  if(age<pack.cool)return false
 }
 return false
}
function planIrrigation(){
 const pot=['pot','bucket'].includes(pack.tool?.kind)?pack.tool:null
 const hasWater=()=>pot?pack.tool===pot&&pot.store.water>0:pack.water>0
 if(!hasWater())return false
 const p=sprouts.find(p=>!p.c.wet&&!p.watered&&hypot(p.c.x-x,p.c.z-z)<1.5&&abs(y-p.c.height)<2.2)
 return !!p&&startTask('irrigate',p.c,()=>{
  if(!hasWater()||!sprouts.includes(p)||p.c.wet||p.watered)return false
  if(pot){pot.store.water--;pot.whole=false}else pack.water--
  p.watered=true;return true
 })
}
function directTask(k,a,site){
 switch(k){
 case 'open': case 'close': case 'gate':
  return planGate({fitGate:k==='gate',hinge:k==='gate'?0:k==='open'?1:-1})
 case 'store': case 'withdraw': case 'water': {
  if(k==='water'&&pack.tool?.kind==='bucket')return bucketTransfer(false)
  if(k==='water'&&pack.tool?.kind==='pot')return planStore(pack.tool,true,0,null,k)
  const f=site&&site.t.kind!=='kiln'?site:null,t=f?f.t:pack.tool
  return !!t&&planStore(t,k!=='withdraw',0,f,k)
 }
 case 'smelt': case 'pottery': case 'unload': {
  if(site?.t.kind!=='kiln')return false
  const t=site.t,product=t.product,m=k==='smelt'?'ore':'dirt'
  if(k==='unload')return product&&!(product==='pot'&&pack.tool)&&startTask('unload',site.c,()=>site.c.station===site&&t.product===product&&unload(site))
  return !product&&!t.job&&ingredients('wood',1)&&ingredients(m,1)&&startTask('ignite',site.c,()=>site.c.station===site&&fireKiln(site,m))
 }
 case 'kiln': case 'chest': case 'bucket':
  return canMake(k)&&startTask(k,null,()=>craft(k))
 case 'fence':return pack.wood&&startTask(k,null,makeFence)
 case 'sow': {
  const c=columns.get(key(x,z))
  return seeds&&available(c)&&y-c.height<2.2&&startTask(k,c,()=>sow(c))
 }
 case 'irrigate':return planIrrigation()
 case 'dismantle': {
  const c=localCell(c=>c.fence),ref=c?.fence
  return c&&startTask(k,c,()=>c.fence===ref&&removeFence(c))
 }
 case 'carry':return pickupGround()||site&&!hasLoad()&&portableTool(site.t)&&startTask(k,site.c,()=>site.c.station===site&&collectStation(site.c))
 case 'collect':return planCollection()
 case 'harvest':case 'stone':case 'ore':case 'wood':case 'dig':case 'chop':return false
 case 'install':case 'buildFence':case 'place':{
  if(k==='place'&&pack.tool?.whole)return bucketTransfer(true)
  if(k==='place'&&!pack.tool)return dropHand()
  const c=localCell(solids.includes(heldKind())?blockSite:clearSite,1.12)
  if(!c)return false
  if(k!=='buildFence'&&pack.tool)return startTask('install',c,()=>install(c))
  if(k==='buildFence')return pack.fence&&startTask(k,c,()=>placeFence(c))
  const kind=solids.find(v=>pack[v]>0)
  return kind&&startTask(k,c,()=>place(c,kind))
 }
 }
 return false
}
