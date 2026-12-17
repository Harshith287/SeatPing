const form=document.querySelector('form')
const server=document.getElementById('server')
const listing=document.getElementById('listing')
const connect=document.getElementById('connect')
const disconnect=document.getElementById('disconnect')
const status=document.getElementById('status')
let events
let activeId

chrome.storage.local.get(['feedUrl','listing']).then(data=>{
 server.value=data.feedUrl||''
 listing.value=data.listing?.id||''
})

form.onsubmit=async event=>{
 event.preventDefault()
 try{
  const origin=new URL(server.value)
  const id=listing.value.trim().toLowerCase()
  if(origin.username||origin.password||!(origin.protocol==='https:'||
   origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname))){
   throw Error('Enter an HTTPS or localhost SeatPing server')
  }
  if(!/^et\d+\/\d{4}-\d\d-\d\d$/.test(id))throw Error('Enter a BookMyShow listing ID and date')
  if(!await chrome.permissions.request({origins:[origin.protocol+'//'+origin.hostname+'/*']}))throw Error('Server access declined')
  const feed=new URL('/api/bookmyshow',origin)
  feed.searchParams.set('listing',id)
  const stream=new URL('/api/bookmyshow/events',origin)
  stream.searchParams.set('collectorListing',id)
  const connection=new EventSource(stream)
  events=connection
  activeId=id
  connect.disabled=server.disabled=listing.disabled=true
  disconnect.disabled=false
  status.textContent='Connecting to the live feed…'
  const receive=async snapshot=>{
   if(events!==connection)return
   if(!snapshot?.collectorDetectedAt){status.textContent='Waiting for a collector publication…';return}
   const answer=await chrome.runtime.sendMessage({action:'collectorSnapshot',id,snapshot})
   if(events===connection)status.textContent=answer===true?
    'Live · '+snapshot.shows.length+' shows · '+new Date(snapshot.checked).toLocaleTimeString():String(answer)
  }
  const showError=()=>{if(events===connection)status.textContent='Waiting for the live feed…'}
  connection.onopen=async()=>{
   try{
    const response=await fetch(feed,{redirect:'error',signal:AbortSignal.timeout(5000)})
    if(!response.ok)throw Error('Feed unavailable')
    await receive((await response.json()).snapshot)
   }catch{showError()}
  }
  connection.addEventListener('collector',event=>{
   Promise.resolve().then(()=>receive(JSON.parse(event.data))).catch(showError)
  })
  connection.onerror=showError
 }catch(error){status.textContent=error.message}
}

disconnect.onclick=()=>{
 events?.close()
 events=null
 chrome.runtime.sendMessage({action:'stopCollector',id:activeId}).catch(()=>{})
 connect.disabled=server.disabled=listing.disabled=false
 disconnect.disabled=true
 status.textContent='Disconnected'
}
