importScripts('scan.js')
importScripts('availability.js')
importScripts('alerts.js')
importScripts('feed.js')
const urls={
 BMS:'https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/et00526289?date=20261217',
 District:'https://www.district.in/movies/avengers-doomsday-movie-tickets-in-hyderabad-MV176735?frmtid=mm5dpqtqjz&fromdate=2026-12-17'
}
const db=chrome.storage.local
async function stop(){
 await chrome.alarms.clear('check')
 await chrome.storage.session.clear()
 await db.set({BMSStatus:'Stopped'})
}
async function run(msg,sender){
 if(msg.action==='upload'){const {current,checked}=await db.get(['current','checked']);if(!current)throw Error('No BookMyShow scan yet');return uploadSnapshot(current,checked)}
 if(msg.action==='test')return deliverAlert('BMS','Test',['Test notification'],true)
 if(msg.action==='stop')return stop()
 if(msg.action==='start'){
  await stop()
  await db.set({current:null,alertError:null})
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
 for(const [key,id] of Object.entries(tabs)){
  const status=s=>db.set({[key+'Status']:new Date().toLocaleTimeString()+' - '+s})
  if(msg.action==='poll'){
   await status('Refreshing. If stuck, check tab.')
   await chrome.tabs.sendMessage(id,{refresh:key},{frameId:0}).then(ok=>ok||status('Return to the Dec 17 listing')).catch(()=>status('Tab unavailable. Stop and restart.'))
   continue
  }
  if(sender.tab?.id!==id||!sender.url?.startsWith(urls[key].split('?')[0]))continue
  if(msg.error){if(key==='BMS')await db.set({current:null});return status(msg.error)}
  const old=(await db.get(key))[key]
  const added=changes(old,msg.shows)
  if(key==='BMS'&&msg.states){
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
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 pending=pending.catch(()=>{}).then(()=>run(msg,sender))
 pending.then(()=>reply(true),e=>reply(e.message))
 return true
})
chrome.alarms.onAlarm.addListener(async()=>{
 if(Date.now()>Date.parse('2026-12-18T00:00:00+05:30'))return stop()
 await run({action:'poll'})
})
