import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {venues} from './venues.js'
import {matches} from './rules.mjs'

const hour=3600000
const fail=(status,error)=>{throw Object.assign(new Error(error),{status})}
export function community(db,record,{clock=Date.now,catalog=()=>JSON.parse(readFileSync('movies.json','utf8').replace(/^\uFEFF/,''))}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS moderators(sub TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS spotlight(movie TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS reports(
 id TEXT PRIMARY KEY,author TEXT,movie TEXT,theatre TEXT,start TEXT,source TEXT,type TEXT,category TEXT,
 url TEXT,created INTEGER,expires INTEGER,status TEXT,reviewer TEXT,reviewed INTEGER);
 CREATE INDEX IF NOT EXISTS recentReports ON reports(status,expires);
 CREATE TABLE IF NOT EXISTS confirmations(report TEXT,sub TEXT,created INTEGER,PRIMARY KEY(report,sub));`)
 const q=s=>db.prepare(s)
 const admin=p=>!!p&&!!q('SELECT 1 FROM moderators WHERE sub=?').get(p.sub)
 function featured(){
  return q('SELECT movie FROM spotlight ORDER BY rowid DESC').all().map(r=>r.movie)
 }
 function list(person,review=false){
  if(review&&!admin(person))fail(403,'Administrator access required.')
  const now=clock(),sub=person?.sub||''
  const rows=q(`SELECT id,movie,theatre,start,source,type,category,url,created,expires,reviewed,
   CASE WHEN status IN ('pending','published') AND expires<=? THEN 'expired' ELSE status END AS state,
   author=? AS mine,
   (SELECT count(*) FROM confirmations WHERE report=reports.id) AS votes,
   EXISTS(SELECT 1 FROM confirmations WHERE report=reports.id AND sub=?) AS confirmed
   FROM reports WHERE ${review?'1=1':person?"(status IN ('published','pending') AND expires>?) OR author=?":"status='published' AND expires>?"}
   ORDER BY CASE state WHEN 'pending' THEN 0 WHEN 'published' THEN 1 ELSE 2 END,created DESC LIMIT 200`)
   .all(now,sub,sub,...(review?[]:person?[now,sub]:[now]))
  return {rows,featured:featured(),stats:review?{
   users:q('SELECT COUNT(*) n FROM people').get().n,
   pending:q("SELECT COUNT(*) n FROM reports WHERE status='pending' AND expires>?").get(now).n,
   published:q("SELECT COUNT(*) n FROM reports WHERE status='published' AND expires>?").get(now).n,
   today:q("SELECT COUNT(*) n FROM reports WHERE created>=?").get(now-24*hour).n
  }:undefined}
 }
 function vote(id,sub,now){
  const result=q('INSERT OR IGNORE INTO confirmations VALUES(?,?,?)').run(id,sub,now)
  return result.changes?'Confirmation added.':'You already confirmed this report.'
 }
 function submit(sub,input,now){
  const {movie,theatre,day,time,source,type,category=''}=input
  const row=catalog().find(r=>r[0]===movie)
  const url=row?.[source==='BMS'?4:3]
  if(!url||!['BMS','District'].includes(source)||!venues.some(([v])=>v===theatre)||
   !['Seats back','Bookings open'].includes(type)||!['','Standard','Premium','Recliner'].includes(category))fail(400,'Choose a listed movie, cinema and platform.')
  const start=day+'T'+time+':00+05:30'
  const ms=Date.parse(start)
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isFinite(ms)||new Date(ms+19800000).toISOString().slice(0,10)!==day||ms<=now||ms>now+90*24*hour)fail(400,'Choose a future show within 90 days.')
  const duplicate=q("SELECT id,status FROM reports WHERE movie=? AND theatre=? AND start=? AND source=? AND type=? AND category=? AND expires>? ORDER BY created DESC LIMIT 1").get(movie,theatre,start,source,type,category,now)
  if(duplicate){
   if(!['pending','published'].includes(duplicate.status))fail(409,'This report was removed during review.')
   return vote(duplicate.id,sub,now)
  }
  if(q('SELECT count(*) n FROM reports WHERE author=? AND created>?').get(sub,now-hour).n>=10)fail(429,'Limit reached. Try again later.')
  const id=randomUUID()
  q("INSERT INTO reports VALUES(?,?,?,?,?,?,?,?,?,?,?,'pending',NULL,NULL)").run(id,sub,movie,theatre,start,source,type,category,url,now,Math.min(ms,now+hour))
  vote(id,sub,now)
  return 'Report submitted for review.'
 }
 function change(person,input){
  if(!person)fail(401,'Sign in to continue.')
  const now=clock(),{action,id}=input
  if(action==='report')return submit(person.sub,input,now)
  if(action!=='confirm'&&!admin(person))fail(403,'Administrator access required.')
  if(action==='feature'||action==='unfeature'){
   if(action==='feature'){
    const movies=catalog().map(r=>r[0])
    if(!movies.includes(input.movie))fail(400,'Movie unavailable.')
    for(const old of featured())if(!movies.includes(old))q('DELETE FROM spotlight WHERE movie=?').run(old)
    if(featured().length>=3)fail(409,'Remove a featured film before adding another.')
    q('INSERT OR IGNORE INTO spotlight VALUES(?)').run(input.movie)
   }else q('DELETE FROM spotlight WHERE movie=?').run(input.movie)
   return 'Spotlight updated.'
  }
  const r=q('SELECT * FROM reports WHERE id=?').get(id)
  if(!r||r.expires<=now)fail(409,'This report has expired.')
  if(action==='confirm'&&['pending','published'].includes(r.status))return vote(id,person.sub,now)
  const next=({approve:'published',reject:'rejected',retract:'retracted'})[action]
  if(!next||r.status!==(action==='retract'?'published':'pending'))fail(409,'This report is no longer awaiting that action.')
  q('UPDATE reports SET status=?,reviewer=?,reviewed=? WHERE id=?').run(next,person.sub,now,id)
  if(action==='approve'){
   const text=['Community report',r.type,r.movie,r.theatre,new Date(r.start).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST',r.source,r.category,'Check availability'].filter(Boolean).join(' · ')
   record(rules=>rules.some(rule=>rule.community===true&&matches(rule,r,r.type)&&(!rule.category||rule.category.trim().toLowerCase()===r.category.toLowerCase()))?{id:randomUUID(),reportId:id,url:r.url,text}:null)
  }
  return 'Report '+next+'.'
 }
 function update(person,input){
  db.exec('BEGIN IMMEDIATE')
  try{
   const message=change(person,input)
   db.exec('COMMIT')
   return {message}
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {list,update,admin,featured}
}
