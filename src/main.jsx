import BookMyShowFeed from './BookMyShowFeed.jsx'
import Community from './Community'
import {Dashboard,useAccount} from './Account'
import {MetadataProvider} from './Metadata'
import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Icon,Artwork} from './art'
import {Modal,Details,Alerts} from './Dialogs'
import {useCalendar,useInventory,movies,language,pretty,clean} from './data'
import './seatping.css'

function Header({library,page,search,setSearch,alerts,dashboard,personal,board}){
 return <header>
 <button className="logo" onClick={()=>page(false)}><svg viewBox="0 0 32 32" fill="currentColor"><path d="M2 8q0-3 3-3h22q3 0 3 3v4a4 4 0 0 0 0 8v4q0 3-3 3H5q-3 0-3-3v-4a4 4 0 0 0 0-8z"/><path fill="#101515" d="M12 10v12l10-6z"/></svg>SeatPing</button>
 <nav><button className={!library&&!personal&&!board?'active':''} onClick={()=>page(false)}>Discover</button><button className={board?"active":""} onClick={()=>location.hash="community"}>Community</button><button className={library&&!personal&&!board?'active':''} onClick={()=>page(true)}>Watchlist</button></nav>
 <div className="tools"><label className="search"><Icon name="search"/><input type="search" placeholder="Search movies" aria-label="Search movies" value={search} onChange={e=>setSearch(e.target.value)}/></label>
 <span className="city"><Icon name="pin"/>Hyderabad</span><button id="alerts" className="circle" aria-label="Booking alerts" title="Booking alerts" onClick={alerts}><Icon name="bell"/></button><button className="profileButton" title="My dashboard" aria-label="My dashboard" onClick={dashboard}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/></svg><span>Dashboard</span></button></div></header>
}
function Save({name,saved,toggle,compact=false}){
 const on=saved.has(name)
 const label=(on?'Remove ':'Save ')+name+(on?' from watchlist':' to watchlist')
 return <button className={compact?'circle save'+(on?' saved':''):'secondary'} aria-pressed={on} title={label} aria-label={label} onClick={()=>toggle(name)}><Icon name={on&&!compact?'check':'save'}/>{!compact&&(on?'Saved':'Watchlist')}</button>
}
function Spotlight({rows,open,...watch}){
 const [slide,setSlide]=useState(0)
 const items=rows.slice(0,3)
 if(!items.length)return null
 const index=slide%items.length,row=items[index],[name,d,info]=row

 return <section id="hero" style={{backgroundColor:name==='Avengers: Doomsday'?'#0c3325':'#482511'}}><div id="back"><Artwork key={name} name={name} hero/></div>
 <div className="kicker">In the spotlight</div><h1>{name}</h1><div className="meta">{pretty(d,true)}　•　{clean(info)}</div>
 <div className="actions"><button className="primary" onClick={()=>open(row)}><Icon name="ticket"/>View tickets</button><Save name={name} {...watch}/></div>
 {items.length>1&&<><div className="flex dots">{items.map(([title],i)=><button key={title} aria-label={title} className={i===index?'active':''} onClick={()=>setSlide(i)}/>)}</div>
 <div className="controls flex">{[-1,1].map(dir=><button key={dir} className="circle" aria-label={dir===1?'Next movie':'Previous movie'} onClick={()=>setSlide((index+dir+items.length)%items.length)}><Icon name={dir===1?'right':'left'}/></button>)}</div></>}
 </section>
}
function MovieCard({row,open,...watch}){
 const [name,d,info]=row
 return <article><button className="poster" aria-label={'View '+name} onClick={()=>open(row)}>
 <Artwork name={name}/><span className="release">{pretty(d)}</span></button>
 <Save compact name={name} {...watch}/><h3><button onClick={()=>open(row)}>{name}</button></h3><small>{clean(info)}</small></article>
}
function currentMovie(){
 try{return new URLSearchParams(location.hash.slice(1)).get('movie')||''}catch{return ''}
}
function App(){
 const account=useAccount()
 const boardRoute=()=>['#community','#admin'].includes(location.hash.split('?')[0])?location.hash:''
 const [board,setBoard]=useState(boardRoute)
 const [personal,setPersonal]=useState(location.hash==='#dashboard')
 const dashboard=()=>{location.hash='dashboard';setPersonal(true);setTitle('')}
 const [title,setTitle]=useState(currentMovie)
 React.useEffect(()=>{
  const sync=()=>{setBoard(boardRoute());setPersonal(location.hash==="#dashboard");setTitle(currentMovie());setModal(null);document.documentElement.scrollTop=0}
  window.addEventListener('hashchange',sync)
  return ()=>window.removeEventListener('hashchange',sync)
 },[])
 React.useEffect(()=>{document.title=board?(board==='#admin'?'Admin · SeatPing':'Community · SeatPing'):personal?'Dashboard · SeatPing':title?title+' · SeatPing':'SeatPing · Hyderabad'},[title,personal,board])
 const back=()=>{setBoard('');setPersonal(false);if(location.hash)location.hash='';setTitle('')}

 const {rows,now,stamp}=useCalendar(),inventory=useInventory()
 const [search,setSearch]=useState(''),[period,setPeriod]=useState('All'),[lang,setLang]=useState('')
 const [library,setLibrary]=useState(false),[modal,setModal]=useState(null)
 const saved=new Set(account.saved)
 const {sorted,today}=movies(rows,inventory.data.shows,now)
 const languages=[...new Set(sorted.map(r=>language(r[2])).filter(Boolean))].sort()
 const filter=languages.includes(lang)?lang:''
 const visible=sorted.filter(([name,d,info])=>(!library||saved.has(name))&&(!filter||language(info)===filter)&&name.toLowerCase().includes(search.trim().toLowerCase())&&(period==='All'||(d&&(period==='Upcoming'?d>today:d<=today))))
 const page=flag=>{back();setLibrary(flag);setSearch('');setLang('');setPeriod('All')}
 const open=row=>{location.hash='movie='+encodeURIComponent(row[0])}
 const selected=sorted.find(r=>r[0]===title)
 const toggle=name=>account.toggle('saved',name)
 const watch={saved,toggle}
 return <>
 <MetadataProvider catalog={rows}><Header board={board} dashboard={dashboard} personal={personal} {...{library,page,search,setSearch:v=>{back();setSearch(v)}}} alerts={()=>setModal({})}/>
 <main>
 {!board&&!personal&&!library&&<BookMyShowFeed/>}
 {account.error&&<p className="accountError">{account.error}</p>}
 {board?<Community key={board+(account.user?.email||'guest')} account={account} admin={board.split('?')[0]==='#admin'} rows={rows} open={open} today={today} initial={new URLSearchParams(board.split('?')[1]||'').get('film')||''}/>:personal?<Dashboard account={account} rows={sorted} alerts={()=>setModal({})} library={()=>page(true)} open={open} today={today} refreshKey={!!modal}/>:title?(selected?<Details row={selected} back={back} shows={inventory.data.shows} save={<Save name={title} {...watch}/>} choose={()=>setModal({initial:title})}/>:<div className="bar"><p>{rows.length?'This movie is no longer listed.':stamp}</p><button onClick={back}>Back to movies</button></div>):<>
 {!library&&!search&&period==='All'&&!filter&&<Spotlight rows={[...(account.featured||[]).map(name=>sorted.find(row=>row[0]===name)).filter(Boolean),...sorted.filter(row=>!account.featured?.includes(row[0]))]} open={open} {...watch}/>}
 <div className="bar"><div className="flex"><h2>{library?'My watchlist':'Explore movies'}</h2><span id="count">{visible.length}</span></div>
 <div className="filters flex"><div className="tabs flex">{['All','Released','Upcoming'].map(p=><button key={p} className={period===p?'active':''} aria-pressed={period===p} onClick={()=>setPeriod(p)}>{p}</button>)}</div>
 <select aria-label="Primary language" value={filter} onChange={e=>setLang(e.target.value)}><option value="">All languages</option>{languages.map(l=><option key={l}>{l}</option>)}</select></div></div>
 <div id="cards">{visible.map(row=><MovieCard key={row[0]} row={row} open={open} {...watch}/>)}</div>
 {!visible.length&&<p>{!rows.length?stamp:library&&!saved.size?'Your watchlist is empty. Bookmark a movie in Discover to save it here.':'No movies match these filters.'}</p>}
 </>}</main>
 <footer><span>{stamp}</span><span>Check availability on <a href="https://in.bookmyshow.com/explore/movies-hyderabad" target="_blank" rel="noopener">BookMyShow</a> or <a href="https://www.district.in/movies/hyderabad-movie-tickets" target="_blank" rel="noopener">District</a></span></footer>
 {modal&&<Modal close={()=>{setModal(null);account.refresh()}}><Alerts signedIn={!!account.user} key={account.user?.email||"guest"} local={account.localRules} preferred={account.venues} inventory={inventory} initial={modal.initial} rows={sorted} today={today}/></Modal>}</MetadataProvider>
 </>
}
createRoot(document.getElementById('root')).render(<App/>)
