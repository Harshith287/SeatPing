const collectorLeaseMs=135000
const collectorKey=id=>'collectorAlert|'+id

async function collectorOwns(id){
 const key=collectorKey(id)
 const {[key]:watch}=await chrome.storage.session.get(key)
 if(!(Date.now()-watch?.checked<collectorLeaseMs))return false
 const tab=await chrome.tabs.get(watch.tabId).catch(()=>null)
 return tab?.url===chrome.runtime.getURL('collector.html')
}

async function receiveCollectorAlert(message,tabId){
 const id=message.id
 if(!/^et\d+\/\d{4}-\d\d-\d\d$/.test(id||''))throw Error('Select a valid listing')
 const key=collectorKey(id)
 const {[key]:previous}=await chrome.storage.session.get(key)
 if(message.action==='stopCollector'){
  if(previous?.tabId===tabId)await chrome.storage.session.remove(key)
  return true
 }
 const archive=chrome.storage.local
 const cursorKey='resume|'+message.origin+'|'+id
 const saved=archive && (await archive.get(cursorKey))[cursorKey]
 const baseline=saved || (previous?.origin===message.origin ? previous : null)
 const snapshot=message.snapshot
 const now=Date.now()
 if(snapshot?.id!==id||snapshot.day!==id.split('/')[1]||typeof snapshot.movie!=='string'||
  !Number.isSafeInteger(snapshot.checked)||!Number.isSafeInteger(snapshot.collectorDetectedAt)||
  snapshot.collectorDetectedAt<snapshot.checked||snapshot.collectorDetectedAt>now+5000||
  now-snapshot.checked>=(message.replay?6*3600000:collectorLeaseMs)||expired(snapshot)||!Array.isArray(snapshot.shows)||!snapshot.shows.length||
  snapshot.shows.length>1000)throw Error('Waiting for a fresh collector publication')
 if(baseline?.checked>=snapshot.checked){
  if(!message.replay && baseline.checked===snapshot.checked)
   await chrome.storage.session.set({[key]:{...baseline,tabId}})
  return true
 }
 const states={}
 for(const show of snapshot.shows){
  if(typeof show?.cinema!=='string'||!show.cinema.trim()||show.cinema.length>220||
   !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(show.time)||!['Available','Filling fast','Unavailable','Grey','Unknown'].includes(show.status)){
   throw Error('Invalid showtime in the collector feed')
  }
  states[show.cinema+' | '+show.time]=show.status
 }
 const {known,opened}=transition(baseline?.known||{},states)
 const seen=new Set(baseline?.seen||Object.keys(states))
 const added=Object.keys(states).filter(show=>!seen.has(show)&&['Available','Filling fast'].includes(states[show]))
 // An unverified new show can still become an alert on a later publication.
 for(const [show,status] of Object.entries(states))if(status!=='Unknown')seen.add(show)
 const next={checked:snapshot.checked,known,seen:[...seen],origin:message.origin}
 const prefix=message.replay||message.catchUp?'Missed · ':''
 const listing={id,day:snapshot.day,movie:snapshot.movie}
 const detectedAt=snapshot.collectorDetectedAt
 if(opened.length)await deliverAlert('BMS',prefix+'Availability returned',opened,false,listing,snapshot.checked,detectedAt,true)
 const newShows=added.filter(show=>!opened.includes(show))
 if(newShows.length)await deliverAlert('BMS',prefix+'New shows',newShows,false,listing,snapshot.checked,detectedAt,true)
 if(archive)await archive.set({[cursorKey]:next})
 if(!message.replay)await chrome.storage.session.set({[key]:{...next,tabId}})
 return true
}
