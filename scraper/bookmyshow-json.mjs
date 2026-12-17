import {performance} from 'node:perf_hooks'

const origin = 'https://in.bookmyshow.com'
const endpoint = origin + '/api/movies-data/v4/showtimes-by-event/primary-dynamic'
const availability = {'0':'Unavailable','1':'Filling fast','2':'Filling fast','3':'Available'}
const priority = {Unavailable:0,Unknown:1,'Filling fast':2,Available:3}

export function parseListing(url, movie) {
 const page = new URL(url)
 const match = /^\/movies\/hyderabad\/[^/]+\/buytickets\/(et\d+)(?:\/(\d{8}))?\/?$/i.exec(page.pathname)
 const date = match?.[2] || page.searchParams.get('date')
 if (page.origin !== origin || page.username || page.password || !match || !/^\d{8}$/.test(date || '')) {
  throw Error('Use a dated Hyderabad BookMyShow showtimes URL')
 }
 const day = date.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')
 if (!Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10) !== day) throw Error('Invalid show date')
 if (!movie?.trim() || movie.trim().length > 180) throw Error('Supply a movie title of at most 180 characters')
 return {id:match[1].toLowerCase()+'/'+day, movie:movie.trim(), day}
}

function clockTime(show, details) {
 const raw = String(details.showTimeCode ?? '')
 const code = raw.padStart(4,'0')
 if (/^\d{1,4}$/.test(raw) && /^(?:[01]\d|2[0-3])[0-5]\d$/.test(code)) return code.slice(0,2)+':'+code.slice(2)
 const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*([AP])M$/i.exec(show.title?.trim() || '')
 if (!match) return null
 const hour = Number(match[1])%12+(match[3].toUpperCase()==='P'?12:0)
 return String(hour).padStart(2,'0')+':'+match[2]
}

export function parseShowtimes(body, listing) {
 if (body?.metadata?.error) {
  const code = body.metadata.error.errorCode
  throw Error('BookMyShow application error'+(typeof code === 'string' && /^[\w.-]{1,40}$/.test(code)?' '+code:''))
 }
 const shows = new Map()
 const date = listing.day.replaceAll('-','')
 let screenings = 0
 for (const widget of body?.data?.showtimeWidgets || []) {
  if (widget.type !== 'groupList') continue
  for (const group of widget.data || []) {
   if (group.type !== 'venueGroup') continue
   for (const venue of group.data || []) {
    if (venue.type !== 'venue-card') continue
    const cinema = venue.additionalData?.venueName?.trim()
    if (!cinema || cinema.length > 220) throw Error('Invalid cinema in BookMyShow response')
    for (const show of venue.showtimes || []) {
     const details = show.additionalData || {}
     const showDate = String(details.showDateCode || details.dateCode || details.cutOffDateTime?.slice(0,8) || date)
     if (showDate !== date) continue
     const time = clockTime(show,details)
     if (!time) throw Error('Unrecognized BookMyShow screening time')
     screenings++
     const categories = (details.categories || []).map(category=>availability[String(category.availStatus)] || 'Unknown')
     const status = categories.includes('Available')?'Available':categories.includes('Filling fast')?'Filling fast':
      categories.length && categories.every(category=>category==='Unavailable')?'Unavailable':'Unknown'
     const id = showKey({cinema,time})
     const previous = shows.get(id)
     if (!previous || priority[status]>priority[previous.status]) shows.set(id,{cinema,time,status})
    }
   }
  }
 }
 if (!shows.size || shows.size>1000) throw Error('Invalid screening count in BookMyShow response')
 if (![...shows.values()].some(show=>show.status!=='Unknown')) throw Error('No recognized BookMyShow availability')
 return {screenings,shows:[...shows.values()]}
}

export const showKey = ({cinema,time}) => JSON.stringify([cinema,time])

export async function fetchShowtimes(listing, request = fetch) {
 const [event] = listing.id.split('/')
 const eventCode = event.toUpperCase()
 const query = new URLSearchParams({
  eventCode,dateCode:listing.day.replaceAll('-',''),isDesktop:'true',regionCode:'HYD',xLocationShared:'false',
  memberId:'',lsId:'',subCode:'',lat:'17.385',lon:'78.487'
 })
 const start = performance.now()
 const checked = Date.now()
 const response = await request(endpoint+'?'+query,{
  redirect:'error',signal:AbortSignal.timeout(15000),headers:{
   'user-agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36',
   accept:'application/json, text/plain, */*','accept-language':'en-US,en;q=0.9',
   referer:origin+'/movies/hyderabad/buytickets/'+eventCode+'/',
   'sec-ch-ua':'"Chromium";v="145", "Not:A-Brand";v="99"','sec-ch-ua-mobile':'?0','sec-ch-ua-platform':'"macOS"',
   'x-app-code':'WEB','x-region-code':'HYD','x-region-slug':'hyderabad','x-geohash':'tep',
   'x-latitude':'17.385','x-longitude':'78.487','x-location-selection':'manual','x-lsid':''
  }
 })
 if (!response.ok) throw Error('BookMyShow HTTP '+response.status)
 const chunks = []
 let size = 0
 for await (const chunk of response.body) {
  size += chunk.length
  if (size>5_000_000) throw Error('BookMyShow response exceeds 5 MB')
  chunks.push(chunk)
 }
 const elapsedMs = Math.round(performance.now()-start)
 const {screenings,shows} = parseShowtimes(JSON.parse(Buffer.concat(chunks).toString('utf8')),listing)
 return {checked,elapsedMs,listing,screenings,shows,collectorDetectedAt:Date.now()}
}
