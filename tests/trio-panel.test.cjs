const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const {names,labels,collect}=require('../scripts/behavior-distribution.cjs')
const root=__dirname+'/../runs/independent/panel/'
const script=fs.readFileSync(root+'index.html','utf8').split('<script>')[1].split('</script>')[0]
const routes=['general','staged','explore']
function panel(trio){
 const nodes={},get=id=>nodes[id]??={selectedIndex:0,replaceChildren(...items){this.length=items.length},add(o){this.value??=o.key},click(){},append(){}}
 let download
 const ctx={trio,location:{hash:''},document:{body:{style:{setProperty(){}}},getElementById:get,createElement:()=>get('anchor'),head:{append(){}}},Option:class{constructor(t,k){this.key=k}},Blob,URL:{createObjectURL(b){download=b;return 'blob:test'}},setInterval(){},setTimeout(){}}
 ctx.window=ctx
 vm.runInNewContext(script,ctx)
 return {ctx,get,async open(i){
  ctx.location.hash='#'+routes[i];ctx.onhashchange()
  assert.match(ctx.document.title,new RegExp('ABC'[i]+' · '))
  assert.equal((get('bars').innerHTML.match(/<i style/g)||[]).length,32)
  const k=get('action').value,m=get('metric').value,n=get('period').selectedIndex
  const x=trio.worlds[i],a=x.data[n][k][m]
  assert.equal(a.mean,a.values.reduce((t,v)=>t+v,0)/32)
  assert.ok(get('grid').innerHTML.includes('<td>'+names[k]+'</td><td>'+a.total+'</td><td>'+a.mean.toFixed(2)+'</td>'))
  get('export').onclick()
  assert.ok(get('anchor').download.includes(routes[i]))
  const rows=(await download.text()).trim().split('\n').slice(1)
  assert.equal(rows.length,Object.keys(names).length*32)
  for(const line of rows){
   const [route,,,j,id,key,,v]=line.split(',')
   assert.equal(route[0],'ABC'[i]);assert.equal(id,x.ids[j-1])
   assert.equal(+v,x.data[n][Object.keys(names).find(t=>names[t]===key)][m].values[j-1])
  }
 }}
}
function fixture(){
 const worlds=routes.map((title,i)=>{
  const ids=Array.from({length:32},(_,j)=>title+j)
  const row=Object.fromEntries(Object.keys(names).map(k=>[k,Object.fromEntries(Object.keys(labels).map(m=>[m,ids.map((_,j)=>j+i)]))]))
  const r={first:1,ids,rows:[row]}
  return {title,ids,completed:1,data:[0,10,1].map(n=>collect(r,n).metrics)}
 })
 return {base:0,end:100,roundSeconds:300,roundTicks:6000,worlds,names,labels,time:new Date().toISOString()}
}
async function verify(data){
 const {ctx,get,open}=panel(data)
 for(let i=0;i<3;i++){
  await open(i)
  get('period').selectedIndex=i;get('metric').value=Object.keys(labels)[i];get('action').value=['sow','place','eat'][i]
  ctx.document.onchange()
 }
 for(let i=0;i<3;i++){await open(i);assert.equal(get('period').selectedIndex,i);assert.equal(get('action').value,['sow','place','eat'][i])}
}
test('route table, distribution, filters and CSV',()=>verify(fixture()))
if(process.env.FLYCRAFT_PANEL_LIVE==='1')test('local snapshot',()=>verify(JSON.parse(fs.readFileSync(root+'trio-away.js','utf8').slice(12,-1))))
