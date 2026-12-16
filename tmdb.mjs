import {readFileSync} from 'node:fs'
const normalize=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/&/g,'and').replace(/[^\p{L}\p{N}]/gu,'')
const languages={English:'en',Telugu:'te',Hindi:'hi',Tamil:'ta',Malayalam:'ml',Kannada:'kn',Marathi:'mr',Bengali:'bn',Punjabi:'pa'}
export function matchMovie([title,date,info],results){
 const language=Object.keys(languages).find(lang=>info.includes(lang))
 const matches=results.filter(m=>Number.isSafeInteger(m.id)&&!m.adult&&m.release_date?.slice(0,4)===date.slice(0,4)&&
  [m.title,m.original_title].some(t=>normalize(t)===normalize(title))&&
  (!language||!m.original_language||m.original_language===languages[language]||info.includes('+')))
 if(matches.length===1)return matches[0]
 const exact=matches.filter(m=>m.release_date===date&&(!language||m.original_language===languages[language]))
 return exact.length===1?exact[0]:null
}
function image(path,size){
 return /^\/[\w-]+\.(jpg|png|webp)$/i.test(path)?'https://image.tmdb.org/t/p/'+size+path:null
}
export function createMetadata({token=process.env.TMDB_READ_TOKEN,request=fetch,clock=Date.now}={}){
 const cache=new Map()
 let working=false,retryAt=0,status='ready'
 async function get(path,params){
  const url=new URL('https://api.themoviedb.org/3/'+path)
  url.search=new URLSearchParams({language:'en-US',...params})
  const response=await request(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(9000),redirect:'error'})
  if(!response.ok){
   const err=Error('TMDB unavailable')
   err.status=response.status
   err.wait=Number(response.headers?.get('retry-after'))||60
   throw err
  }
  return response.json()
 }
 async function lookup(row){
  const [title,date]=row
  const search=await get('search/movie',{query:title,year:date.slice(0,4),include_adult:'false'})
  const match=matchMovie(row,search.results)
  if(!match)return null
  const movie=await get('movie/'+match.id,{append_to_response:'credits,videos'})
  if(movie.adult||movie.id!==match.id)return null
  const clip=movie.videos?.results?.find(v=>v.site==='YouTube'&&v.official&&v.type==='Trailer'&&/^[\w-]{11}$/.test(v.key))
  return {id:match.id,trailer:clip?.key,poster:image(movie.poster_path,'w500'),banner:image(movie.backdrop_path,'w1280'),
   overview:movie.overview||'',cast:(movie.credits?.cast||[]).slice(0,5).map(c=>c.name),
   rating:movie.vote_count>0&&Number.isFinite(movie.vote_average)?movie.vote_average.toFixed(1):null}
 }
 async function refresh(queue){
  working=true
  try{
   for(const [key,row] of queue){
    const movie=await lookup(row)
    cache.set(key,{movie,expires:clock()+(movie?86400000:21600000)})
   }
   status='ready'
  }catch(err){
   const tlsFailure=['UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','CERT_HAS_EXPIRED'].includes(err.cause?.code)
   status=tlsFailure?'certificate-error':[401,403].includes(err.status)?'invalid-token':err.status===429?'rate-limited':'unavailable'
   retryAt=clock()+1000*Math.max(60,err.wait||60)
  }finally{working=false}
 }
 return rows=>{
  if(!token?.trim())return {status:'not-configured',movies:{}}
  const entries=rows.map(row=>[JSON.stringify(row.slice(0,3)),row])
  const queue=entries.filter(([key])=>!(cache.get(key)?.expires>clock()))
  if(!working&&clock()>=retryAt&&queue.length)void refresh(queue)
  const movies=Object.fromEntries(entries.filter(([key])=>cache.get(key)?.movie).map(([key,row])=>[row[0],cache.get(key).movie]))
  return {status:working?'loading':status,movies}
 }
}
export function metadataRoute(options){
 const metadata=createMetadata(options)
 return (req,res)=>{
  if(req.url!=='/api/tmdb'||req.method!=='GET')return false
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','no-store')
  try{
   const rows=JSON.parse(readFileSync('movies.json','utf8').replace(/^\uFEFF/,''))
   res.end(JSON.stringify(metadata(rows)))
  }catch{res.statusCode=503;res.end('{"status":"unavailable","movies":{}}')}
  return true
 }
}


