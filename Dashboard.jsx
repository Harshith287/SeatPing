import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
const palette={'Available':'#73efbe','Filling fast':'#ffc260','Grey':'#bcc1cc','Unavailable':'#ff929e','Unknown':'#c4b3ff'}
const css=`
:host{display:block;margin:22px 0;color:#fafafa;font:14px/1.45 "Segoe UI",sans-serif}
section{background:linear-gradient(112deg,#122620,#14161b 60%);border:1px solid #33453f;border-radius:20px;padding:clamp(15px,3vw,28px)}
header,nav,article,aside{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,aside{justify-content:space-between}
small{color:#73efbe;letter-spacing:.12em;font-weight:700}h2{font-size:23px;letter-spacing:-.6px;margin:6px 0}
p{color:#bec4cc;margin:5px 0}a{color:#73efbe;text-decoration:none;font-weight:600}
nav{margin:18px 0}button,input{font:inherit;color:inherit;border:1px solid #41484c;background:#161a20;border-radius:10px;padding:8px 12px}
button{cursor:pointer;color:var(--tone)}button[aria-pressed=true],button:hover{border-color:currentColor;background:#293332}
input{width:min(100%,245px);box-sizing:border-box}article{border-top:1px solid #30363a;padding:14px 0}
b{flex:1 1 220px}div.times{flex:2 1 310px;display:flex;flex-wrap:wrap;gap:6px}
span{font-variant-numeric:tabular-nums;color:var(--tone);padding:5px 9px;background:#0e1015;border:1px solid color-mix(in srgb,var(--tone) 35%,transparent);border-radius:7px}
summary{cursor:pointer;color:#73efbe;padding-top:10px}
`
function Panel(){
 const [data,setData]=useState(null),[filter,choose]=useState('All'),[expanded,expand]=useState(false),[query,search]=useState(''),[now,tick]=useState(Date.now())
 useEffect(()=>{
  let version=0
  async function update(){
   const n=++version
   const next=await chrome.storage.local.get(['current','checked','diagnostics','BMSStatus'])
   if(n===version){setData(next);tick(Date.now())}
  }
  update()
  chrome.storage.onChanged.addListener(update)
  const t=setInterval(()=>tick(Date.now()),15000)
  return ()=>{clearInterval(t);chrome.storage.onChanged.removeListener(update)}
 },[])
 if(!data)return null
 const entries=Object.entries(data.current||{}).sort()
 const groups=new Map()
 for(const [key,state] of entries){
  const [venue,time]=key.split(' | ')
  if((filter!=='All'&&state!==filter)||!venue.toLowerCase().includes(query.trim().toLowerCase()))continue
  if(!groups.has(venue))groups.set(venue,[])
  groups.get(venue).push({key,time,state})
 }
 const stale=now-data.checked>390000||data.BMSStatus==='Stopped'
 return <section aria-label="BookMyShow availability"><style>{css}</style>
 <header><div><small>BOOKMYSHOW / HYDERABAD</small><h2>Avengers: Doomsday</h2>
 <p>Thu, 17 Dec 2026 &middot; English 3D &middot; {entries.length? (stale?'Last saved':'Checked')+' '+new Date(data.checked).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'Awaiting scan'}</p></div>
 <a href="https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/et00526289/20261217?date=20261217" target="_blank" rel="noreferrer">Open BookMyShow &nearr;</a></header>
 {!entries.length?<p>{data.BMSStatus||'Start BMS only in SeatPing Monitor to see showtimes.'}</p>:<>
 {stale&&<p>Saved snapshot. Check that SeatPing Monitor is running.</p>}
 <nav>{['All',...Object.keys(palette)].map(s=><button key={s} style={{'--tone':palette[s]||'#fff'}} aria-pressed={filter===s} onClick={()=>choose(s)}>{s} &nbsp;{entries.filter(([,v])=>s==='All'||s===v).length}</button>)}</nav>
 <aside><input aria-label="Find a cinema" placeholder="Find a cinema" value={query} onChange={e=>search(e.target.value)}/><p>{groups.size} cinemas &middot; Times in IST</p></aside>
 <p>Grey shows may be disabled. Unknown shows need a manual check.</p>
 {Array.from(groups,([venue,rows],i)=><article key={venue}><b>{venue}</b><div className="times">{rows.map(({key,time,state})=><span key={key} style={{'--tone':palette[state]}} title={state} aria-label={time+' '+state}>{time}</span>)}</div></article>).slice(0,filter==='All'&&!query&&!expanded?4:undefined)}
 {filter==='All'&&!query&&groups.size>4&&<button style={{'--tone':'#73efbe'}} onClick={()=>expand(!expanded)}>{expanded?'Show fewer cinemas':'Show all cinemas'}</button>}
 {!groups.size&&<p>No matching shows.</p>}
 {Object.keys(data.diagnostics||{}).length>0&&<details><summary>Why some shows are unknown</summary>{Object.entries(data.diagnostics).map(([key,reason])=><p key={key}>{key} &mdash; {reason}</p>)}</details>}
 </>}</section>
}
let panelRoot,container
function mount(){
 if(container&&!container.isConnected){panelRoot.unmount();container=null}
 const bar=document.querySelector('#root main .bar')
 if(!bar){container?.remove();return}
 if(container)return
 const host=document.createElement('div')
 host.id='seatping-monitor'
 bar.before(host)
 container=host
 panelRoot=createRoot(host.attachShadow({mode:'open'}))
 panelRoot.render(<Panel/>)
}
if(['8787','5173','5174'].includes(location.port)&&document.title.includes('SeatPing')){
 mount()
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true})
}


