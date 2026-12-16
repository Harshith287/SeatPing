import {useMovie} from './Metadata'
const paths={search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',pin:'M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',bell:'M3 17h18l-2-3V9a7 7 0 0 0-14 0v5zM10 21q2 2 4 0',ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',x:'m6 6 12 12M18 6 6 18',save:'M5 4q0-2 2-2h10q2 0 2 2v18l-7-5-7 5z',check:'m4 12 5 5 11-11'}
import React from 'react'
export function Icon({name}){
 return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
import images from './images.json'

export function Artwork({name,hero=false}){
 const movie=useMovie(name)
 const {poster,banner}=images[name]||{}
 const [failed,fail]=React.useState([])
 const src=(hero?[movie?.banner,banner,movie?.poster,poster]:[movie?.poster,poster,movie?.banner,banner]).find(url=>url&&!failed.includes(url))
 if(!src)return hero?null:<span className="fallback">{name}</span>
 return <img key={src} className={hero?'feature-image':'art'} src={src} alt="" loading={hero?'eager':'lazy'} onError={()=>fail(list=>[...list,src])}/>
}

