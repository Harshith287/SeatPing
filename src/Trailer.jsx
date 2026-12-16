import React,{useState} from 'react'

export default function Trailer({name,year,id,kind='Trailer'}){
 const [playing,setPlaying]=useState(false)
 const [failed,setFailed]=useState(false)
 if(!/^[\w-]{11}$/.test(id||'')){
  const query=encodeURIComponent([name,year,'official trailer'].join(' '))
  return <a className="trailer" href={'https://www.youtube.com/results?search_query='+query} target="_blank" rel="noopener">Find trailer on YouTube ↗</a>
 }
 const title=name+' · '+kind
 return <section className="clip" aria-label={title}>
  <div className="clipHead"><h3>{kind}</h3>
   <a href={'https://www.youtube.com/watch?v='+id} target="_blank" rel="noopener">Open YouTube ↗</a>
  </div>
  <div className="clipFrame">
   {playing?<iframe title={title} src={'https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&playsinline=1&rel=0'}
    allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:
    <button type="button" aria-label={'Play '+title} onClick={()=>setPlaying(true)}>
     {!failed&&<img src={'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'} alt="" loading="lazy" onError={()=>setFailed(true)}/>}
     <svg viewBox="0 0 68 48" aria-hidden="true"><rect width="68" height="48" rx="13" fill="#f03"/><path fill="white" d="M28 14v20l18-10z"/></svg>
    </button>}
  </div>
  {playing&&<button className="stopClip" type="button" onClick={()=>setPlaying(false)}>Close player</button>}
 </section>
}
