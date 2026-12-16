import {JSDOM} from 'jsdom'
import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
test('React catalog, filters, carousel, watchlist, tickets and refresh',async t=>{
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',resources:'usable',url:pathToFileURL('index.html').href,beforeParse(w){w.HTMLDialogElement.prototype.showModal=function(){this.open=true}}})
 const w=dom.window
 t.after(()=>w.close())
 const $=s=>w.document.querySelector(s)
 const click=async s=>{$(s).click();await delay(40)}
 for(let i=0;i<80&&!$('article');i++)await delay(50)
 const rows=JSON.parse(fs.readFileSync('movies.json'))
 assert.equal(+$ ('#count').textContent,rows.length)
 const before=$("h1").textContent;await click('[aria-label="Next movie"]')
 assert.notEqual($("h1").textContent,before)
 await click('#hero .primary')
 assert.ok(w.document.querySelectorAll('#detailLinks a').length>=1)
 await click('.backBtn')
 await click('article .save')
 await click('nav button:last-child')
 assert.equal($('#count').textContent,'1')
 await click('nav button:first-child')
 await click('.tabs button:last-child')
 const n=+$('#count').textContent
 await click('.tabs button:nth-child(2)')
 assert.equal(n+Number($('#count').textContent),rows.length)
 await click('.tabs button:first-child')
 w.receiveCatalog({checked:'2099-01-01',rows:rows.slice(1)})
 await delay(80)
 assert.equal(+$ ('#count').textContent,rows.length-1)
 await click('#alerts')
 assert.match($('dialog').textContent,/Booking alerts/)
})



test('movie alert editor saves, pauses and removes a rule',async t=>{
 const mem=new Map()
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',resources:'usable',url:pathToFileURL('index.html').href+'#movie=Dune%3A%20Part%20Three',beforeParse(w){
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
  Object.defineProperty(w,'localStorage',{value:{getItem:key=>mem.get(key),setItem:(k,v)=>mem.set(k,v)}})
 }})
 t.after(()=>dom.window.close())
 const $=s=>dom.window.document.querySelector(s)
 const click=async s=>{$(s).click();await delay(60)}
 for(let i=0;i<60&&!$('.filmHero');i++)await delay(50)
 await click('.filmHero .primary')
 assert.equal($('.editor select').value,'Dune: Part Three')
 await click('.editor .primary')
 const saved=()=>JSON.parse(mem.get('seatping-rules'))
 assert.equal(saved()[0].movie,'Dune: Part Three')
 await click('.rule button:nth-child(2)')
 assert.equal(saved()[0].enabled,false)
 await click('.rule button:last-child')
 assert.equal(saved().length,0)
})
test('Avengers player loads only on demand and closing removes the iframe',async t=>{
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',url:pathToFileURL('index.html').href+'#movie=Avengers%3A%20Doomsday'})
 const w=dom.window
 t.after(()=>w.close())
 const $=s=>w.document.querySelector(s)
 for(let i=0;i<40&&!w.receiveCatalog;i++)await delay(30)
 w.receiveCatalog({checked:new Date().toISOString(),rows:JSON.parse(fs.readFileSync('movies.json'))})
 await delay(80)
 assert.equal($('iframe'),null)
 $('.clipFrame button').click();await delay(50)
 assert.match($('iframe').src,/youtube-nocookie\.com\/embed\/irVNGjRFZGk\?/)
 assert.ok($('iframe').hasAttribute('allowfullscreen'))
 $('.stopClip').click();await delay(50)
 assert.equal($('iframe'),null)
})

test('guest dashboard shows saved movies and adds a favourite cinema',async t=>{
 const memory=new Map([['seatping-watchlist','["Dune: Part Three"]']])
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'dangerously',resources:'usable',url:pathToFileURL('index.html').href+'#dashboard',beforeParse(w){
  Object.defineProperty(w,'localStorage',{value:{getItem:key=>memory.get(key),setItem:(k,v)=>memory.set(k,v)}})
 }})
 const w=dom.window
 t.after(()=>w.close())
 const $=s=>w.document.querySelector(s)
 for(let i=0;i<60&&!$('.venueForm');i++)await delay(50)
 assert.match($('.dashboard').textContent,/Dune: Part Three/)
 const select=$('.venueForm select')
 select.value='AMB Cinemas'
 select.dispatchEvent(new w.Event('change',{bubbles:true}))
 await delay(50)
 $('.venueForm button').click()
 await delay(50)
 assert.deepEqual(JSON.parse(memory.get('seatping-theatres')),['AMB Cinemas'])
})
