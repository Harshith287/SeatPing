const form=document.querySelector('form')
const server=document.getElementById('server')
const listing=document.getElementById('listing')
const connect=document.getElementById('connect')
const disconnect=document.getElementById('disconnect')
const status=document.getElementById('status')

let watch
const storage=chrome.storage.local
const permission=url=>({origins:[url.protocol+'//'+url.hostname+'/*']})

function controls(active){
 connect.disabled=server.disabled=listing.disabled=active
 disconnect.disabled=!active
}

function openStream(target){
 if(watch!==target)return
 const {origin,id}=target
 if(Date.now()>=Date.parse(id.split('/')[1]+'T00:00:00+05:30')+86400000){
  watch=null
  controls(false)
  status.textContent='Listing expired · choose a new date'
  return
 }
 const url=new URL('/api/bookmyshow/events',origin)
 url.searchParams.set('collectorListing',id)
 const stream=target.stream=new EventSource(url)
 const current=()=>watch===target && target.stream===stream
 function retry(reason){
  if(!current())return
  stream.close()
  target.stream=null
  clearTimeout(target.timer)
  const delay=Math.min(30000,1000*2**target.failures++)
  status.textContent=(typeof reason==='string'?reason:'Connection lost · check the SSH tunnel')+' · retrying in '+delay/1000+'s'
  target.timer=setTimeout(()=>openStream(target),delay)
 }
 function deadline(ms){
  clearTimeout(target.timer)
  target.timer=setTimeout(retry,ms)
 }
 async function accept(snapshot,replay=false,catchUp=false){
  if(!current() || snapshot.checked<=target.last)return
  const answer=await chrome.runtime.sendMessage({action:'collectorSnapshot',id,origin,snapshot,replay,catchUp})
  if(!current())return
  if(answer!==true)throw Error(String(answer))
  target.last=snapshot.checked
  if(!replay){
   target.failures=0
   deadline(135000)
   status.textContent='Live · '+snapshot.shows.length+' shows · '+new Date(snapshot.checked).toLocaleTimeString()
  }
 }
 // Queue live events behind catch-up so a new scan cannot skip an older transition.
 let pending=Promise.resolve()
 deadline(15000)
 stream.onerror=retry
 stream.onopen=()=>{
  if(!current())return
  status.textContent='Checking for missed alerts…'
  pending=(async()=>{
   const key='resume|'+origin+'|'+id
   const cursor=(await storage.get(key))[key]?.checked||0
   const feed=new URL('/api/bookmyshow',origin)
   feed.searchParams.set('listing',id)
   feed.searchParams.set('after',cursor)
   const response=await fetch(feed,{redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!response.ok)throw Error('Feed unavailable')
   const {history=[],snapshot}=await response.json()
   if(!current())return
   target.last=0
   if(!snapshot?.collectorDetectedAt || Date.now()-snapshot.checked>=135000){
    retry('Waiting for a fresh collector publication')
    return
   }
   deadline(135000)
   for(const item of history){
    if(item.checked<snapshot.checked && Date.now()-item.checked<6*3600000)await accept(item,true)
   }
   await accept(snapshot,false,history.length>0 || (cursor>0 && snapshot.checked-cursor>=135000))
  })().catch(retry)
 }
 stream.addEventListener('collector',event=>{
  pending=pending.then(()=>accept(JSON.parse(event.data))).catch(retry)
 })
}

function start(config){
 watch={...config,last:0,failures:0}
 controls(true)
 status.textContent='Connecting to the live feed…'
 openStream(watch)
}

controls(true)
storage.get(['feedUrl','listing','collectorWatch']).then(async data=>{
 const saved=data.collectorWatch
 server.value=saved?.origin||data.feedUrl||''
 listing.value=saved?.id||data.listing?.id||''
 if(saved && await chrome.permissions.contains(permission(new URL(saved.origin))))start(saved)
 else controls(false)
})

form.onsubmit=async event=>{
 event.preventDefault()
 try{
  const url=new URL(server.value)
  const id=listing.value.trim().toLowerCase()
  if(url.username||url.password||!(url.protocol==='https:'||
   url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('Enter an HTTPS or localhost SeatPing server')
  if(!/^et\d+\/\d{4}-\d\d-\d\d$/.test(id))throw Error('Enter a BookMyShow listing ID and date')
  if(!await chrome.permissions.request(permission(url)))throw Error('Server access declined')
  const config={origin:url.origin,id}
  await storage.set({collectorWatch:config})
  start(config)
 }catch(error){status.textContent=error.message}
}

disconnect.onclick=async()=>{
 const old=watch
 if(!old)return
 watch=null
 clearTimeout(old.timer)
 old.stream?.close()
 await storage.remove('collectorWatch')
 await chrome.runtime.sendMessage({action:'stopCollector',id:old.id}).catch(()=>{})
 controls(false)
 status.textContent='Disconnected'
}
