'use strict'
const {brain}=require('../web/brain.js'),{data}=require('./bridge.cjs')
async function graph(){
 const {row,to,weight,group,port,channel,output,legacyPort,audioPort,rgbyPort,sexPort,conditionPort}=await brain({graphOnly:true,buffer:data()})
 const n=port.length,src=new Uint32Array(to.length),incoming=new Uint32Array(n+1),w=new Float64Array(to.length)
 for(const t of to)incoming[t+1]++
 for(let i=1;i<=n;i++)incoming[i]+=incoming[i-1]
 const cursor=incoming.slice(),edgeIndex=new Uint32Array(to.length)
 for(let i=0;i<n;i++){
  for(let k=row[i];k<row[i+1];k++){
   const j=cursor[to[k]]++;edgeIndex[k]=j;src[j]=i;w[j]=weight[k]
  }
  port[i]=port[i]?64+port[i]:group[i]
 }
 return {row,src,incoming,w,edgeIndex,group,port,channel,output,legacyPort,audioPort,rgbyPort,sexPort,conditionPort}
}
module.exports={graph}
