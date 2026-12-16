import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {JSDOM} from 'jsdom'
import {EventSource} from 'undici'
import {bookMyShowRoute} from '../bms-feed.mjs'

async function waitFor(condition, attempts=150) {
 for (let i=0; i<attempts; i++) {
  if (condition()) return
  await delay(20)
 }
 assert.fail('Timed out waiting for '+condition)
}

test('Discover follows saved scans immediately and keeps an explicit listing', async t => {
 const route = bookMyShowRoute({key:'test',file:':memory:'})
 let connection
 const server = createServer((req,res) => {
  if (req.url==='/api/bookmyshow/events') connection=res
  if (!route(req,res)) res.writeHead(404).end()
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const base = 'http://127.0.0.1:'+server.address().port
 let stream
 const messages = []
 t.after(() => {
  stream?.close()
  server.close()
  server.closeAllConnections()
 })
 const dom = new JSDOM(readFileSync('index.html','utf8'),{
  runScripts:'dangerously',url:base,
  beforeParse(w) {
   w.AbortController = AbortController
   w.fetch = (url,opts) => fetch(new URL(url,base),opts)
   w.EventSource = class extends EventSource {
    constructor(url) {
     super(new URL(url,base).href)
     if (!url.includes('bookmyshow')) return
     stream = this
     this.addEventListener('message', e => messages.push(e.data))
    }
   }
  }
 })
 t.after(() => dom.window.close())
 const panel = () => dom.window.document.querySelector('[aria-label="Shared BookMyShow listings"]')
 const select = () => panel()?.querySelector('select')
 const start = Date.now()
 async function scan(movie,offset,status='Unknown') {
  const day='2099-01-01'
  const listing={id:'et'+movie+'/'+day,day,movie}
  const res=await fetch(base+'/api/bookmyshow',{
   method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},
   body:JSON.stringify({listing,checked:start+offset,shows:[{cinema:'AMB',time:'09:50',status}]})
  })
  return (await res.json()).saved
 }
 await waitFor(()=>stream?.readyState===1 && panel()?.textContent.includes('Waiting'))
 assert.equal(await scan('111',0),true)
 await waitFor(()=>select()?.options.length===2)
 const first=stream
 select().value='et111/2099-01-01'
 select().dispatchEvent(new dom.window.Event('change',{bubbles:true}))
 await waitFor(()=>first.readyState===2 && stream.readyState===1 && panel().querySelector('h3'))
 assert.equal(await scan('111',0),false)
 assert.equal(await scan('222',1),true)
 await waitFor(()=>select().options.length===3)
 assert.equal(select().value,'et111/2099-01-01')
 assert.equal(panel().querySelector('h3').textContent,'111')
 assert.equal(await scan('111',2,'Available'),true)
 await waitFor(()=>panel().textContent.includes('1 available'))
 assert.deepEqual(messages,['saved','saved','saved'])
 // A save during a disconnect must appear on reconnect, before the 30s poll.
 connection.end()
 await waitFor(()=>stream.readyState===0)
 assert.equal(await scan('111',3,'Grey'),true)
 await waitFor(()=>panel().textContent.includes('Grey'),350)
 assert.equal(select().value,'et111/2099-01-01')
})
