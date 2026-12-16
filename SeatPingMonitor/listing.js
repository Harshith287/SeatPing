function bmsListing(raw){
 try{
  const url=new URL(raw)
  if(url.origin!=='https://in.bookmyshow.com')return null
  const match=/^\/movies\/hyderabad\/[^/]+\/buytickets\/(et\d+)(?:\/(\d{8}))?\/?$/i.exec(url.pathname)
  if(!match)return null
  const date=match[2]||url.searchParams.get('date')
  if(!/^\d{8}$/.test(date||''))return null
  const day=date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6)
  if(!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return null
  const slug=url.pathname.split('/')[3]
  const label=slug.replace(/-/g,' ').replace(/\b[a-z]/g,letter=>letter.toUpperCase())
  return {id:match[1].toLowerCase()+'/'+day,day,label,url:url.origin+url.pathname+'?date='+date}
 }catch{return null}
}
