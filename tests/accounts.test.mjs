import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {accounts} from '../accounts.mjs'
test('Google sign-in, cross-device data, separate accounts and revoked sessions',async t=>{
 const service=accounts({file:':memory:',clientId:'demo',verify:async(credential,audience)=>{
  assert.equal(audience,'demo')
  const {sub,nonce}=JSON.parse(credential)
  return {sub,nonce,email:sub+'@example.com',name:sub,email_verified:true}
 }})
 const server=createServer((req,res)=>service.handle(req,res))
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>{server.close();service.close()})
 const origin='http://127.0.0.1:'+server.address().port
 const call=(url,cookie='',data,method=data?'POST':'GET')=>fetch(origin+'/api/'+url,{method,headers:{cookie,origin,'Content-Type':'application/json'},body:JSON.stringify(data)})
 const cookie=r=>r.headers.getSetCookie()[0].split(';')[0]
 async function login(sub,invalid=false){
  const challenge=await call('account/challenge','',{})
  const {nonce}=await challenge.json()
  const proof={credential:JSON.stringify({sub,nonce:invalid?'bad':nonce})}
  const response=await call('account/login',cookie(challenge),proof)
  if(invalid){assert.equal(response.status,401);return}
  assert.equal(response.status,200)
  assert.match(response.headers.get('set-cookie'),/HttpOnly/)
  assert.equal((await call('account/login',cookie(challenge),proof)).status,401)
  return cookie(response)
 }
 await login('invalid',true)
 const a=await login('a'),b=await login('b')
 const profile=async c=>(await (await call('account',c)).json()).user
 assert.equal((await call('rules')).status,401)
 for(const [kind,value] of [['saved','Dune'],['venues','PVR']]){
  assert.equal((await call('account/preferences',a,{kind,value,add:true})).status,200)
 }
 const rule={id:'a',movie:'Dune',theatre:'PVR',day:'',from:'',to:'',type:'both',source:'both',enabled:true}
 assert.equal((await call('rules',a,[rule],'PUT')).status,200)
 service.record(r=>r.length?{text:'private alert'}:null)
 const second=await login('a')
 assert.deepEqual((await profile(second)).saved,['Dune'])
 assert.deepEqual((await profile(second)).venues,['PVR'])
 assert.deepEqual((await profile(second)).rules,[rule])
 assert.equal((await profile(second)).events.length,1)
 const other=await profile(b)
 for(const key of ['saved','venues','rules','events'])assert.deepEqual(other[key],[])
 await call('account/logout',a,{})
 assert.equal(await profile(a),null)
 assert.equal((await call('rules',a)).status,401)
 assert.equal((await profile(second)).name,'a')
})
