'use strict'
function cohort(count=20){
 return Array.from({length:count},(_,slot)=>({slot,id:slot+1,born:0,gen:1,species:0,sex:slot%2?'F':'M'}))
}
module.exports={cohort}
