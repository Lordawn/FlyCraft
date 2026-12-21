'use strict'
const fs=require('node:fs'),path=require('node:path')
process.chdir(path.join(__dirname,'..'))
delete process.env.FLY_ISOLATED
const {home,out,stop}=require('../training/independent/cycle.cjs')
function status(){
 const file=out+'/batch.json'
 const b=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{state:'not-started',completed:0,rounds:100}
 let controller=false
 if(b.pid&&['training','loading','evaluating','committed'].includes(b.state)){
  try{process.kill(b.pid,0);controller=true}catch(e){if(e.code!=='ESRCH')throw e}
 }
 return {home,state:b.state,completed:b.completed,end:b.rounds,started:fs.existsSync(home+'/initial/ready.json'),controller,stopped:fs.existsSync(stop)||fs.existsSync(out+'/pause'),deathPenalty:false,negativeB:false}
}
if(process.argv[2]==='status')console.log(JSON.stringify(status(),null,2))
else if(process.argv[2]==='review')require('../training/independent/report.cjs').report(status().end)
else throw Error('Use status or review')
