// Sensory world, sampled at simulation time. Never read a target ID or class.
// Ray intersections use the same blocks as the rendered world; moving parts
// use their transformed axis-aligned bounds. Bins keep the search local.
const sat=v=>clamp(v,0,1)
const staticBins=new Map(),mobileBins=new Map(),surfaceColor=new T.Color()
function indexBlock(b,bins){
 for(let i=round(b.x0);i<=round(b.x1);i++)for(let j=round(b.z0);j<=round(b.z1);j++){
  const k=key(i,j)
  if(!bins.has(k))bins.set(k,[])
  bins.get(k).push(b)
 }
}
function bounds(m,rgb,owner=null){
 const e=m.elements
 const w=.5*(abs(e[0])+abs(e[4])+abs(e[8])),h=.5*(abs(e[1])+abs(e[5])+abs(e[9])),d=.5*(abs(e[2])+abs(e[6])+abs(e[10]))
 return {x0:e[12]-w,x1:e[12]+w,y0:e[13]-h,y1:e[13]+h,z0:e[14]-d,z1:e[14]+d,rgb,owner}
}
const matrix=new T.Matrix4()
for(const c of columns.values()){
 for(let i=c.start;i<c.end;i++){
  terrain.getMatrixAt(i,matrix);terrain.getColorAt(i,surfaceColor)
  indexBlock(bounds(matrix,surfaceColor.getHex(),c),staticBins)
 }
}
// Reuse only color conversion, never world matrices or bounds.
const materialRGB=new WeakMap()
function currentRGB(c){
 let v=materialRGB.get(c)
 if(!v||v.r!==c.r||v.g!==c.g||v.b!==c.b){
  v={r:c.r,g:c.g,b:c.b,value:c.getHex()}
  materialRGB.set(c,v)
 }
 return v.value
}
let frameObjects=[]
function movingGeometry(objects){
 frameObjects=objects
 mobileBins.clear()
 touchBoxes.clear()
 for(const obj of objects){
  let mask=0,owner=0
  for(const actor of colony){
   const b=actor.body
   if(b.hp<=0)continue
   if(obj===actor.mesh){owner=1<<actor.info.slot;continue}
   const u=obj.position.x-b.x,v=obj.position.z-b.z,d2=u*u+v*v
   if(d2<255.99999999||(d2<=256.00000001&&hypot(u,v)<=16))mask|=1<<actor.info.slot
  }
  if(!(mask|owner))continue
  obj.updateMatrixWorld(true)
  obj.traverseVisible(m=>{
   if(!m.isMesh)return
   let viewers=mask
   if(owner)for(let n=m;n&&n!==obj;n=n.parent)if(n.userData.held){viewers|=owner;break}
   if(!viewers)return
   const b=bounds(m.matrixWorld,currentRGB(m.material.color))
   b.mask=viewers;indexBlock(b,mobileBins)
   if(!owner&&obj.userData.contactSurface)indexBlock(b,touchBoxes)
  })
 }
}
const touchBoxes=new Map()
// Use the same transformed surface boxes as RGBY. A probe must intersect
// a surface: range, reachability and recipe validity never drive touch.
function senseTouch(u,h,v,radius){
 let depth=0
 for(let i=round(u-radius);i<=round(u+radius);i++)for(let j=round(v-radius);j<=round(v+radius);j++){
  const boxes=touchBoxes.get(key(i,j));if(!boxes)continue
  for(const b of boxes){
   const d2=Math.max(0,b.x0-u,u-b.x1)**2+Math.max(0,b.y0-h,h-b.y1)**2+Math.max(0,b.z0-v,v-b.z1)**2
   if(d2<radius*radius)depth=max(depth,1-Math.sqrt(d2)/radius)
  }
 }
 return depth
}


function rayBox(b,ox,oy,oz,ix,iy,iz){
 const a=(b.x0-ox)*ix,c=(b.x1-ox)*ix,d=(b.y0-oy)*iy,e=(b.y1-oy)*iy,f=(b.z0-oz)*iz,g=(b.z1-oz)*iz
 const near=max(.025,min(a,c),min(d,e),min(f,g))
 return near<=min(max(a,c),max(d,e),max(f,g))?near:Infinity
}
function cast(ox,oy,oz,dx,dy,dz,still=staticBins,moving=mobileBins){
 const ix=1/(dx||1e-10),iy=1/(dy||1e-10),iz=1/(dz||1e-10)
 let i=round(ox),j=round(oz),distance=14,rgb=0xa6dafa
 const sx=ix>0?1:-1,sz=iz>0?1:-1
 let tx=(i+sx*.5-ox)*ix,tz=(j+sz*.5-oz)*iz
 for(let k=0;k<36;k++){
  const id=key(i,j)
  for(let t=0;t<2;t++){
   const list=(t?moving:still).get(id)
   if(!list)continue
   for(const b of list){
    if(t?!(b.mask&(1<<activeSlot)):b.owner?.cleared)continue
    const hit=rayBox(b,ox,oy,oz,ix,iy,iz)
    if(hit<distance){distance=hit;rgb=b.rgb}
   }
  }
  if(min(tx,tz)>=distance)break
  if(tx<tz){i+=sx;tx+=abs(ix)}else{j+=sz;tz+=abs(iz)}
 }
 return {rgb,distance}
}
let retina=Array(864).fill(0),prior=new Float64Array(288)
function vision(day){
 const response=[0,0]
 let light=0,near=0,flow=0
 for(let side=0;side<2;side++){
  const sign=side?1:-1,ox=x+sign*.21*cos(angle),oz=z+sign*.21*sin(angle)
  let red=0,contrast=0,occlusion=0
  for(let row=0;row<9;row++)for(let col=0;col<16;col++){
   const index=side*144+row*16+col
   const bearing=((side?col:15-col)+.5+.22*(row%2))*PI/18-.21
   const az=angle+sign*bearing,el=.71-row*.246
   const hit=cast(ox,y+.1,oz,sin(az)*cos(el),sin(el),-cos(az)*cos(el))
   const shade=(.32+.68*day)*(.96-.19*hit.distance/14)
   const rr=round((hit.rgb>>16)*shade),gg=round((hit.rgb>>8&255)*shade),bb=round((hit.rgb&255)*shade)
   retina[index*3]=rr;retina[index*3+1]=gg;retina[index*3+2]=bb
   const luminance=(rr+2*gg+bb)/1020,change=abs(luminance-prior[index])
   prior[index]=luminance;light+=luminance;flow+=change
   const field=max(0,cos(bearing*.75))
   red+=max(0,rr-gg-35*shade)*field/255
   contrast+=change*field
   if(row>5)near+=sat((2.4-hit.distance)/1.35)
   if(row>1&&row<7&&hit.distance<1.5)occlusion+=field
  }
  response[side]=sat((.026+.013*contrast+.42*red)/(1+occlusion*.18))
 }
 return {left:response[0],right:response[1],light:sat(.78+light/480+flow*.002),floor:sat(near/36),eye:retina}
}

// Three-dimensional transported fields on a 65 x 65 x 12 grid.
// Finite differences for diffusion, upwind wind transport, decay and sources.
const width=65,plane=width*width,layers=12,volume=plane*layers
const fieldIndex=(u,h,v)=>(h+1)*plane+(v+32)*width+u+32
class Air {
 constructor(){this.a=new Float32Array(volume);this.b=new Float32Array(volume)}
 inject(u,h,v,amount){
  const k=fieldIndex(clamp(round(u),-32,32),clamp(round(h),-1,10),clamp(round(v),-32,32))
  if(job.cudaVision){
   const index=transport.indexOf(this)
   if(index>=0){airSources.push(index*volume+k,amount);return}
  }
  this.a[k]=min(4,this.a[k]+amount)
 }
 advance(wind){
  const {a,b}=this,shift=wind<0?1:-1,w=abs(wind)
  for(let h=1;h<layers-1;h++)for(let j=1;j<64;j++){
   const offset=h*plane+j*width
   for(let k=offset+1;k<offset+64;k++){
    b[k]=(.49-w)*a[k]+.08*(a[k-1]+a[k+1]+a[k-width]+a[k+width]+a[k-plane]+a[k+plane])+w*a[k+shift]
   }
  }
  this.a=b;this.b=a
 }
 sample(u,h,v){
  u=clamp(u,-32,31.99);v=clamp(v,-32,31.99);h=clamp(h,-1,9.99)
  const i=floor(u),j=floor(v),k=floor(h)
  let q=0
  for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)
   q+=this.a[fieldIndex(i+a,k+b,j+c)]*(1-abs(i+a-u))*(1-abs(j+c-v))*(1-abs(k+b-h))
  return q
 }
}
const aroma=new Air(),vapour=new Air(),moisture=new Air(),heat=new Air()
const greenOdor=new Air(),batOdor=new Air(),rabbitOdor=new Air(),meatOdor=new Air()
let climateTick=0
// Optional material.compounds maps stable chemical names to nonnegative emission rates.
const compoundFields=new Map()
function climate(objects,day){
 const wind=.052*sin(age*.11)
 if(job.cudaVision)advanceAir=true
 for(const field of compoundFields.values())field.advance(wind)
 if(!job.cudaVision)for(const field of [aroma,vapour,moisture,heat,greenOdor,batOdor,rabbitOdor,meatOdor])field.advance(wind)
 for(const obj of objects){
  if(!obj.visible)continue
  const mat=obj.userData.surface,p=obj.position
  if(mat.compounds)for(const [name,rate] of Object.entries(mat.compounds)){
   if(!Number.isFinite(rate)||rate<=0)continue
   if(!compoundFields.has(name))compoundFields.set(name,new Air())
   compoundFields.get(name).inject(p.x,p.y+.45,p.z,rate)
  }
  if(mat.hot)heat.inject(p.x,p.y+.8,p.z,.9)
  if(mat.protein)meatOdor.inject(p.x,p.y+.25,p.z,chem.strength.meat*(obj.userData.meatCount??obj.userData.portions??1))
  if(mat.aroma&&!mat.sugar)greenOdor.inject(p.x,p.y+.55,p.z,chem.strength.crop)
  if(mat.aroma&&mat.sugar)aroma.inject(p.x,p.y+.55,p.z,.2*chem.strength.fruit*(obj.userData.portions??1))
  if(mat.volatile)(mat.rabbitOdor?rabbitOdor:mat.batOdor?batOdor:vapour).inject(p.x,p.y+.45,p.z,mat.volatile)
  if(mat.frequency)heat.inject(p.x,p.y+.4,p.z,.036)
 }
 if(job.cudaVision)return
 for(const c of columns.values()){
  const water=natural(c.x,c.z)===0
  if(c.wet||water)moisture.inject(c.x,c.height,c.z,water?.15:.065)
  heat.inject(c.x,c.height,c.z,day*(water?.006:c.wet?.027:.063))
 }
}
let gut=0,pain=0,previousHp=100,lastSense=null,temperature=22
function digest(mat){
 gut=sat(gut+mat.sugar*.55)

}
function microClimate(u,h,v,day){
 const humidity=sat(.23+.14*(1-day)+moisture.sample(u,h,v)*1.25)
 return {humidity,degrees:16+7*day+heat.sample(u,h,v)*11-humidity*2-.24*h}
}
// Sum all remaining portions before receptor compression. The direct component
// changes immediately; the transported field still carries older scent downwind.
function fruitStrength(u,h,v){
 let level=0
 for(const g of looseFruit){
  const f=g.loose,p=f.position
  level+=f.userData.portions*chem.strength.fruit/(1+(p.x-u)**2+(p.y+.55-h)**2+(p.z-v)**2)
 }
 for(const f of fruits){
  const p=f.position
  const d2=(p.x-u)**2+(p.y+.55-h)**2+(p.z-v)**2
  level+=f.userData.portions*chem.strength.fruit/(1+d2)
 }
 return level
}
function aromaAt(u,h,v){
 const leaves=greenOdor.sample(u,h,v)
 const fruit=max(0,aroma.sample(u,h,v)-leaves)*2+fruitStrength(u,h,v)
 return {fruit:fruit/(1+fruit),total:(fruit+3*leaves)/(1+fruit+3*leaves)}
}
// Instantaneous, lossless triangular population code. No preprocessing noise.
function healthSense(hp){
 const x=(1-sat(hp/100))*3
 return [0,1,2,3].map(i=>max(0,1-abs(x-i)))
}
function sense(advanceClimate=true){
 const day=sat(.5+2*sin((hour()-6)*PI/12))
 const objects=frameObjects
 if(advanceClimate)advanceSources()
 if(advanceClimate&&climateTick++%2===0)climate(objects,day)
 const optical=job.cudaVision?{left:0,right:0,light:0,floor:0}:vision(day)
 const touch=Array(8).fill(0)
 let protein=0,taste=0,bitter=0,water=0,contact=0
 const spectrum=Array(32).fill(0),footWave=Array(6).fill(0)
 const dx=sin(angle),dz=-cos(angle)
 for(const obj of objects){
  if(!obj.visible)continue
  const m=obj.userData.surface,p=obj.position
  const u=p.x-x,v=p.z-z,h=p.y+.45-y
  if(abs(u)>10.00000001||abs(v)>10.00000001)continue
  const d=hypot(u,v)
  if(d>10)continue
  if(m.tones)for(const tone of m.tones)addSound(spectrum,u,v,h-.45,dx,dz,tone.hz,tone.amplitude)
  if(m.vibration)addSound(spectrum,u,v,h,dx,dz,m.frequency/(2*PI),m.vibration)
  if(d<1.1&&abs(h)<1.68){
   protein=max(protein,m.protein??0)
   taste=max(taste,m.sugar??0);bitter=max(bitter,m.bitter??0);water=max(water,m.moisture??0)
  }
  if(m.span&&d<m.span+.41&&abs(h)<1.8){
   const side=u*(-dz)+v*dx>0?1:0
   touch[6+side]=1
   contact=max(contact,sat((m.span+.51-d)*9))
  }
 }
 for(const w of impactWaves){
  const t=age-w.t
  if(t<=0||t>.45)continue
  addSound(spectrum,w.u-x,w.v-z,w.h-y,dx,dz,23/(2*PI),w.power*Math.exp(-8*t))
 }
 for(let k=0;k<6;k++){
  const side=k%2?.44:-.44,forward=(floor(k/2)-1)*.34
  const u=x+dx*forward-dz*side,v=z+dz*forward+dx*side
  const groundY=ground(u,v)
  touch[k]=sat((groundY+.88-y)*5)
  if(k>=4){
   // Existing front foot coordinates; downward reach follows the ground contact model.
   const toe=senseTouch(u,y-.61,v,.10)
   touch[k]=max(touch[k],toe)
   contact=max(contact,toe)
   const flank=senseTouch(x-dz*side+dx*.12,y-.19,z+dx*side+dz*.12,.15)
   if(flank>0)touch[6+k%2]=1
   contact=max(contact,flank)
  }


  footWave[k]=footSignal(u,v,y<=ground(x,z)+.65?touch[k]:0)
  if(touch[k]&&natural(u,v)===0)water=max(water,touch[k])
 }
 for(const sign of [-1,1]){
  const u=x-dz*sign*1.1,v=z+dx*sign*1.1
  if(ground(u,v)>y||trees.some(t=>abs(u-t.x)<.4&&abs(v-t.z)<.4&&y<t.h))touch[sign<0?6:7]=1
 }
 return hostContacts(touch,contact,protein,taste,bitter,water,footWave,dx,dz)
}
function senseHud(){
 const s=lastSense
 if(!s)return
 const g=$('eyes').getContext('2d')
 g.clearRect(0,0,332,96)
 for(let j=0;j<288;j++){
  const row=floor(j/16)%9,side=floor(j/144)
  const u=6+side*170+j%16*9.9+(row%2)*3,v=6+row*10.4
  g.fillStyle='rgb('+s.eye.slice(j*3,j*3+3).join(',')+')'
  g.beginPath()
  for(let k=0;k<6;k++)g.lineTo(u+5.5*sin(k*PI/3),v+5.5*cos(k*PI/3))
  g.closePath();g.fill()
 }
 $('climate').textContent=temperature.toFixed(1)+' °C　湿度 '+round(100*s.humidity)+'%'
 $('nose').textContent=[s.noseL,s.noseR].map(n=>(n*100).toFixed(1)).join(' / ')+'%'
 for(const k of ['volatile','pheromone','malePheromone','femalePheromone','sound'])$(k+'Pair').textContent=['L','R'].map(side=>(s[k+side]*100).toFixed(1)).join(' / ')+'%'
 $('footWave').textContent=s.footWave.map(n=>round(n*100)).join(' · ')
 $('chem').textContent=Array.from({length:8},(_,j)=>round(100*max(s.odor[2*j],s.odor[2*j+1]))).join(' ')
 $('chem').title='各通道左 / 右 %  '+s.odor.map(v=>(100*v).toFixed(1)).join(' ')
 $('eggSense').textContent=s.gravid?'携卵 '+round(s.eggMaturity*100)+'% · '+round(s.abdominalLoad*100)+'%':'未携卵'
 const healthBand=s.condition.indexOf(max(...s.condition))
 $('condition').textContent=['良好','轻伤','重伤','危重'][healthBand]+' · '+s.condition.map(v=>'▁▂▃▄▅▆▇█'[round(7*v)]).join('')
 $('phys').textContent='饱腹 '+round(100*s.gut)+'%　劳动进度 '+round(100*s.workProgress)+'%'
 const values=[s.taste,s.bitter,s.water,s.mechanics[0],max(...s.touch),s.pain]
 const bars=$('stimuli').children
 values.forEach((value,j)=>{bars[j].style.setProperty('--level',round(value*100)+'%');bars[j].title=(100*value).toFixed(1)+'%'})
 $('limbs').textContent=s.touch.slice(0,6).map(v=>v>.25?'●':'○').join(' ')+'　翼 '+round(s.mechanics[3]*100)+'%'
}

let odorView=false
$('layer').onclick=()=>{
 odorView=!odorView
 $('layer').textContent=odorView?'气味 · 当前高度　⇄':'生态地图　⇄　气味'
 hud()
}
function odorHud(){
 map.fillStyle='#102836';map.fillRect(0,0,150,150)
 for(let i=-32;i<=32;i++)for(let j=-32;j<=32;j++){
  const s=Math.sqrt(aromaAt(i,y,j).total)
  if(s<.012)continue
  map.fillStyle='rgb('+round(16+225*s)+','+round(40+185*Math.sqrt(s))+','+round(54+120*sin(PI*s))+')'
  map.fillRect(px(i)-1.2,px(j)-1.2,2.5,2.5)
 }
 map.save();map.translate(px(x),px(z));map.rotate(angle)
 map.beginPath();map.moveTo(0,-7);map.lineTo(5,5);map.lineTo(-5,5);map.closePath()
 map.fillStyle='white';map.strokeStyle='#122328';map.fill();map.stroke();map.restore()
}

const scentPuffs=[],impactWaves=[]
let receptorState={slow:[],previous:[]},lastEmission=-Infinity
function groundPulse(u,v,power,h=ground(u,v)){
 const surface=ground(u,v)
 impactWaves.push({u,v,h,t:age,power,solid:surface>0&&h<=surface+.9})
}
function advanceSources(){
 while(impactWaves.length&&age-impactWaves[0].t>1.2)impactWaves.shift()
 while(scentPuffs.length&&age-scentPuffs[0].t>3)scentPuffs.shift()
 if(age-lastEmission<.099)return
 lastEmission=age
 if(colony)for(const p of colony){
  const b=p.body
  if(b.hp>0&&b.court.secretion>0)scentPuffs.push({sex:p.info.sex,species:p.info.species??0,owner:p.info.slot,generation:b.generation,power:p.signature.secretion,u:b.x,v:b.z,h:b.y,t:age})
 }
}
// Stable synthetic receptor profiles, independent of world RNG and discovery order.
const odorProfile=chem.profile
function eggSense(state,now){
 const gravid=state.gravid?1:0
 const eggMaturity=gravid?sat((now-(state.eggSince??now))/3):0
 return {gravid,eggMaturity,abdominalLoad:gravid*(.35+.65*eggMaturity)}
}
function pheromoneKey(species,sex){
 return 'pheromone/155000/'+species+'/'+sex
}
function chemicalAt(u,h,v,owner,species=0,mix=null,matched=null){
 let density=0
 for(const p of scentPuffs){
  const own=p.owner===owner&&p.generation===colony[owner].body.generation
  const t=age-p.t,spread=.35+.55*t
  const drift=.52/.11*(cos(.11*p.t)-cos(.11*age))
  const d2=(u-p.u-drift)**2+(v-p.v)**2+(h-p.h)**2
  if(d2>=14*spread)continue
  const amount=.09*p.power*Math.exp(-d2/(2*spread)-t*.95)/(spread**1.5)
  if(!own&&(p.species??0)===species){
   density+=amount
   if(matched&&(p.sex==='M'||p.sex==='F'))matched[p.sex==='F'?1:0]+=amount
  }
  if(amount>0)chem.add(mix,odorProfile(pheromoneKey(p.species??0,p.sex??'unknown')),amount)
 }
 return sat(density)
}

// 16 interleaved binaural power bands, 0.75..5 simulated Hz.
function addSound(out,u,v,h,dx,dz,hz,amplitude){
 const side=-dz*u+dx*v,front=dx*u+dz*v-.35
 const x=15*sat(Math.log(hz/.75)/Math.log(5/.75)),i=floor(x),fraction=x-i
 if(job.cudaVision){acousticSources[activeSlot].push(side,front,h,x,amplitude);return}
 for(let ear=0;ear<2;ear++){
  const power=(amplitude/(1+front*front+h*h+(side+(ear?-.38:.38))**2))**2
  out[2*i+ear]+=power*(1-fraction)
  if(i<15)out[2*i+2+ear]+=power*fraction
 }
}
function footSignal(u,v,contact){
 if(!contact||ground(u,v)<=0)return 0
 let level=0
 for(const w of impactWaves){
  if(!w.solid)continue
  const range=hypot(u-w.u,v-w.v),lag=age-w.t-range/12
  if(range>8||lag<0||lag>.45)continue
  // Sample the direct path through connected dry surface columns.
  const steps=Math.ceil(2*range)
  let continuous=true
  for(let i=1;i<steps;i++)if(ground(u+(w.u-u)*i/steps,v+(w.v-v)*i/steps)<=0){continuous=false;break}
  if(continuous)level+=w.power*Math.exp(-lag*8)/(1+range*range)
 }
 return sat(level*contact)
}
function receptor(i,raw){
 const {slow,previous}=receptorState
 const baseline=slow[i]??0,delta=raw-(previous[i]??raw)
 slow[i]=baseline+.075*(raw-baseline)
 previous[i]=raw
 // Reproducible, local multiplicative jitter, with zero output in silence.
 const noise=.015*sin(17.13*(i+1)+39.73*(activeSlot+1)+age*113.41)
 return sat((raw-.35*baseline+.18*delta)*(1+noise))
}
