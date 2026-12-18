// Incoming CSR sorted by presynaptic neuron. Gather last tick's spikes
// before decay, including on refractory ticks, in CPU summation order.
using u32=unsigned int;
using u8=unsigned char;
extern "C" __global__ void simulate(const u32* row,const u32* src,const double* w,
 const unsigned short* sensor,const u8* motor,double* voltage,u8* refractory,
 const u8* previous,u8* current,const double* rates,u32* counts,
 u32 n,u32 step,u32 seed){
 const u32 i=blockIdx.x*blockDim.x+threadIdx.x;
 if(i>=n)return;
 const u32 fly=blockIdx.y, j=fly*n+i;
 double v=voltage[j];
 for(u32 k=row[i];k<row[i+1];++k){
   if(previous[fly*n+src[k]])v+=w[k];
 }
 current[j]=0;
 if(refractory[j]){
   --refractory[j];
 }else{
   v=v*.82;
   if(v < -1.)v=-1.;
   const double p=rates[fly*1312+sensor[i]];
   if(p>0.){
     u32 h=j^(step*0x9e3779b9u)^seed;
     h=(h^(h>>16))*0x7feb352du;
     h=(h^(h>>15))*0x846ca68bu;
     h^=h>>16;
     if(double(h)*0x1p-32<p)v+=1.1;
   }
   if(v>=1.){
     v=0.;refractory[j]=2;current[j]=1;
     atomicAdd(&counts[fly*9],1u);
     if(motor[i])atomicAdd(&counts[fly*9+((motor[i]-1)%8)+1],motor[i]>8?65536u:1u);
   }
 }
 voltage[j]=v;
}
