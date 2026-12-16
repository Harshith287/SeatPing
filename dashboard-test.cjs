const fs=require('node:fs'),assert=require('node:assert/strict')
const base=process.env.USERPROFILE+'/Documents/Codex/2026-12-15/hey/outputs/TicketWatch/'
const {JSDOM}=require(base+'node_modules/jsdom')
let data={current:{'Cinema A | 10:00':'Available','Cinema B | 15:00':'Unknown'},checked:Date.now(),diagnostics:{'Cinema B | 15:00':'No recognised availability marker'}}
const listeners=new Set()
const {window:w}=new JSDOM(fs.readFileSync(base+'index.html','utf8'),{url:'http://localhost:8787/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 w.chrome={storage:{local:{get:async()=>data},onChanged:{addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f)}}}
 w.fetch=async()=>({ok:false,json:async()=>({})})
 w.EventSource=class{addEventListener(){}close(){}}
 w.matchMedia=()=>({matches:false,addEventListener(){}})
 w.IntersectionObserver=class{observe(){}disconnect(){}}
 w.scrollTo=()=>{}
}})
w.eval(fs.readFileSync('SeatPingMonitor/dashboard.js','utf8'))
const delay=()=>new Promise(r=>setTimeout(r,350))
;(async()=>{
 await delay()
 const root=w.document.querySelector('#seatping-monitor')?.shadowRoot
 assert.ok(root)
 assert.match(root.textContent,/Cinema A/)
 assert.match(root.textContent,/No recognised/)
 root.querySelectorAll('button')[1].click()
 await delay()
 assert.ok(!root.textContent.includes('15:00Unknown'))
 assert.equal(root.querySelectorAll('article').length,1)
 data={current:{'Cinema C | 18:30':'Available'},checked:Date.now()}
 listeners.forEach(f=>f())
 await delay()
 assert.match(root.textContent,/Cinema C/)
 assert.doesNotMatch(root.textContent,/Cinema A/)
 console.log('Dashboard mount, filter and live storage update passed')
})().finally(()=>w.close())
