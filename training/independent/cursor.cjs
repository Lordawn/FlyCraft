'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),{hash,atomic}=require('../format.cjs')
const file=(out,k,r)=>out+'/'+k+'/cursor-'+(r%2)+'.json'
function load(out,k,r){
 const buf=fs.readFileSync(file(out,k,r))
 const {digest,value}=JSON.parse(buf)
 assert.equal(digest,hash(Buffer.from(JSON.stringify(value))))
 assert.equal(value.round,r);assert.equal(value.route,k);assert.equal(value.recent.length,4)
 return value
}
function store(out,k,row,plans){
 const {round,maps,hashes,structures,groups}=row
 const recent=round===1?[null,null,null]:load(out,k,round-1).recent.slice(1)
 recent.push(row.individual.map(x=>Object.fromEntries(Object.entries(x).map(([key,v])=>[key,{completed:v.completed}]))))
 const value={round,route:k,maps,hashes,structures,groups,recent,plans}
 atomic(file(out,k,round),JSON.stringify({value,digest:hash(Buffer.from(JSON.stringify(value)))}))
}
function courseState(row){
 const {scene,level,tier,skills,free,stats:{actions,gathered,mealRewards,meals,matings,hatched,laid}}=row
 return {goals:row.goals,theme:row.theme,skillGoal:row.skillGoal,skillChains:row.skillChains,scene,level,tier,skills,free,stats:{operations:row.stats.operations,products:row.stats.products,actions,gathered,mealRewards,meals,matings,hatched,laid}}
}
module.exports={load,store,courseState}
