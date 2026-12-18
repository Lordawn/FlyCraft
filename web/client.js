async function cudaBrain(){
 async function send(route,obj){
  const res=await fetch('/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj),signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error(res.status===409?'会话已重置，请刷新页面':'CUDA 后端错误 '+res.status)
  return res.json()
 }
 const {session,demo,device,slots,capacity,frozen,trained}=await send('init',{})
 const label=document.getElementById('backend')
 label.textContent='CUDA · FP64 · '+device.replace('NVIDIA GeForce ','')
 label.style.color='#bdfa85'
 if(slots){
  startPopulation(slots,frozen,capacity)
  if(demo){
   document.title='FlyCraft · 十蝇溪谷'
   document.querySelector('header small').textContent='十蝇溪谷 · 自由演化'
   const start=$('pause')
   const reset=document.createElement('button')
   reset.textContent='重新开局';reset.title='重新投放 5 雄 5 雌'
   reset.onclick=()=>{if(confirm('结束当前世界并重新投放 10 只果蝇？'))location.reload()}
   $('speed').after(reset)
   const hudDemo=populationHud
   populationHud=()=>{
    hudDemo()
    const label=$('pairing')
    label.textContent=label.textContent.replace('交配开放','成年').replace(' · 分泌信息素','')+' · '+(court.openTicks?'开放':'关闭')+' / '+(court.secretion?'分泌中':'未分泌')
   }
   const initStep=populationStep
   populationStep=async()=>{
    await initStep()
    populationStep=initStep
    paused=true;start.textContent='▶　开始';start.classList.add('on')
    start.addEventListener('click',()=>{start.classList.remove('on');$('msg').hidden=true},{once:true})
    message('按空格开始 · 点击编号切换果蝇 · 拖动旋转视角')
   }
  }
  if(trained)return trainedObserver(trained,session,send)
  const card=document.createElement('div')
  card.id='development'
  card.style.cssText='font-size:11px;color:#9bddff;text-align:center;margin-top:5px'
  $('pairing').after(card)
  function refresh(){
   const d=colony[focusSlot].info.development
   card.textContent=d?'出生扰动 · '+(d.gates?'Pulse':d.bits+' bit')+'　'+d.pattern.slice(0,12)+'　✓':'原始接线 · 无出生扰动'
   card.title=d?'权重 '+d.weights+' · 阈值 '+d.thresholds+(d.gates?' · 有效连接 ':' · 换边 ')+d.edges+' · GPU 逐项验证通过':''
   if(d&&!$('family').hidden&&!$('devDetails')){
    const info=document.createElement('div')
    info.id='devDetails'
    if(d.gates){
     const {weight,threshold,topology}=d.gates
     const {add,remove,reverse,swap}=d.operations
     info.innerHTML='<p>出生时有效连接　'+d.edges.toLocaleString()+' 条</p>'+
      '<p>调权 '+d.weights+'　调阈 '+d.thresholds+'　新增 '+add+'　删除 '+remove+'</p>'+
      '<p>反向 '+reverse+'　交换 '+swap+' 对　'+(d.config.inherit?'遗传门槛':'固定门槛')+'</p>'+
      '<small>权重 / 阈值 / 拓扑　'+[weight,threshold,topology].map(t=>t.toFixed(4)).join(' / ')+'</small>'
    }else info.innerHTML='<p>出生扰动 · 权重 '+d.weights+'　阈值 '+d.thresholds+'　换边 '+d.edges+'</p><small>分箱 '+d.bins.join(' ')+'</small>'
    $('family').prepend(info)
   }
  }
  refresh();setInterval(refresh,250)
 }
 let step=0
 setInterval(()=>{if(paused||!hp)send('alive',{session}).catch(()=>{})},30000)
 return async s=>send('tick',{session,step:step++,s})
}

// Frozen deployment only. This branch never sends rewards or writes a model.
function trainedObserver(run,session,send){
 const revivals=Array(colony.length).fill(0)
 let step=0,discarded=0
 $('pedigree').hidden=true
 document.querySelector('header small').textContent='FlyCraft · 训练后冻结观察'
 const oldHud=populationHud
 populationHud=()=>{
  oldHud()
  const slot=colony[focusSlot].info
  $('lineage').textContent='冻结复测 · #'+slot.id+sexMark(slot)
  $('stats').textContent='已调权 '+slot.trained.changed.toLocaleString()+'　复活 '+revivals[focusSlot]+'　完成孵化 '+discarded
  $('stats').title=run+' · '+slot.trained.time+' 模拟秒 · '+slot.trained.hash
 }
 const previousStep=populationStep
 populationStep=async()=>{
  await previousStep()
  for(const p of colony)if(!p.body.hp){
   const i=p.info.slot
   revivals[i]++
   const u=round(Math.random()*54-27),v=round(Math.random()*54-27)
   p.info.ended=undefined
   p.body=structuredClone(founderState)
   Object.assign(p.body,{x:u,z:v,y:ground(u,v)+1.65,angle:Math.random()*2*PI})
  }
  useBody(focusSlot)
 }
 populationHud()
 setInterval(()=>{if(paused)send('alive',{session}).catch(()=>{})},30000)
 return async list=>{
  list.forEach((s,i)=>{if(s)s.life.revivals=revivals[i]})
  const result=await send('tick',{session,step:step++,s:list})
  discarded=result.discarded
  return result
 }
}
