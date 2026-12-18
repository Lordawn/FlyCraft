'use strict'
const {assertMotorOnly}=require('../web/brain.js')
const actionNames={call:"secrete",accept:"matingOpen",reject:"matingClose"}
const names=('left right wing hit eat dig place lift call accept lay reject collect chop wood stone ore carry dismantle store withdraw water smelt pottery unload kiln bucket chest fence install gate open close buildFence sow harvest irrigate reverse descend rest drink defend').split(' ')
const id=Object.fromEntries(names.map((k,i)=>[k,i+1]))
const channels=Object.fromEntries(names.map(k=>[k,[id[k]]]))
Object.assign(channels,{store:[id.store,id.withdraw],hinge:[id.open,id.close],ignite:[id.smelt,id.pottery],contact:[id.accept],mating:[id.accept],hatch:[id.accept,id.lay],death:Object.values(id)})
module.exports={actionNames,channels,names,id}
