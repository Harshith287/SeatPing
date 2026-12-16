import Preferences from './Preferences'
import Trailer from './Trailer'
import React,{useEffect,useRef,useState} from 'react'
import {Icon,Artwork} from './art'
import {preview,pretty,date,clean} from './data'
import {useMovie} from './Metadata'
import summaries from './summaries.json'

export function Modal({close,children,label='Booking alerts'}){
 const ref=useRef(null)
 useEffect(()=>{ref.current.showModal()},[])
 return <dialog ref={ref} onClose={close} aria-label={label}><button className="close circle" aria-label="Close" onClick={close}><Icon name="x"/></button>{children}</dialog>
}
export function Details({row,save,choose,back,shows}){
 const [name,d,info,district,bms]=row
 const movie=useMovie(name)
 const fallback=summaries[name]||{}
 const cast=movie?.cast?.length?movie.cast:fallback.cast
 const trailer=movie?.trailer||fallback.trailer
 const upcoming=Object.values(shows).filter(s=>s.movie.toLowerCase()===name.toLowerCase()&&Date.parse(s.start)>Date.now()).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
 return <section className="details">
 <button className="backBtn" onClick={back}><Icon name="left"/>Back to movies</button>
 <div className="filmHero"><div className="still"><Artwork name={name} hero/></div>
 <div className="cover"><Artwork name={name}/></div>
 <div className="titleBlock"><div className="kicker">Hyderabad · {pretty(d,true)}</div>
 <h1>{name}</h1><div className="meta">{clean(info)} {movie?.rating&&<a href={'https://www.themoviedb.org/movie/'+movie.id} target="_blank" rel="noopener">★ {movie.rating}/10 TMDB</a>}</div>
 <div className="actions"><button className="primary" onClick={choose}><Icon name="bell"/>Set alert</button>{save}</div>
 </div></div>
 <div className="filmBody"><div><h2>About the film</h2>
 <p>{movie?.overview||fallback.story||'Synopsis unavailable. Check the movie listing for more details.'}</p>
 {cast?.length>0&&<><h3>Cast</h3><p>{cast.join('　·　')}</p></>}
 <Trailer key={name+trailer} name={name} id={trailer} year={d?.slice(0,4)} kind={movie?.trailer?'Trailer':fallback.kind}/>
 </div><aside><h2>Tickets in Hyderabad</h2><p>Check showtimes and seats with a booking partner.</p>
 <div id="detailLinks">{[['BookMyShow',bms],['District',district]].map(([label,url])=>url&&<a key={label} className="box" href={url} target="_blank" rel="noopener">{label}</a>)}</div>
 {upcoming.map((s,i)=><p key={i}><a href={s.url} target="_blank" rel="noopener">{s.theatre} · {date(s.start)} ↗</a><br/>{s.open?s.seats+' seats':'Pending'} · Updated {date(s.updated)}</p>)}
 <a className="reportLink" href={'#community?film='+encodeURIComponent(name)}>Report a show to the community →</a>
 </aside></div></section>
}
const blank={category:'',movie:'',theatre:'',day:'',from:'',to:'',source:'both',type:'both',enabled:true}
const storage='seatping-rules'
async function request(local,rules){
 if(local){
  if(rules)localStorage.setItem(storage,JSON.stringify(rules))
  return JSON.parse(localStorage.getItem(storage)||'[]')
 }
 const res=await fetch('/api/rules',rules?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(rules)}:{cache:'no-store'})
 if(!res.ok)throw Error()
 return await res.json()||[]
}
export function Alerts({inventory:{data,status},initial,rows,today,local,preferred,signedIn}){
 const [rules,setRules]=useState(null),[form,setForm]=useState(initial?{...blank,movie:initial}:null)
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const [permission,setPermission]=useState(window.Notification?.permission)
 useEffect(()=>{request(local).then(setRules).catch(()=>setMessage('Could not load settings. Open SeatPing through Start.cmd.'))},[])
 async function update(next,feedback){
  setBusy(true)
  try{setRules(await request(local,next));setMessage(feedback);setForm(null)}
  catch{setMessage(local?'Browser storage unavailable. Run Start.cmd to save alerts.':'Unable to save. Please try again.')}
  finally{setBusy(false)}
 }
 function submit(e){
  e.preventDefault()
  const item={...form,category:(form.category||'').trim(),theatre:form.theatre.trim(),id:form.id||crypto.randomUUID()}
  const next=form.id?rules.map(r=>r.id===item.id?item:r):[...rules,item]
  update(next,'Alert saved')
 }
 const field=k=>({value:form[k],onChange:e=>setForm({...form,[k]:e.target.value})})
 const available=Object.keys(data.shows).length>0
 return <><h2>Booking alerts</h2>
 <p>{local?'Browser-only preferences. Sign in on the server for account alerts.':preview?'Community alerts enabled here · Start.cmd runs inventory feeds.':status}</p>
 {!available&&<p className="notice">No live inventory feed. Signed-in users can opt in to approved community reports.</p>}
 <p role="status">{message}</p>
 {rules&&form&&<form className="editor" onSubmit={submit}>
 <label>Movie<select {...field('movie')}><option value="">All movies</option>{[...new Set([...rows.map(r=>r[0]),form.movie].filter(Boolean))].sort().map(n=><option key={n}>{n}</option>)}</select></label>
 <Preferences preferred={preferred} key={form.id||'new'} form={form} setForm={setForm} today={today} shows={Object.values(data.shows)} release={rows.find(r=>r[0]===form.movie)?.[1]}/><div className="pair"><label>Platform<select {...field('source')}><option value="both">Both platforms</option><option value="BMS">BookMyShow</option><option>District</option></select></label> <label>Notify me when<select {...field('type')}><option value="both">Bookings open or seats return</option><option value="Bookings open">Bookings open</option><option value="Seats back">Seats return</option></select></label></div>
 {signedIn&&<label className="optIn"><input type="checkbox" checked={!!form.community} onChange={e=>setForm({...form,community:e.target.checked})}/>Include admin-approved community reports</label>}
 <div className="pair"><button type="button" className="secondary" onClick={()=>setForm(null)}>Cancel</button><button className="primary" disabled={busy}>Save alert</button></div>
 </form>}
 {rules&&!form&&<>
 {rules.map(r=><div className="box rule" key={r.id}><b>{r.movie||'All movies'}</b><small>{!r.enabled?'Paused':r.day&&r.day<today?'Expired':'Saved'}</small>
 <p>{r.theatre||'Any theatre'} · {r.source==='both'?'Both platforms':r.source==='BMS'?'BookMyShow':'District'}<br/>{r.day?pretty(r.day,true):'Any date'} · {r.from||r.to?(r.from||'00:00')+' – '+(r.to||'23:59')+' IST':'Any time'}<br/>{r.category||'Any seat'} · {r.type==='both'?'Bookings open or seats return':r.type}{r.community?' · Community included':''}</p>
 <div className="flex"><button disabled={busy} onClick={()=>{setMessage('');setForm(r)}}>Edit</button><button disabled={busy} onClick={()=>update(rules.map(x=>x.id===r.id?{...r,enabled:!r.enabled}:x),r.enabled?'Paused':'Resumed')}>{r.enabled?'Pause':'Resume'}</button><button disabled={busy} onClick={()=>update(rules.filter(x=>x.id!==r.id),'Alert removed')}>Remove</button></div></div>)}
 <button className="primary" onClick={()=>{setMessage('');setForm({...blank})}}>＋ Add alert</button>
 {(!preview||signedIn)&&<><button className="secondary" disabled={permission!=='default'} onClick={async()=>setPermission(await Notification.requestPermission())}>{({granted:'Browser alerts on',denied:'Blocked in browser settings',default:'Enable browser alerts'})[permission]||'Notifications unavailable'}</button>
 </>}
 {!preview&&<><h3>Alert history</h3>{!data.events.length&&<p>No alerts yet.</p>}
 {data.events.map(e=><p key={e.id}>{e.text} · Telegram {e.telegram||'off'} · Email {e.email||'off'} <a href={e.url} target="_blank" rel="noopener">View ↗</a></p>)}</>}
 </>}</>
}


