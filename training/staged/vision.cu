KERNEL(rays){
 U f=blockIdx.y,index=blockIdx.x*blockDim.x+threadIdx.x;
 if(index>=288)return;
 U side=index/144,row=(index%144)/16,col=index%16;
 R *packet=a.packet,*p=packet+4244+198*f,*out=a.rates+1440*f;
 if(index<160)out[index<96?index:index+864]=packet[4244+198*a.qty+160*f+index];
 if(a.body[f].dead){
  if(index<128)out[1312+index]=0.;
  out[96+3*index]=out[97+3*index]=out[98+3*index]=out[1024+index]=0;return;
 }
 R *dir=p+6+3*(side*32+16*(row%2)+col);
 R ox=p[2+side],oy=p[1],oz=p[4+side];
 R dx=dir[0]*packet[10+row],dy=packet[1+row],dz=dir[1]*packet[10+row];
 R ix=1./(dx?dx:1e-10),iy=1./(dy?dy:1e-10),iz=1./(dz?dz:1e-10);
 int i=nearInt(ox),j=nearInt(oz),sx=ix>0?1:-1,sz=iz>0?1:-1;
 R tx=(i+sx*.5-ox)*ix,tz=(j+sz*.5-oz)*iz,distance=14.;
 U rgb=0xa6dafa;
 for(int step=0;step<36;step++){
  int id=i*100+j+3500;
  if(id>=0&&id<7000)for(U type=0;type<2;type++){
   R *env=packet+4244+358*a.qty;
   R* base=type?env+U(env[5]):a.staticTable;
   U count=U(base[id*2+1]),first=U(base[id*2]);
   for(U k=0;k<count;k++){
    R* box=base+(type?U(base[first+k]):first+8*k);
    if(type?!(U(box[7])&(1u<<f)):packet[19+U(box[7])]!=0.)continue;
    R x0=(box[0]-ox)*ix,x1=(box[1]-ox)*ix,y0=(box[2]-oy)*iy,y1=(box[3]-oy)*iy,z0=(box[4]-oz)*iz,z1=(box[5]-oz)*iz;
    R hit=fmax(.025,fmax(fmin(x0,x1),fmax(fmin(y0,y1),fmin(z0,z1))));
    if(hit<distance&&hit<=fmin(fmax(x0,x1),fmin(fmax(y0,y1),fmax(z0,z1)))){distance=hit;rgb=U(box[6]);}
   }
  }
  if(fmin(tx,tz)>=distance)break;
  if(tx<tz){i+=sx;tx+=fabs(ix);}else{j+=sz;tz+=fabs(iz);}
 }
 R shade=(.32+.68*packet[0])*(.96-.19*distance/14.);
 R r=floor((rgb>>16)*shade+.5),g=floor(((rgb>>8)&255)*shade+.5),b=floor((rgb&255)*shade+.5);
 R l=(r+2*g+b)/1020.,field=dir[2];
 U k=288*f+index;
 EyeHit& e=a.hits[k];
 R prior=a.eyeGen[k]==U(p[0])?e.luminance:0.;
 a.eyeGen[k]=U(p[0]);
 e={l,fabs(l-prior),fmax(0.,r-g-35*shade)*field/255.,row>5?sat((2.4-distance)/1.35):0.,row>1&&row<7&&distance<1.5?field:0.,field};
 out[96+3*index]=.07*r/255.;out[97+3*index]=.07*g/255.;out[98+3*index]=.07*b/255.;
 out[1024+index]=.07*(r+2*g+b)/1020.;
}
KERNEL(eyeChannels){
 U f=threadIdx.x;if(f>=a.qty||a.body[f].dead)return;
 R* out=a.rates+1440*f;
 R light=0.,flow=0.,floorSense=0.;
 for(U side=0;side<2;side++){
  R red=0.,contrast=0.,occlusion=0.;
  #pragma unroll 1
  for(U j=0;j<144;j++){
   const EyeHit e=a.hits[f*288+144*side+j];
   light+=e.luminance;flow+=e.change;floorSense+=e.nearValue;
   red+=e.red;contrast+=e.change*e.field;occlusion+=e.block;
  }
  out[65+side]=sat((.026+.013*contrast+.42*red)/(1+occlusion*.18));
 }
 out[67]=sat(.78+light/480+flow*.002);out[68]=sat(floorSense/36);
}
KERNEL(activeInputs){
 U i=blockIdx.x*T+threadIdx.x;
 if(i<a.qty*1440&&a.rates[i]!=0.)atomicOr(a.active+i%1440,1u);
}
