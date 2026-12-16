import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {community} from '../community.mjs'
const movie='Film'
const input={action:'report',movie,theatre:'AMB Cinemas',source:'BMS',type:'Bookings open',category:'Recliner',day:'2027-02-05',time:'19:15'}
const reporter={sub:'reporter'},second={sub:'second'},owner={sub:'owner'}
function setup(t){
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE people(sub TEXT)')
 t.after(()=>db.close())
 let now=Date.parse('2027-02-05T16:00+05:30')
 const rule={enabled:true,movie,community:true,theatre:'AMB',day:input.day,from:'19:00',to:'20:00',type:'both',source:'both',category:'Recliner'}
 const events=[]
 const board=community(db,make=>{
  for(const r of [rule,{...rule,community:false},{...rule,category:'Standard'},{...rule,source:'District'},{...rule,enabled:false}]){
   const e=make([r,r])
   if(e)events.push(e)
  }
 },{clock:()=>now,catalog:()=>[[movie,'','','https://www.district.in/movies/test','https://in.bookmyshow.com/movies/test']]})
 db.prepare('INSERT INTO moderators VALUES(?)').run(owner.sub)
 return {...board,events,advance:ms=>{now+=ms}}
}
test('moderation, distinct confirmations, anonymous public view, exact opt-in delivery',t=>{
 const {list,update,events}=setup(t)
 assert.throws(()=>update(null,input),{status:401})
 assert.throws(()=>list(reporter,true),{status:403})
 update(reporter,{...input,url:'https://example.com/'})
 update(reporter,input)
 assert.equal(list(null).rows.length,0)
 const {id}=list(owner,true).rows[0]
 assert.equal(list(owner,true).stats.pending,1)
 assert.equal(list(second).rows[0].votes,1)
 update(second,input);update(second,{id,action:'confirm'})
 assert.equal(list(owner,true).rows[0].votes,2)
 assert.throws(()=>update(second,{id,action:'approve'}),{status:403})
 assert.equal(events.length,0)
 update(owner,{id,action:'approve'})
 assert.equal(events.length,1)
 assert.match(events[0].text,/Community report/)
 assert.equal(events[0].url,'https://in.bookmyshow.com/movies/test')
 assert.equal(list(null).rows[0].state,'published')
 assert.equal(list(null).rows[0].author,undefined)
 assert.throws(()=>update(owner,{id,action:'approve'}),{status:409})
 assert.equal(events.length,1)
 update(owner,{id,action:'retract'})
 assert.equal(list(null).rows.length,0)
 assert.equal(list(owner,true).rows[0].state,'retracted')
})
test('reject forged fields, past dates, spam and expired approvals',t=>{
 const {update,list,advance,events}=setup(t)
 for(const change of [{time:'15:00'},{day:'2027-02-31'},{source:'other'},{movie:'Other'},{theatre:'Unknown'}]){
  assert.throws(()=>update(reporter,{...input,...change}),{status:400})
 }
 update(reporter,input)
 update(owner,{id:list(owner,true).rows[0].id,action:'reject'})
 assert.throws(()=>update(reporter,input),{status:409})
 for(let i=0;i<9;i++)update(reporter,{...input,time:'20:0'+i})
 assert.throws(()=>update(reporter,{...input,time:'21:55'}),{status:429})
 const id=list(owner,true).rows[0].id
 advance(3600001)
 assert.throws(()=>update(owner,{id,action:'approve'}),{status:409})
 assert.equal(list(owner,true).stats.pending,0)
 assert.equal(events.length,0)
})
test('only moderators can curate the Discover spotlight',t=>{
 const {update,featured}=setup(t)
 assert.throws(()=>update(second,{action:'feature',movie}),{status:403})
 update(owner,{action:'feature',movie})
 assert.deepEqual(featured(),[movie])
 update(owner,{action:'unfeature',movie})
 assert.deepEqual(featured(),[])
})
