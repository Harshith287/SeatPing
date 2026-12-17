import {parseArgs} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {fetchShowtimes,parseListing,showKey} from './bookmyshow-json.mjs'

try {
 const {values} = parseArgs({options:{
  url:{type:'string'},movie:{type:'string'},server:{type:'string',default:'http://127.0.0.1:8787'},
  publish:{type:'boolean'},watch:{type:'boolean'}
 }})
 const listing = parseListing(values.url,values.movie)
 const origin = new URL(values.server)
 if (origin.username || origin.password || (origin.protocol!=='https:' &&
    !(origin.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))) {
  throw Error('Use HTTPS or a loopback HTTP address for the SeatPing server')
 }
 const feed = new URL('/api/bookmyshow',origin)
 const key = process.env.BMS_FEED_KEY
 if (values.publish && !key) throw Error('BMS_FEED_KEY is required to publish')
 const expires = Date.parse(listing.day+'T00:00:00+05:30')+86_400_000
 if (Date.now()>=expires) throw Error('The BookMyShow listing date has ended')
 let backoff = 60000
 while (Date.now()<expires) {
  const cycleStarted = Date.now()
  try {
   const {shows,checked,elapsedMs,screenings,collectorDetectedAt} = await fetchShowtimes(listing)
   const result = {listing:listing.id,checked,screenings,distinctShows:shows.length,responseMs:elapsedMs}
   if (values.publish) {
    const response = await fetch(feed,{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
     headers:{'content-type':'application/json',authorization:'Bearer '+key},
     body:JSON.stringify({listing,checked,shows,collectorDetectedAt})
    })
    if (!response.ok) throw Error('SeatPing rejected the snapshot with HTTP '+response.status)
    result.saved = (await response.json()).saved
   } else {
    const query = new URL(feed)
    query.searchParams.set('listing',listing.id)
    try {
     const response = await fetch(query,{redirect:'error',signal:AbortSignal.timeout(3000)})
     const snapshot = response.ok?(await response.json()).snapshot:null
     if (snapshot) {
      const prior = new Map(snapshot.shows.map(show=>[showKey(show),show.status]))
      const current = new Set(shows.map(showKey))
      result.sharedSnapshot = {
       checked:snapshot.checked,shows:prior.size,
       onlyInJson:shows.filter(show=>!prior.has(showKey(show))).map(showKey),
       onlyInShared:[...prior.keys()].filter(id=>!current.has(id)),
       statusDifferences:shows.filter(show=>prior.has(showKey(show))&&prior.get(showKey(show))!==show.status)
      }
     }
    } catch {
     result.sharedSnapshotError = 'SeatPing comparison snapshot unavailable'
    }
   }
   console.log(JSON.stringify(result))
   backoff = 60000
  } catch (error) {
   console.error(error.message+(error.cause?.code?' ('+error.cause.code+')':''))
   if (!values.watch) throw error
   backoff = Math.min(300000,backoff*2)
  }
  if (!values.watch) break
  await delay(Math.max(0,Math.min(expires-Date.now(),backoff-(Date.now()-cycleStarted))))
 }
} catch (error) {
 console.error(error.message)
 process.exitCode = 1
}
