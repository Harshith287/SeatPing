import React,{useState} from 'react'

import {venues} from '../venues.js'
export {venues}
const slots=[
 ['Any time','',''],['Morning','00:00','11:59'],['Afternoon','12:00','15:59'],
 ['Evening','16:00','19:59'],['Night','20:00','23:59']
]
function Chips({items,current,choose}){
 return <div className="chips">{items.map(([key,label,subtitle])=>
  <button key={key} type="button" aria-pressed={current===key} onClick={()=>choose(key)}>
   {label}{subtitle&&<span>{subtitle}</span>}
  </button>)}</div>
}
export default function Preferences({form,setForm,today,shows,release,preferred=[]}){
 const patch=changes=>setForm(prev=>({...prev,...changes}))
 const venuesList=new Map([...venues].sort(([a],[b])=>Number(preferred.includes(b))-Number(preferred.includes(a))))
 for(const s of shows)if(Date.parse(s.start)>Date.now()&&!venuesList.has(s.theatre))venuesList.set(s.theatre,'')
 const [custom,setCustom]=useState(!!form.theatre&&!venuesList.has(form.theatre))
 const first=release&&release>today?release:today
 const dates=Array.from({length:5},(_,i)=>{
  const day=new Date(Date.parse(first)+86400000*i)
  const value=day.toISOString().slice(0,10)
  return [value,value===today?'Today':day.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'}),day.toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})]
 })
 const slot=slots.find(([,a,b])=>form.from===a&&form.to===b)
 const categories=[...new Set(['Standard','Premium','Recliner',...shows.flatMap(s=>Object.keys(s.categories||{}))])]
 return <>
 <label>Cinema in Hyderabad
 <select value={custom?'custom':form.theatre} onChange={e=>{
  const v=e.target.value;setCustom(v==='custom');patch({theatre:v==='custom'?'':v})
 }}>
 <option value="">Any theatre</option>
 {Array.from(venuesList,([venue,area])=><option key={venue} value={venue}>{preferred.includes(venue)?'★ ':''}{venue}{area?' · '+area:''}</option>)}
 <option value="custom">Other theatre or chain…</option>
 </select></label>
 {custom&&<input required pattern=".*\S.*" aria-label="Other theatre or chain" placeholder="Enter theatre or chain name" maxLength={150} value={form.theatre} onChange={e=>patch({theatre:e.target.value})}/>}
 <fieldset><legend>Preferred date</legend>
 <Chips items={[['','Any date'],...dates]} current={form.day} choose={day=>patch({day})}/>
 <input type="date" aria-label="Show date" min={today} value={form.day} onChange={e=>patch({day:e.target.value})}/>
 </fieldset>
 <fieldset><legend>Show start time · IST</legend>
 <Chips items={slots.map(([name])=>[name,name])} current={slot?.[0]} choose={name=>{
  const [,from,to]=slots.find(s=>s[0]===name);patch({from,to})
 }}/>
 <div className="pair"><label>From<input type="time" value={form.from} onChange={e=>patch({from:e.target.value})}/></label>
 <label>Until<input type="time" min={form.from} value={form.to} onChange={e=>patch({to:e.target.value})}/></label></div>
 <small>Preferred times only. Check the booking partner for scheduled shows.</small>
 </fieldset>
 <fieldset><legend>Seat category</legend>
 <Chips items={[['','Any seat'],...categories.map(c=>[c,c])]} current={form.category||''} choose={category=>patch({category})}/>
 <input aria-label="Custom seat category" placeholder="Or enter a category, e.g. Gold" maxLength={60} value={form.category||''} onChange={e=>patch({category:e.target.value})}/>
 {form.category?.trim()&&<small>Only alerts when the provider reports available seats in this category. Names vary by cinema.</small>}
 </fieldset>
 </>
}
