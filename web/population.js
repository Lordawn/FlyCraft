// Each individual owns its body, sense history and inventory. Restore the
// observed slot before yielding to the browser. No other fly shares its data.
let possiblePair=true,colony=null,activeSlot=0,focusSlot=0,followNext=null,founderState,frozenRun=false
let popLimit=24,eggList=[],pendingPairs=[],breeding=0,contactTicks=0,longestContact=0
const eggMeshes=new Map()
const family=new Map()
const bands=['#bdfa85','#7ce7ff','#ffc17d','#e0aaff']
function captureBody(){
 return {court,pack,x,z,y,angle,energy,distance,meals,rest,trail,signal,status,dug,planted,carried,
  seeds,drops,wetPlanted,hp,hunger,hurt,hits,foe,wins,retaliate,strikeUntil,lastDamage,impact,
  lifeTicks,gut,pain,previousHp,lastSense,receptorState,temperature,retina,prior,velocity,vertical,action}
}
function useBody(i){
 activeSlot=i
 ;({court,pack,x,z,y,angle,energy,distance,meals,rest,trail,signal,status,dug,planted,carried,
  seeds,drops,wetPlanted,hp,hunger,hurt,hits,foe,wins,retaliate,strikeUntil,lastDamage,impact,
  lifeTicks,gut,pain,previousHp,lastSense,receptorState,temperature,retina,prior,velocity,vertical,action}=colony[i].body)
}
function saveBody(){colony[activeSlot].body=captureBody()}
function makeIndividual(info,u,v,mesh){
 family.set(info.id,info)
 setFlySex(mesh,info.sex)
 const body=structuredClone(founderState)
 Object.assign(body,{x:u,z:v,y:ground(u,v)+1.65,angle:-.8+info.slot*1.56})
 bodyShape(mesh,body.court,age)
 return {info,body,mesh,rewires:0}
}
function createFly(info,u,v){
 // Do not clone a camera proxy's cargo into a newborn.
 const cargo=fly.children.find(p=>p.userData.held)
 if(cargo)fly.remove(cargo)
 const mesh=fly.clone(true)
 delete mesh.userData.heldKey
 if(cargo)fly.add(cargo)
 mesh.userData.surface={vibration:.07,frequency:28}
 mesh.children[0].material=mesh.children[0].material.clone()
 mesh.children[0].material.color.set(bands[info.species])
 scene.add(mesh)
 return makeIndividual(info,u,v,mesh)
}
function startPopulation(slots,frozen,capacity=24){
 popLimit=capacity
 founderState=captureBody();frozenRun=frozen
 const starts=[[0,0],[-3,2],[2,-3],[-3,-3],[6,4],[-6,-3],[3,6],[-5,5],[5,-5],[0,4]]
 colony=slots.map(info=>{
  const i=info.slot,theta=i*2.399963,rad=3.6*Math.sqrt(i+.5)
  const pos=slots.length>10?[sin(theta)*rad,cos(theta)*rad]:starts[i]
  return createFly(info,...pos)
 })
 if(headless){useBody(0);return}
 const card=document.createElement('div')
 card.id='population'
 card.innerHTML='<div class="row"><b id="lineage"></b><span id="living"></span><button id="pedigree">谱系 ▾</button></div><div id="members"></div><div id="stats"></div><div id="pairing"></div><div id="family" hidden></div>'
 document.body.append(card)
 $('pedigree').onclick=()=>{
  $('family').hidden=!$('family').hidden
  $('pedigree').textContent=$('family').hidden?'谱系 ▾':'收起 ▴'
  populationHud()
 }
 $('speed').title='目标倍率，实际速度受硬件负载影响'
 $('spikes').parentNode.firstChild.textContent='放电数 / 50 ms'
 $('cropCount').parentNode.firstChild.textContent='全图生长 / 成熟'
 document.querySelector('header small').textContent=frozen?'FlyMind · 固定对照':'FlyMind · 双亲演化'
 useBody(0);paintPopulation();populationHud()
}
function addMemberButton(p){
 const i=p.info.slot,b=document.createElement('button')
 b.style.setProperty('--band',bands[popLimit>24?p.info.species:i%4])
 b.onclick=()=>{if(colony[i].body.hp>0)followNext=i}
 $('members').append(b)
}
function paintPopulation(){
 fly.scale.setScalar(.54+.46*min(1,max(0,age-colony[focusSlot].info.born*dt)/15))
 if(followNext!==null){
  if(colony[followNext].body.hp>0)focusSlot=followNext
  followNext=null
  useBody(focusSlot)
 }
 const focused=colony[focusSlot]
 setFlySex(fly,focused.info.sex)
 fly.children[0].material=focused.mesh.children[0].material
 bodyShape(fly,focused.body.court,age);showHeld(fly,focused.body)
 for(const p of colony){
  const m=p.mesh,a=p.body
  bodyShape(m,a.court,age);showHeld(m,a)
  m.scale.setScalar(.54+.46*min(1,max(0,age-p.info.born*dt)/15))
  m.visible=p.info.slot!==focusSlot&&a.hp>0
  m.position.set(a.x,a.y,a.z);m.rotation.y=-a.angle
  let k=0
  for(const sub of m.children)if(sub.isGroup&&!sub.userData.held)sub.rotation.z=(k++?1:-1)*(.32+.51*min(1,a.velocity)*sin(age*28))
 }
}
async function populationStep(){
 age+=dt;grow()
 for(let i=0;i<colony.length;i++){
  useBody(i)
  if(hp>0)vitals()
  if(foe&&(!foe.health||foe.owner!==i))foe=null
  saveBody()
 }
 // Advance each shared creature once, relative to its nearest living fly.
 for(const c of animals){
  let who=-1,best=Infinity
  for(const {info,body} of colony){
   const d=(c.x-body.x)**2+(c.z-body.z)**2
   if(!c.bat&&c.angryUntil>age&&info.id===c.attacker&&body.hp>0){who=info.slot;break}
   if(body.hp>0&&d<best){best=d;who=info.slot}
  }
  if(who<0)break
  c.owner=who
  useBody(who);moveCreature(c);saveBody()
 }
 for(const p of colony)if(!p.body.hp&&p.info.ended===undefined)p.info.ended=age
 const living=colony.filter(p=>p.body.hp>0)
 if(!living.length&&!eggList.length){
  useBody(focusSlot);status='种群灭绝';message('种群已灭绝 · 点击重生开启新实验');return
 }
 if(living.length&&!colony[focusSlot].body.hp)focusSlot=living[0].info.slot
 for(const {mesh,body} of colony){
  mesh.userData.surface.voice=body.hp>0?(body.signal?.voice??0):0
  mesh.userData.surface.pitch=body.signal?.pitch??0
  mesh.userData.surface.vibration=body.hp>0&&!body.pack.job ? .07*min(1,(abs(body.velocity)+abs(body.vertical))*.6+(body.action?.lift||0)):0
  bodyShape(mesh,body.court,age);showHeld(mesh,body)
  mesh.position.set(body.x,body.y,body.z)
  mesh.rotation.y=-body.angle
 }
 let first=true
 const samples=colony.map(p=>{
  if(!p.body.hp)return null
  useBody(p.info.slot)
  // All four rendered bodies are physical stimuli except the observer itself.
  for(const q of colony)q.mesh.visible=q!==p&&q.body.hp>0
  const s=sense(first);s.life=lifeSignal(p);first=false;saveBody()
  return s
 })
 useBody(focusSlot)
 for(const p of colony)p.mesh.visible=p.info.slot!==focusSlot&&p.body.hp>0
 const previousPairs=pendingPairs
 const {brains,births,possible,eggs,carrying,costs,links}=await neural(samples)
 eggList=eggs;pendingPairs=links;breeding+=costs.length/2
 contactTicks+=links.length+costs.length/2
 longestContact=max(longestContact,...costs.map(i=>1+(previousPairs.find(l=>l.ms===i||l.fs===i)?.steps||0)),...links.map(l=>l.steps))
 for(const e of eggs)if(!eggMeshes.has(e.id)){
  const m=box(scene,e.x,ground(e.x,e.z)+.15,e.z,.28,.3,.23,0xffe7a2)
  m.userData.surface={};eggMeshes.set(e.id,m)
 }
 for(const [id,m] of eggMeshes)if(!eggs.some(e=>e.id===id)){retire(m);eggMeshes.delete(id)}
 possiblePair=possible
 for(const p of colony){
  const i=p.info.slot
  if(!p.body.hp)continue
  useBody(i)
  const nowCarrying=carrying.includes(i)
  if(nowCarrying&&!court.gravid)court.eggSince=age
  if(!nowCarrying)court.eggSince=null
  court.gravid=nowCarrying
  court.locked=links.some(l=>l.ms===i||l.fs===i)
  if(costs.includes(i)){court.openTicks=0;pay('reproduction',12);spendFuel(8)}
  applyNeural(brains[i]);saveBody()
  p.rewires+=brains[i].syn.rewired
 }
 for(const newborn of births){
  const old=colony[newborn.slot]
  const child=old?makeIndividual(newborn,newborn.x,newborn.z,old.mesh):createFly(newborn,newborn.x,newborn.z)
  child.mesh.children[0].material.color.set(bands[newborn.species])
  colony[newborn.slot]=child
 }
 if(!colony[focusSlot].body.hp){
  const other=colony.find(p=>p.body.hp>0)
  if(other)focusSlot=other.info.slot
 }
 useBody(focusSlot)
 if(births.length)message(births.map(b=>'♀'+b.mother+' × ♂'+b.father+' → #'+b.id+' · 第 '+b.gen+' 代').join('　'))
}
function populationHud(){
 while($('members').children.length<colony.length)addMemberButton(colony[$('members').children.length])
 const p=colony[focusSlot],syn=p.body.signal.syn
 $('lineage').textContent=(frozenRun?'固定对照':'STDP 演化')+' · #'+p.info.id+' / G'+p.info.gen
 $('living').textContent='存活 '+colony.filter(q=>q.body.hp>0).length+' / '+popLimit
 for(const q of colony){
  const i=q.info.slot,b=$('members').children[i]
  b.style.setProperty('--band',bands[popLimit>24?q.info.species:i%4])
  b.disabled=!q.body.hp;b.classList.toggle('tracked',i===focusSlot)
  b.textContent=(popLimit>24?'ABCD'[q.info.species]:'#')+q.info.id+sexMark(q.info)+'　'+(q.body.hp?Math.ceil(q.body.hp):'†')
  b.title='跟随 #'+q.info.id+' · 第 '+q.info.gen+' 代 · '+ancestry(q.info)+' · 年龄 '+lifeTime(q.body.lifeTicks)+' / '+lifeTime(q.info.lifespanTicks??18000)
  if(q.body.hp&&i!==focusSlot){
   map.fillStyle=bands[popLimit>24?q.info.species:i%4];map.fillRect(px(q.body.x)-2,px(q.body.z)-2,5,5)
  }
 }
 $('stats').textContent='权重变化 '+(syn?.changed??0).toLocaleString()+'　巩固痕迹 '+(syn?.stable??0).toLocaleString()+'　重连 '+p.rewires
 const living=colony.filter(q=>q.body.hp>0)
 const female=living.filter(q=>q.info.sex==='F').length
 const male=living.length-female
 const stage=court.gravid?'携卵':age-p.info.born*dt<15?'幼体':court.locked?'接触 '+(pendingPairs.find(l=>l.ms===focusSlot||l.fs===focusSlot)?.steps||0)+' 步':(court.openTicks?'交配开放':'成年')+(court.secretion?' · 分泌信息素':'')
 const counts=bands.map((_,k)=>'ABCD'[k]+living.filter(l=>l.info.species===k).length).join(' ')
 $('pairing').textContent=(popLimit>24?counts:'♀ '+female+' ♂ '+male)+' · '+stage+' · 卵 '+eggList.length+' · 受精 '+breeding
 $('pairing').title='野果产出 '+foodLedger.wild+' · 农田产出 '+farmProduced+' · 围栏 '+fences.size
 if(!$('family').hidden)showFamily(p)
 $('stats').title='每秒审计 · 最近 50 ms 增强 '+(syn?.plus??0)+' 次，减弱 '+(syn?.minus??0)+' 次，抑制更新 '+(syn?.inhibitory??0)+' 次'
}

function sexMark(g){return g.sex==='F'?'♀':'♂'}
function ancestry(g){return g.mother===null?'初代':'♀ #'+g.mother+' × ♂ #'+g.father}
function showFamily(p){
 const g=p.info
 if($('family').dataset.key===g.id+'/'+family.size+'/'+colony.map(q=>+!!q.body.hp).join(''))return
 $('family').dataset.key=g.id+'/'+family.size+'/'+colony.map(q=>+!!q.body.hp).join('')
 const mother=family.get(g.mother),father=family.get(g.father)
 const labels=['学习率','膜电位保留','耗竭强度','遗忘率','重连概率']
 const rows=labels.map((label,k)=>'<tr><td>'+label+'</td>'+[g,mother,father].map(a=>'<td>'+(a?a.phenotype[k].toFixed(6):'—')+'</td>').join('')+'</tr>')
 rows.push('<tr><td>自然寿命</td>'+[g,mother,father].map(a=>'<td>'+(a?lifeTime(a.lifespanTicks??18000):'—')+'</td>').join('')+'</tr>')
 const history=Array.from(family.values()).slice(-6).reverse().map(a=>'<tr><td>#'+a.id+sexMark(a)+' · G'+a.gen+'</td><td>'+ancestry(a)+'</td><td>'+(a.ended===undefined?'存活':'死亡')+'</td></tr>')
 const mosaic=g.genome.map((pair,i)=>'<div class="pair">'+pair.map((strand,h)=>{
  const origin=g.inheritance?.[h?'sperm':'egg'][i]
  return '<div>'+strand.map((v,j)=>{
   const changed=origin?.mutations.some(m=>m.i===j)
   const homologue=origin?origin.start^Number(origin.cut!==null&&j>=origin.cut):h
   const title=(mother?(h?'父':'母'):'初代')+' · 副本 '+(homologue+1)+' · '+(i+1)+' / '+(j+1)+' · '+v.toFixed(4)+(changed?' · 突变':'')
   return '<span title="'+title+'" style="background:'+(homologue?'#83cafe':'#eaa5d4')+';opacity:'+(.53+.47*Math.abs(v))+';'+(changed?'outline:1px solid gold;':'')+'"></span>'
  }).join('')+'</div>'
 }).join('')+'</div>').join('')
 $('family').innerHTML='<p>'+ancestry(g)+' → #'+g.id+sexMark(g)+'</p><div class="chromosomes">'+mosaic+'</div><small>4 对 × 2 × 32 · 共 256 个值，金框为突变</small><table><tr><th>表达参数</th><th>个体</th><th>母本</th><th>父本</th></tr>'+rows.join('')+'</table><table><tr><th>最近出生</th><th>双亲</th><th>状态</th></tr>'+history.join('')+'</table>'
}
