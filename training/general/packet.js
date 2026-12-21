 // Immutable terrain bucket order is the tie breaker for coincident faces.
function packBins(bins,buffer,origin,dynamic){
 let at=origin+14000
 buffer.fill(0,origin,at)
 for(const [id,list] of bins){
  if(id< -3500||id>=3500||at+list.length*8>buffer.length)throw Error('geometry exceeds allocated bins')
  const header=origin+2*(id+3500)
  buffer[header]=at-origin;buffer[header+1]=list.length
  for(const b of list){
   buffer[at++]=b.x0;buffer[at++]=b.x1;buffer[at++]=b.y0;buffer[at++]=b.y1
   buffer[at++]=b.z0;buffer[at++]=b.z1;buffer[at++]=b.rgb
   buffer[at++]=dynamic?b.mask>>>0:(b.owner.x+32)*65+b.owner.z+32
  }
 }
 return at
}
const fixedBins=job.cudaVision?new Float64Array(1200000):null
const dynamicPacket=job.cudaVision?new Float64Array(1000001).subarray(1):null
const fixedTable=fixedBins?.subarray(0,fixedBins&&packBins(staticBins,fixedBins,0,false))
const rayAngles=Array.from({length:64},(_,k)=>{
 const side=k>>5,j=k%32,col=j%16
 const bearing=((side?col:15-col)+.5+.22*(j>>4))*PI/18-.21
 return [(side?1:-1)*bearing,max(0,cos(bearing*.75))]
})
// A fresh sampler owns each world's cache. Terrain deltas mark dirty columns.
const climateColumns=new Float64Array(4225)
const packetPorts=audioPorts.slice(0,32)
if(dynamicPacket)for(let row=0;row<9;row++){
 const el=.71-row*.246
 dynamicPacket[1+row]=sin(el);dynamicPacket[10+row]=cos(el)
}
function refreshColumn(c){
 const wet=natural(c.x,c.z)===0?2:c.wet?1:0
 climateColumns[(c.z+32)*65+c.x+32]=(clamp(round(c.height),-1,10)+1)*4+wet
 dynamicPacket[19+(c.x+32)*65+c.z+32]=+!!c.cleared
}
function visionPacket(){
 // Keep V8 trigonometry to avoid platform-dependent last-bit changes.
 const buf=dynamicPacket
 buf[0]=sat(.5+2*sin((hour()-6)*PI/12))
 if(frameTick===1)for(const c of columns.values())refreshColumn(c)
 for(let k=0;k<slotsN;k++){
  const b=colony[k].body,A=b.angle,start=4244+k*198
  buf[start]=historyEpoch[k]
  buf[start+1]=b.y+.1
  for(let side=0;side<2;side++){
   const sign=side?1:-1
   buf[start+2+side]=b.x+sign*.21*cos(A);buf[start+4+side]=b.z+sign*.21*sin(A)
   for(let j=0;j<32;j++){
    const angleData=rayAngles[side*32+j]
    const off=start+6+(side*32+j)*3
    buf[off]=sin(A+angleData[0]);buf[off+1]=-cos(A+angleData[0]);buf[off+2]=angleData[1]
   }
  }
 }
 let off=4244+slotsN*198
 for(let i=0;i<slotsN;i++){
  const row=frameRates.subarray(i*1312,(i+1)*1312)
  buf.set(row.subarray(0,96),off);buf.set(row.subarray(960,1024),off+96)
  off+=160
 }
 return finishPacket(buf,off)
}
const transport=[aroma,vapour,moisture,heat,greenOdor,batOdor,rabbitOdor,meatOdor]
const airSources=[],acousticSources=slots.map(()=>[]),chemicals=slots.map(()=>[[],[]])
const baseProfiles=['fruit','leaves','volatile','bat','rabbit','meat'].flatMap(odorProfile)
let advanceAir=false,airBank=0
function resetPackets(){
 advanceAir=false;airSources.length=0
 for(const a of acousticSources)a.length=0
 for(const pair of chemicals)for(const a of pair)a.length=0
}
// Contact geometry, closed-form source terms and exact V8 receptor jitter.
// CUDA kernels finish all four eye channels, both ears and both antennae.
function hostContacts(touch,contact,protein,taste,bitter,water,footWave,dx,dz){
 const i=activeSlot,offset=4244+358*slotsN+4231+i*74
 const p=dynamicPacket.subarray(offset,offset+74),r=frameRates.subarray(1312*i,1312*(i+1))
 p[0]=historyEpoch[i]
 for(let ear=0;ear<2;ear++){
  const side=ear?.38:-.38,u=x-dz*side+dx*.35,v=z+dx*side+dz*.35
  p[1+2*ear]=u;p[2+2*ear]=v;p[5+ear]=fruitStrength(u,y,v)
  const matched=[0,0]
  // Custom fields retain their diffusion order before the pheromone terms.
  for(const [name,field] of compoundFields){
   const amount=field.sample(u,y,v)*8
   if(amount>0)chemicals[i][ear].push(amount,...odorProfile('compound/'+name))
  }
  chemicalAt(u,y,v,i,colony[i].info.species,chemicals[i][ear],matched)
  r[89+2*ear]=receptor(4+ear,sat(matched[0]))*.42
  r[ear?94:90]=receptor(6+ear,sat(matched[1]))*.42
 }
 for(let j=0;j<58;j++)p[16+j]=.015*sin(17.13*(j+1)+39.73*(i+1)+age*113.41)
 r[32]=taste;r[37]=hunger/100*.4;r[10]=sat(contact);r[11]=+hasLoad();r[39]=(1-energy/100)*.4
 r[33]=bitter;r[34]=water;r.set(touch,71)
 r[80]=sat(velocity/4);r[81]=sat(.5+vertical*.35);r[82]=.5+.5*sin(age*28)*min(1,velocity)
 r[83]=sat(abs(action?.yaw??0)/3);r[84]=sat((y-ground(x,z))/3)
 const hpCurve=healthSense(hp)
 for(const [j,id] of [59,61,62,63].entries())r[id]=.5*hpCurve[j]
 r[86]=max(pain*.89,sat((previousHp-hp)/12));r[88]=max(0,gut-dt*.033)
 r.set(footWave,960);r[982]=protein
 const eggs=eggSense(court,age)
 r[983]=eggs.gravid*.4;r[984]=eggs.eggMaturity*.4;r[985]=eggs.abdominalLoad*.3
 return null
}
function finishPacket(buf,off){
 const data=buf.subarray(off)
 data[0]=+advanceAir;data[1]=airBank;data[2]=.052*sin(age*.11)
 if(advanceAir)airBank=1-airBank
 data[3]=airBank;data[4]=airSources.length/2
 if(advanceAir)data.set(climateColumns,6)
 let at=4231+74*slotsN
 data.set(baseProfiles,at);at+=48;data.set(packetPorts,at);at+=32
 data.set(airSources,at);at+=airSources.length
 for(let k=0;k<slotsN;k++){
  const p=4231+74*k
  for(let ear=0;ear<2;ear++){
   const list=chemicals[k][ear]
   data[p+7+2*ear]=at;data[p+8+2*ear]=list.length/9;data.set(list,at);at+=list.length
  }
  const sound=acousticSources[k]
  data[p+11]=at;data[p+12]=sound.length/5;data.set(sound,at);at+=sound.length
 }
 data[5]=at
 const table=data.subarray(at)
 const sparse=!!job.sparseHeader;let entry=1
 if(sparse)table[0]=mobileBins.size;else table.fill(0,0,14000)
 let pos=sparse?1+3*mobileBins.size:14000
 for(const [id,list] of mobileBins){
  if(id< -3500||id>=3500)throw Error('spatial bounds')
  const header=sparse?entry+1:2*(id+3500)
  if(sparse){table[entry]=id+3500;entry+=3}
  table[header]=pos;table[header+1]=list.length
  let ptr=pos;pos+=list.length
  for(const b of list){
   if(!b.packed){
    b.packed=pos
    table[pos++]=b.x0;table[pos++]=b.x1;table[pos++]=b.y0;table[pos++]=b.y1
    table[pos++]=b.z0;table[pos++]=b.z1;table[pos++]=b.rgb;table[pos++]=b.mask>>>0
   }
   table[ptr++]=b.packed
  }
 }
 if(pos>table.length)throw Error('sensor packet too large')
 return buf.subarray(0,off+at+pos)
}
