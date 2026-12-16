import React, {useEffect, useState} from 'react'

export default function BookMyShowFeed(){
 const [feed, setFeed] = useState({})
 const [selected,select] = useState('')
 useEffect(() => {
  const controller = new AbortController()
  async function refresh(){
   try {
    const response = await fetch('/api/bookmyshow'+(selected?'?listing='+encodeURIComponent(selected):''), {signal:controller.signal})
    if (!response.ok) throw Error('Feed unavailable')
    const data=await response.json()
    if(!controller.signal.aborted)setFeed({...data, selected, checkedNow:Date.now()})
   } catch {
    if (!controller.signal.aborted) setFeed(previous => ({...previous, error:true}))
   }
  }
  refresh()
  const timer = setInterval(refresh, 30000)
  return () => {clearInterval(timer); controller.abort()}
 }, [selected])
 const {error,checkedNow,listings=[]}=feed
 const snapshot=feed.selected===selected?feed.snapshot:null
 const stale = snapshot && (error || checkedNow - snapshot.checked > 420000 ||
  checkedNow >= Date.parse(snapshot.day+'T00:00:00+05:30') + 86400000)
 return <section aria-label="Shared BookMyShow listings" style={{padding:'20px',margin:'20px 0',border:'1px solid #33453f',borderRadius:16}}>
  <h2>BookMyShow · Hyderabad</h2>
  {listings.length>0&&<label>Movie and date <select value={selected} onChange={event=>select(event.target.value)}>
   <option value="">Latest scan</option>
   {listings.map(entry=><option key={entry.id} value={entry.id}>{entry.movie} · {entry.day} · {entry.id.split('/')[0]}</option>)}
  </select></label>}
  {!snapshot ? <p>{error?'Shared feed unavailable.':selected?'Loading selected listing...':'Waiting for the first shared scan.'}</p> : <>
   <h3>{snapshot.movie}</h3>
   <p>{snapshot.day} · {stale?'Saved snapshot':'Last scan'} {new Date(snapshot.checked).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>
   <p>{snapshot.shows.length} showtimes · {snapshot.shows.filter(show => show.status==='Available').length} available · {snapshot.shows.filter(show => show.status==='Filling fast').length} filling fast</p>
   <details><summary>Showtimes</summary><ul>{snapshot.shows.map(show => <li key={JSON.stringify([show.cinema,show.time])}>{show.cinema} · {show.time} IST · {show.status}</li>)}</ul></details>
  </>}
 </section>
}
