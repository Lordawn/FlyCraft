'use strict'
;(()=>{
const $=id=>document.getElementById(id),routes=['general','staged','explore'],title=['A · 综合训练','B · 分阶段拾放','C · 自主探索']
const tab=()=>Math.max(0,routes.indexOf(location.hash.slice(1)))
const presets={'生存':['eat','death','bat','starve'],'拾放':['carry','place'],'进食':['eat','paidMeals','heldEaten'],'繁殖':['pregnancies','lay','born'],'防御':['hit','defend','bat'],'农业':['sow','irrigate','gatherCrop'],'采集与拾取':['gatherTotal','carry','place'],'资源来源':['gatherSoil','gatherStone','gatherOre','gatherTree'],'初级加工':['makeChisel','sawBoard','splitRod','carveTable'],'生产':['placeSurface','assemble','ignite','unload'],'行为链':['pickupMeal','pickupProcess','processPickup','toolCarve'],'农业与制造链':['seedHarvest','fillIrrigate','materialAssembly','assemblyPickup'],'存取':['store','withdraw','fill','pour'],'死因':['bat','starve','rabbit','fly'],'强化':['positive','negative'],'自选':[]}
const options=['进食','拾放','防御'].map(p=>({segment:0,kind:'executions',smooth:0,axis:0,preset:p,keys:[...presets[p]]}))
const palette=['#6be8cf','#ffbc62','#aeabff','#ff819f']
const sum=a=>a.reduce((s,v)=>s+v,0),fmt=v=>v==null?'—':Number(v.toFixed(2)).toLocaleString('zh-CN')
const selected=()=>options[tab()]
const get=()=>window.flyTrends?.[routes[tab()]]
function list(id,entries,value){
 const s=$(id);s.replaceChildren(...Object.entries(entries).map(([k,v])=>new Option(v,k)));s.value=value
}
function names(d,o){return o.kind==='executions'?{...d.names,...d.extra,...d.events}:o.kind==='covered'?{...d.names,...d.extra}:d.names}
function blocks(d,o){return o.segment===2?d.blocks:[d.blocks[1-o.segment]]}
function series(rows,key,metric,size){
 const raw=rows.map(r=>r.values[metric][key])
 return raw.map((_,i)=>sum(raw.slice(Math.max(0,i+1-size),i+1))/Math.min(i+1,size))
}
function drawTrend(){
 const o=selected(),d=get(),i=tab()
 $('trendTitle').textContent=title[i]+' · 逐轮行为趋势'
 $('trendDownload').disabled=true
 for(const id of ['plot','probe','trendSummary','trendNote','legends'])$(id).replaceChildren()
 if(!d){$('lag').textContent='等待读取本路线数据';return}
 const all=names(d,o)
 o.keys=o.keys.filter(k=>all[k]);if(!o.keys.length)o.keys=['eat']
 list('kind',d.metricNames,o.kind)
 list('preset',Object.fromEntries(Object.entries(presets).filter(([k,a])=>!a.length||a.some(q=>all[q])).map(([k])=>[k,k])),o.preset)
 list('extra',{'':o.keys.length>=4?'请先移除一项':'选择行为…',...Object.fromEntries(Object.entries(all).filter(([k])=>!o.keys.includes(k)))},'')
 $('extra').disabled=o.keys.length>=4
 for(const id of ['segment','axis','smooth'])$(id).selectedIndex=o[id]
 const rows=blocks(d,o),size=[1,5,10][o.smooth],compare=o.segment===2
 const cur=d.blocks[1].length,done=window.trio?.worlds[i]?.completed
 $('lag').textContent=done>cur+d.base?'趋势数据更新至第 '+(d.base+cur)+' 轮，监控已到第 '+done+' 轮。':''
 o.keys.forEach((k,j)=>{
  const b=document.createElement('button');b.style.setProperty('--series',palette[j]);b.textContent='● '+all[k]+(o.keys.length>1?'  ×':'')
  b.onclick=()=>{if(o.keys.length>1){o.keys.splice(j,1);o.preset='自选';drawTrend()}}
  $('legends').append(b)
 })
 const count=Math.max(...rows.map(r=>r.length)),origin=compare?1:d.base+1-o.segment*100
 if(!count){$('probe').textContent='当前批次尚无已完成轮次';return}
 $('trendDownload').disabled=false
 const lines=rows.flatMap((block,b)=>o.keys.map((key,j)=>({key,b,color:palette[j],y:series(block,key,o.kind,size)})))
 const scale=v=>o.axis?Math.log1p(v):v,back=v=>o.axis?Math.expm1(v):v
 const high=Math.max(1,...lines.flatMap(s=>s.y))
 const gap=Math.pow(10,Math.floor(Math.log10(high/4)))
 const top=o.axis?scale(high)*1.05:Math.ceil(high/(4*gap))*gap*4
 const W=Math.max(320,$('plot').clientWidth||960),H=290,L=62,R=W-18,T=15,B=255
 const span=compare||o.segment!==0?100:Math.min(100,Math.max(10,Math.ceil(count/10)*10))
 const X=j=>L+(R-L)*j/(span-1),Y=v=>B-(B-T)*scale(v)/top
 let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="逐轮趋势，横轴轮次，纵轴'+d.metricNames[o.kind]+'">'
 const text=(x,y,v,a='middle')=>'<text x="'+x+'" y="'+y+'" fill="#a8becd" text-anchor="'+a+'" font-size="12">'+v+'</text>'
 for(let j=0;j<=4;j++){
  const y=B-(B-T)*j/4
  svg+='<path d="M'+L+' '+y+'H'+R+'" stroke="#334c5d"/>'+text(L-8,y+4,fmt(back(top*j/4)),'end')
 }
 const step=Math.max(1,Math.ceil(span/Math.max(2,Math.floor((W-L)/64))))
 for(let j=0;j<span-1-step*.45;j+=step)svg+=text(X(j),B+22,origin+j)
 svg+=text(X(span-1),B+22,origin+span-1)
 for(const l of lines){
  if(!l.y.length)continue
  const pts=l.y.map((v,j)=>X(j)+','+Y(v)).join(' ')
  svg+='<polyline fill="none" stroke="'+l.color+'" stroke-linejoin="round" stroke-width="2.2" '+(compare&&l.b<1?(l.b===5?'opacity=".9" stroke-dasharray="2 2 2 6"':l.b===4?'opacity=".9" stroke-dasharray="4 3"':l.b===3?'opacity=".9" stroke-dasharray="12 5"':l.b===2?'opacity=".9" stroke-dasharray="8 3 2 3"':l.b===0?'opacity=".6" stroke-dasharray="2 4"':'opacity=".8" stroke-dasharray="8 4"'):'')+' points="'+pts+'"/>'
  const last=l.y.length-1
  svg+='<circle cx="'+X(last)+'" cy="'+Y(l.y[last])+'" r="3.5" fill="'+l.color+'"/>'
 }
 $('plot').innerHTML=svg+'<path id="cursorLine" stroke="#bbcbd5" stroke-dasharray="3 4"/></svg>'
 let cursor=rows.at(-1).length-1
 function inspect(j){
  cursor=Math.min(count-1,Math.max(0,j))
  $('cursorLine').setAttribute('d','M'+X(cursor)+' '+T+'V'+B)
  $('probe').innerHTML=rows.map((block,b)=>{
   const r=block[cursor];if(!r)return '本批该轮尚未完成'
   return '第 '+r.n+' 轮　'+r.scene+' L'+r.level+'　'+fmt(r.speed)+'×　'+lines.filter(l=>l.b===b).map(l=>'<span style="color:'+l.color+'">'+all[l.key]+' '+fmt(l.y[cursor])+(size===1?'':'（原值 '+r.values[o.kind][l.key]+'）')+'</span>').join('　')
  }).join('<br>')
 }
 const plot=$('plot');plot.tabIndex=0
 plot.onpointermove=plot.onpointerdown=e=>{const box=plot.getBoundingClientRect();inspect(Math.round(((e.clientX-box.left)*W/box.width-L)*(span-1)/(R-L)))}
 plot.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(cursor+(e.key==='ArrowLeft'?-1:1))}}
 inspect(cursor)
 const amount=compare?Math.min(...rows.map(b=>b.length)):count
 $('trendSummary').innerHTML='<table><tr><th>行为 · 原值</th><th>统计轮次</th><th>合计</th><th>轮均</th><th>峰值</th><th>非零轮数</th></tr>'+lines.map(l=>{
  const a=rows[l.b].slice(0,amount),v=a.map(r=>r.values[o.kind][l.key])
  return !v.length?'':'<tr><td>'+all[l.key]+'</td><td>'+a[0].n+'–'+a.at(-1).n+'</td><td>'+fmt(sum(v))+'</td><td>'+fmt(sum(v)/amount)+'</td><td>'+fmt(Math.max(...v))+'</td><td>'+v.filter(Boolean).length+' / '+amount+'</td></tr>'
 }).join('')+'</table>'
 $('trendNote').textContent=(compare?'点线上一批，实线本批。表格只比较两批各自前 '+amount+' 轮。':'仅绘制已完成轮次，横轴为实际轮号。')+' 悬停、点按或左右键查看场景与计数。均线按本批已有轮次向前计算。'+(o.kind==='covered'?'覆盖合计为个体轮次。':'')+' 受孕次数按配对计，受孕参与按双方计。运动按意图步，交配开关及分泌按启动次数。'
}
function download(){
 const d=get(),o=selected(),all=names(d,o),lines=['路线,百轮区间,轮次,场景,等级,模拟倍速,指标,行为,原始数值']
 for(const b of blocks(d,o))for(const r of b)for(const k in all)lines.push([title[tab()],(Math.ceil(r.n/100)*100-99)+'–'+Math.ceil(r.n/100)*100,r.n,r.scene,r.level,r.speed.toFixed(3),d.metricNames[o.kind],all[k],r.values[o.kind][k]].join(','))
 const a=document.createElement('a');a.download='FlyCraft-'+d.key+'-'+$('segment').value+'-'+o.kind+'.csv'
 a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('trendDownload').onclick=download
$('trends').onchange=e=>{
 e.stopPropagation()
 const id=e.target.id,o=selected(),v=e.target.value
 if(id==='kind'){o.kind=v;o.preset='自选'}
 else if(id==='extra'){if(v&&o.keys.length<4)o.keys.push(v);o.preset='自选'}
 else if(id==='preset'){o.preset=v;if(presets[v].length)o.keys=[...presets[v]]}
 else o[id]=e.target.selectedIndex
 drawTrend()
}
let prev='',resize
function refresh(){
 const k=routes[tab()],s=document.createElement('script');s.src='trend-away-'+k+'.js?'+Date.now()
 s.onload=()=>{s.remove();if(k!==routes[tab()])return
 const sign=k+get()?.sampled+window.trio?.worlds[tab()]?.completed
 if(sign!==prev){prev=sign;drawTrend()}}
 s.onerror=()=>{s.remove();if(k===routes[tab()]){prev='';$('lag').textContent='趋势文件无法读取，请检查本地数据采集器。'}}
 document.head.append(s)
}
window.addEventListener('hashchange',()=>{prev='';drawTrend();refresh()})
window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(drawTrend,150)})
drawTrend();refresh();setInterval(refresh,10000)
})()
