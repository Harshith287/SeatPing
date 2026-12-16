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
 function request(method,payload,authorization){
  const req=Object.assign(Readable.from(payload?[JSON.stringify(payload)]:[]),{
   url:'/api/bookmyshow',method,headers:{authorization,'content-type':'application/json'}
  })
  return new Promise(resolve=>{
   let status
   assert.equal(route(req,{writeHead(value){status=value},end(text){resolve([status,JSON.parse(text)])}}),true)
  })
 }
 try {
  const checked=Date.now()
  const payload={checked,shows:[{cinema:'AMB',time:'09:50',status:'Unknown',seats:23}]}
  assert.deepEqual(await request('GET'),[200,{snapshot:null}])
  assert.equal((await request('POST',payload))[0],401)
  assert.deepEqual(await request('POST',payload,'Bearer test-key'),[200,{saved:true}])
  assert.deepEqual(await request('POST',{...payload,checked:checked-1},'Bearer test-key'),[200,{saved:false}])
  const [status,{snapshot}]=await request('GET')
  assert.equal(status,200)
  assert.equal(snapshot.checked,checked)
  assert.deepEqual(snapshot.shows,[{cinema:'AMB',time:'09:50',status:'Unknown',seats:null}])
 } finally {
  // SQLite keeps the file open on Windows until the worker exits.
  try {rmSync(folder,{recursive:true,force:true})} catch(error){if(error.code!=='EBUSY'&&error.code!=='EPERM')throw error}
 }
})
