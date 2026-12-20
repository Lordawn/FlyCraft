'use strict'
// Run the same simulation scripts with in-memory drawing targets. No WebGL,
// frame scheduler or browser; Three.js geometry is still used for the eyes.
const fs=require('node:fs'),path=require('node:path')
const THREE=require('../web/vendor/three.min.js')
const {rng}=require('./genetics/genome.cjs')
const {neuralStep}=require('./simulation.cjs')
const scripts=['world','habitat','senses','labor','locomotion','population','workshop']
const code=scripts.map(name=>fs.readFileSync(path.resolve(__dirname,'../web/'+name+'.js'),'utf8')).join('\n;\n')
const load=new Function('THREE','FLYCRAFT_HEADLESS','document','addEventListener','Math','onresize','onkeydown','startCount',code+`
 return {
  configure(options){
   for(const key of ['workScale','recovery','swing','flightPerCell']){
    if(options[key]!==undefined)laborRules[key]=options[key]
   }
  },
  rules:laborRules,
  workbench:{changeWaterCell,settleWater,twoSources,editCell,waterSpot,bucketFill,showHeld,syncHeld,fly,heldKinds,natural,energyCost:laborRules.flightPerCell,economy,strike,startTask,workTick,work,workNames,energy:()=>energy,injury:t=>hurt=t,stamina:e=>energy=e,here:()=>columns.get(key(x,z)),craft,container,fireKiln,install,processWorld},
  start(slots,capacity,f){
   neural=f;startPopulation(slots,false,capacity)
  },
  step:populationStep,
  stats:()=>({
   economy,economyProfile:laborRules.version,seconds:+age.toFixed(2),live:colony.filter(p=>p.body.hp>0).length,
   species:[0,1,2,3].map(k=>colony.filter(p=>p.info.species===k&&p.body.hp>0).length),
   maxGen:Math.max(...colony.map(p=>p.info.gen)),eggs:eggList.length,
   carrying:colony.filter(p=>p.body.hp>0&&p.body.court.gravid).length,
   secreting:colony.filter(p=>p.body.hp>0&&p.body.court.secretion>0).length,
   matingOpen:colony.filter(p=>p.body.hp>0&&p.body.court.openTicks>0).length,
   pairs:pendingPairs.length,contactTicks,longestContact,conceptions:breeding,hatched:family.size-startCount,
   food:{...foodLedger,stock:fruits.reduce((n,f)=>n+f.userData.portions,0),growing:sprouts.length,crops:farmProduced},
   enclosed:fieldTrace.enclosed,maxEnclosed:fieldTrace.maxEnclosed,fences:fences.size,gates:gates.size,openGates:[...gates].filter(c=>c.gate.open).length,metrics:{...ecologyLog}
  }),
  drain:()=>fieldTrace.events.splice(0),
  workEvents:()=>laborEvents.splice(0),
  gateProbe:async (tick)=>{
   // Diagnostic only. No change to the freely moving world or motor decoder.
   const eyeInput=sense()
   signal=await tick(eyeInput)
   action=decode(signal.motor)
   return operateGate(action)
  },
  bodies:()=>colony,
  environment:{deposit,depositMeat,trees,leaveGoods,nearGoods,pickupGround,dropHand,heldKind,fieldTrace,operateGate,fitGate,decode,position(u,v,bearing){x=u;z=v;angle=bearing;y=ground(u,v)+1.2},cells:columns,animals,fruits,foodLedger,advanceFood,eatFruit,fruit,makeFence,placeFence,removeFence,fenceBetween,forage,grow,sow,available,clearSite,
    kit:()=>pack,seed(n){seeds=n},time(t){age=t},getFenceCount:()=>fences.size},

 }
`)
function world(seed,initial){
 const noop=()=>{}
 const node={getContext:()=>({fillRect:noop}),classList:{toggle:noop}}
 const doc={getElementById:()=>node,createElement:()=>node}
 const math=Object.create(Math)
 math.random=rng(seed^0x9f37)
 return load(THREE,true,doc,noop,math,null,null,initial)
}
async function simulate(gpu,pop,seed,options={}){
 let tick=0
 await gpu.reset(seed)
 const sim=world(seed,pop.slots.length)
 sim.configure(options)
 sim.start(pop.slots,pop.capacity,list=>neuralStep(gpu,pop,list,tick++))
 return sim
}
module.exports={world,simulate}
