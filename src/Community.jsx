import Scanner from './Scanner'
import React,{useEffect,useState} from 'react'
import {venues} from '../venues.js'
import {Artwork} from './art'
import {date} from './data'
import {Modal} from './Dialogs'
import './community.css'

const url='/api/account/community'
const provider=s=>s==='BMS'?'BookMyShow':'District'
const names={pending:'Awaiting review',published:'Published',rejected:'Rejected',retracted:'Retracted',expired:'Expired'}
function ReportForm({rows,today,initial,submit,busy,error}){
 const [movie,select]=useState(initial||'')
 const row=rows.find(r=>r[0]===movie)
 return <>
 <div className="kicker">Hyderabad</div>
 <h2>Report availability</h2>
 <p>Only report a show you checked on the booking platform. An admin reviews every new report.</p>
 <form className="editor" onSubmit={e=>{e.preventDefault();submit({action:'report',...Object.fromEntries(new FormData(e.currentTarget))})}}>
 <label>Movie<select required name="movie" value={movie} onChange={e=>select(e.target.value)}><option value="">Choose a movie</option>{rows.map(([n])=><option key={n}>{n}</option>)}</select></label>
 <label>Cinema<select required name="theatre" defaultValue=""><option disabled value="">Choose a cinema</option>{venues.map(([v,a])=><option key={v} value={v}>{v} · {a}</option>)}</select></label>
 <div className="pair"><label>Show date<input type="date" min={today} required name="day"/></label><label>Start time (IST)<input type="time" required name="time"/></label></div>
 <div className="pair"><label>Platform<select key={movie} name="source" required>{row?.[4]&&<option value="BMS">BookMyShow</option>}{row?.[3]&&<option>District</option>}</select></label>
 <label>Seat category<select name="category"><option value="">Unspecified</option><option>Standard</option><option>Premium</option><option>Recliner</option></select></label></div>
 <label>What did you see?<select name="type"><option>Bookings open</option><option>Seats back</option></select></label>
 <small>Identical reports add one confirmation per member. Your name and email stay private.</small>
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy} className="primary">{busy?'Submitting…':'Submit for review'}</button>
 </form></>
}
export default function Community({account,admin,rows,today,initial='',open}){
 const user=account.user
 const [data,setData]=useState({rows:[]}),[tab,setTab]=useState(admin?(new URLSearchParams(location.hash.split('?')[1]||'').get('tab')==='scraper'?'scraper':'pending'):'published')
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[form,setForm]=useState(false)
 const [decision,setDecision]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true)
 const [search,searchFor]=useState('')
 const file=location.protocol==='file:'
 const allowed=!admin||user?.admin
 async function refresh(signal){
  if(file||!allowed){setLoading(false);return}
  try{
   const res=await fetch(admin?'/api/account/admin':url,{cache:'no-store',signal})
   const body=await res.json()
   if(!res.ok)throw Error(body.error||'Reports are unavailable.')
   if(!signal?.aborted){setData(body);setError('')}
  }catch(e){if(!signal?.aborted)setError(e.message)}
  finally{if(!signal?.aborted)setLoading(false)}
 }
 useEffect(()=>{
  const c=new AbortController()
  const load=()=>refresh(c.signal)
  load();const timer=setInterval(load,20000)
  return ()=>{clearInterval(timer);c.abort()}
 },[allowed,user?.email])
 async function act(input){
  setBusy(true);setError('');setNotice('')
  try{
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})
   const result=await res.json()
   if(!res.ok)throw Error(result.error||'Unable to save. Check your sign-in.')
   setForm(false);setDecision(null);setNotice(result.message)
   if(input.action==='report'){setTab('mine');searchFor('')}
   await refresh();account.refresh()
  }catch(e){setError(e.message)}
  finally{setBusy(false)}
 }
 if(!allowed)return <section className="board"><h1>Admin dashboard</h1><p>{!account.ready?'Checking access…':user?'This account has no moderation access.':'Sign in with your administrator account.'}</p><a href="#dashboard">My dashboard →</a></section>
 const filters=admin?[['pending','Review queue'],['published','Published'],['history','History'],['movies','Movies'],['scraper','Scraper']]:[['published','Published'],...(user?[['pending','Awaiting review'],['mine','My reports']]:[])]
 const visible=data.rows.filter(r=>(tab==='mine'?r.mine:tab==='history'?['expired','rejected','retracted'].includes(r.state):r.state===tab)&&[r.movie,r.theatre,provider(r.source)].join(' ').toLowerCase().includes(search.toLowerCase().trim()))
 const start=()=>{setNotice('');setError('');setForm(true)}
 return <section className="board">
 <div className="boardTitle"><div><div className="kicker">Hyderabad · {admin?'Moderation':'Community'}</div>
 <h1>{admin?'Admin dashboard':'Ticket reports'}</h1>
 <p>{admin?'Check the booking link before publishing. Approval notifies members who opted in to matching alerts.':'Members report booking openings and returning seats. Always check availability before booking.'}</p></div>
 <div className="boardTools">{admin?<a href="#community">Community ↗</a>:user?.admin&&<a href="#admin">Admin dashboard →</a>}
 {!admin&&(user?<button className="primary" onClick={start}>＋ Report a show</button>:<a className="secondary" href="#dashboard">Sign in to report</a>)}</div></div>
 {admin&&data.stats&&<div className="metrics">{[['pending','Awaiting review'],['published','Published now'],['today','Reports in 24h'],['users','Members']].map(([key,label])=><div key={key}><small>{label}</small><strong>{data.stats[key]}</strong></div>)}</div>}
 <div className="bar"><div className="tabs flex">{filters.map(([v,l])=><button key={v} className={tab===v?'active':''} onClick={()=>{setTab(v);setNotice('')}}>{l}</button>)}</div>
 {tab!=='scraper'&&<input type="search" placeholder={tab==="movies"?"Search movies":"Movie, theatre or platform"} aria-label="Search reports" value={search} onChange={e=>searchFor(e.target.value)}/>}</div>
 {notice&&<p role="status">{notice}</p>}{error&&!decision&&!form&&<p role="alert">{error}</p>}
 {tab==='pending'&&!admin&&<p className="notice">These reports are unverified. Confirm only if you saw the same availability.</p>}
 {tab==='scraper'&&admin&&<Scanner rows={rows} today={today}/>}
 {tab==='movies'&&admin&&<>
 <p>Feature up to three movies on Discover. Unfilled slots follow release order.</p>
 {rows.filter(([n])=>n.toLowerCase().includes(search.toLowerCase().trim())).map(r=>{
  const pinned=data.featured?.includes(r[0])
  return <article className="report" key={r[0]}><span className="miniArt"><Artwork name={r[0]}/></span>
  <div className="facts"><h3><button onClick={()=>open(r)}>{r[0]}</button></h3><small>{r[1]} · {r[2]}</small></div>
  <button className={pinned?'secondary':'primary'} disabled={busy} onClick={()=>act({action:pinned?'unfeature':'feature',movie:r[0]})}>{pinned?'Remove from spotlight':'Feature movie'}</button></article>
 })}
 </>}
 {visible.map(r=><article className="report" key={r.id}>
 <span className="miniArt"><Artwork name={r.movie}/></span>
 <div className="facts"><small className={'state '+r.state}>{names[r.state]} · {r.type}</small>
 <h3><button onClick={()=>open([r.movie])}>{r.movie}</button></h3>
 <p>{r.theatre} · {date(r.start)}{r.category?' · '+r.category:''}</p>
 <small>{r.votes} {r.votes===1?'confirmation':'confirmations'} · Reported {date(r.created)}{['published','pending'].includes(r.state)?' · Expires '+date(r.expires):''}</small></div>
 <div className="boardTools"><a href={r.url} target="_blank" rel="noopener">{provider(r.source)} ↗</a>
 {admin&&r.state==='pending'&&<><button className="secondary" onClick={()=>setDecision({action:'reject',r})}>Reject</button><button className="primary" onClick={()=>setDecision({action:'approve',r})}>Approve</button></>}
 {admin&&r.state==='published'&&<button className="secondary" onClick={()=>setDecision({action:'retract',r})}>Retract</button>}
 {!admin&&user&&['pending','published'].includes(r.state)&&<button className="secondary" disabled={busy||!!r.confirmed} onClick={()=>act({action:'confirm',id:r.id})}>{r.confirmed?'✓ Confirmed':'I saw this too'}</button>}</div>
 </article>)}
 {tab!=="movies"&&tab!=="scraper"&&!visible.length&&!error&&<div className="boardEmpty"><h2>{loading?'Loading reports…':file?'Open the server to see reports':search?'No matching reports':tab==='pending'?'Review queue is clear':tab==='mine'?'No reports from you yet':tab==='history'?'No past reports':'No published reports yet'}</h2>
 <p>{admin?'Reports update every 20 seconds.':'Reports expire after one hour or when the show starts, whichever comes first.'}</p></div>}
 {form&&<Modal label="Report availability" close={()=>{setForm(false);setError('')}}><ReportForm {...{rows,today,initial,submit:act,busy,error}}/></Modal>}
 {decision&&<Modal label="Review report" close={()=>{setDecision(null);setError('')}}><h2>{{approve:'Publish report?',reject:'Reject report?',retract:'Retract report?'}[decision.action]}</h2><p>{decision.r.movie} · {decision.r.theatre}<br/>{date(decision.r.start)} · {provider(decision.r.source)}</p>
 <p>{decision.action==='approve'?'Publishing sends matching community alerts immediately.':decision.action==='retract'?'This removes the report from public view. Sent alerts cannot be recalled.':'This keeps the report unpublished.'}</p>
 {error&&<p role="alert">{error}</p>}<button disabled={busy} className="primary" onClick={()=>act({action:decision.action,id:decision.r.id})}>Confirm {decision.action==='approve'?'publication':decision.action==='reject'?'rejection':'retraction'}</button></Modal>}
 </section>
}


