'use strict'
const assert=require('node:assert/strict')
const test=process.env.FLY_ISOLATED
if(test)assert(/^[a-zA-Z0-9_-]+$/.test(test))
const home=test?'runs/isolated/'+test:'runs/independent'
const base=Number(process.env.FLY_BATCH_BASE||0)
assert(Number.isSafeInteger(base)&&base>=0&&base%100===0)
assert(process.env.FLY_B_ONLY!=='on')
// Training duration only. Frozen and natural evaluation have separate clocks.
const roundSeconds=300,roundTicks=roundSeconds*20
module.exports={roundSeconds,roundTicks,home,base,end:base+100,out:home+'/live',negative:false,stop:home+'/STOP'}
