import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {createMetadata,matchMovie} from '../tmdb.mjs'
const row=['Sample','2026-12-23','Telugu']
const hit={title:'Sample',original_language:'te',release_date:row[1],id:123}
test('skip ambiguous or mismatched releases',()=>{
 for(const change of [{original_language:'ta'},{release_date:'1999-01-01'},{adult:true},{title:'Other'}])
 assert.equal(matchMovie(row,[{...hit,...change}]),null)
 assert.equal(matchMovie(row,[hit,{...hit,id:456}]),null)
})
test('no credentials makes no calls',()=>{
 assert.equal(createMetadata({token:''})([row]).status,'not-configured')
})
test('server searches and caches only matched metadata, then discovers new titles',async()=>{
 let count=0
 const get=createMetadata({token:'test-secret',request:async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer test-secret')
  count++
  if(url.pathname.endsWith('/search/movie'))return Response.json({results:[hit]})
  assert.equal(url.searchParams.get('append_to_response'),'credits,videos')
  return Response.json({...hit,poster_path:'/poster.jpg',backdrop_path:'/scene.jpg',vote_average:7.6,vote_count:3,overview:'Story',videos:{results:[{site:'YouTube',type:'Trailer',official:true,key:'abcdefghijk'}]},credits:{cast:[{name:'Cast member'}]}})
 }})
 assert.equal(get([row]).status,'loading')
 await tick()
 const data=get([row])
 assert.equal(data.status,'ready')
 assert.equal(data.movies.Sample.poster,'https://image.tmdb.org/t/p/w500/poster.jpg')
 assert.equal(data.movies.Sample.banner,'https://image.tmdb.org/t/p/w1280/scene.jpg')
 assert.equal(data.movies.Sample.trailer,'abcdefghijk')
 assert.equal(data.movies.Sample.rating,'7.6')
 assert.deepEqual(data.movies.Sample.cast,['Cast member'])
 assert.ok(!JSON.stringify(data).includes('test-secret'))
 get([row]);assert.equal(count,2)
 get([row,['Other',row[1],'Telugu']]);await tick();assert.equal(count,3)
})
test('back off after rejected tokens or throttling',async()=>{
 for(const status of [401,429]){
 let calls=0
 const get=createMetadata({token:'test',request:async()=>{calls++;return new Response('',{status})}})
 get([row]);await tick()
 assert.equal(get([row]).status,status===401?'invalid-token':'rate-limited')
 assert.equal(calls,1)
 }
})
test('distinguishes a certificate failure from rejected credentials',async()=>{
 const get=createMetadata({token:'test',request:async()=>{throw new Error('TLS',{cause:{code:'UNABLE_TO_VERIFY_LEAF_SIGNATURE'}})}})
 get([row]);await tick()
 assert.equal(get([row]).status,'certificate-error')
})

