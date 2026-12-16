import {useEffect,useState} from 'react'
export const preview=location.protocol==='file:'||import.meta.env.DEV
export const date=t=>new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'
export const language=info=>info.match(/English|Telugu|Tamil|Hindi|Malayalam|Kannada|Bengali|Marathi|Punjabi/i)?.[0]||''
export const pretty=(d,year=false)=>d?new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:year?'numeric':undefined,timeZone:'UTC'}):'Show listed'
export const clean=info=>info.replaceAll(' | ','  ·  ')
export function useCalendar(){
 const [catalog,setCatalog]=useState({rows:[]})
 const [now,setNow]=useState(Date.now)
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
  window.receiveCatalog=p=>{
   if(!p?.rows?.length||!Date.parse(p.checked))return
   setCatalog(old=>!old.checked||Date.parse(p.checked)>Date.parse(old.checked)?p:old)
   setFailed(false)
  }
  function load(){
   setNow(Date.now())
   const el=document.createElement('script')
   el.src='./catalog.js?v='+Date.now()
   el.onload=()=>el.remove()
   el.onerror=()=>{setFailed(true);el.remove()}
   document.head.append(el)
  }
  load()
  const timer=setInterval(load,60000)
  const resume=()=>{if(!document.hidden)load()}
  document.addEventListener('visibilitychange',resume)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',resume);delete window.receiveCatalog}
 },[])
 const stamp=catalog.checked?(now-Date.parse(catalog.checked)>93600000?'Refresh overdue · ':'')+'Listings checked '+date(catalog.checked):'Loading calendar…'
 return {rows:catalog.rows,now,stamp:failed?(catalog.checked?stamp+' · Reload failed':'Catalog unavailable'):stamp}
}
export function useInventory(){
 const [data,setData]=useState({shows:{},events:[],filter:''})
 const [status,setStatus]=useState(preview?'Local preview · Inventory feeds disconnected':'Connecting…')
 useEffect(()=>{
  if(preview)return
  let seen
  const source=new EventSource('/stream')
  source.onmessage=m=>{
   const db=JSON.parse(m.data)
   setData(db);setStatus('Local server connected')
   const fresh=db.events.filter(e=>seen&&!seen.has(e.id))
   seen=new Set(db.events.map(e=>e.id))
   if(window.Notification?.permission==='granted')for(const e of fresh)new Notification('SeatPing',{body:e.text,tag:e.id})
  }
  source.onerror=()=>setStatus('Disconnected · retrying')
  return ()=>source.close()
 },[])
 return {data,status}
}
export function movies(rows,shows,now){
 const list=new Map(rows.map(r=>[r[0].toLowerCase(),[...r]]))
 for(const s of Object.values(shows)){
  if(Date.parse(s.start)<=now)continue
  const key=s.movie.toLowerCase()
  if(!list.has(key))list.set(key,[s.movie,null,'Show reported by feed'])
  list.get(key)[s.source==='District'?3:4]=s.url
 }
 const today=new Date(now+19800000).toISOString().slice(0,10)
 const sorted=[...list.values()].sort(([,a],[,b])=>!a||!b?Number(!!a)-Number(!!b):a<=today&&b<=today?b.localeCompare(a):a<=today?1:b<=today?-1:a.localeCompare(b))
 return {sorted,today}
}
