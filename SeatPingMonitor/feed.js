async function uploadSnapshot(states, checked){
 const {feedUrl, feedKey} = await db.get(['feedUrl','feedKey'])
 if (!feedUrl || !feedKey) return
 try {
  const url = new URL(feedUrl)
  if (!['http:','https:'].includes(url.protocol) || url.username || url.password ||
      (url.protocol==='http:' && !['localhost','127.0.0.1'].includes(url.hostname))) throw Error('Use HTTPS or localhost')
  const shows = Object.entries(states).map(([listing,status]) => ({
   cinema:listing.slice(0,-8), time:listing.slice(-5), status
  }))
  const response = await fetch(new URL('/api/bookmyshow',url), {
   method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
   headers:{'Content-Type':'application/json', Authorization:'Bearer '+feedKey},
   body:JSON.stringify({checked,shows})
  })
  if (!response.ok) throw Error('Server returned '+response.status)
  const {saved} = await response.json()
  await db.set({feedStatus:saved?'Shared scan uploaded':'Server already has this scan or a newer one'})
 } catch (error) {
  await db.set({feedStatus:'Upload failed: '+error.message})
 }
}
