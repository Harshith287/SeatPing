import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

test('collector snapshots establish a baseline and alert once on real transitions',async()=>{
 const storage={}
 const alerts=[]
 let now=Date.parse('2026-12-17T06:00:00Z')
 const context=vm.createContext({
  Date:{now:()=>now},expired:()=>false,
  chrome:{runtime:{getURL:path=>'chrome-extension://test/'+path},tabs:{get:async()=>({url:'chrome-extension://test/collector.html'})},storage:{session:{
   get:async key=>({[key]:storage[key]}),
   set:async values=>Object.assign(storage,values),
   remove:async key=>{delete storage[key]}
  }}},
  deliverAlert:async (...args)=>alerts.push(args)
 })
 for(const script of ['availability.js','collector-alerts.js']){
  vm.runInContext(readFileSync(new URL('../SeatPingMonitor/'+script,import.meta.url),'utf8'),context)
 }
 const durable={}
 context.chrome.storage.local={
  get:async key=>({[key]:durable[key]}),
  set:async values=>Object.assign(durable,values)
 }
 const id='et00526289/2026-12-17'
 const show={cinema:'Cinema A',time:'17:00'}
 const publish=(shows,checked=now,replay=false)=>context.receiveCollectorAlert({id,replay,action:'collectorSnapshot',snapshot:{
  id,day:'2026-12-17',movie:'Avengers: Doomsday',checked,collectorDetectedAt:checked,shows
 }},1)
 await publish([{...show,status:'Unavailable'}])
 assert.equal(alerts.length,0)
 assert.equal(await context.collectorOwns(id),true)
 now+=60000
 const changes=[{...show,status:'Available'},{...show,time:'20:00',status:'Filling fast'}]
 await publish(changes)
 await publish(changes)
 assert.equal(alerts.length,2)
 assert.equal(alerts[0][1],'Availability returned')
 assert.equal(alerts[1][1],'New shows')
 assert.equal(alerts[0][6],now)
 assert.equal(alerts[0][7],true)
 now+=136000
 assert.equal(await context.collectorOwns(id),false)
 await publish(changes)
 assert.equal(alerts.length,2)
 await publish([{...show,status:'Grey'}],++now)
 const start=now
 now+=360000
 for(const key of Object.keys(storage))delete storage[key]
 await publish(changes,start+60000,true)
 await publish(changes,start+60000,true)
 await publish(changes)
 assert.equal(alerts.length,3)
 assert.equal(alerts[2][1],'Missed · Availability returned')
 assert.equal(alerts[2][6],start+60000)
 assert.equal(await context.collectorOwns(id),true)
})
