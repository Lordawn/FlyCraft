'use strict'
const fs=require('fs'),assert=require('assert/strict')
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r','')
const k=process.argv[2],base='../'+k+'/',work=k==='general'?'../general/':base
assert(['general','staged'].includes(k))
let s=['../course/funnel.h','shared.h',base+'core.cu',work+'work.cu',base+'scenes.cu',base+'body.cu',work+'probe.cu',base+'neural.cu',work+'tests.cu',base+'vision.cu',base+'atmosphere.cu',base+'delta.cu'].map(read).join('\n')
function replace(a,b){assert(s.includes(a),a);s=s.replaceAll(a,b)}
// Positive behaviour scaling only. Death remains a separate event.
replace('if(10*n>=3*total)return 0.;','if(4*n>=total)return 0.;')
replace('R u=fmin(1.,R(3*total-10*n)/total);','R u=fmin(1.,R(5*total-20*n)/total);')
// Count deaths as completed events, but do not queue any synaptic credit.
replace('if(kind==HIT&&a.paired)', 'if(kind==DEATH)return;\n if(kind==HIT&&a.paired)')
replace('R gain=kind==DEATH?-.012:.006*','R gain=.006*')
fs.writeFileSync('kernel.cu',s)
