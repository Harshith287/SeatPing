import React,{useState,useRef,useEffect} from 'react'
import {Artwork} from './art'
import {venues} from './Preferences'
import {pretty} from './data'

const file=location.protocol==='file:'
const keys={saved:'seatping-watchlist',venues:'seatping-theatres'}
function stored(key){
 try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}
}
async function accountApi(path='',body){
 const res=await fetch('/api/account'+path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
 if(!res.ok)throw Error('Account request failed')
 return res.json()
}
export function useAccount(){
 const [state,setState]=useState({clientId:'',user:null,ready:file})
 const [guest,setGuest]=useState(()=>({saved:stored(keys.saved),venues:stored(keys.venues)}))
 const [error,setError]=useState('')
 const lock=useRef(false)
 const lastEvents=useRef(null)
 useEffect(()=>{
  if(!import.meta.env.DEV||!state.user)return
  const {email,events}=state.user
  const prev=lastEvents.current
  lastEvents.current={email,ids:new Set(events.map(e=>e.id))}
  if(prev?.email===email&&window.Notification?.permission==='granted'){
   for(const e of events)if(e.reportId&&!prev.ids.has(e.id))new Notification('SeatPing',{body:e.text,tag:e.id})
  }
 },[state.user])
 const refresh=async()=>{
  if(file||lock.current)return
  try{
   const data=await accountApi()
   if(!lock.current){setState({...data,ready:true});setError('')}
  }catch{setError('Account server unavailable. Reload to reconnect.')}
 }
 useEffect(()=>{
  if(file)return
  refresh()
  const timer=setInterval(refresh,30000)
  window.addEventListener('focus',refresh)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',refresh)}
 },[])
 const profile=state.user||guest
 async function toggle(kind,value){
  if(lock.current||!state.ready)return
  const items=new Set(profile[kind]),add=!items.has(value)
  if(state.user){
   lock.current=true
   try{setState({...await accountApi('/preferences',{kind,value,add}),ready:true});setError('')}
   catch{setError('Could not save. Check your connection and sign-in status.')}
   finally{lock.current=false}
  }else{
   if(add)items.add(value);else items.delete(value)
   setGuest({...guest,[kind]:[...items]})
   try{localStorage.setItem(keys[kind],JSON.stringify([...items]))}catch{setError('Changes will only last until this page closes.')}
  }
 }
 return {...state,...profile,refresh,error,toggle,localRules:file||!!(state.clientId&&!state.user)}
}
function SignIn({clientId,user}){
 const mount=useRef(null)
 const [message,setMessage]=useState('')
 useEffect(()=>{
  if(user||!clientId)return
  let active=true
  const failure=()=>{if(active)setMessage('Google sign-in failed. Reload the page and try again.')}
  async function init(){
   try{
    const {nonce}=await accountApi('/challenge',{})
    if(!active)return
    const google=window.google.accounts.id
    google.initialize({client_id:clientId,nonce,auto_select:false,callback:async({credential})=>{
     try{await accountApi('/login',{credential});location.reload()}catch{failure()}
    }})
    google.renderButton(mount.current,{theme:'filled_black',size:'large',shape:'pill',text:'signin_with'})
   }catch{failure()}
  }
  let script
  if(window.google?.accounts?.id)init()
  else{
   script=document.createElement('script')
   script.src='https://accounts.google.com/gsi/client'
   script.async=true;script.onload=init;script.onerror=failure
   document.head.append(script)
  }
  return ()=>{active=false;script?.remove()}
 },[clientId,!!user])
 if(user)return <><button className="secondary" onClick={async()=>{
  try{await accountApi('/logout',{});window.google?.accounts?.id?.disableAutoSelect();location.reload()}catch{setMessage('Could not sign out. Try again.')}
 }}>Sign out</button><small>{message}</small></>
 if(!clientId)return <p className="setup">{file?'Open SeatPing on localhost to use Google sign-in.':'Google sign-in needs a Web client ID.'} {!file&&<a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener">Set up Google ↗</a>}</p>
 return <div><div ref={mount}/><small>{message}</small></div>
}
export function Dashboard({account,rows,alerts,library,open,today,refreshKey}){
 const {user,saved,venues:preferred}=account
 const [rules,setRules]=useState([]),[venue,setVenue]=useState(''),[failed,setFailed]=useState(false)
 useEffect(()=>{
  let active=true
  if(account.localRules)setRules(stored('seatping-rules'))
  else if(user)setRules(user.rules)
  else if(account.ready)fetch('/api/rules',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(active)setRules(v||[])}).catch(()=>{if(active)setFailed(true)})
  return ()=>{active=false}
 },[user,refreshKey,account.ready,account.localRules])
 const active=rules.filter(r=>r.enabled&&(!r.day||r.day>=today))
 const choices=venues.filter(([v])=>!preferred.includes(v))
 return <section className="dashboard">
 <div className="profile"><div><div className="kicker">My dashboard</div>
 <h1>{user?user.name:'Guest profile'}</h1>
 <p>{user?user.email+' · Synced with this SeatPing server':'Watchlist and favourites stay in this browser. '+(account.localRules?'Alerts stay here too.':'Guest alerts use the local server.')}</p></div>
 {account.ready&&<SignIn {...account}/>}</div>
 <div className="boardTools" style={{marginTop:20}}><a href="#community">Community reports →</a>{user?.admin&&<a href="#admin">Admin dashboard →</a>}</div>
 {user?.events?.length>0&&<section className="box"><h3>Latest alerts</h3>{user.events.slice(0,5).map(e=><p key={e.id}>{e.text} <a href={e.url} target="_blank" rel="noopener">Check tickets ↗</a></p>)}</section>}
 <div className="dashGrid">
 <section><div className="dashHead"><h2>Watchlist · {saved.length}</h2><button onClick={library}>View all →</button></div>
 {!saved.length&&<p>Bookmark a film in Discover to keep it here.</p>}
 {saved.map(name=>{
  const row=rows.find(r=>r[0]===name)
  return <div className="dashRow" key={name}><button disabled={!row} onClick={()=>open(row)}><span className="miniArt"><Artwork name={name}/></span><span>{name}<small>{row?pretty(row[1],true):'No longer listed'}</small></span></button>
  <button aria-label={'Remove '+name} onClick={()=>account.toggle('saved',name)}>Remove</button></div>
 })}
 </section>
 <section><div className="dashHead"><h2>Alerts · {active.length} active</h2><button onClick={alerts}>Manage →</button></div>
 {!rules.length&&<p>{failed?'Could not load alerts.':'Set a movie alert to track bookings or returning seats.'}</p>}
 {rules.map(r=><div className="dashRow" key={r.id}><span>{r.movie||'All movies'}<small>{r.theatre||'Any theatre'} · {r.day?pretty(r.day,true):'Any date'} · {r.category||'Any seat'}</small></span><small>{!r.enabled?'Paused':r.day&&r.day<today?'Expired':'Saved'}</small></div>)}
 {user&&<Telegram key={user.email} account={account}/>}
 <div className="dashHead favourites"><h2>Favourite cinemas</h2></div>
 <p>Favourites appear first when you set an alert.</p>
 <form className="venueForm" onSubmit={e=>{e.preventDefault();if(venue)account.toggle('venues',venue);setVenue('')}}>
 <select aria-label="Favourite cinema" value={venue} onChange={e=>setVenue(e.target.value)}><option value="">Choose a cinema</option>{choices.map(([v,area])=><option key={v} value={v}>{v} · {area}</option>)}</select>
 <button className="primary" disabled={!venue}>Add</button></form>
 {preferred.map(v=><div className="dashRow" key={v}>{v}<button onClick={()=>account.toggle('venues',v)}>Remove</button></div>)}
 </section></div>
 </section>
}
function Telegram({account}){
 const [link,setLink]=useState('')
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const status=account.user.telegram
 const connected=status==='connected'
 const waiting=status==='waiting'||link
 async function act(action){
  setBusy(true);setNotice('')
  try{
   const result=await accountApi('/telegram',{action})
   if(result.url)setLink(result.url)
   if(result.status&&result.status!=='waiting')setLink('')
   setNotice(({waiting:'Tap Start in Telegram, then confirm here.',connected:'Telegram connected.',sent:'Test message sent.',available:action==='remove'?'Disconnected.':'Link expired. Create a new link.','in-use':'This chat is already connected to another account.'})[result.status]||'')
   await account.refresh()
  }catch{setNotice('Telegram did not respond. Check the bot settings and connection.')}
  finally{setBusy(false)}
 }
 return <div className="telegram">
  <div className="dashHead favourites"><h2>Telegram alerts</h2><small>{connected?'Connected':status==='not-configured'?'Setup required':'Not connected'}</small></div>
  {status==='not-configured'?<p>Telegram delivery is waiting for bot setup.</p>:<>
  <p>{connected?'Matching ticket updates go to your private chat when the inventory server is running.':waiting?'Open the private link, tap Start in Telegram and confirm here within 10 minutes. Keep the link private.':'Link your chat to receive alerts for your saved movies and show preferences.'}</p>
  <div className="tgActions">
  {connected?<><button disabled={busy} className="primary" onClick={()=>act('test')}>Send test message</button><button disabled={busy} onClick={()=>act('remove')}>Disconnect</button></>:<>
  {link&&<a className="primary" href={link} target="_blank" rel="noreferrer">Open Telegram ↗</a>}
  {waiting&&<button disabled={busy} className="secondary" onClick={()=>act('confirm')}>Confirm link</button>}
  <button disabled={busy} className={waiting?'':'primary'} onClick={()=>act('begin')}>{waiting?'New link':'Connect Telegram'}</button>
  </>}
  </div></>}
  <small role="status">{busy?'Connecting…':notice}</small>
 </div>
}
