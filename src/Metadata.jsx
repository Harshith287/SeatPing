import React,{createContext,useContext,useEffect,useState} from 'react'

const Metadata=createContext({})
export function useMovie(name){return useContext(Metadata)[name]}
export function MetadataProvider({children,catalog}){
 const [result,setResult]=useState({movies:{},status:'loading'})
 useEffect(()=>{
  if(location.protocol==='file:')return
  let active=true,timer
  const controller=new AbortController()
  async function check(){
   let delay=60000
   try{
    const response=await fetch('/api/tmdb',{signal:controller.signal,cache:'no-store'})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(!active)return
    setResult(data)
    if(data.status==='loading')delay=2500
   }catch{if(active)setResult(old=>({...old,status:'unavailable'}))}
   if(active)timer=setTimeout(check,delay)
  }
  check()
  return ()=>{active=false;clearTimeout(timer);controller.abort()}
 },[catalog])
 return <Metadata.Provider value={result.movies}>{children}<Credits status={result.status}/></Metadata.Provider>
}
function Credits({status}){
 if(location.protocol==='file:')return null
 const message={'not-configured':'TMDB setup required','invalid-token':'TMDB token rejected','certificate-error':'TMDB connection blocked · Certificate not trusted',unavailable:'TMDB unavailable','rate-limited':'TMDB refresh delayed',loading:'Refreshing movie details…',ready:'Movie details from TMDB'}[status]
 return <footer className="credits"><span>{message}</span>
 {status==='not-configured'?<a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Get API Read Access Token ↗</a>:<>
 <a href="https://www.themoviedb.org/" target="_blank" rel="noopener"><img width="86" alt="TMDB" src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"/></a>
 <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span></>}
 </footer>
}
export function MovieInfo({name}){
 const movie=useMovie(name)
 if(!movie)return null
 return <section className="movieInfo">
 <a href={'https://www.themoviedb.org/movie/'+movie.id} target="_blank" rel="noopener">TMDB {movie.rating&&'★ '+movie.rating+' / 10'} ↗</a>
 {movie.overview&&<p>{movie.overview}</p>}
 {!!movie.cast?.length&&<p><b>Cast</b>　{movie.cast.join(', ')}</p>}
 </section>
}

