'use strict'
const assert=require('node:assert/strict')
const names=['free','farm','water','craft','build','court','gravid','fight','feed']
const titles=['自由生存','农业','水利','制造冶炼','建筑','繁殖','携卵产卵','战斗防御','进食']
const target=[25,11,10,12,7,11,6,3,15],levels=[1,4,5,4,4,5,4,4,5]
const pickup=true
if(pickup){names.push('pickup');titles.push('分阶段训练 · 第一阶段拾放')}
const plan={version:'staged-1',feedingFrom:1,worlds:[32],base:0,rounds:100,seconds:require('../independent/cycle.cjs').roundSeconds,stage:10,test:90,seed:739113,targets:pickup?[0,0,0,0,0,0,0,0,0,100]:target,names,titles,levels,plasticity:'whole-v1+structural-v1',adaptiveGain:true}
const goals=[[],['sow','harvest'],['irrigate','water','withdraw'],['kiln','bucket','chest','smelt','pottery','unload','store','withdraw'],['place','buildFence','gate','open','close'],['mating','hatch'],['lay','hatch'],['defend']]
function success(row,j){
 const a=row.stats.actions
 if(j===8)return row.stats.mealRewards??row.stats.meals??0
 if(j===5)return row.stats.matings+row.stats.hatched
 if(j===6)return row.stats.laid+row.stats.hatched
 if(j===1&&row.stats.gathered)return a.sow+row.stats.gathered.harvest
 if(j===2)return a.irrigate
 return goals[j].reduce((s,k)=>s+a[k],0)
}
function heldSeed(i,rep=0){return (0x75bce671+Math.imul(i,0x1735ab1)+Math.imul(rep,0x45d9f3b))>>>0}

module.exports={plan,heldSeed,success}
