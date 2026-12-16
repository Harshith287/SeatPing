import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { timingSafeEqual, createHash } from 'node:crypto'

const path = '/api/bookmyshow'
const digest = value => createHash('sha256').update(value).digest()
const states = new Set(['Available', 'Filling fast', 'Grey', 'Unavailable', 'Unknown'])

export function bookMyShowRoute({ key = process.env.BMS_FEED_KEY, file = process.env.BMS_DB_PATH || '.private/bms.sqlite' } = {}) {
 let db
 function database() {
  if (!db) {
   mkdirSync(dirname(file), { recursive: true })
   db = new DatabaseSync(file)
   db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY CHECK (id=1), checked INTEGER, data TEXT)')
  }
  return db
 }
 return function handle(req, res) {
  if (req.url !== path) return false
  const send = (status, data) => {
   res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
   res.end(JSON.stringify(data))
  }
  async function processRequest() {
   if (req.method === 'GET') {
    const row = database().prepare('SELECT data FROM snapshot WHERE id=1').get()
    return send(200, { snapshot: row ? JSON.parse(row.data) : null })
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
   const { checked, shows } = input || {}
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
   const data = { source: 'BookMyShow', city: 'Hyderabad', movie: 'Avengers: Doomsday',
    day: '2026-12-17', format: 'English 3D', checked, shows: listings }
   const result = database().prepare(`INSERT INTO snapshot VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET checked=excluded.checked,data=excluded.data WHERE excluded.checked > snapshot.checked`)
    .run(checked, JSON.stringify(data))
   send(200, { saved: result.changes === 1 })
  }
  processRequest().catch(() => {
   if (!res.headersSent) send(500, { error: 'Snapshot store unavailable' })
   else res.end()
  })
  return true
 }
}
