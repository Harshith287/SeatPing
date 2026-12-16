import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {telegram} from '../telegram.mjs'
test('Telegram uses private one-time links, explicit confirmation and per-account routing',async t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 let time=0,updates=[],sent=[]
 const bot=telegram(db,{token:'mock',clock:()=>time,request:async(url,opts)=>{
  const method=url.split('/').pop()
  const body=JSON.parse(opts.body)
  if(method==='sendMessage')sent.push(body)
  return Response.json({ok:true,result:method==='getMe'?{is_bot:true,username:'SeatPingBot'}:method==='getUpdates'?updates.filter(x=>x.update_id>=body.offset):true})
 }})
 const start=async sub=>new URL((await bot.begin(sub)).url).searchParams.get('start')
 const push=(code,id,type='private')=>updates.push({update_id:updates.length+1,message:{text:'/start '+code,chat:{type,id},from:{id}}})
 const a=await start('a'),b=await start('b')
 push(a,1,'group');push(b,2)
 assert.equal((await bot.confirm('a')).status,'waiting')
 await assert.rejects(bot.send('b','test'))
 assert.equal((await bot.confirm('b')).status,'connected')
 push(a,1);push(a,3)
 assert.equal((await bot.confirm('a')).status,'connected')
 await bot.send('a','A');await bot.send('b','B')
 assert.deepEqual(sent.map(x=>[x.chat_id,x.text]),[['1','A'],['2','B']])
 push(await start('c'),1)
 assert.equal((await bot.confirm('c')).status,'in-use')
 bot.remove('a');await assert.rejects(bot.send('a','test'))
 push(await start('d'),4);time+=600001
 assert.equal((await bot.confirm('d')).status,'available')
})
