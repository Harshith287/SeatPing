// Run with node tests/recovery-browser.mjs and open the printed loopback URL.
// Uses real EventSource and the actual collector scripts with in-memory Chrome API doubles.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {bookMyShowRoute} from '../bms-feed.mjs'
const asset=name=>readFileSync(new URL('../SeatPingMonitor/'+name,import.meta.url),'utf8')
const route=bookMyShowRoute({file:':memory:',key:'fixture'})
let connections=0
const server=createServer((req,res)=>{
 if(req.url==='/'){
  res.setHeader('Content-Type','text/html')
  return res.end(asset('collector.html').replace('<script src="collector.js"></script>',`
   <output id="result">Running</output>
   <script>
   ;(()=>{
   const data={},alerts=[]
   const area={get:async()=>data,set:async values=>Object.assign(data,values),remove:async k=>delete data[k]}
   const chrome={storage:{local:area,session:area},permissions:{request:async()=>true},
    runtime:{sendMessage:async msg=>receiveCollectorAlert(msg,1)}}
   function expired(){return false}
   function deliverAlert(provider,kind){alerts.push(kind)}
   ${asset('availability.js')}
   ${asset('collector-alerts.js')}
   ${asset('collector.js')}
   const result=document.getElementById('result')
   let retries=0
   const test=setInterval(()=>{
    if(!watch && !connect.disabled){
     server.value=location.origin
     listing.value='et1/2099-01-01'
     form.requestSubmit()
    }
    if(status.textContent.includes('retrying'))retries++
    if(data['resume|'+location.origin+'|et1/2099-01-01']?.checked && retries && alerts.length){
     clearInterval(test)
     result.textContent=alerts.join()==='Missed · Availability returned'?'PASS: reconnected and recovered one alert':'FAIL '+alerts
     disconnect.click()
    }
   },100)
   })()
   </script>`))
 }
 if(req.url.startsWith('/api/bookmyshow/events') && ++connections===1){
  setTimeout(async()=>{
   res.end()
   await publish('Available')
   await new Promise(resolve=>setTimeout(resolve,30))
   await publish('Grey')
  },700)
 }
 if(!route(req,res)){res.writeHead(404);res.end()}
})
server.listen(0,'127.0.0.1')
await new Promise(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+server.address().port
async function publish(status){
 const checked=Date.now()
 const response=await fetch(url+'/api/bookmyshow',{method:'POST',headers:{authorization:'Bearer fixture','content-type':'application/json'},
  body:JSON.stringify({listing:{id:'et1/2099-01-01',day:'2099-01-01',movie:'Fixture'},checked,collectorDetectedAt:checked,
   shows:[{cinema:'Test cinema',time:'18:00',status}]})})
 if(!(await response.json()).saved)throw Error('Fixture failed')
}
await publish('Grey')
console.log(url)
if(process.argv.includes('--check')){
 const {JSDOM}=await import('jsdom')
 const dom=await JSDOM.fromURL(url,{runScripts:'dangerously',beforeParse(window){
  Object.assign(window,{EventSource,fetch,AbortSignal})
 }})
 const output=dom.window.document.getElementById('result')
 for(let i=0;i<100 && output.textContent==='Running';i++)await new Promise(resolve=>setTimeout(resolve,100))
 console.log(output.textContent)
 dom.window.close()
 server.close()
 server.closeAllConnections()
 if(!output.textContent.startsWith('PASS'))process.exitCode=1
}
