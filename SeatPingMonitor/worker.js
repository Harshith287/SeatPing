importScripts('scan.js')
importScripts('availability.js')
importScripts('alerts.js')
importScripts('feed.js')
const urls={
 BMS:'https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/et00526289?date=20261217',
 District:'https://www.district.in/movies/avengers-doomsday-movie-tickets-in-hyderabad-MV176735?frmtid=mm5dpqtqjz&fromdate=2026-12-17'
}
const db=chrome.storage.local
const retryAlarm='bms-retry'
const retryDelays=[30000,60000]
async function resetBmsRetry(){
 await chrome.alarms.clear(retryAlarm)
 await chrome.storage.session.remove('bmsRetryCount')
}
async function stop(){
 await chrome.alarms.clear('check')
 await resetBmsRetry()
 await chrome.storage.session.clear()
 await db.set({BMSStatus:'Stopped'})
}
async function run(msg,sender){
 if(msg.action==='upload'){const {current,checked}=await db.get(['current','checked']);if(!current)throw Error('No BookMyShow scan yet');return uploadSnapshot(current,checked)}
 if(msg.action==='test')return deliverAlert('BMS','Test',['Test notification'],true)
 if(msg.action==='stop')return stop()
 if(msg.action==='start'){
  await stop()
  await db.set({alertError:null})
  for(const [key,url] of Object.entries(urls)){
   if(msg.onlyBMS&&key!=='BMS')continue
   const tab=await chrome.tabs.create({url,active:false})
   await chrome.storage.session.set({[key]:tab.id})
   await db.set({[key+'Status']:'Waiting for listing'})
  }
  await chrome.alarms.create('check',{periodInMinutes:5})
  return
 }
 const tabs=await chrome.storage.session.get(null)
 for(const key of Object.keys(urls)){
  const id=tabs[key]
  if(id===undefined)continue
  const status=s=>db.set({[key+'Status']:new Date().toLocaleTimeString()+' - '+s})
  if(msg.action==='poll'||msg.action==='retry'){
   if(msg.action==='retry'&&key!=='BMS')continue
   if(msg.action==='poll'&&key==='BMS'){
    if((await chrome.alarms.get(retryAlarm)))continue
    await resetBmsRetry()
   }
   await status(msg.action==='retry'?'Retrying BookMyShow...':'Refreshing listing...')
   await chrome.tabs.sendMessage(id,{refresh:key},{frameId:0})
    .then(ok=>ok||status('Return to the Dec 17 listing'))
    .catch(()=>status('Tab unavailable. Stop and restart.'))
   continue
  }
  if(sender.tab?.id!==id||!sender.url?.startsWith(urls[key].split('?')[0]))continue
  if(msg.error){
   if(key!=='BMS'||msg.error!=='No readable shows. Check booking tab.')return status(msg.error)
   const {bmsRetryCount=0}=await chrome.storage.session.get('bmsRetryCount')
   if(await chrome.alarms.get(retryAlarm))return
   if(bmsRetryCount>=retryDelays.length)return status('BookMyShow did not return showtimes. Will try again at the next scheduled check.')
   const delay=retryDelays[bmsRetryCount]
   await chrome.storage.session.set({bmsRetryCount:bmsRetryCount+1})
   await chrome.alarms.create(retryAlarm,{when:Date.now()+delay})
   return status('BookMyShow did not return showtimes. Retry in '+delay/1000+'s.')
  }
  const old=(await db.get(key))[key]
  const added=changes(old,msg.shows)
  if(key==='BMS'&&msg.states){
   await resetBmsRetry()
   const {known,opened}=transition((await db.get('known')).known||{},msg.states)
   const checked=Date.now()
   await db.set({known,diagnostics:msg.diagnostics||{},current:msg.states,checked})
   await uploadSnapshot(msg.states,checked)
   if(opened.length)await deliverAlert(key,'Availability returned',opened)
  }
  if(added.length)await deliverAlert(key,'New shows',added)
  await db.set({[key]:[...new Set([...(old||[]),...msg.shows])]})
  await status(msg.shows.length+' shows, '+(old?added.length+' new':'baseline saved'))
 }
}
let pending=Promise.resolve()
function enqueue(task){
 pending=pending.catch(()=>{}).then(task)
 return pending
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 enqueue(()=>run(msg,sender)).then(()=>reply(true),e=>reply(e.message))
 return true
})
chrome.alarms.onAlarm.addListener(alarm=>{
 if(alarm.name!=='check'&&alarm.name!==retryAlarm)return
 enqueue(async()=>{
  if(Date.now()>Date.parse('2026-12-18T00:00:00+05:30'))return stop()
  await run({action:alarm.name===retryAlarm?'retry':'poll'})
 }).catch(console.error)
})
