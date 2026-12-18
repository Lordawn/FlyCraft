// Device-side identical cell detection. Return changed cells in original index order on host.
KERNEL(diffCells){
 U k=blockIdx.x*T+threadIdx.x;if(k>=4096)return;
 const U *src=(const U*)&a.cells[k];U *prev=(U*)&a.before[k];
 bool changed=!a.world->tick;
 for(int j=0;j<sizeof(Cell)/sizeof(U);j++)if(src[j]!=prev[j]){changed=true;prev[j]=src[j];}
 if(changed){U slot=atomicAdd(&a.changes->n,1u);a.changes->entries[slot]={k,a.cells[k]};}
}
