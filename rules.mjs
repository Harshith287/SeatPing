import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
const file='alert-rules.json'
export function getRules(){
 return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null
}
export function validRule(r){
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/
 return r&&['movie','theatre','day','from','to','type','source','id'].every(k=>typeof r[k]==='string'&&r[k].length<=200)
 &&(r.community===undefined||typeof r.community==='boolean')
 &&(r.category===undefined||typeof r.category==='string'&&r.category.length<=60)
 &&r.id&&typeof r.enabled==='boolean'&&['both','Bookings open','Seats back'].includes(r.type)
 &&['both','BMS','District'].includes(r.source)&&(!r.day||(/^\d{4}-\d\d-\d\d$/.test(r.day)&&Number.isFinite(Date.parse(r.day))&&new Date(r.day).toISOString().startsWith(r.day)))
 &&(!r.from||time.test(r.from))&&(!r.to||time.test(r.to))&&(!r.from||!r.to||r.from<=r.to)
}
export function matches(r,s,type){
 const local=new Date(Date.parse(s.start)+19800000).toISOString()
 const time=local.slice(11,16)
 const norm=v=>v.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 return r.enabled&&(!r.movie||r.movie.toLowerCase()===s.movie.toLowerCase())&&norm(s.theatre).includes(norm(r.theatre))
 &&(!r.day||r.day===local.slice(0,10))&&(!r.from||time>=r.from)&&(!r.to||time<=r.to)
 &&(r.source==='both'||s.source===r.source)&&(r.type==='both'||r.type===type)
}
export async function rulesRoute(req,res){
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 const send=(code,value)=>{res.statusCode=code;res.end(JSON.stringify(value))}
 try{
  if(req.method==='GET')return send(200,getRules())
  if(req.method!=='PUT'||req.headers.origin!=='http://'+req.headers.host||req.headers['content-type']!=='application/json')return send(403,{})
  let body='';req.setEncoding('utf8')
  for await(const block of req){body+=block;if(body.length>65536)return send(413,{})}
  const rules=JSON.parse(body)
  if(!Array.isArray(rules)||rules.length>100||!rules.every(validRule)||new Set(rules.map(r=>r.id)).size!==rules.length)return send(400,{})
  writeFileSync(file+'.tmp',JSON.stringify(rules))
  renameSync(file+'.tmp',file)
  send(200,rules)
 }catch{send(500,{})}
}

const label=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
export function validCategories(categories,seats){
 if(categories===undefined)return true
 if(!categories||typeof categories!=='object'||Array.isArray(categories))return false
 const entries=Object.entries(categories)
 return entries.length<=50&&new Set(entries.map(([key])=>label(key))).size===entries.length&&
  entries.every(([key,n])=>key.trim()&&key.length<=60&&Number.isSafeInteger(n)&&n>=0)&&
  entries.reduce((sum,[,n])=>sum+n,0)<=seats
}
function available(s,category){
 if(!category)return s?.seats
 return Object.entries(s?.categories||{}).find(([key])=>label(key)===label(category))?.[1]
}
export function alertFor(rules,show,previous,filter=''){
 if(!show.open)return null
 const opening=!previous?.open
 const generic=opening?'Bookings open':previous.seats===0&&show.seats>0?'Seats back':null
 if(rules===null)return generic&&show.movie.toLowerCase().includes(filter.toLowerCase())?{type:generic,categories:[]}:null
 const categories=new Map()
 let type=null
 for(const rule of rules){
  const count=available(show,rule.category)
  const change=rule.category?(count>0?(opening?'Bookings open':available(previous,rule.category)===0?'Seats back':null):null):generic
  if(!change||!matches(rule,show,change))continue
  type=change
  if(rule.category)categories.set(label(rule.category),rule.category+' × '+count)
 }
 return type?{type,categories:[...categories.values()]}:null
}


