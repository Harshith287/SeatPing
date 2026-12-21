import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { timingSafeEqual, createHash } from 'node:crypto'

const path = '/api/bookmyshow'
const legacy = { id:'et00526289/2026-12-17', movie:'Avengers: Doomsday', day:'2026-12-17' }
const listingId = /^et\d+\/(\d{4}-\d\d-\d\d)$/
function listingMetadata(listing) {
 if (listing === undefined) return legacy
 if (typeof listing?.id !== 'string' || listing.id.length > 45 || typeof listing.movie !== 'string' ||
     !listing.movie.trim() || listing.movie.length > 180) return null
 const match = listingId.exec(listing.id)
 if (!match || match[1] !== listing.day || !Number.isFinite(Date.parse(listing.day)) ||
     new Date(listing.day).toISOString().slice(0,10) !== listing.day) return null
 return { id:listing.id, movie:listing.movie.trim(), day:listing.day }
}
const digest = value => createHash('sha256').update(value).digest()
const states = new Set(['Available', 'Filling fast', 'Grey', 'Unavailable', 'Unknown'])

export function bookMyShowRoute({ key = process.env.BMS_FEED_KEY, file = process.env.BMS_DB_PATH || '.private/bms.sqlite' } = {}) {
 const subscribers = new Map()
 function subscribe(res, listing) {
  res.writeHead(200, {
   'Content-Type':'text/event-stream',
   'Cache-Control':'no-store, no-transform',
   'X-Accel-Buffering':'no'
  })
  res.write('retry: 3000\n\n')
  subscribers.set(res,listing)
  const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 20000)
  res.once('close', () => {
   clearInterval(heartbeat)
   subscribers.delete(res)
  })
 }
 let db
 function database() {
  if (!db) {
   mkdirSync(dirname(file), { recursive: true })
   db = new DatabaseSync(file)
   db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS collector_history (
     id TEXT, checked INTEGER, data TEXT NOT NULL, PRIMARY KEY(id,checked));
    CREATE INDEX IF NOT EXISTS collector_age ON collector_history(checked);
    CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY CHECK (id=1), checked INTEGER, data TEXT);
    CREATE TABLE IF NOT EXISTS bms_listings (id TEXT PRIMARY KEY, checked INTEGER NOT NULL, data TEXT NOT NULL);`)
   db.prepare(`INSERT OR IGNORE INTO bms_listings
    SELECT ?, checked, json_set(data, '$.id', ?) FROM snapshot WHERE id=1`).run(legacy.id,legacy.id)
  }
  return db
 }
 return function handle(req, res) {
  const [pathname,query]=(req.url||'').split('?')
  if (pathname === path + '/events' && req.method === 'GET') {
   subscribe(res,new URLSearchParams(query).get('collectorListing'))
   return true
  }
  if (pathname !== path) return false
  const send = (status, data) => {
   res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
   res.end(JSON.stringify(data))
  }
  async function processRequest() {
   if (req.method === 'GET') {
    const selected=new URLSearchParams(query).get('listing')
    if (selected && !listingId.test(selected)) return send(400,{error:'Invalid listing id'})
    const store=database()
    const after=new URLSearchParams(query).get('after')
    if(after!==null){
     if(!selected||!/^\d{1,15}$/.test(after))return send(400,{error:'Invalid recovery cursor'})
     const latest=store.prepare('SELECT data,checked FROM collector_history WHERE id=? ORDER BY checked DESC LIMIT 1').get(selected)
     const history=latest && Number(after)>0 ? store.prepare(
      'SELECT data FROM collector_history WHERE id=? AND checked>? AND checked<? ORDER BY checked'
     ).all(selected,Number(after),latest.checked).map(row=>JSON.parse(row.data)) : []
     return send(200,{history,snapshot:latest?JSON.parse(latest.data):null})
    }
    const list=store.prepare(`SELECT id, json_extract(data,'$.movie') AS movie,
     json_extract(data,'$.day') AS day, checked FROM bms_listings ORDER BY checked DESC LIMIT 200`).all()
    const id=selected||list[0]?.id
    const row=id&&store.prepare('SELECT data FROM bms_listings WHERE id=?').get(id)
    return send(200, { snapshot: row ? JSON.parse(row.data) : null, listings:list })
   }
   if (req.method !== 'POST') return send(405, { error: 'Method unavailable' })
   if (!key || !timingSafeEqual(digest(req.headers.authorization || ''), digest('Bearer ' + key))) {
    return send(401, { error: 'Collector authorization required' })
   }
   if (req.headers['content-type'] !== 'application/json') return send(415, { error: 'Expected JSON' })
   let body = ''
   req.setEncoding('utf8')
   for await (const chunk of req) {
    body += chunk
    if (body.length > 128000) return send(413, { error: 'Snapshot too large' })
   }
   let input
   try { input = JSON.parse(body) } catch { return send(400, { error: 'Invalid JSON' }) }
   const { checked, shows, listing, collectorDetectedAt } = input || {}
   const metadata=listingMetadata(listing)
   if (!metadata) return send(400, {error:'Invalid listing metadata'})
   if (!Number.isSafeInteger(checked) || Math.abs(Date.now() - checked) > 600000 ||
       !Array.isArray(shows) || !shows.length || shows.length > 1000) {
    return send(400, { error: 'Invalid snapshot' })
   }
   const ids = new Set()
   const listings = []
   for (const show of shows) {
    if (!show || typeof show.cinema !== 'string' || !show.cinema.trim() || show.cinema.length > 220 ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(show.time) || !states.has(show.status)) {
     return send(400, { error: 'Invalid showtime' })
    }
    const cinema = show.cinema.trim()
    const id = JSON.stringify([cinema, show.time])
    if (ids.has(id)) return send(400, { error: 'Duplicate showtime' })
    ids.add(id)
    listings.push({ cinema, time: show.time, status: show.status, seats: null })
   }
   const data = { ...metadata, source:'BookMyShow', city:'Hyderabad', checked, shows:listings }
   if (collectorDetectedAt !== undefined) {
    if (!Number.isSafeInteger(collectorDetectedAt) || collectorDetectedAt < checked || collectorDetectedAt > checked + 30000) {
     return send(400, {error:'Invalid collector detection time'})
    }
    data.collectorDetectedAt = collectorDetectedAt
   }
   const store=database()
   let result
   store.exec('BEGIN IMMEDIATE')
   try {
    result = store.prepare(`INSERT INTO bms_listings VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,data=excluded.data WHERE excluded.checked > bms_listings.checked`)
    .run(metadata.id, checked, JSON.stringify(data))
    if(result.changes && data.collectorDetectedAt){
     store.prepare('INSERT INTO collector_history VALUES (?,?,?)').run(data.id,checked,JSON.stringify(data))
     store.prepare('DELETE FROM collector_history WHERE checked<?').run(Date.now()-6*3600000)
     store.prepare('DELETE FROM collector_history WHERE id=? AND checked <= (SELECT checked FROM collector_history WHERE id=? ORDER BY checked DESC LIMIT 1 OFFSET 120)').run(data.id,data.id)
    }
    store.exec('COMMIT')
   } catch(error) {
    store.exec('ROLLBACK')
    throw error
   }
   if (result.changes === 1) {
    for (const [client,listing] of subscribers) {
     if (!listing) client.write('data: saved\n\n')
     else if (listing === data.id && data.collectorDetectedAt) client.write('event: collector\ndata: '+JSON.stringify(data)+'\n\n')
    }
   }
   send(200, { saved: result.changes === 1 })
  }
  processRequest().catch(() => {
   if (!res.headersSent) send(500, { error: 'Snapshot store unavailable' })
   else res.end()
  })
  return true
 }
}
