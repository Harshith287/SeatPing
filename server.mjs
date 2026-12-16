import {bookMyShowRoute} from './bms-feed.mjs'
const bms=bookMyShowRoute()
import {accounts} from './accounts.mjs'
const account=accounts({onDelivery:()=>publish(),secure:process.env.PUBLIC_HTTPS==='true'})
import {getRules,alertFor,validCategories,rulesRoute} from './rules.mjs'
import {metadataRoute} from './tmdb.mjs'
const tmdb=metadataRoute()
import {createServer} from 'node:http'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
const env=process.env, port=Number(env.PORT||8787)
const file='watch.json'
let db=existsSync(file)?JSON.parse(readFileSync(file)):{shows:{},events:[],filter:''}
const clients=new Map()
function stream(req,res){
 const data=account.enabled?{shows:db.shows,events:JSON.parse(account.user(req)?.events||'[]'),filter:''}:db
 res.write('data: '+JSON.stringify(data)+'\n\n')
}
function publish(){
 writeFileSync(file+'.tmp',JSON.stringify(db))
 renameSync(file+'.tmp',file)
 for(const [res,req] of clients)stream(req,res)
}
async function send(url,body,headers={}){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error(String(r.status))
}
function deliver(e){
 const msg=e.text+' '+e.url
 const jobs={}
 if(env.BOT_TOKEN&&env.CHAT_ID)jobs.telegram=send('https://api.telegram.org/bot'+env.BOT_TOKEN+'/sendMessage',{chat_id:env.CHAT_ID,text:msg})
 if(env.RESEND_KEY&&env.EMAIL_FROM&&env.EMAIL_TO)jobs.email=send('https://api.resend.com/emails',{from:env.EMAIL_FROM,to:[env.EMAIL_TO],subject:'Hyderabad ticket alert',text:msg},{Authorization:'Bearer '+env.RESEND_KEY})
 for(const [k,p] of Object.entries(jobs)){
 e[k]='sending'
 p.then(()=>e[k]='accepted',()=>e[k]='failed').then(publish)
 }
}
function ingest(x){
 const {source,city,movie,theatre,start,url,open,seats,id,updated}=x
 const domain=source==='BMS'?'bookmyshow.com':source==='District'?'district.in':null
 if(!domain||city!=='Hyderabad'||![movie,theatre,id,start,updated].every(s=>typeof s==='string'&&s.trim())||!Date.parse(updated)||!(Date.parse(start)>Date.now())||typeof open!=='boolean'||!Number.isSafeInteger(seats)||seats<0||(!open&&seats))throw Error()
 if(!validCategories(x.categories,seats))throw Error()
 const u=new URL(url)
 if(u.protocol!=='https:'||!(u.hostname===domain||u.hostname.endsWith('.'+domain)))throw Error()
 const key=source+'/'+id, old=db.shows[key]
 if(old&&Date.parse(old.updated)>=Date.parse(updated))return 'ignored'
 db.shows[key]={source,movie,theatre,start,url,open,seats,updated,categories:x.categories}
 const type=open&&!old?.open?'Bookings open':open&&old?.seats===0&&seats>0?'Seats back':null
 const makeEvent=alert=>alert&&({id:randomUUID(),url,text:[alert.type,movie,theatre,new Date(start).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'} )+' IST',source,...alert.categories,seats+' seats total'].join(' · ')})
 const alert=account.enabled?null:alertFor(getRules(),x,old,db.filter)
 account.record(rules=>makeEvent(alertFor(rules,x,old)))
 if(alert){
 const e=makeEvent(alert)
 db.events.unshift(e);db.events.length=Math.min(50,db.events.length);deliver(e)
 }
 publish();return alert?.type||type||'saved'
}
createServer(async(req,res)=>{
 const end=(s,c=200)=>{res.writeHead(c);res.end(s)}
 if(req.headers.host!=='localhost:'+port&&req.headers.host!=='127.0.0.1:'+port)return end('Forbidden',403)
 if(bms(req,res))return
 if(account.handle(req,res))return
 if(req.url==='/api/rules')return rulesRoute(req,res)
 if(tmdb(req,res))return
 if(req.url==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');return end(readFileSync('index.html'))}
 if(req.url?.split('?')[0]==='/catalog.js'&&req.method==='GET'){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','text/javascript; charset=utf-8')
  return end(existsSync('catalog.js')?readFileSync('catalog.js'):'',existsSync('catalog.js')?200:503)
 }
 if(req.url==='/stream'&&req.method==='GET'){
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'})
 stream(req,res);clients.set(res,req);res.on('close',()=>clients.delete(res));return
 }
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return end('Invalid',400)
 try{
 let body='';req.setEncoding('utf8');for await(const chunk of req){body+=chunk;if(body.length>16384)throw Error()}
 const x=JSON.parse(body)
 if(!account.enabled&&req.url==='/filter'&&req.headers.origin==='http://'+req.headers.host&&typeof x.movie==='string'){db.filter=x.movie.trim();publish();return end('Saved')}
 if(req.url!=='/show'||!env.FEED_KEY||req.headers.authorization!=='Bearer '+env.FEED_KEY)return end('Unauthorized',401)
 end(ingest(x))
 }catch{end('Invalid update',400)}
}).listen(port,'127.0.0.1',()=>console.log('http://localhost:'+port))
