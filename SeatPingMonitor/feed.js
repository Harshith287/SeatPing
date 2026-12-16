async function uploadSnapshot(states, checked, listing){
 const {feedUrl, feedKey} = await db.get(['feedUrl','feedKey'])
 if (!feedUrl || !feedKey) {
  await db.set({feedStatus:'Save the server address and collector key first'})
  return
 }
 try {
  const url = new URL(feedUrl)
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password ||
      (url.protocol==='http:' && !['localhost','127.0.0.1'].includes(url.hostname))) throw Error('Use HTTPS or localhost')
  const endpoint = new URL('/api/bookmyshow',url)
  await db.set({feedStatus:'Uploading to '+url.origin+'...'})
  const shows = Object.entries(states).map(([listing,status]) => ({
   cinema:listing.slice(0,-8), time:listing.slice(-5), status
  }))
  const query = new URL(endpoint)
  if(listing){
   query.searchParams.set('listing',listing.id)
   const preflight=await fetch(query,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
   if (!preflight.ok || !Array.isArray((await preflight.json()).listings)) {
    throw Error('Restart SeatPing from the updated production folder before uploading this listing')
   }
  }
  const response = await fetch(endpoint, {
   method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
   headers:{'Content-Type':'application/json', Authorization:'Bearer '+feedKey},
   body:JSON.stringify({checked,shows,listing})
  })
  if (!response.ok) throw Error('Server returned '+response.status)
  const {saved} = await response.json()
  if (typeof saved !== 'boolean') throw Error('Unexpected upload response')
  const readback = await fetch(query, {cache:'no-store', redirect:'error', signal:AbortSignal.timeout(10000)})
  if (!readback.ok) throw Error('Could not verify saved scan. Server returned '+readback.status)
  const {snapshot} = await readback.json()
  if (!Number.isSafeInteger(snapshot?.checked) || snapshot.checked < checked || (listing && snapshot.id !== listing.id) || !Array.isArray(snapshot.shows) || !snapshot.shows.length) {
   throw Error('Server acknowledged the upload but did not return the saved scan at '+url.origin)
  }
  const scanTime = new Date(snapshot.checked).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})
  await db.set({feedStatus:'Verified '+snapshot.shows.length+' shared shows at '+scanTime+' IST on '+url.origin})
 } catch (error) {
  await db.set({feedStatus:'Upload failed: '+error.message})
 }
}
