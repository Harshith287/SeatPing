async function refresh(){
 const data=await chrome.storage.local.get(null)
 const mode=data.watchMode||'normal'
 document.getElementById('watchMode').value=mode
 document.getElementById('cadence').textContent=mode==='fast'?'BookMyShow every minute':'Checks every 5 minutes'
 const tabs=await chrome.storage.session.get(null),pinnedActive=!!(tabs['pinnedBms:normal']||tabs['pinnedBms:fast']),active=!!(tabs.BMS||tabs.followBms||pinnedActive)
 renderPinned(tabs)
 for(const key of ['BMS','District'])document.getElementById(key).textContent=key+' - '+(data[key+'Status']||'No checks yet')
 document.getElementById('state').textContent=pinnedActive?'Pinned watches running':tabs.followBms?'Following active BookMyShow listings':active?'Monitoring enabled':'Stopped'
 document.getElementById('track').disabled=!!tabs.followBms||pinnedActive
 document.getElementById('upload').disabled=pinnedActive
 document.getElementById('watchMode').disabled=pinnedActive
 document.getElementById('start').disabled=active
 document.getElementById('bms').disabled=active
 document.getElementById('District').hidden=!tabs.District
 const target=tabs.bmsTarget
 const scanMatches=!!target&&target.id===data.listing?.id
 document.getElementById('movieLabel').textContent=(scanMatches?data.listing.movie:target?.label)||'BookMyShow listings'
 document.getElementById('dayLabel').textContent=target?target.day+' / ':''
 const panel=document.getElementById('shows')
 panel.replaceChildren()
 if(active&&scanMatches&&data.current){
  const header=document.createElement('b')
  header.textContent='BMS / Last scan '+new Date(data.checked).toLocaleTimeString()
  panel.append(header)
  if(data.alertError)panel.append(document.createTextNode(data.alertError))
  for(const [state,color] of Object.entries({'Available':'#71f1cf','Filling fast':'#ffc255','Grey':'#bbc0cf','Unavailable':'#ff9696','Unknown':'#dadcef'})){
   const rows=Object.keys(data.current).filter(k=>data.current[k]===state)
   if(!rows.length)continue
   const group=document.createElement('details'),title=document.createElement('summary')
   title.textContent=state+' ('+rows.length+')'
   title.style.cssText='cursor:pointer;padding:6px 0;color:'+color
   group.append(title)
   for(const row of rows){
    const line=document.createElement('div')
    line.textContent=row
    group.append(line)
   }
   panel.append(group)
  }
 }
 document.getElementById('stop').disabled=!active
 document.getElementById('fullScan').disabled=!tabs.BMS||!!document.getElementById('fullScan').dataset.running
}
for(const action of ['track','bms','start','stop'])document.getElementById(action).onclick=async()=>{
 const result=await chrome.runtime.sendMessage(action==='bms'?{action:'start',onlyBMS:true}:{action})
 await refresh()
 if(result!==true)document.getElementById('state').textContent=result
}
refresh()
chrome.storage.onChanged.addListener((_,area)=>{if(area==='local'||area==='session')refresh()})

document.getElementById('test').onclick=async()=>{
 const button=document.getElementById('test')
 button.disabled=true
 const result=await chrome.runtime.sendMessage({action:'test'}).catch(e=>e.message)
 document.getElementById('testResult').textContent=result===true?'Test requested. Check your desktop notifications.':String(result)
 button.disabled=false
}
document.getElementById('allCinemas').onchange=async e=>{
 await chrome.storage.local.set({selectedCinemas:e.target.checked?null:[]})
}
async function preferences(){
 const data=await chrome.storage.local.get(null)
 const selected=data.selectedCinemas
 const all=!Array.isArray(selected)
 document.getElementById('allCinemas').checked=all
 const options=new Set(Array.isArray(selected)?selected:[])
 for(const key of Object.keys(data).filter(key=>key==='District'||key==='BMS'||key.startsWith('BMS|'))){
  const provider=key.split('|')[0]
  for(const show of data[key]||[])options.add(provider+'|'+show.split(' | ')[0])
 }
 const list=document.getElementById('cinemas')
 list.replaceChildren()
 for(const value of [...options].sort()){
  const label=document.createElement('label'),box=document.createElement('input')
  box.type='checkbox';box.checked=all||selected.includes(value);box.disabled=all
  box.onchange=async()=>{
   const current=(await chrome.storage.local.get('selectedCinemas')).selectedCinemas||[]
   await chrome.storage.local.set({selectedCinemas:box.checked?[...new Set([...current,value])]:current.filter(v=>v!==value)})
  }
  label.style.display='block'
  label.append(box,document.createTextNode(value.replace('|',' - ')))
  list.append(label)
 }
 document.getElementById('selectionStatus').textContent=all?'All cinema alerts enabled.':selected.length?selected.length+' cinemas selected.':'No cinemas selected. Booking alerts are paused.'
 const history=document.getElementById('history')
 history.replaceChildren()
 if(!data.history?.length)history.textContent='No alerts yet.'
 for(const entry of data.history||[]){
  const item=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('p')
  summary.textContent=new Date(entry.time).toLocaleString()+' - '+entry.provider+(entry.source==='collector'?' collector':'')+' '+entry.kind+' - '+entry.delivery
  if(Number.isSafeInteger(entry.scanToNotificationMs)&&entry.scanToNotificationMs>=0){
   summary.textContent+=' · Scan to notification created: '+entry.scanToNotificationMs+' ms'
  }
  if(Number.isSafeInteger(entry.detectionToNotificationMs)&&entry.detectionToNotificationMs>=0){
   summary.textContent+=' · Detection to Chrome acceptance: '+entry.detectionToNotificationMs+' ms'
  }
  body.textContent=entry.shows.join('\n')+(entry.error?' - '+entry.error:'')
  body.style.whiteSpace='pre-line'
  item.append(summary,body);history.append(item)
 }
}
preferences()
chrome.storage.onChanged.addListener(preferences)
const feedField=id=>document.getElementById(id)
chrome.storage.local.get(['feedUrl','feedKey']).then(data=>{
 feedField('feedUrl').value=data.feedUrl||''
 feedField('feedKey').value=data.feedKey||''
})
feedField('feed').onsubmit=async event=>{
 event.preventDefault()
 try {
  const address=feedField('feedUrl').value.trim(), key=feedField('feedKey').value.trim()
  if (!address && !key) {
   await chrome.storage.local.remove(['feedUrl','feedKey','feedStatus'])
   feedField('feedStatus').textContent='Shared feed disconnected'
   return
  }
  const url=new URL(address)
  if (!key || url.username || url.password || !(url.protocol==='https:' ||
      (url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname)))) {
   throw Error('Enter a collector key and an HTTPS or localhost address')
  }
  if (!await chrome.permissions.request({origins:[url.protocol+'//'+url.hostname+'/*']})) throw Error('Server access declined')
  await chrome.storage.local.set({feedUrl:url.origin,feedKey:key,feedStatus:'Ready to upload a scan'})
 } catch(error){feedField('feedStatus').textContent=error.message}
}
feedField('upload').onclick=async()=>{
 const response=await chrome.runtime.sendMessage({action:'upload'})
 if(response!==true)feedField('feedStatus').textContent=String(response)
}
function refreshFeedStatus(){chrome.storage.local.get('feedStatus').then(data=>{feedField('feedStatus').textContent=data.feedStatus||''})}
refreshFeedStatus()
chrome.storage.onChanged.addListener(changes=>{if(changes.feedStatus)refreshFeedStatus()})

document.getElementById('fullScan').onclick=async event=>{
 const button=event.currentTarget, result=document.getElementById('scanResult')
 button.dataset.running='true'
 button.disabled=true
 result.textContent='Scanning. Keep this tab open.'
 const response=await chrome.runtime.sendMessage({action:'fullScan'}).catch(error=>error.message)
 result.textContent=response===true?'Full-page scan finished.':String(response)
 delete button.dataset.running
 await refresh()
}

document.getElementById('watchMode').onchange=async event=>{
 const result=await chrome.runtime.sendMessage({action:'mode',mode:event.target.value}).catch(error=>error.message)
 document.getElementById('modeResult').textContent=result===true?'':String(result)
 await refresh()
}

async function pinnedAction(action,mode){
 const result=await chrome.runtime.sendMessage({action,mode}).catch(error=>error.message)
 document.getElementById('pinMessage').textContent=result===true?'':String(result)
 await refresh()
}
function renderPinned(tabs){
 const section=document.getElementById('pinned')
 section.replaceChildren()
 for(const [mode,name] of [['normal','Normal · 5 min'],['fast','Fast Watch · 1 min']]){
  const watch=tabs['pinnedBms:'+mode]
  if(!watch)continue
  const row=document.createElement('div')
  const title=document.createElement('b')
  title.textContent=name+' · '+(watch.listing.movie||watch.listing.label)+' · '+watch.listing.day
  const status=document.createElement('p')
  status.textContent=watch.status+(watch.checked?' · '+watch.count+' shows at '+new Date(watch.checked).toLocaleTimeString():'')
  const stop=document.createElement('button')
  stop.textContent='Stop '+(mode==='fast'?'Fast Watch':'Normal')
  stop.onclick=()=>pinnedAction('unpin',mode)
  row.append(title,status,stop)
  section.append(row)
 }
}
document.getElementById('pinNormal').onclick=()=>pinnedAction('pin','normal')
document.getElementById('pinFast').onclick=()=>pinnedAction('pin','fast')
