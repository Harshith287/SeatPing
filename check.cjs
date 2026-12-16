const {listings,changes}=require('./SeatPingMonitor/scan.js')
const assert=require('node:assert/strict')
for(const [source,count] of [['BMS',32],['District',526]]){
 const shows=listings(require('fs').readFileSync(process.env.USERPROFILE+'/Documents/Codex/2026-12-15/hey/work/'+source+'-avengers.txt','utf8'))
 console.log(source,shows.length)
 assert.equal(shows.length,count)
 assert.deepEqual(changes(null,shows),[])
 assert.deepEqual(changes(shows,shows),[])
 assert.throws(()=>changes(shows,[]))
 assert.deepEqual(changes(shows,[...shows,'New cinema | 10:00']),['New cinema | 10:00'])
}
const vm=require('node:vm'),fs=require('node:fs')
let data={},alerts=[],handler
const chrome={storage:{session:{get:async()=>({BMS:1})},local:{get:async()=>data,set:async x=>Object.assign(data,x)}},runtime:{onMessage:{addListener:f=>handler=f}},alarms:{onAlarm:{addListener(){}}},notifications:{create:async x=>alerts.push(x)}}
const ctx=vm.createContext({chrome,importScripts:path=>vm.runInContext(fs.readFileSync('SeatPingMonitor/'+path,'utf8'),ctx)})
ctx.importScripts('worker.js')
const send=msg=>new Promise(resolve=>handler(msg,{tab:{id:1},url:'https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/et00526289'},resolve))
;(async()=>{
 const shows=['A | 10:00']
 for(const msg of [{shows},{shows},{error:'offline'},{shows:[...shows,'A | 11:00','B | 12:00']},{shows}])assert.equal(await send(msg),true)
 assert.equal(alerts.length,1)
 assert.equal(data.BMS.length,3)
 console.log(alerts[0].title)
})()
let refresh,scan,report,reloads=0
const location=new URL('https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/et00526289/20261217?date=20261217')
location.reload=()=>reloads++
vm.runInNewContext(fs.readFileSync('SeatPingMonitor/scan.js','utf8'),{
 location,document:{title:'Avengers: Doomsday Hyderabad',body:{innerText:'AMB Cinemas: Gachibowli\nNon-cancellable\n09:50 AM'},querySelectorAll:()=>[]},
 chrome:{runtime:{id:'test',onMessage:{addListener:f=>refresh=f},sendMessage:r=>report=r}},setTimeout:f=>scan=f
})
scan()
assert.equal(report.shows[0],'AMB Cinemas: Gachibowli | 09:50')
refresh({refresh:'BMS'},null,ok=>assert.equal(ok,true))
assert.equal(reloads,1)
location.pathname=location.pathname.replace('20261217','20261218')
scan()
assert.ok(report.error)
refresh({refresh:'BMS'},null,ok=>assert.equal(ok,false))
assert.equal(reloads,1)
const {JSDOM}=require(process.env.USERPROFILE+'/Documents/Codex/2026-12-15/hey/outputs/TicketWatch/node_modules/jsdom')
const {window:w}=new JSDOM('<section><div>AMB Cinemas</div><div>Non-cancellable</div><button><span>09:50 AM</span></button></section>')
const doc=w.document, card=doc.querySelector('section'),chip=doc.querySelector('button')
for(const e of doc.querySelectorAll('*')){
 e.innerText=e.textContent
 e.getClientRects=()=>[{}]
}
card.innerText='AMB Cinemas\nNon-cancellable\n09:50 AM'
ctx.document=doc
ctx.getComputedStyle=w.getComputedStyle.bind(w)
const k='AMB Cinemas | 09:50'
for(const [color,state] of [['#aaa','Grey'],['#31d175','Available'],['#ffab00','Filling fast'],['#2355ee','Unknown']]){
 chip.style.border='2px solid '+color
 assert.equal(ctx.availability([k])[k],state)
}
chip.disabled=true
assert.equal(ctx.availability([k])[k],'Unavailable')
let prev={}
for(const [state,count] of [['Available',0],['Grey',0],['Unknown',0],['Filling fast',1],['Available',0],['Unavailable',0],['Available',1]]){
 const {known,opened}=ctx.transition(prev,{[k]:state})
 assert.equal(opened.length,count)
 prev=known
}
console.log('Availability tests passed')
chip.disabled=false
chip.style.border='none'
chip.style.borderTop='1px solid rgb(255, 171, 0)'
chip.innerHTML='<span>09:50</span> <span>AM</span> 4K'
chip.innerText='09:50 AM 4K'
assert.equal(ctx.availability([k])[k],'Filling fast')
chip.style.borderTop='none'
chip.setAttribute('aria-label','09:50 AM Available')
assert.equal(ctx.availability([k])[k],'Available')
chip.setAttribute('aria-label','09:50 AM Sold out')
assert.equal(ctx.availability([k])[k],'Unavailable')
chip.removeAttribute('aria-label')
const reasons={}
assert.equal(ctx.availability([k],reasons)[k],'Unknown')
assert.match(reasons[k],/marker/)
console.log('Split label, alternate border, accessibility and diagnostic tests passed')
