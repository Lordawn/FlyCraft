# Add per-slot base weights and omit dormant CSR slots without changing
# the reproducible, frozen source table used for two-hop structural search.
def pulse_source(source):
    text=source.decode('utf8').replace('\r','')
    def replace(before, after):
        nonlocal text
        if text.count(before)!=1: raise RuntimeError('Unexpected kernel layout: '+before)
        text=text.replace(before,after)
    replace('Cell& post=cells[j];','weight+=f*edges; Cell& post=cells[j];')
    replace('const U p=base+l.source;','if(weight[k]==0.)continue; const U p=base+l.source;')
    # Every affected row has at most one absent entry, either a deletion
    # or its final padding slot. Select the same rank as a compact CSR.
    replace('extern "C" __global__ void live(','''
__device__ U activeRank(const U* row,const double* weights,U cell,U random){
 const U a=row[cell],b=row[cell+1];
 U skip=b;
 for(U k=a;k<b;k++)if(weights[k]==0.){skip=k;break;}
 const U count=b-a-(skip!=b);
 if(!count)return b;
 const U chosen=a+random%count;
 return chosen+(chosen>=skip);
}
extern "C" __global__ void live(''')
    replace('U mid=source[a+hash%(b-a)];',
            'U z=activeRank(row,weight,i,hash); if(z==b)continue; U mid=source[z];')
    replace('U edge=row[mid]+mix(hash)%(row[mid+1]-row[mid]),candidate=source[edge];',
            'U edge=activeRank(row,weight,mid,mix(hash)); if(edge==row[mid+1])continue; U candidate=source[edge];')
    replace('if(links[f*edges+k].source==candidate)', 'if(weight[k]!=0.&&links[f*edges+k].source==candidate)')
    return text.encode('utf8')
