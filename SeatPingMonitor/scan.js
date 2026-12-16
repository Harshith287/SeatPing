function listings(text){
 const lines=text.split(/[\n\t]+/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean)
 const found=new Set()
 let venue
 for(const [i,line] of lines.entries()){
  if(/^(about the movie|frequently asked questions|you might also like)/i.test(line))break
  if(/^(non[ -]?cancellable|allows cancellation|cancellation (available|allowed)|cancellable|non[ -]?refundable)$/i.test(line)){
   venue=lines[i-1]
   continue
  }
  if(!venue)continue
  for(const [,hour,min,period] of line.matchAll(/\b(0?[1-9]|1[012]):([0-5]\d)\s*([AP])M\b/ig)){
   const h=Number(hour)%12+(period.toUpperCase()==='P'?12:0)
   found.add(venue+' | '+String(h).padStart(2,'0')+':'+min)
  }
 }
 return [...found]
}
function changes(previous,current){
 if(!current.length)throw Error('No readable showtimes')
 if(!previous)return []
 const seen=new Set(previous)
 return current.filter(x=>!seen.has(x))
}
function validPath(path){
 return /(?:\/et00526289(?:\/20261217)?|-MV176735)\/?$/.test(path)
}
function inspect(){
 if(!validPath(location.pathname))throw Error('Return to the Dec 17 listing')
 const text=document.body.innerText
 if(!/avengers\s*:?\s*doomsday/i.test(document.title+' '+text.slice(0,1500))||!/hyderabad/i.test(document.title+' '+text))throw Error('Check movie and city')
 const selected=[...document.querySelectorAll('[aria-selected=true],[aria-current=date],[class*=selected i],[class*=active i]')]
 const date=selected.some(el=>{
  const label=[el.innerText,el.getAttribute('aria-label'),el.getAttribute('data-date')].join(' ')
  return el.getClientRects().length&&label.length<100&&/2026-12-17|\b17\s*(?:dec|thu)|(?:dec|thu)\w*\s*17\b/i.test(label)
 })
 if(!date&&!location.pathname.replace(/\/$/,'').endsWith('/et00526289/20261217'))throw Error('Cannot verify selected Dec 17. Check date in tab.')
 const shows=listings(text)
 if(!shows.length)throw Error('No readable shows. Check booking tab.')
 return shows
}
if(typeof document!=='undefined'&&typeof chrome!=='undefined'&&chrome.runtime?.id){
 chrome.runtime.onMessage.addListener((msg,_,reply)=>{
  if(!msg.refresh)return
  reply(validPath(location.pathname))
  if(validPath(location.pathname))location.reload()
 })
 setTimeout(()=>{
  let result
  try{result={shows:inspect()};if(location.hostname==="in.bookmyshow.com"&&typeof availability==="function"){result.diagnostics={};result.states=availability(result.shows,result.diagnostics)}}catch(e){result={error:e.message}}
  chrome.runtime.sendMessage(result)
 },10000)
}else if(typeof module!=='undefined')module.exports={listings,changes}





