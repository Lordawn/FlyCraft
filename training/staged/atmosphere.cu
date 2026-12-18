// Persistent transport grids. The storage boundary is Float32Array, while
// the stencil, sampling, receptors and the connectome compute in FP64.
constexpr U PL=4225,VOL=50700;
D R* envInput(Task a){return a.packet+4244+358*a.qty;}
KERNEL(diffuse){
 U n=blockIdx.x*T+threadIdx.x;if(n>=8*VOL)return;
 R* data=envInput(a);if(!data[0])return;
 U k=n%VOL,row=k%PL/65,col=k%65;
 if(!row||row==64||!col||col==64||k<PL||k>=11*PL)return;
 float* x=a.air+U(data[1])*8*VOL;
 float* y=a.air+(1-U(data[1]))*8*VOL;
 R wind=data[2],w=fabs(wind);
 y[n]=float((.49-w)*R(x[n])+.08*(R(x[n-1])+R(x[n+1])+R(x[n-65])+R(x[n+65])+R(x[n-PL])+R(x[n+PL]))+w*R(x[wind<0?n+1:n-1]));
}
KERNEL(injectSources){
 R* data=envInput(a);if(!data[0])return;
 float* x=a.air+U(data[3])*8*VOL;
 // Sources sharing a grid cell are applied in original scene traversal order.
 if(!threadIdx.x&&!blockIdx.x){
  for(U i=0;i<U(data[4]);i++){
   R* record=data+4231+74*a.qty+80+2*i;
   U k=U(record[0]);x[k]=float(fmin(4.,R(x[k])+record[1]));
  }
 }
}
KERNEL(landClimate){
 R* data=envInput(a);if(!data[0])return;
 U i=blockIdx.x*T+threadIdx.x;if(i>=4225)return;
 R* column=data+6+i;
 U code=U(*column),k=(code/4)*PL+i;
 R damp=code%4;
 float* x=a.air+U(data[3])*8*VOL;
 if(damp)x[2*VOL+k]=float(fmin(4.,R(x[2*VOL+k])+(damp==2?.15:.065)));
 x[3*VOL+k]=float(fmin(4.,R(x[3*VOL+k])+a.packet[0]*(damp==2?.006:damp?.027:.063)));
}
D R airValue(float* x,U n,R u,R h,R v){
 u=fmin(31.99,fmax(-32.,u));h=fmin(9.99,fmax(-1.,h));v=fmin(31.99,fmax(-32.,v));
 int i=int(floor(u)),j=int(floor(v)),k=int(floor(h));R q=0.;
 for(int a=0;a<2;a++)for(int b=0;b<2;b++)for(int c=0;c<2;c++)
  q+=R(x[n*VOL+(k+b+1)*PL+(j+c+32)*65+i+a+32])*(1.-fabs(i+a-u))*(1.-fabs(j+c-v))*(1.-fabs(k+b-h));
 return q;
}
D R respond(Task& a,U f,U i,R raw,R* p){
 R* r=a.recHistory+f*117;
 bool fresh=r[116]!=p[0];
 R base=fresh?0.:r[i],change=raw-(fresh?raw:r[58+i]);
 r[i]=base+.075*(raw-base);r[58+i]=raw;
 return sat((raw-.35*base+.18*change)*(1.+p[16+i]));
}
KERNEL(chemoAudio){
 U f=threadIdx.x;if(f>=a.qty||a.body[f].dead)return;
 R* data=envInput(a),*p=data+4231+f*74,*out=a.rates+f*1312;
 float* grid=a.air+U(data[3])*8*VOL;
 Body& b=a.body[f];R day=a.packet[0];
 R humidity=sat(.23+.14*(1.-day)+airValue(grid,2,b.x,b.y,b.z)*1.25);
 R temp=16.+7.*day+airValue(grid,3,b.x,b.y,b.z)*11.-humidity*2.-.24*b.y;
 out[14]=sat((temp-21.)/12.);out[15]=sat((21.-temp)/12.);out[85]=humidity*.25;
 out[87]=1.-sat(b.hydration-.05*(.002+.004*(1.-humidity))+.05*out[34]*.06);
 R* profiles=data+4231+74*a.qty;
 for(U side=0;side<2;side++){
  R u=p[1+2*side],v=p[2+2*side],h=b.y;
  R leaf=airValue(grid,4,u,h,v);
  R fruit=fmax(0.,airValue(grid,0,u,h,v)-leaf)*2+p[5+side];
  R amounts[6]={fruit/(1.+fruit),leaf*10,airValue(grid,1,u,h,v)*8,airValue(grid,5,u,h,v)*8,airValue(grid,6,u,h,v)*8,airValue(grid,7,u,h,v)*4};
  R low=0.,high=0.;
  for(U j=0;j<8;j++){
   R sum=0.;
   for(U k=0;k<6;k++)if(amounts[k]>0.)sum+=amounts[k]*profiles[k*8+j];
   for(U t=0;t<U(p[8+side*2]);t++){
    R* c=data+U(p[7+side*2])+9*t;
    sum+=c[0]*c[1+j];
   }
   U r=2*j+side;
   R odor=respond(a,f,10+r,sum/(1.+sum),p);out[966+r]=odor*.35;
   if(j<4)low+=odor;else high+=odor;
  }
  out[69+side]=.35*low/4.;out[92+side]=.3*high/4.;
 }
 out[6]=(out[69]+out[70])/2;out[7]=(out[92]+out[93])/2;
 R spectrum[32]={},sum[2]={};
 for(U i=0;i<U(p[12]);i++){
  R* sound=data+U(p[11])+5*i;
  R side=sound[0],front=sound[1],h=sound[2],x=sound[3],amplitude=sound[4];
  U k=U(floor(x));R fraction=x-k;
  for(U ear=0;ear<2;ear++){
   R d=side+(ear?-.38:.38),power=amplitude/(1+front*front+h*h+d*d);
   power*=power;
   spectrum[k*2+ear]+=power*(1-fraction);
   if(k<15)spectrum[k*2+ear+2]+=power*fraction;
  }
 }
 for(U k=0;k<32;k++){
  sum[k%2]+=spectrum[k];
  out[U(profiles[48+k])]=respond(a,f,26+k,sat(sqrt(spectrum[k])),p);
 }
 out[79]=respond(a,f,8,sat(sqrt(sum[0])),p);
 out[95]=respond(a,f,9,sat(sqrt(sum[1])),p);
 a.recHistory[117*f+116]=p[0];
}
