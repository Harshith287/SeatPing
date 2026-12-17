const pinnedModes={normal:5,fast:1}
const pinnedAlarm=mode=>'pinned-bms-'+mode
const pinnedKey=mode=>'pinnedBms:'+mode

async function pinnedWatches(){
 const values=await chrome.storage.session.get(Object.keys(pinnedModes).map(pinnedKey))
 return Object.keys(pinnedModes).map(mode=>values[pinnedKey(mode)]).filter(Boolean)
}
async function savePinned(watch,changes){
 Object.assign(watch,changes)
 await chrome.storage.session.set({[pinnedKey(watch.mode)]:watch})
}
async function removePinned(mode){
 await chrome.alarms.clear(pinnedAlarm(mode))
 await chrome.storage.session.remove(pinnedKey(mode))
}
function expired(listing){
 return Date.now()>=Date.parse(listing.day+'T00:00:00+05:30')+86400000
}
async function pinCurrent(mode){
 if(!Object.hasOwn(pinnedModes,mode))throw Error('Choose Normal or Fast Watch')
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
 const listing=bmsListing(tab?.url)
 if(!listing||expired(listing))throw Error('Open a Hyderabad BookMyShow showtimes page for a current or upcoming date.')
 const watches=await pinnedWatches()
 if(watches.some(w=>w.mode!==mode&&(w.tabId===tab.id||w.listing.id===listing.id))){
  throw Error('Open a different listing in another tab, or stop its existing watch first.')
 }
 if(!watches.length)await stop()
 await removePinned(mode)
 const watch={mode,tabId:tab.id,listing}
 await savePinned(watch,{status:'Reading listing...'})
 await chrome.alarms.create(pinnedAlarm(mode),{periodInMinutes:pinnedModes[mode]})
 let result
 try{result=await chrome.tabs.sendMessage(tab.id,{scan:true},{frameId:0})}catch{}
 if(result?.pageUrl)await receivePinned(watch,result)
 else await reloadPinned(watch)
}
async function reloadPinned(watch){
 const tab=await chrome.tabs.get(watch.tabId).catch(()=>null)
 const displayed=bmsListing(tab?.url)
 if(!displayed||displayed.id!==watch.listing.id||expired(watch.listing)){
  await savePinned(watch,{status:expired(watch.listing)?'Listing date ended':'Open the original listing in its monitored tab',sweep:false})
  if(!tab||expired(watch.listing))await chrome.alarms.clear(pinnedAlarm(watch.mode))
  return
 }
 await savePinned(watch,{status:'Refreshing listing...',sweep:watch.mode==='fast'})
 try{await chrome.tabs.reload(watch.tabId)}
 catch{await savePinned(watch,{status:'Could not refresh the monitored tab',sweep:false})}
}
async function receivePinned(watch,message){
 if(message.navigation){
  if(bmsListing(message.pageUrl)?.id!==watch.listing.id)await savePinned(watch,{status:'Return to the pinned listing',sweep:false})
  return
 }
 if(bmsListing(message.pageUrl)?.id!==watch.listing.id)return
 if(watch.sweep&&!message.error){
  await savePinned(watch,{status:'Scanning the full listing...',sweep:false})
  try{message=await sweepBms(watch.tabId,watch.listing,watch.mode==='fast')||{error:'Full scan did not respond'}}
  catch{message={error:'Full scan did not respond'}}
 }
 if(message.error){
  const backoff=watch.mode==='fast'?Date.now()+300000:0
  await savePinned(watch,{status:message.error+(backoff?' Retrying in 5 minutes.':''),sweep:false,backoff})
  return
 }
 if(message.listing?.id!==watch.listing.id||!message.shows?.length||!message.states)return
 const tab=await chrome.tabs.get(watch.tabId).catch(()=>null)
 if(bmsListing(tab?.url)?.id!==watch.listing.id)return
 const scope='BMS|'+watch.listing.id
 const stateKey='known|'+watch.listing.id
 const previous=await db.get([scope,stateKey])
 const added=changes(previous[scope],message.shows)
 const {known,opened}=transition(previous[stateKey]||{},message.states)
 const checked=Date.now()
 await db.set({[scope]:[...new Set([...(previous[scope]||[]),...message.shows])],[stateKey]:known})
 const duration=Number.isInteger(message.fullScanMs)?' · Full scan '+(message.fullScanMs/1000).toFixed(2)+' s':''
 await savePinned(watch,{listing:message.listing,checked,count:message.shows.length,status:'Scan complete'+duration,backoff:0})
 const remainingOpened=opened.filter(show=>!message.earlyOpened?.includes(show))
 const remainingAdded=added.filter(show=>!message.earlyAdded?.includes(show))
 if(remainingOpened.length)await deliverAlert('BMS','Availability returned',remainingOpened,false,message.listing,message.scanStartedAt)
 if(remainingAdded.length)await deliverAlert('BMS','New shows',remainingAdded,false,message.listing,message.scanStartedAt)
 await uploadSnapshot(message.states,checked,message.listing)
}
