import {createHash,randomBytes} from 'node:crypto'
const hash=value=>createHash('sha256').update(value).digest('hex')
export function telegram(db,{token=process.env.BOT_TOKEN,request=fetch,clock=Date.now}={}){
 if(!token)return null
 const bot=hash(token)
 db.exec(`CREATE TABLE IF NOT EXISTS telegram_links(
   sub TEXT PRIMARY KEY,bot TEXT,chat TEXT UNIQUE,proof TEXT UNIQUE,expires INTEGER,candidate TEXT);
   CREATE TABLE IF NOT EXISTS telegram_offsets(bot TEXT PRIMARY KEY,value INTEGER);`)
 const sql=s=>db.prepare(s)
 const link=sub=>sql('SELECT * FROM telegram_links WHERE sub=? AND bot=?').get(sub,bot)
 async function call(method,body={}){
  const res=await request('https://api.telegram.org/bot'+token+'/'+method,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
   redirect:'error',signal:AbortSignal.timeout(10000)})
  if(!res.ok)throw Error('Telegram unavailable')
  const result=await res.json()
  if(!result.ok)throw Error('Telegram unavailable')
  return result.result
 }
 function state(sub){
  const row=link(sub)
  return row?.chat?'connected':row?.expires>clock()?'waiting':'available'
 }
 async function begin(sub){
  const info=await call('getMe')
  if(!info.is_bot||!/^\w+$/.test(info.username))throw Error('Invalid bot')
  const code=randomBytes(24).toString('hex')
  sql(`INSERT INTO telegram_links(sub,bot,proof,expires) VALUES(?,?,?,?)
       ON CONFLICT(sub) DO UPDATE SET bot=excluded.bot,proof=excluded.proof,expires=excluded.expires,candidate=NULL,chat=NULL`).run(sub,bot,hash(code),clock()+600000)
  return {url:'https://t.me/'+info.username+'?start='+code}
 }
 let pending
 async function scan(){
  const offset=sql('SELECT value FROM telegram_offsets WHERE bot=?').get(bot)?.value||0
  const updates=await call('getUpdates',{offset,timeout:0,allowed_updates:['message']})
  for(const update of updates){
   const msg=update.message
   const code=msg?.text?.match(/^\/start ([a-f0-9]{48})$/)?.[1]
   if(code&&msg.chat?.type==='private'&&msg.from?.id===msg.chat.id&&!msg.from.is_bot){
    sql('UPDATE telegram_links SET candidate=?,proof=NULL WHERE bot=? AND proof=? AND expires>?').run(String(msg.chat.id),bot,hash(code),clock())
   }
   sql('INSERT OR REPLACE INTO telegram_offsets VALUES(?,?)').run(bot,update.update_id+1)
  }
 }
 async function confirm(sub){
  if(state(sub)!=='waiting')return {status:state(sub)}
  if(!link(sub)?.candidate){
   pending??=scan().finally(()=>{pending=null})
   await pending
  }
  const row=link(sub)
  if(!row?.candidate||row.expires<=clock())return {status:state(sub)}
  const result=sql('UPDATE OR IGNORE telegram_links SET chat=candidate,candidate=NULL,expires=NULL WHERE sub=? AND bot=? AND candidate=?').run(sub,bot,row.candidate)
  return {status:result.changes?'connected':'in-use'}
 }
 function remove(sub){sql('DELETE FROM telegram_links WHERE sub=?').run(sub)}
 async function send(sub,text){
  const chat=link(sub)?.chat
  if(!chat)throw Error('Chat not linked')
  await call('sendMessage',{chat_id:chat,text,link_preview_options:{is_disabled:true}})
 }
 return {begin,confirm,state,remove,send}
}
