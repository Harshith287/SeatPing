import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {JSDOM} from 'jsdom'

const source=name=>readFileSync(new URL('../SeatPingMonitor/'+name,import.meta.url),'utf8')
const url='https://in.bookmyshow.com/movies/hyderabad/dune/buytickets/ET100/20990101'
const show='Cinema | 10:00'
const event={addListener(){}}
function storage(data){
 return {
  get:async keys=>keys==null?data:Object.fromEntries([].concat(keys).map(k=>[k,data[k]])),
  set:async values=>Object.assign(data,values),
  remove:async keys=>[].concat(keys).forEach(k=>delete data[k])
 }
}

function setup(){
 let now=1700000000000,receive
 class Clock extends Date {static now(){return now}}
 const page=vm.createContext({
  Date:Clock,URL,location:new URL(url),window:{innerHeight:600,scrollTo(){}},
  document:{title:'Dune',body:{get innerText(){now+=5;return 'Cinema\nNon-cancellable\n10:00 AM'}},
   scrollingElement:{scrollHeight:600},querySelector:()=>null},
  availability:()=>({[show]:'Available'}),MutationObserver:class {observe(){}},
  setInterval(){},clearTimeout(){},setTimeout(fn,ms){if(ms===300){now+=ms;fn()}},
  chrome:{runtime:{id:'test',onMessage:{addListener(fn){receive=fn}}}}
 })
 for(const name of ['listing','scan'])vm.runInContext(source(name+'.js'),page)
 const scan=msg=>new Promise(resolve=>receive(msg,{},resolve))
 const local={},session={},tab={id:1,url}
 const chrome={
  storage:{local:storage(local),session:storage(session),onChanged:event},
  runtime:{onMessage:event},alarms:{onAlarm:event,clear:async()=>{}},
  tabs:{onUpdated:event,onActivated:event,get:async()=>tab,sendMessage:(_,msg)=>scan(msg)},
  notifications:{getPermissionLevel:async()=>'granted',create:async()=>{await Promise.resolve();now+=20;return 'id'}}
 }
 const worker=vm.createContext({Date:Clock,URL,crypto,chrome,importScripts(){},
  changes:()=>[show],transition:()=>({known:{},opened:[show]}),uploadSnapshot:async()=>{now+=10}})
 for(const name of ['listing','alerts','pinned','worker'])vm.runInContext(source(name+'.js'),worker)
 return {worker,local,session,chrome,scan,tab,now:()=>now}
}

for(const mode of ['normal','fast','active']){
 test(mode+' BookMyShow measures each creation from the start of its scan',async()=>{
  const {worker,local,session,tab,scan}=setup()
  const result=await scan({scan:true})
  if(mode==='active')Object.assign(session,{BMS:1,bmsTarget:result.listing})
  else session['pinnedBms:'+mode]={mode,tabId:1,listing:result.listing,sweep:mode==='fast'}
  await worker.run(result,{tab,url})
  // Fast sweep includes three scroll waits and four reads. Other scans read once.
  const read=mode==='fast'?3*300+4*5:5
  assert.deepEqual(Array.from(local.history,r=>[r.kind,r.scanToNotificationMs]),[
   ['New shows',read+10+40],['Availability returned',read+10+20]
  ])
 })
}

test('District history shows measured time only for successful timed alerts',async()=>{
 const {worker,local,session,chrome,now}=setup()
 session.District=2
 const sender={tab:{id:2},url:'https://www.district.in/movies/avengers-doomsday-movie-tickets-in-hyderabad-MV176735'}
 const send=scanStartedAt=>worker.run({shows:[show],scanStartedAt},sender)
 await send(now()-13)
 await send(undefined)
 await send(now()+1)
 await worker.run({action:'test'})
 chrome.notifications.create=async()=>{throw Error('Rejected')}
 await send(now())
 chrome.notifications.getPermissionLevel=async()=>'denied'
 await send(now())
 assert.deepEqual(Array.from(local.history,r=>r.scanToNotificationMs),[undefined,undefined,undefined,undefined,undefined,33])
 assert.equal(local.history[0].delivery,'Failed')
 assert.equal(local.history[1].error,'Rejected')
 const dom=new JSDOM(source('popup.html'))
 try{
  const popup=vm.createContext({chrome,document:dom.window.document})
  vm.runInContext(source('popup.js'),popup)
  await popup.preferences()
  const summaries=Array.from(popup.document.querySelectorAll('#history summary'),s=>s.textContent)
  assert.equal(summaries.length,6)
  assert.match(summaries.pop(),/33 ms/)
  assert.doesNotMatch(summaries.join(' '),/\d+ ms/)
 }finally{dom.window.close()}
})
