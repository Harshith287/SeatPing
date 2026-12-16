import {community} from './community.mjs'
import {telegram} from './telegram.mjs'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {OAuth2Client} from 'google-auth-library'
import {validRule} from './rules.mjs'

const token=()=>randomBytes(32).toString('hex')
const hash=t=>createHash('sha256').update(t).digest('hex')
const cookie=(req,name)=>(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||''
const day=86400000
const list=(v,max)=>Array.isArray(v)&&v.length<=max&&v.every(x=>typeof x==='string'&&x.trim()&&x.length<=200)
const google=new OAuth2Client()
async function identity(credential,audience){
 const ticket=await google.verifyIdToken({idToken:credential,audience})
 return ticket.getPayload()
}
export function accounts({clientId=process.env.GOOGLE_CLIENT_ID||'',file='.private/accounts.sqlite',verify=identity,secure=false,botToken=process.env.BOT_TOKEN,onDelivery=()=>{}}={}){
 const enabled=!!clientId.trim()
 let db
 if(enabled){
  if(file.startsWith('.private/'))mkdirSync('.private',{recursive:true})
  db=new DatabaseSync(file)
  db.exec(`PRAGMA busy_timeout=3000;
   CREATE TABLE IF NOT EXISTS people(sub TEXT PRIMARY KEY,name TEXT,email TEXT,saved TEXT DEFAULT '[]',venues TEXT DEFAULT '[]',rules TEXT DEFAULT '[]',events TEXT DEFAULT '[]');
   CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,sub TEXT,expires INTEGER);
   CREATE TABLE IF NOT EXISTS challenges(key TEXT PRIMARY KEY,expires INTEGER);`)
 }
 const reports=enabled&&community(db,record)
 const bot=enabled&&telegram(db,{token:botToken})
 const query=sql=>db.prepare(sql)
 const sid=req=>hash(cookie(req,'sp_session'))
 function user(req){
  if(!enabled)return null
  return query('SELECT people.* FROM sessions JOIN people USING(sub) WHERE key=? AND expires>?').get(sid(req),Date.now())
 }
 function profile(person){
  return {clientId,featured:enabled?reports.featured():[],user:person?{admin:reports.admin(person),telegram:bot?.state(person.sub)||'not-configured',name:person.name,email:person.email,saved:JSON.parse(person.saved),venues:JSON.parse(person.venues),rules:JSON.parse(person.rules),events:JSON.parse(person.events)}:null}
 }
 const makeCookie=(key,value,age)=>key+'='+value+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age+(secure?'; Secure':'')
 async function route(req,res){
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','private, no-store')
  const send=(code,data={})=>{res.statusCode=code;res.end(JSON.stringify(data))}
  const path=req.url
  try{
   if(req.method==='GET'&&path==='/api/account')return send(200,profile(user(req)))
   if(!enabled)return send(503)
   if(path==='/api/account/community'||path==='/api/account/admin'){
    try{
     if(req.method==='GET')return send(200,reports.list(user(req),path.endsWith('/admin')))
    }catch(e){return send(e.status||500,{error:e.status?e.message:'Unable to load reports.'})}
   }
   if(req.method==='GET'&&path==='/api/rules'){
    const person=user(req)
    return person?send(200,JSON.parse(person.rules)):send(401)
   }
   if(req.headers.origin!==(secure?'https://':'http://')+req.headers.host||req.headers['content-type']!=='application/json')return send(403)
   let body='';req.setEncoding('utf8')
   for await(const chunk of req){body+=chunk;if(body.length>65536)return send(413)}
   const input=JSON.parse(body)
   if(req.method==='POST'&&path==='/api/account/challenge'){
    const value=token(),nonce=hash(value)
    query('DELETE FROM challenges WHERE expires<=?').run(Date.now())
    query('DELETE FROM sessions WHERE expires<=?').run(Date.now())
    query('INSERT INTO challenges VALUES(?,?)').run(nonce,Date.now()+600000)
    res.setHeader('Set-Cookie',makeCookie('sp_challenge',value,600))
    return send(200,{nonce})
   }
   if(req.method==='POST'&&path==='/api/account/login'){
    const nonce=hash(cookie(req,'sp_challenge'))
    if(!query('DELETE FROM challenges WHERE key=? AND expires>?').run(nonce,Date.now()).changes||typeof input.credential!=='string')return send(401)
    const claims=await verify(input.credential,clientId)
    if(!claims?.sub||!claims.email_verified||!claims.email||claims.nonce!==nonce)return send(401)
    query('INSERT INTO people(sub,name,email) VALUES(?,?,?) ON CONFLICT(sub) DO UPDATE SET name=excluded.name,email=excluded.email').run(claims.sub,claims.name||claims.email,claims.email)
    const secret=token()
    query('DELETE FROM sessions WHERE key=?').run(sid(req))
    query('INSERT INTO sessions VALUES(?,?,?)').run(hash(secret),claims.sub,Date.now()+7*day)
    res.setHeader('Set-Cookie',[makeCookie('sp_session',secret,604800),makeCookie('sp_challenge','',0)])
    return send(200,{ok:true})
   }
   if(req.method==='POST'&&path==='/api/account/logout'){
    query('DELETE FROM sessions WHERE key=?').run(sid(req))
    res.setHeader('Set-Cookie',makeCookie('sp_session','',0))
    return send(200,{ok:true})
   }
   const person=user(req)
   if(!person)return send(401)
   if(req.method==='POST'&&path==='/api/account/community'){
    try{
     const result=reports.update(person,input)
     if(input.action==='approve')onDelivery()
     return send(200,result)
    }catch(e){return send(e.status||400,{error:e.status?e.message:'Could not update report.'})}
   }
   if(req.method==='POST'&&path==='/api/account/telegram'){
    if(!bot)return send(503)
    try{
     if(input.action==='begin'&&bot.state(person.sub)!=='connected')return send(200,await bot.begin(person.sub))
     if(input.action==='confirm')return send(200,await bot.confirm(person.sub))
     if(input.action==='remove'){bot.remove(person.sub);return send(200,{status:'available'})}
     if(input.action==='test'){
      await bot.send(person.sub,'SeatPing test · Your Telegram alerts are connected. This is a test, not a booking update.')
      return send(200,{status:'sent'})
     }
     return send(400)
    }catch{return send(502)}
   }
   if(req.method==='PUT'&&path==='/api/rules'){
    if(!Array.isArray(input)||input.length>100||!input.every(validRule)||new Set(input.map(r=>r.id)).size!==input.length)return send(400)
    query('UPDATE people SET rules=? WHERE sub=?').run(JSON.stringify(input),person.sub)
    return send(200,input)
   }
   if(req.method==='POST'&&path==='/api/account/preferences'){
    const {kind,value,add}=input
    if(!['saved','venues'].includes(kind)||!list([value],1)||typeof add!=='boolean')return send(400)
    const items=new Set(JSON.parse(person[kind]))
    if(add)items.add(value);else items.delete(value)
    if(items.size>(kind==='venues'?50:500))return send(400)
    query('UPDATE people SET '+kind+'=? WHERE sub=?').run(JSON.stringify([...items]),person.sub)
    return send(200,profile(user(req)))
   }
   return send(404)
  }catch{return send(path==='/api/account/login'?401:400)}
 }
 function handle(req,res){
  if(!req.url.startsWith('/api/account')&&!(enabled&&req.url==='/api/rules'))return false
  void route(req,res)
  return true
 }
 function record(makeEvent){
  if(!enabled)return
  for(const p of query("SELECT sub,rules,events FROM people WHERE rules!='[]'").all()){
   const event=makeEvent(JSON.parse(p.rules))
   if(!event)continue
   if(bot?.state(p.sub)==='connected')event.telegram='sending'
   query('UPDATE people SET events=? WHERE sub=?').run(JSON.stringify([event,...JSON.parse(p.events)].slice(0,50)),p.sub)
   if(event.telegram==='sending'){
    const finish=status=>{
     const events=JSON.parse(query('SELECT events FROM people WHERE sub=?').get(p.sub).events)
     const stored=events.find(item=>item.id===event.id)
     if(stored){
      stored.telegram=status
      query('UPDATE people SET events=? WHERE sub=?').run(JSON.stringify(events),p.sub)
      onDelivery()
     }
    }
    bot.send(p.sub,event.text+' '+event.url).then(()=>finish('accepted'),()=>finish('failed'))
   }
  }
 }
 return {enabled,handle,record,user,close:()=>db?.close()}
}
