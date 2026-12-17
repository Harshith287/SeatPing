import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fetchShowtimes,parseListing,parseShowtimes} from '../scraper/bookmyshow-json.mjs'

const listing = parseListing(
 'https://in.bookmyshow.com/movies/hyderabad/avengers-doomsday-3d-hyderabad/buytickets/ET00526289/20261217',
 'Avengers: Doomsday'
)

function screening(title,status,showTimeCode,showDateCode='20261217') {
 return {title,additionalData:{showTimeCode,showDateCode,categories:status.map(availStatus=>({availStatus}))}}
}

const body = {data:{showtimeWidgets:[{type:'groupList',data:[
 {type:'venueGroup',data:[{type:'venue-card',additionalData:{venueName:'Cinema A'},showtimes:[
  screening('10:00 AM',['0'],1000),screening('10:00 AM',['1','3'],1000),
  screening('11:00 AM',['0','1'],''),
  screening('12:00 PM',['3'],1200,'20261218'),
  screening('01:00 PM',['0','unexpected'],1300)
 ]}]}
]}]}}

test('direct BookMyShow collector requests the selected listing and maps it to the existing shared feed',async()=>{
 const result = await fetchShowtimes(listing,async(url,options)=>{
  const request = new URL(url)
  assert.equal(request.hostname,'in.bookmyshow.com')
  assert.equal(request.searchParams.get('dateCode'),'20261217')
  assert.equal(request.searchParams.get('eventCode'),'ET00526289')
  assert.equal(options.redirect,'error')
  return Response.json(body)
 })
 assert.equal(result.screenings,4)
 assert.deepEqual(result.shows,[
  {cinema:'Cinema A',time:'10:00',status:'Available'},
  {cinema:'Cinema A',time:'11:00',status:'Filling fast'},
  {cinema:'Cinema A',time:'13:00',status:'Unknown'}
 ])
 assert.ok(result.elapsedMs >= 0)
})

test('errors and empty payloads cannot replace the shared BookMyShow snapshot',async()=>{
 assert.throws(()=>parseShowtimes({metadata:{error:{errorCode:'1a.1m.1002'}}},listing),/1a\.1m\.1002/)
 assert.throws(()=>parseShowtimes({data:{}},listing),/Invalid screening count/)
 await assert.rejects(fetchShowtimes(listing,async()=>new Response('',{status:403})),/HTTP 403/)
 assert.throws(()=>parseListing('https://in.bookmyshow.com.invalid/movies/hyderabad/a/buytickets/ET00526289/20261217','A'),/dated Hyderabad/)
})
