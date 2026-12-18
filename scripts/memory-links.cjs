'use strict'
const {rng,shuffle}=require('./assignment.cjs')
const assert=require('node:assert/strict')
function connect(n,m,key,p=.25){
 assert.ok(n>0&&m>0&&p>0&&p<1)
 const edge=rng(key+'/edges'),repair=rng(key+'/cover')
 const fan=Array.from({length:n},()=>new Set()),degree=Array(m).fill(0)
 function link(i,j){assert.ok(!fan[i].has(j));fan[i].add(j);degree[j]++}
 for(let i=0;i<n;i++)for(let j=0;j<m;j++)if(edge()<p)link(i,j)
 const a=shuffle(fan.flatMap((s,i)=>s.size?[]:[i]),repair)
 const b=shuffle(degree.flatMap((v,j)=>v?[]:[j]),repair)
 const added=Math.max(a.length,b.length)
 while(a.length&&b.length)link(a.pop(),b.pop())
 for(const i of a)link(i,repair(m))
 for(const j of b)link(repair(n),j)
 assert.ok(fan.every(x=>x.size>0)&&degree.every(v=>v>0))
 return {fan:fan.map(s=>[...s]),degree,added}
}
module.exports={connect}
