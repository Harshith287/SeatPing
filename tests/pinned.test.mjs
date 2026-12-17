import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {randomUUID} from 'node:crypto'

test('tab changes leave independent Normal and Fast Watch scans scheduled',async()=>{
 const url=(name,id)=>'https://in.bookmyshow.com/movies/hyderabad/'+name+'/buytickets/'+id+'/20990101'
 const tabs=[{id:1,url:url('dune','ET100')},{id:2,url:url('eetha','ET200')}]
 const data={}, local={}, alarms=new Map(), uploads=[], calls=[]
 const alerts=[]
 let active=0, alarmHandler, activated, fullScanFinished=false
 const storage=values=>({
  get:async keys=>keys==null?{...values}:Object.fromEntries([].concat(keys).map(key=>[key,values[key]])),
  set:async entries=>Object.assign(values,entries),
  remove:async keys=>[].concat(keys).forEach(key=>delete values[key]),
  clear:async()=>Object.keys(values).forEach(key=>delete values[key])
 })
 const context=vm.createContext({URL,console,crypto:{randomUUID},importScripts(){},
  changes:(old,shows)=>old?shows.filter(show=>!old.includes(show)):[],
  deliverAlert:async (_,kind,shows,__,___,____,detectedAt)=>{
   alerts.push({kind,shows,detectedAt,fullScanFinished})
   return shows
  },
  transition:()=>({known:{},opened:[]}),uploadSnapshot:async (_,__,listing)=>uploads.push(listing.id),
  chrome:{
   storage:{session:storage(data),local:storage(local)},
   alarms:{create:async(name,options)=>alarms.set(name,options),clear:async name=>alarms.delete(name),
    onAlarm:{addListener(fn){alarmHandler=fn}}},
   tabs:{query:async()=>[tabs[active]],get:async id=>({...tabs[id-1],active:tabs[active].id===id}),
    reload:async id=>calls.push(['reload',id]),sendMessage:async(id,msg)=>{
     calls.push([msg.fullScan?'full':'scan',id])
     const scan=result(id)
     if(msg.sweepId){
      const states={'Cinema | 11:00':'Available'}
      const sender={frameId:0,tab:tabs[id-1],url:scan.pageUrl}
      for(let i=0;i<2;i++)await context.receiveSweepProgress({sweepId:msg.sweepId,states,detectedAt:123},sender)
      scan.shows.push(...Object.keys(states))
      Object.assign(scan.states,states)
      fullScanFinished=true
     }
     return scan
    },
    onActivated:{addListener(fn){activated=fn}},onUpdated:{addListener(){}}},
   runtime:{onMessage:{addListener(){}}}
  }
 })
 function result(id){
  const pageUrl=tabs[id-1].url
  return {pageUrl,listing:{...context.bmsListing(pageUrl),movie:'Movie '+id},shows:['Cinema | 10:00'],states:{'Cinema | 10:00':'Available'}}
 }
 for(const name of ['listing','pinned','worker'])vm.runInContext(readFileSync(new URL('../SeatPingMonitor/'+name+'.js',import.meta.url),'utf8'),context)
 await context.run({action:'pin',mode:'fast'})
 active=1
 await context.run({action:'pin',mode:'normal'})
 assert.equal(alarms.get('pinned-bms-fast').periodInMinutes,1)
 assert.equal(alarms.get('pinned-bms-normal').periodInMinutes,5)
 active=0
 activated({tabId:1})
 await context.enqueue(()=>{})
 assert.equal(data['pinnedBms:normal'].tabId,2)
 assert.equal(data['pinnedBms:fast'].tabId,1)
 active=1
 alarmHandler({name:'pinned-bms-fast'})
 alarmHandler({name:'pinned-bms-normal'})
 await context.enqueue(()=>{})
 await context.run(result(1),{tab:tabs[0],url:tabs[0].url})
 await context.run(result(2),{tab:tabs[1],url:tabs[1].url})
 assert.deepEqual(calls.slice(-3),[['reload',1],['reload',2],['full',1]])
 assert.deepEqual(alerts.map(alert=>[alert.kind,alert.detectedAt,alert.fullScanFinished]),[['New shows',123,false]])
 assert.deepEqual(uploads.slice(-2),['et100/2099-01-01','et200/2099-01-01'])
 await context.run({action:'unpin',mode:'fast'})
 assert.equal(alarms.has('pinned-bms-fast'),false)
 assert.equal(alarms.has('pinned-bms-normal'),true)
})
