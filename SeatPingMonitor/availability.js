function borderState(color){
 const rgb=color?.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*1)?\)$/)
 if(!rgb)return
 const [,r,g,b]=rgb.map(Number)
 if(g>100&&g>r+35&&g>b+15)return 'Available'
 if(r>=200&&g>=110&&g<225&&b<95&&r>g+15)return 'Filling fast'
}
function readChip(node){
 const signals=new Set()
 let grey=false,explicit=null
 for(let el=node;el&&el!==document.body;el=el.parentElement){
  const text=el.innerText||''
  if(text.length>160||(text.match(/\d+:\d+\s*[ap]m/ig)||[]).length>1||/cancell/i.test(text))break
  const label=[text,el.getAttribute('aria-label'),el.title,el.getAttribute('data-status'),el.getAttribute("data-availability"),el.className].join(' ').replace(/[-_]/g,' ')
  if(el.matches(':disabled,[aria-disabled=true]')||/\b(sold ?out|house ?full|unavailable|not available|disabled|closed)\b/i.test(label))return 'Unavailable'
  if(/\b(fast ?filling|filling ?fast|almost full)\b/i.test(label))explicit='Filling fast'
  else if(/\bavailable\b/i.test(label))explicit='Available'
  const styles=[getComputedStyle(el)]
  if(typeof window!=='undefined'){
   for(const pseudo of ['::before','::after']){
    const style=getComputedStyle(el,pseudo)
    if(style.content && !['normal','none'].includes(style.content))styles.push(style)
   }
  }
  for(const css of styles){
   for(const side of ['Left','Top','Right','Bottom']){
    if(!(parseFloat(css['border'+side+'Width'])>0))continue
    const color=css['border'+side+'Color']
    const state=borderState(color)
    if(state)signals.add(state)
    else if(/^rgb\((\d+),\s*\1,\s*\1\)$/.test(color))grey=true
   }
   const accent=borderState(css.backgroundColor)
   if(accent)signals.add(accent)
  }
 }
 return explicit||(signals.size===1?[...signals][0]:!signals.size&&grey?'Grey':'Unknown')
}
function availability(shows,diagnostics={}){
 const result=Object.fromEntries(shows.map(k=>[k,'Unknown']))
 const seen=new Set()
 const cinemas=new Set()
 const byTime=new Map()
 for(const key of shows){
  const time=key.slice(-8)
  const cinema=key.slice(0,-8).toLowerCase()
  cinemas.add(cinema)
  if(!byTime.has(time))byTime.set(time,[])
  byTime.get(time).push({key,cinema})
 }
 const time=/\b(0?[1-9]|1[012]):([0-5]\d)\s*([ap])\.?m\.?\b/ig
 const times=el=>[...(el.innerText||'').matchAll(time)]
 for(const node of document.querySelectorAll('a,button,div,span,p,time,strong,li,label,h5,h6')){
  if(node.textContent.length>200||!node.textContent.includes(':')||!node.getClientRects().length)continue
  const matches=times(node)
  if(matches.length!==1||[...node.children].some(c=>times(c).length))continue
  const match=matches[0]
  const hh=Number(match[1])%12+(match[3].toUpperCase()==='P'?12:0)
  const suffix=' | '+String(hh).padStart(2,'0')+':'+match[2]
  const candidates=byTime.get(suffix)
  if(!candidates)continue
  for(let box=node;box&&box!==document.body;box=box.parentElement){
   const text=(box.innerText||'').replace(/\s+/g,' ').toLowerCase()
   const keys=candidates.filter(({cinema})=>text.includes(cinema))
   if(!keys.length)continue
   if(keys.length!==1||[...cinemas].filter(name=>text.includes(name)).length!==1)break
   const {key}=keys[0],state=readChip(node)
   const conflict=seen.has(key)&&result[key]!==state
   result[key]=conflict?'Unknown':state
   if(result[key]==='Unknown')diagnostics[key]=conflict?'Conflicting labels':'No recognised availability marker'
   seen.add(key)
   break
  }
 }
 for(const key of shows)if(!seen.has(key))diagnostics[key]='Could not match time to cinema'
 return result
}
function transition(previous,current){
 const known={...previous},opened=[]
 for(const [key,state] of Object.entries(current)){
  if(state==='Unknown')continue
  if(['Grey','Unavailable'].includes(previous[key])&&['Available','Filling fast'].includes(state))opened.push(key)
  known[key]=state
 }
 return {known,opened}
}

