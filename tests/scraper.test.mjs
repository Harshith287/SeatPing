import {test} from 'node:test'
import assert from 'node:assert/strict'
import {extract,compare} from '../scraper/extract.js'
const settings={movie:'Example',day:'2027-01-20',source:'BMS'}
test('parse inert HTML, ignore legend and collapse duplicates',()=>{
 const scan=extract('<div>AVAILABLE</div><div>PVR: Test Mall</div><p>Cancellation available</p><script>02:00 PM</script><button>12:05 <span>AM</span></button><div hidden>10:45 AM</div><div>12:40 PM</div><time>12:40 PM</time>',settings)
 assert.deepEqual(scan.shows.map(x=>x.start.slice(11,16)),['00:05','12:40'])
 assert.equal(scan.shows[0].theatre,'PVR: Test Mall')
 assert.equal(scan.shows[0].seats,null)
 assert.equal(scan.shows[0].open,null)
})
test('District venue grouping and schedule differences',()=>{
 const text='Available\nFilling fast\nCinema One\nNon-cancellable\n06:20 PM\n3D\nHall Two\nNon-cancellable\n10:50 PM'
 const scan=input=>extract(input,{...settings,source:'District'})
 const a=scan(text),b=scan(text+'\n11:30 PM')
 assert.equal(a.shows[1].theatre,'Hall Two')
 assert.equal(compare(a).baseline,true)
 assert.equal(compare(b,a).added.length,1)
 assert.equal(compare(b,b).added.length,0)
 assert.equal(compare(b,{...a,day:'2027-01-21'}).baseline,true)
})
test('reject blocked pages, empty listings and impossible dates',()=>{
 for(const input of ['Access denied','Available\nAlmost full','12:00 PM'])assert.throws(()=>extract(input,settings))
 assert.throws(()=>extract('PVR\n10:20 AM',{...settings,day:'2027-02-30'}))
})
