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
 const isBms=location.hostname==='in.bookmyshow.com'
 const listing=isBms?bmsListing(location.href):null
 if(isBms&&!listing)throw Error('Open a Hyderabad BookMyShow listing with a date selected')
 if(!isBms&&!validPath(location.pathname))throw Error('Return to the Dec 17 listing')
 const text=document.body.innerText
 if(isBms){
  const movie=(document.querySelector('main a[href*="/movies/hyderabad/"]')?.innerText||
   document.title.split(/\s+Movie Showtimes/i)[0]).trim()
  if(!movie||movie.length>180)throw Error('Could not identify the movie')
  listing.movie=movie
 }else{
  if(!/avengers\s*:?\s*doomsday/i.test(document.title+' '+text.slice(0,1500))||!/hyderabad/i.test(document.title+' '+text))throw Error('Check movie and city')
  const selected=[...document.querySelectorAll('[aria-selected=true],[aria-current=date],[class*=selected i],[class*=active i]')]
  if(!selected.some(el=>{
   const label=[el.innerText,el.getAttribute('aria-label'),el.getAttribute('data-date')].join(' ')
   return el.getClientRects().length&&label.length<100&&/2026-12-17|\b17\s*(?:dec|thu)|(?:dec|thu)\w*\s*17\b/i.test(label)
  }))throw Error('Cannot verify selected Dec 17. Check date in tab.')
 }
 const shows=listings(text)
 if(!shows.length)throw Error('No readable shows. Check booking tab.')
 return {shows,listing}
}
if(typeof document!=='undefined'&&typeof chrome!=='undefined'&&chrome.runtime?.id){
 chrome.runtime.onMessage.addListener((msg,_,reply)=>{
  if(msg.fullScan){
   scanFullPage(msg.sweepId).then(result=>{
    if(!result.error)lastPublished=scanSignature(result)
    reply(result)
   },error=>reply({error:error.message,pageUrl:location.href}))
   return true
  }
  if(msg.scan){clearTimeout(scanTimer);reply(readScan());return}
  if(!msg.refresh)return
  const valid=msg.listingId?bmsListing(location.href)?.id===msg.listingId:validPath(location.pathname)
  reply(valid)
  if(valid)location.reload()
 })
 let observedPage=''
 let observedShows={}
 let lastPublished=''
 function readScan(scanStartedAt=Date.now(),onVerified){
  const page=location.pathname+location.search
  if(page!==observedPage){
   observedPage=page
   observedShows={}
   lastPublished=''
  }
  let result
  try{
   result=inspect()
   if(result.listing){
    result.diagnostics={}
    const visibleStates=availability(result.shows,result.diagnostics)
    onVerified?.(visibleStates,result.listing)
    for(const [show,state] of Object.entries(visibleStates)){
     if(state!=='Unknown'||!Object.hasOwn(observedShows,show))observedShows[show]=state
    }
    result.states={...observedShows}
    result.shows=Object.keys(observedShows)
   }
  }catch(e){result={error:e.message}}
  return {...result,scanStartedAt,pageUrl:location.href}
 }
 function scanSignature(result){
  return JSON.stringify([result.pageUrl,result.error,result.states])
 }
 function scan(){
  const result=readScan()
  const signature=scanSignature(result)
  if(signature===lastPublished)return
  lastPublished=signature
  chrome.runtime.sendMessage(result).catch(()=>{if(lastPublished===signature)lastPublished=''})
 }
 let sweeping=false
 async function scanFullPage(sweepId){
  if(sweeping)throw Error('A full scan is already running')
  const scanStartedAt=Date.now()
  const started=performance.now()
  const url=location.href
  const start=window.scrollY
  const scroller=document.scrollingElement
  const pause=()=>new Promise(resolve=>setTimeout(resolve,300))
  const step=Math.max(250, Math.floor(window.innerHeight*0.75))
  sweeping=true
  clearTimeout(scanTimer)
  try{
   let position=0
   let bottomChecks=0
   const reported=new Map()
   for(let i=0;i<100;i++){
    if(location.href!==url)throw Error('The listing changed during the scan')
    window.scrollTo({top:position,behavior:'instant'})
    await pause()
    if(location.href!==url)throw Error('The listing changed during the scan')
    const result=readScan(scanStartedAt,sweepId?(visibleStates,listing)=>{
     const states=Object.fromEntries(Object.entries(visibleStates).filter(([show,state])=>{
      if(reported.get(show)===state)return false
      reported.set(show,state)
      return state==='Available'||state==='Filling fast'
     }))
     if(Object.keys(states).length)chrome.runtime.sendMessage({sweepId,states,movie:listing.movie,detectedAt:Date.now()}).catch(()=>{})
    }:undefined)
    const bottom=Math.max(0,scroller.scrollHeight-window.innerHeight)
    if(position>=bottom){
     if(++bottomChecks>=3)return {...result,fullScanMs:Math.round(performance.now()-started)}
    }else{
     bottomChecks=0
     position=Math.min(bottom,position+step)
    }
   }
   throw Error('Could not reach the end of the listing. Scroll to load the remaining cinemas.')
  }finally{
   if(location.href===url)window.scrollTo({top:start,behavior:'instant'})
   sweeping=false
  }
 }
 let scanTimer
 function scheduleScan(delay){
  clearTimeout(scanTimer)
  scanTimer=setTimeout(scan,delay)
 }
 scheduleScan(10000)
 if(location.hostname==='in.bookmyshow.com'){
  let observed=bmsListing(location.href)?.id
  let updateTimer
  const observer=new MutationObserver(()=>{
   if(sweeping)return
   clearTimeout(updateTimer)
   updateTimer=setTimeout(()=>{if(!sweeping&&bmsListing(location.href))scan()},1200)
  })
  observer.observe(document.querySelector('main')||document.body,{childList:true,subtree:true,characterData:true})
  setInterval(()=>{
   const next=bmsListing(location.href)?.id
   if(next===observed)return
   observed=next
   clearTimeout(scanTimer)
   if(!next)return
   chrome.runtime.sendMessage({navigation:true,pageUrl:location.href}).catch(()=>{})
   scheduleScan(5000)
  },750)
 }
}else if(typeof module!=='undefined')module.exports={listings,changes}
