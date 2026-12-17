importScripts('listing.js','scan.js')
importScripts('availability.js')
importScripts('alerts.js')
importScripts('feed.js')
importScripts('pinned.js','collector-alerts.js')
const urls={
 BMS:'https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/et00526289?date=20261217',
 District:'https://www.district.in/movies/avengers-doomsday-movie-tickets-in-hyderabad-MV176735?frmtid=mm5dpqtqjz&fromdate=2026-12-17'
}
const db=chrome.storage.local
const retryAlarm='bms-retry'
const fastAlarm='bms-fast-watch'
async function scheduleChecks(){
 const {watchMode}=await db.get('watchMode')
 await chrome.alarms.create('check',{periodInMinutes:5})
 await chrome.alarms.clear(fastAlarm)
 if(watchMode==='fast')await chrome.alarms.create(fastAlarm,{periodInMinutes:1})
}
const retryDelays=[30000,60000]
async function resetBmsRetry(){
 await chrome.alarms.clear(retryAlarm)
 await chrome.storage.session.remove('bmsRetryCount')
}
async function stop(){
 for(const mode of Object.keys(pinnedModes))await removePinned(mode)
 await chrome.alarms.clear('check')
 await chrome.alarms.clear(fastAlarm)
 await resetBmsRetry()
 await chrome.storage.session.clear()
 await db.set({BMSStatus:'Stopped'})
}
async function followTab(tab,{force=false}={}){
 const listing=bmsListing(tab?.url)
 if(!listing||Date.now()>=Date.parse(listing.day+'T00:00:00+05:30')+86400000)return
 const {BMS,bmsTarget}=await chrome.storage.session.get(['BMS','bmsTarget'])
 if(!force&&BMS===tab.id&&bmsTarget?.id===listing.id)return
 await resetBmsRetry()
 await chrome.storage.session.remove(['fastSweep','fastRetryAfter'])
 await chrome.storage.session.set({BMS:tab.id,bmsTarget:listing})
 await db.set({BMSStatus:'Reading active listing...',feedStatus:'Waiting for the active listing scan'})
 let result
 try{
  result=await chrome.tabs.sendMessage(tab.id,{scan:true},{frameId:0})
 }catch{
  await db.set({BMSStatus:'Waiting for the BookMyShow page to finish loading...'})
 }
 if(result?.pageUrl)await run(result,{tab,url:tab.url})
 else if(force)await chrome.tabs.reload(tab.id)
}
async function followActiveTab(tabId,force=false){
 const {followBms}=await chrome.storage.session.get('followBms')
 if(!followBms)return
 const tab=await chrome.tabs.get(tabId).catch(()=>null)
 if(tab?.active)await followTab(tab,{force})
}
async function run(msg,sender){
 if(msg.action==='collectorSnapshot'||msg.action==='stopCollector'){
  if(sender.url!==chrome.runtime.getURL('collector.html')||!sender.tab?.id)throw Error('Collector alerts require the SeatPing alert tab')
  return receiveCollectorAlert(msg,sender.tab.id)
 }
 if(msg.action==='pin')return pinCurrent(msg.mode)
 if(msg.action==='unpin'){
  if(!Object.hasOwn(pinnedModes,msg.mode))throw Error('Invalid watch mode')
  return removePinned(msg.mode)
 }
 if(sender?.tab?.id){
  const watch=(await pinnedWatches()).find(w=>w.tabId===sender.tab.id)
  if(watch)return receivePinned(watch,msg)
 }
 if(msg.action==='mode'){
  if(!['normal','fast'].includes(msg.mode))throw Error('Invalid watch mode')
  await db.set({watchMode:msg.mode})
  await chrome.storage.session.remove(['fastSweep','fastRetryAfter'])
  const {BMS,followBms,District}=await chrome.storage.session.get(['BMS','followBms','District'])
  if(BMS||followBms||District)await scheduleChecks()
  return
 }
 if(msg.action==='upload'){const {current,checked,listing}=await db.get(['current','checked','listing']);const {bmsTarget}=await chrome.storage.session.get('bmsTarget');if(!current||(bmsTarget&&listing?.id!==bmsTarget.id))throw Error('Wait for the current listing to finish scanning');return uploadSnapshot(current,checked,listing)}
 if(msg.action==='fullScan'){
  const {BMS}=await chrome.storage.session.get('BMS')
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  if(tab?.id!==BMS||!bmsListing(tab?.url))throw Error('Open the monitored BookMyShow listing first')
  await db.set({BMSStatus:'Scanning the full BookMyShow page...'})
  let result
  try{
   result=await sweepBms(tab.id,bmsListing(tab.url),(await db.get('watchMode')).watchMode==='fast')
  }catch{
   result={error:'Refresh this BookMyShow tab to load the updated scanner',pageUrl:tab.url}
  }
  if(!result?.shows) {
   const message=result?.error||'The scanner did not respond. Refresh the BookMyShow tab.'
   await db.set({BMSStatus:message})
   throw Error(message)
  }
  return run(result,{tab,url:tab.url})
 }
 if(msg.action==='test')return deliverAlert('BMS','Test',['Test notification'],true)
 if(msg.action==='stop')return stop()
 if(msg.action==='track'){
  await stop()
  await chrome.storage.session.set({followBms:true})
  await db.set({BMSStatus:'Open a Hyderabad BookMyShow showtimes page to start scanning'})
  await scheduleChecks()
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
  await followTab(tab,{force:true})
  return
 }
 if(msg.action==='start'){
  await stop()
  await db.set({alertError:null})
  for(const [key,url] of Object.entries(urls)){
   if(msg.onlyBMS&&key!=='BMS')continue
   const tab=await chrome.tabs.create({url,active:false})
   await chrome.storage.session.set({[key]:tab.id,...(key==='BMS'?{bmsTarget:bmsListing(url)}:{})})
   await db.set({[key+'Status']:'Waiting for listing'})
  }
  await scheduleChecks()
  return
 }
 const tabs=await chrome.storage.session.get(null)
 for(const key of Object.keys(urls)){
  const id=tabs[key]
  if(id===undefined)continue
  const status=s=>db.set({[key+'Status']:new Date().toLocaleTimeString()+' - '+s})
  if(['poll','retry','fast'].includes(msg.action)){
   const {watchMode}=await db.get('watchMode')
   if(msg.action==='fast'){
    if(key!=='BMS'||watchMode!=='fast')continue
    if(Date.now()<(tabs.fastRetryAfter||0))continue
    await chrome.storage.session.set({fastSweep:id})
   }
   if(msg.action==='poll'&&key==='BMS'&&watchMode==='fast')continue
   if(msg.action==='retry'&&key!=='BMS')continue
   if(msg.action==='poll'&&key==='BMS'){
    if((await chrome.alarms.get(retryAlarm)))continue
    await resetBmsRetry()
   }
   await status(msg.action==='retry'?'Retrying BookMyShow...':'Refreshing listing...')
   await chrome.tabs.sendMessage(id,{refresh:key,listingId:key==='BMS'?tabs.bmsTarget?.id:null},{frameId:0})
    .then(ok=>ok||status('Return to the tracked listing'))
    .catch(()=>status('Tab unavailable. Stop and restart.'))
   continue
  }
  if(sender.tab?.id!==id)continue
  if(key==='BMS'){
   if(!bmsListing(sender.url)&&!bmsListing(sender.tab.url))continue
   const viewed=bmsListing(msg.pageUrl||sender.url)
   const liveTab=await chrome.tabs.get(id).catch(()=>null)
   const current=bmsListing(liveTab?.url||sender.tab.url||sender.url)
   if(!viewed||viewed.id!==current?.id)return status('The tab changed during the scan. Waiting for the current listing.')
   if(Date.now()>=Date.parse(viewed.day+'T00:00:00+05:30')+86400000)return status('This listing date has ended.')
   if(msg.listing&&msg.listing.id!==viewed.id)return status('The listing changed before the scan finished.')
   if(viewed.id!==tabs.bmsTarget?.id){
    await resetBmsRetry()
    await chrome.storage.session.set({bmsTarget:viewed})
    await db.set({BMSStatus:'Reading selected listing...',feedStatus:'Waiting for the selected listing scan'})
    tabs.bmsTarget=viewed
   }
   if(msg.navigation)return
   if(tabs.fastSweep===id){
    await chrome.storage.session.remove('fastSweep')
    if(!msg.error){
     try{msg=await sweepBms(id,viewed,true)||{error:'Full scan did not respond'}}
     catch{msg={error:'Full scan did not respond'}}
     if(!msg.error&&msg.listing?.id!==viewed.id)msg={error:'Listing changed during full scan'}
    }
   }
  }else if(!sender.url?.startsWith(urls[key].split('?')[0]))continue
  if(msg.error){
   if(key==='BMS'&&(await db.get('watchMode')).watchMode==='fast'){
    await chrome.storage.session.set({fastRetryAfter:Date.now()+300000})
    return status(msg.error+' Fast Watch will retry in 5 minutes.')
   }
   if(key!=='BMS'||msg.error!=='No readable shows. Check booking tab.')return status(msg.error)
   const {bmsRetryCount=0}=await chrome.storage.session.get('bmsRetryCount')
   if(await chrome.alarms.get(retryAlarm))return
   if(bmsRetryCount>=retryDelays.length)return status('BookMyShow did not return showtimes. Will try again at the next scheduled check.')
   const delay=retryDelays[bmsRetryCount]
   await chrome.storage.session.set({bmsRetryCount:bmsRetryCount+1})
   await chrome.alarms.create(retryAlarm,{when:Date.now()+delay})
   return status('BookMyShow did not return showtimes. Retry in '+delay/1000+'s.')
  }
  const scope=key==='BMS'?'BMS|'+tabs.bmsTarget.id:key
  let checked
  const old=(await db.get(scope))[scope]
  const added=changes(old,msg.shows)
  if(key==='BMS'&&msg.states){
   await resetBmsRetry()
   if(msg.listing?.id!==tabs.bmsTarget.id)return status('Listing changed. Select Track this listing again.')
   const stateKey='known|'+msg.listing.id
   const {known,opened}=transition((await db.get(stateKey))[stateKey]||{},msg.states)
   checked=Date.now()
   await db.set({[stateKey]:known,listing:msg.listing,diagnostics:msg.diagnostics||{},current:msg.states,checked})
   const remaining=opened.filter(show=>!msg.earlyOpened?.includes(show))
   if(remaining.length)await deliverAlert(key,'Availability returned',remaining,false,msg.listing,msg.scanStartedAt)
  }
  const remaining=added.filter(show=>!msg.earlyAdded?.includes(show))
  if(remaining.length)await deliverAlert(key,'New shows',remaining,false,msg.listing,msg.scanStartedAt)
  await db.set({[scope]:[...new Set([...(old||[]),...msg.shows])]})
  const duration=Number.isInteger(msg.fullScanMs)?' · Full scan '+(msg.fullScanMs/1000).toFixed(2)+' s':''
  await status(msg.shows.length+' shows, '+(old?new Set([...added,...(msg.earlyAdded||[])]).size+' new':'baseline saved')+duration)
  if(checked!==undefined)await uploadSnapshot(msg.states,checked,msg.listing)
 }
}
const activeSweeps=new Map()
async function sweepBms(tabId,listing,fast){
 if(!fast)return chrome.tabs.sendMessage(tabId,{fullScan:true},{frameId:0})
 const scope='BMS|'+listing.id
 const stateKey='known|'+listing.id
 const baseline=await db.get([scope,stateKey])
 const sweepId=crypto.randomUUID()
 const sweep={tabId,listing,existing:baseline[scope]?new Set(baseline[scope]):null,
  known:baseline[stateKey]||{},opened:new Set(),added:new Set(),pending:Promise.resolve()}
 activeSweeps.set(sweepId,sweep)
 try{
  const result=await chrome.tabs.sendMessage(tabId,{fullScan:true,sweepId},{frameId:0})
  activeSweeps.delete(sweepId)
  await sweep.pending
  return result&&{...result,earlyOpened:[...sweep.opened],earlyAdded:[...sweep.added]}
 }finally{
  activeSweeps.delete(sweepId)
  await sweep.pending
  if(sweep.added.size)await db.set({[scope]:[...new Set([...sweep.existing,...sweep.added])]})
  if(sweep.opened.size){
   const accepted=Object.fromEntries([...sweep.opened].map(show=>[show,'Available']))
   await db.set({[stateKey]:{...sweep.known,...accepted}})
  }
 }
}
function receiveSweepProgress(msg,sender){
 const sweep=activeSweeps.get(msg.sweepId)
 if(!sweep||sender.frameId!==0||sender.tab?.id!==sweep.tabId||bmsListing(sender.url)?.id!==sweep.listing.id)return
 sweep.pending=sweep.pending.then(async()=>{
  const tab=await chrome.tabs.get(sweep.tabId).catch(()=>null)
  if(bmsListing(tab?.url)?.id!==sweep.listing.id||expired(sweep.listing))return
  const verified=Object.keys(msg.states).filter(show=>['Available','Filling fast'].includes(msg.states[show]))
  const opened=verified.filter(show=>!sweep.opened.has(show)&&['Grey','Unavailable'].includes(sweep.known[show]))
  const added=sweep.existing?verified.filter(show=>!sweep.added.has(show)&&!sweep.existing.has(show)):[]
  for(const [kind,shows,sent] of [['Availability returned',opened,sweep.opened],['New shows',added,sweep.added]]){
   if(!shows.length)continue
   const accepted=await deliverAlert('BMS',kind,shows,false,{...sweep.listing,movie:msg.movie||sweep.listing.movie},undefined,msg.detectedAt)
   for(const show of accepted||[])sent.add(show)
  }
 }).catch(console.error)
 return sweep.pending
}
let pending=Promise.resolve()
function enqueue(task){
 pending=pending.catch(()=>{}).then(task)
 return pending
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg.sweepId){
  const progress=receiveSweepProgress(msg,sender)
  if(!progress)return
  progress.then(()=>reply(true))
  return true
 }
 enqueue(async()=>{
  try {
   const result=await run(msg,sender)
   reply(msg.action==='collectorSnapshot'||msg.action==='stopCollector'?result:true)
  }
  catch(error){
   const {BMS}=await chrome.storage.session.get('BMS')
   if(sender.tab?.id&&sender.tab.id===BMS)await db.set({BMSStatus:'Scan failed: '+error.message})
   reply(error.message)
  }
 }).catch(console.error)
 return true
})
chrome.alarms.onAlarm.addListener(alarm=>{
 const pinnedMode=Object.keys(pinnedModes).find(mode=>pinnedAlarm(mode)===alarm.name)
 if(pinnedMode){
  enqueue(async()=>{
   const watch=(await pinnedWatches()).find(w=>w.mode===pinnedMode)
   if(watch&&Date.now()>=(watch.backoff||0))await reloadPinned(watch)
  }).catch(console.error)
  return
 }
 if(!['check',retryAlarm,fastAlarm].includes(alarm.name))return
 enqueue(async()=>{
  const {bmsTarget}=await chrome.storage.session.get('bmsTarget')
  if(bmsTarget&&Date.now()>=Date.parse(bmsTarget.day+'T00:00:00+05:30')+86400000){
   const {followBms}=await chrome.storage.session.get('followBms')
   if(!followBms)return stop()
   await resetBmsRetry()
   await chrome.storage.session.remove(['BMS','bmsTarget'])
   await db.set({BMSStatus:'Listing ended. Open another BookMyShow showtimes page.'})
  }
  await run({action:alarm.name===retryAlarm?'retry':alarm.name===fastAlarm?'fast':'poll'})
 }).catch(console.error)
})

chrome.tabs.onActivated.addListener(({tabId})=>{
 enqueue(()=>followActiveTab(tabId)).catch(console.error)
})
chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
 if(tab.active&&(change.url||change.status==='complete')){
  enqueue(()=>followActiveTab(tabId)).catch(console.error)
 }
})
