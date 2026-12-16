import {parse} from 'parse5'

const skip=new Set(['style','script','template','noscript','svg','nav','footer','iframe','head'])
const block=new Set(['p','h1','h2','h3','h4','br','li','div','tr','td','section','article','a','button','time'])
const clean=s=>s.replace(/\s+/g,' ').trim()
const times=/\b(0?[1-9]|1[012]):([0-5]\d)\s*([ap])\.?m\.?\b/ig
const cancellation=/^(?:non[ -]?cancellable|cancellation (?:available|allowed)|cancellable|non[ -]?refundable)$/i
const venue=/\b(?:cinepolis|cinépolis|pvr|inox|cinemas?|multiplex|cineplex|moviemax|theatres?|theaters?|prasads|miraj|35mm|70mm)\b/i
const ignore=/^(?:available|sold out|almost full|fast filling|filling fast|recliner|filters|price range|dolby atmos|[234]d|imax|screen \d+|m-ticket|food & beverage|watch trailer|login)$/i

function linesFromHtml(source){
 const doc=parse(source),out=[]
 const nodes=[doc]
 while(nodes.length){
  const n=nodes.pop()
  if(n===null){out.push('\n');continue}
  if(n.nodeName==='#text'){out.push(n.value.replace(/\s+/g,' '));continue}
  if(skip.has(n.tagName)||n.attrs?.some(a=>a.name==='hidden'||(a.name==='aria-hidden'&&a.value==='true')))continue
  const split=block.has(n.tagName)
  if(split){out.push('\n');nodes.push(null)}
  for(let i=(n.childNodes?.length||0)-1;i>=0;i--)nodes.push(n.childNodes[i])
 }
 return out.join('')
}
export function extract(input,{source,movie,day,variant=''}) {
 if(!['District','BMS'].includes(source)||!movie?.trim())throw Error('Choose a provider and a movie.')
 if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Enter the date selected on the listing.')
 if(!input||input.length>5_000_000)throw Error('Use a nonempty listing up to 5 MB.')
 const content=/<(?:html|div|li|section|p|article|button|time|table|body|main|a|h[1-6])\b/i.test(input)?linesFromHtml(input):input
 if(/verify you are human|access denied|captcha challenge|checking your browser/i.test(content))throw Error('The page returned an access check. No results saved.')
 const lines=content.split(/[\r\n\t]+/).map(clean).filter(Boolean)
 const shows=new Map()
 let theatre='',previous='',seenTimes=0
 for(const line of lines){
  if(/^(?:frequently asked questions|you might also like|about the movie|recommended movies|movies playing in hyderabad)/i.test(line))break
  if(cancellation.test(line)){
   theatre=previous
   previous=''
   continue
  }
  const found=[...line.matchAll(times)]
  if(found.length){
   const prefix=clean(line.slice(0,found[0].index))
   if(prefix&&venue.test(prefix))theatre=prefix
   for(const [,hour,minute,period] of found){
    seenTimes++
    if(!theatre)continue
    const hh=String(+hour%12+(period.toLowerCase()==='p'?12:0)).padStart(2,'0')
    const start=day+'T'+hh+':'+minute+':00+05:30'
    const key=JSON.stringify([source,clean(movie),clean(variant),theatre,start]).toLowerCase()
    shows.set(key,{source,city:'Hyderabad',movie:clean(movie),variant:clean(variant),theatre,start,open:null,seats:null})
   }
   previous=''
   continue
  }
  if(ignore.test(line)||line.length>180||line.toLowerCase()===movie.toLowerCase())continue
  previous=line
  if(venue.test(line))theatre=line
 }
 if(!shows.size)throw Error('No cinema and time pairs found. Use the rendered listings, including cinema names and showtimes.')
 const results=[...shows.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.theatre.localeCompare(b.theatre))
 return {source,movie:clean(movie),day,variant:clean(variant),shows:results,unresolvedOrDuplicate:seenTimes-results.length}
}
export function compare(scan,prior){
 const scope=({source,movie,day,variant})=>JSON.stringify([source,movie,day,variant]).toLowerCase()
 const matches=prior&&scope(scan)===scope(prior)
 const key=s=>s.theatre.toLowerCase()+'|'+s.start
 const old=new Set(matches?prior.shows.map(key):[])
 return {...scan,baseline:!matches,added:matches?scan.shows.filter(s=>!old.has(key(s))):[]}
}
