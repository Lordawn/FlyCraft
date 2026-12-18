const T=THREE,$=id=>document.getElementById(id),scene=new T.Scene(),cam=new T.PerspectiveCamera(48,1,.07,180)
const headless=typeof FLYCRAFT_HEADLESS!=='undefined'
const renderer=headless?{domElement:{}}:new T.WebGLRenderer({antialias:true})
if(!headless)document.body.append(renderer.domElement)
onresize=()=>{renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
if(!headless)onresize()
scene.background=new T.Color(0x93d8f8);scene.fog=new T.FogExp2(0xbfe9fa,.034)
const skyLight=new T.HemisphereLight(0xfffafe,0xb9c4e7,1.85);scene.add(skyLight)
const sun=new T.DirectionalLight(0xfff1cd,2.08);sun.position.set(-6,10,4);scene.add(sun)
const {sin,cos,abs,max,min,hypot,floor,round,atan2,PI}=Math,clamp=(x,a,b)=>max(a,min(b,x))
let seed=2801
function r(){seed=seed*16807%2147483647;return seed/2147483647}
const cube=new T.BoxGeometry(),dummy=new T.Object3D(),color=new T.Color(),blocks=[]
function block(x,y,z,w,h,d,c){blocks.push([x,y,z,w,h,d,c])}
function batch(){
 const mesh=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),blocks.length)
 blocks.forEach(([x,y,z,w,h,d,c],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.set(c))})
 blocks.length=0;scene.add(mesh);return mesh
}
function box(parent,x,y,z,w,h,d,c,alpha=1){
 const obj=new T.Mesh(cube,new T.MeshLambertMaterial({color:c,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1}))
 obj.position.set(x,y,z);obj.scale.set(w,h,d);parent.add(obj);return obj
}
const trees=[],land=[],R=32
function river(x,z){return min(abs(x-6-4*sin(z*.23)),abs(z+13+4*sin(x*.19))+1.1)}
const columns=new Map(),key=(u,v)=>round(u)*100+round(v)
function ground(u,v){return columns.get(key(u,v))?.height??natural(u,v)}
function natural(x,z){
 x=round(x);z=round(z)
 const changed=columns.get(key(x,z))?.waterTerrain
 if(changed!==undefined)return changed
 const t=river(x,z)
 return t<2.3?0:t<3.4?.23:.52+.43*floor(max(0,(t-4)*.26+1.1*sin(.29*x)+cos(.33*z)))
}
for(let x=-R;x<=R;x++)for(let z=-R;z<=R;z++){
 const h=ground(x,z),a=r(),c=!h?(a<.5?0x36bfc6:0x40c8ce):h<.5?0xf6d58e:[0x8ac953,0x92ce56,0x9bd45d,0x84c451][floor(a*4)]
 columns.set(key(x,z),{x,z,height:h,start:blocks.length,stack:[]})
 land.push([x,z,c]);block(x,h-.12,z,1,.24,1,c)
 if(!h){if(r()<.22)block(x,.012,z,.15+r()*.7,.016,.055,0xacf6ef);continue}
 block(x,(h-2.24)/2,z,1,h+1.76,1,0xad7249)
 if(h<.5)continue
 if(r()<.026&&hypot(x,z)>6&&trees.every(t=>hypot(x-t.x,z-t.z)>4)){
  const size=2+r()*2
  trees.push({x,z,h:h+size+1.5})
  block(x,h+size/2,z,.62,size,.62,0x855031)
  const leaf=r()<.5?[0x248655,0x43a34d,0x70be42]:[0x217967,0x299864,0x53b766]
  for(let j=0;j<3;j++)block(x,h+size-.65+j*.85,z,3.4-j*.83,1.05,3.4-j*.83,leaf[j])
  for(let j=0;j<5;j++)block(x+sin(j*2)*1.5,h+size-.7+r(),z+cos(j*2)*1.5,.85,.8,.85,leaf[1])
  block(x+.4,h+.009,z-.3,2.2,.015,2.3,0x639941)
 }else if(r()<.28){
  for(let j=0;j<3;j++){let l=.12+r()*.32;block(x+j*.11,h+l/2,z+r()*.25,.08,l,.09,0x60a73c)}
  if(r()<.27)block(x+.1,h+.44,z+.1,.22,.21,.22,[0xfffaf0,0xff7462,0xffbe19,0xd69aff][floor(r()*4)])
 }
}
let end=blocks.length
for(const col of Array.from(columns.values()).reverse()){col.end=end;end=col.start}
for(let j=0;j<110;j++){
 let a=j*2.4,l=44+r()*18,h=4+r()*13
 block(sin(a)*l,h/2-2,cos(a)*l,8,h,9,0x559c88)
}
const terrain=batch()
for(let j=0;j<50;j++){
 const x=r()*120-60,z=r()*120-60,h=12+r()*8
 for(let i=0;i<3;i++)block(x+i*3,h+r(),z+r()*3,5,1+r()*2,3,0xffffff)
}
const clouds=batch()
const fly=new T.Group(),wings=[]
scene.add(fly)
const abdomenWidths=[.39,.51,.49,.43,.32,.2]
// Sex markings use shared immutable materials. Cloned meshes can change sex
// when a vacant population slot is reused, including the camera's proxy.
const flyMarks={
 M:[0x31232a,0x241d26,0x241d26,0x241d26],
 F:[0x593225,0xffb638,0x63351f,0xffc34a]
}
for(const colors of Object.values(flyMarks))for(let i=0;i<colors.length;i++)colors[i]=new T.MeshLambertMaterial({color:colors[i]})
function setFlySex(model,sex){
 if(!flyMarks[sex]||model.userData.markSex===sex)return
 model.userData.markSex=sex
 const marks=flyMarks[sex]
 for(let j=0;j<3;j++)model.children[j+3].material=marks[j]
 for(const part of model.children)if(part.userData.antennaTip)part.material=marks[3]
 delete model.userData.broodLoad
}
function bodyShape(model,state,now){
 const load=eggSense(state,now).abdominalLoad
 if(model.userData.broodLoad===load)return
 model.userData.broodLoad=load
 for(let j=0;j<6;j++){
  const seg=model.children[j],width=abdomenWidths[j],bump=[.22,.53,.75,.91,1,.65][j]*load
  seg.scale.set(width*(1+bump),width*.84*(1+bump*.88),.14+.034*load)
  seg.position.set(0,-.025*j-.10*load*j/5,.12+j*(.135+.031*load))
  if(j>=4&&model.userData.markSex){
   const male=model.userData.markSex==='M'
   const scale=male?(j===5?1.48:1.14):(j===5?.78:.98)
   seg.scale.x*=scale;seg.scale.y*=scale
   if(j===5){
    const extension=male?-.045:.055
    seg.position.z+=extension/2;seg.scale.z+=extension
   }
  }
 }
 for(const part of model.children){
  const leg=part.userData.leg
  if(leg){
   part.position.x=leg.x*(1+.22*load*leg.rear)*(leg.rear===0&&model.children.some(v=>v.userData.held)?.68:1)
   part.rotation.z=leg.z+Math.sign(leg.x)*.12*load*leg.rear
  }
 }
 model.rotation.order='YXZ'
 model.rotation.x=.065*load
}
for(let j=0;j<6;j++){
 const s=abdomenWidths[j]
 box(fly,0,-.025*j,.12+j*.135,s,s*.84,.14,j%2?0x542f24:0xf6a137)
}
box(fly,0,.02,-.14,.56,.5,.48,0x693c28)
box(fly,0,.065,-.49,.49,.45,.34,0xe09a50)
for(const k of [-1,1]){
 box(fly,k*.25,.1,-.53,.235,.39,.32,0xc61326)
 box(fly,k*.265,.3,-.55,.18,.04,.21,0xff5262)
 box(fly,k*.371,.18,-.59,.02,.095,.08,0xffdfbd)
 box(fly,k*.11,.31,-.68,.035,.18,.035,0x36212a).rotation.x=-.5
 box(fly,k*.11,.397,-.728,.069,.069,.069,0x36212a).userData.antennaTip=true
 for(let j=0;j<3;j++){
  const thigh=box(fly,k*.32,-.23,-.37+j*.305,.055,.35,.055,0x331e23);thigh.rotation.z=k*.82
  const shin=box(fly,k*.48,-.46,-.37+j*.305,.045,.28,.045,0x331e23);shin.rotation.z=k*.32
  for(const part of [thigh,shin])part.userData.leg={x:part.position.x,z:part.rotation.z,rear:j/2}
 }
 let w=new T.Group();fly.add(w);w.position.set(k*.18,.26,-.16);w.rotation.y=-k*.46
 for(let j=0;j<4;j++){
  const d=[.34,.53,.46,.24][j]
  box(w,k*(.16+j*.32),0,0,.32,.037,d,0xe4ffff,.78)
  box(w,k*(.16+j*.32),0,-d/2,.32,.045,.025,0xb3dce4)
 }
 wings.push(w)
}
const shadow=box(scene,0,0,0,.88,.012,.65,0x203420,.29)
const fruits=[]
let farmProduced=0
function cropYield(roll=Math.random()){return 3+floor(roll*3)}
function fruit(x,z,farmed=false){
 const f=new T.Group();f.userData.surface={sugar:1,moisture:.76,aroma:.48};scene.add(f);f.position.set(x,ground(x,z),z)
 box(f,0,.38,0,.8,.64,.8,0xff4926);box(f,0,.38,0,.65,.79,.66,0xff6821)
 box(f,0,.86,0,.09,.28,.09,0x65381d);box(f,.18,.92,0,.36,.1,.22,0x388634).rotation.z=.35
 box(f,.22,.56,.41,.15,.12,.02,0xffc574)
 f.userData.farmed=farmed;f.userData.portions=farmed?cropYield():1
 if(farmed)farmProduced+=f.userData.portions
 fruits.push(f)
}
function spawn(){
 for(let i=0;i<100;i++){
  const x=round(r()*56-28),z=round(r()*56-28)
  if(ground(x,z)>.3&&!columns.get(key(x,z)).fence&&!columns.get(key(x,z)).crop&&!columns.get(key(x,z)).station&&!columns.get(key(x,z)).node&&trees.every(t=>hypot(t.x-x,t.z-z)>2.6)&&fruits.every(t=>hypot(t.position.x-x,t.position.z-z)>4)){fruit(x,z);break}
 }
}
fruit(-4,-4);fruit(3,2);fruit(-6,5)
for(let j=0;j<25;j++)spawn()
let x=0,z=0,y=2.3,angle=-.8,energy=72,age=0,distance=0,meals=0,rest=0,trail=[],neural,signal={activity:0,motor:Array(8).fill(0)}
let paused=false,over=false,speed=1,az=1.89,tilt=.36,zoom=5.6,status='探索中',wander=0
const dt=.05
const map=$('map').getContext('2d'),base=document.createElement('canvas')
base.width=base.height=150
const ctx=base.getContext('2d'),px=v=>75+v*2.3
for(const [u,v,c] of land){ctx.fillStyle='#'+c.toString(16).padStart(6,'0');ctx.fillRect(px(u)-1.2,px(v)-1.2,2.6,2.6)}
ctx.fillStyle='#13594a99';for(const t of trees)ctx.fillRect(px(t.x)-3,px(t.z)-3,6,6)
ctx.fillStyle='#122e36aa';ctx.fillRect(0,0,150,150)
function hud(){
 map.drawImage(base,0,0);map.fillStyle='#ffad48'
 for(const f of fruits)map.fillRect(px(f.position.x)-1.5,px(f.position.z)-1.5,3,3)
 map.strokeStyle='white';map.beginPath();for(const p of trail)map.lineTo(px(p[0]),px(p[1]));map.stroke()
 map.save();map.translate(px(x),px(z));map.rotate(angle);map.fillStyle='#bffa7b';map.beginPath();map.moveTo(0,-7);map.lineTo(5,5);map.lineTo(-5,5);map.closePath();map.fill();map.stroke();map.restore()
 survivalHud();senseHud();workshopHud();if(colony)populationHud()
 $('state').textContent=paused&&hp>0?'已暂停':status
 $('time').textContent=[floor(age/60),floor(age%60)].map(a=>String(a).padStart(2,'0')).join(':')
 $('bar').value=energy;$('energy').textContent=Math.ceil(energy)+'%'
 $('dist').textContent=distance.toFixed(1)+' 格';$('count').textContent=meals
 $('spikes').textContent=signal.activity.toLocaleString()
}
const marker=new T.Mesh(new T.RingGeometry(1.17,1.55,36),new T.MeshBasicMaterial({color:0xff3658,depthTest:false}))
marker.rotation.x=-PI/2;marker.renderOrder=10
const path=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffffff,depthTest:false}))
path.renderOrder=9;scene.add(marker,path)
function view(mode){over=mode;clouds.visible=!mode;$('follow').classList.toggle('on',!over);$('topview').classList.toggle('on',over);scene.fog.density=over?.005:.034}
$('topview').onclick=()=>view(true);$('follow').onclick=()=>view(false)
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'▶　继续':'Ⅱ　暂停';hud()}
$('speed').onclick=()=>{speed=speed===4?1:speed*2;$('speed').textContent=speed+'×'}
$('reset').onclick=()=>location.reload()

let timer
function message(s){if(headless)return;if(colony&&activeSlot!==focusSlot)return;$('msg').hidden=false;$('msg').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('msg').hidden=true,3600)}
const canvas=renderer.domElement
canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
canvas.onpointermove=e=>{if(e.buttons===1&&canvas.hasPointerCapture(e.pointerId)&&!over){az-=e.movementX*.009;tilt=clamp(tilt+e.movementY*.008,.08,1.5)}}
canvas.onwheel=e=>zoom=clamp(zoom+e.deltaY*.006,3,16)
onkeydown=e=>{if(e.code==='Space'){e.preventDefault();if(!e.repeat)$('pause').click()}}
let last=0,acc=0,prev=-1
async function render(now){
 if(!paused&&(hp>0||eggList.length))acc+=min(.2,(now-last)/1000)*speed
 last=now
 try{
  let budget=colony?(speed>1?3:1):16
  while(acc>=dt&&!paused&&(hp>0||eggList.length)&&budget-->0){
   const task=colony?populationStep():step();acc-=dt
   if(task)await task
  }
  if(colony)acc=min(acc,.2)
 }catch(e){
  $('state').textContent='CUDA 已停止'
  $('msg').hidden=false;clearTimeout(timer)
  $('msg').textContent=e.message+' · 请重新启动 CUDA'
  return
 }
 if(colony){paintPopulation();fly.visible=shadow.visible=hp>0}else showHeld(fly,{pack,carried,seeds,hp})
 lighting()
 const bob=0
 const lunge=max(0,(strikeUntil-age)*1.4)
 fly.position.set(x+sin(angle)*lunge,y+bob,z-cos(angle)*lunge);fly.rotation.y=-angle
 wings.forEach((w,i)=>w.rotation.z=(i?1:-1)*(.32+(!hp?0:.51*min(1,velocity)*sin(age*28))))
 shadow.position.set(x,ground(x,z)+.024,z)
 clouds.position.x=sin(age*.015)*7
 marker.visible=path.visible=over
 if(over){
  marker.position.set(x,1,z)
  path.geometry.dispose()
  path.geometry=new T.BufferGeometry().setFromPoints(trail.map(([u,v])=>new T.Vector3(u,1,v)))
  cam.position.set(0,87/max(.36,min(1,cam.aspect)),.01);cam.far=300;cam.updateProjectionMatrix();cam.lookAt(0,0,0)
 }else{
  let rise=sin(tilt)*zoom
  const dx=cos(tilt)*zoom*sin(az),dz=cos(tilt)*zoom*cos(az)
  for(let k=.15;k<=1.01;k+=.1){
   const u=x+dx*k,v=z+dz*k
   rise=max(rise,(ground(u,v)+.35-y)/k)
   for(const t of trees)if(abs(u-t.x)<2&&abs(v-t.z)<2)rise=max(rise,(t.h+.35-y)/k)
  }
  cam.position.set(x+dx,y+rise,z+dz);cam.lookAt(x,y+.12,z)
 }
 if(now-prev>110){hud();prev=now}
 renderer.render(scene,cam);requestAnimationFrame(render)
}
addEventListener('load',()=>(typeof cudaBrain==='function'?cudaBrain():brain()).then(f=>{neural=f;message($('msg').textContent);requestAnimationFrame(render)}).catch(e=>{$('state').textContent='载入失败';$('msg').textContent=e.message;console.error(e)}))
