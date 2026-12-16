import {readFile,writeFile,mkdir,rename} from 'node:fs/promises'
import {parseArgs} from 'node:util'
import {createHash} from 'node:crypto'
import {extract,compare} from './extract.js'
const {values:v}=parseArgs({options:Object.fromEntries(['file','url','source','movie','day','variant'].map(k=>[k,{type:'string'}]))})
async function fetchListing(raw){
 const url=new URL(raw)
 const host=v.source==='BMS'?'in.bookmyshow.com':'www.district.in'
 if(!['BMS','District'].includes(v.source)||url.protocol!=='https:'||url.hostname!==host||url.port||url.username||url.password||!url.pathname.startsWith('/movies/')||!url.pathname.includes('hyderabad'))throw Error('Use a Hyderabad movie URL on the selected provider.')
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:'text/html','user-agent':'SeatPing/1.0 listing reader'}})
 if(!res.ok||!res.headers.get('content-type')?.includes('text/html'))throw Error('No HTML listing returned. HTTP '+res.status)
 const chunks=[];let size=0
 for await(const chunk of res.body){
  size+=chunk.length
  if(size>5_000_000)throw Error('Listing exceeds 5 MB.')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks).toString('utf8')
}
try{
 if(!!v.file===!!v.url||!v.source||!v.movie||!v.day)throw Error('Supply --file PATH or --url URL, --source BMS|District --movie TITLE --day YYYY-MM-DD [--variant FORMAT]')
 const scan=extract(v.file?await readFile(v.file,'utf8'):await fetchListing(v.url),v)
 const key=createHash('sha256').update(JSON.stringify([scan.source,scan.movie,scan.day,scan.variant]).toLowerCase()).digest('hex').slice(0,16)
 await mkdir('.private/scans',{recursive:true})
 const path='.private/scans/'+key+'.json'
 let prior
 try{prior=JSON.parse(await readFile(path,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
 const report={...compare(scan,prior),checked:new Date().toISOString()}
 await writeFile(path+'.tmp',JSON.stringify(report,null,2));await rename(path+'.tmp',path)
 console.error('Saved '+path+' · '+report.shows.length+' listings · '+(report.baseline?'first scan':report.added.length+' newly seen'))
 console.log(JSON.stringify(report,null,2))
}catch(e){console.error(e.cause?.code||e.message);process.exitCode=1}
