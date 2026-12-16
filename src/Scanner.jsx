import React,{useState} from 'react'
import {extract,compare} from '../scraper/extract.js'

export default function Scanner({rows,today}){
 const [source,setSource]=useState('District'),[movie,setMovie]=useState(''),[day,setDay]=useState(today)
 const [variant,setVariant]=useState(''),[input,setInput]=useState(''),[result,setResult]=useState(null)
 const [error,setError]=useState(''),[recent,setRecent]=useState(false)
 async function readFile(e){
  const file=e.target.files[0]
  if(!file)return
  setResult(null);setInput('');setError('')
  if(file.size>5000000)return setError('Choose a file under 5 MB.')
  try{setInput(await file.text())}catch{setError('Could not read that file.')}
 }
 function scan(e){
  e.preventDefault();setError('');setRecent(false)
  try{
   const data=extract(input,{source,movie,day,variant})
   const key='seatping-scan:'+JSON.stringify([source,data.movie,day,data.variant]).toLowerCase()
   let prior
   try{prior=JSON.parse(sessionStorage.getItem(key))}catch{}
   const output={...compare(data,prior),checked:new Date().toISOString()}
   setResult(output)
   try{sessionStorage.setItem(key,JSON.stringify(data))}catch{setError('Comparison storage unavailable. You can still export this scan.')}
  }catch(err){setResult(null);setError(err.message)}
 }
 function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
  a.download=result.source+'-'+result.day+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <section className="scanPanel">
 <form className="editor box" onSubmit={scan} onChange={()=>setResult(null)}>
 <h2>Showtime scraper</h2>
 <p>Use a single Hyderabad movie page you have permission to process. Select the same date and format as the listing. Files stay in this tab.</p>
 <div className="pair">
 <label>Platform<select value={source} onChange={e=>setSource(e.target.value)}><option>District</option><option value="BMS">BookMyShow</option></select></label>
 <label>Show date<input type="date" required value={day} onChange={e=>setDay(e.target.value)}/></label>
 </div>
 <label>Movie<input required list="scanMovies" value={movie} onChange={e=>setMovie(e.target.value)} placeholder="Select or enter a film"/></label>
 <datalist id="scanMovies">{rows.map(([n])=><option key={n} value={n}/>)}</datalist>
 <label>Language and format<input value={variant} onChange={e=>setVariant(e.target.value)} placeholder="Optional, e.g. Telugu 3D"/></label>
 <label>Saved HTML or text<input type="file" accept=".html,.htm,.txt" onChange={readFile}/></label>
 <label>Or paste the listing<textarea required maxLength={5000000} value={input} onChange={e=>setInput(e.target.value)} placeholder={'Cinema name\nNon-cancellable\n06:30 PM\n09:45 PM'}/></label>
 <button className="primary">Extract showtimes</button>
 {error&&<p role="alert">{error}</p>}
 </form>
 <div className="box">
 <h2>{result?result.shows.length+' showtimes':'Scan preview'}</h2>
 <p>Listings only. No seat counts, booking confirmation or automatic alerts.</p>
 {result&&<>
 <h3>{result.movie}</h3><p>{result.day} · {result.source} · IST {result.variant}</p>
 <p role="status">{result.baseline?'First scan saved for comparison.':result.added.length+' newly seen showtimes'}</p>
 {result.unresolvedOrDuplicate>0&&<small>{result.unresolvedOrDuplicate} duplicate or unassigned times omitted.</small>}
 <div className="boardTools">{!result.baseline&&<button className="secondary" onClick={()=>setRecent(!recent)}>{recent?'Show all':'New only'}</button>}<button className="primary" onClick={download}>Export JSON</button></div>
 <div className="scanList">{(recent?result.added:result.shows).map(s=><p key={s.start+s.theatre}><b>{s.start.slice(11,16)}</b>　{s.theatre}</p>)}</div>
 </>}
 </div></section>
}
