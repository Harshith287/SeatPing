import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {test} from 'node:test'
import {bookMyShowRoute} from '../bms-feed.mjs'

test('shared feed keeps only the newest authorized snapshot and preserves unknown seats',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'seatping-feed-'))
 const route=bookMyShowRoute({key:'test-key',file:join(folder,'feed.sqlite')})
 function request(method,payload,authorization,path='/api/bookmyshow'){
  const req=Object.assign(Readable.from(payload?[JSON.stringify(payload)]:[]),{
   url:path,method,headers:{authorization,'content-type':'application/json'}
  })
  return new Promise(resolve=>{
   let status
   assert.equal(route(req,{writeHead(value){status=value},end(text){resolve([status,JSON.parse(text)])}}),true)
  })
 }
 try {
  const checked=Date.now()
  const payload={checked,shows:[{cinema:'AMB',time:'09:50',status:'Unknown',seats:23}]}
  assert.deepEqual(await request('GET'),[200,{snapshot:null,listings:[]}])
  assert.equal((await request('POST',payload))[0],401)
  assert.deepEqual(await request('POST',payload,'Bearer test-key'),[200,{saved:true}])
  assert.deepEqual(await request('POST',{...payload,checked:checked-1},'Bearer test-key'),[200,{saved:false}])
  const [status,{snapshot}]=await request('GET')
  assert.equal(status,200)
  assert.equal(snapshot.checked,checked)
  assert.deepEqual(snapshot.shows,[{cinema:'AMB',time:'09:50',status:'Unknown',seats:null}])
  const feed='/api/bookmyshow?listing=et00526289%2F2026-12-17&after='
  const other={id:'et987/2026-12-18',movie:'Other',day:'2026-12-18'}
  for(const ms of [checked-3000,checked-2000,checked-1000,checked-2000]){
   await request('POST',{...payload,listing:other,checked:ms,collectorDetectedAt:ms},'Bearer test-key')
  }
  const recovery=feed.replace('et00526289%2F2026-12-17','et987%2F2026-12-18')
  const get=async cursor=>(await request('GET',null,null,recovery+cursor))[1]
  assert.deepEqual((await get(0)).history,[])
  assert.deepEqual((await get(checked-3000)).history.map(x=>x.checked),[checked-2000])
  assert.equal((await get(checked-1000)).snapshot.checked,checked-1000)
  assert.equal((await request('GET',null,null,feed+'0'))[1].snapshot,null)
  const next={id:'et123456/2026-12-18',movie:'Second movie',day:'2026-12-18'}
  const auth='Bearer test-key'
  assert.deepEqual(await request('POST',{...payload,listing:next},auth),[200,{saved:true}])
  await request('POST',{...payload,listing:next,checked:checked+1,shows:[{cinema:'Other cinema',time:'10:00',status:'Available'}]},auth)
  const [,first]=await request('GET',undefined,undefined,'/api/bookmyshow?listing=et00526289%2F2026-12-17')
  const [,second]=await request('GET',undefined,undefined,'/api/bookmyshow?listing=et123456%2F2026-12-18')
  assert.equal(first.snapshot.checked,checked)
  assert.equal(first.snapshot.shows[0].cinema,'AMB')
  assert.equal(second.snapshot.checked,checked+1)
  assert.equal(second.snapshot.shows[0].cinema,'Other cinema')
  assert.equal(first.listings.length,3)
  assert.equal((await request('POST',{...payload,listing:{...next,day:'2026-12-19'}},auth))[0],400)
 } finally {
  // SQLite keeps the file open on Windows until the worker exits.
  try {rmSync(folder,{recursive:true,force:true})} catch(error){if(error.code!=='EBUSY'&&error.code!=='EPERM')throw error}
 }
})
