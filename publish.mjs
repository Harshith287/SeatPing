import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const rows=JSON.parse(readFileSync(process.argv[2]||'movies.json','utf8').replace(/^\uFEFF/,''))
const titles=new Set()
if(!Array.isArray(rows)||!rows.length)throw Error('Missing movie list')
for(const row of rows){
 const [title,date,details,district,bms]=row
 if(!Array.isArray(row)||row.length<4||row.length>5||typeof title!=='string'||!title.trim()||typeof details!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid movie row')
 const key=title.trim().toLowerCase()
 if(titles.has(key))throw Error('Duplicate title '+title)
 titles.add(key)
 if(!district&&!bms)throw Error('Missing source')
 for(const [link,host] of [[district,'www.district.in'],[bms,'in.bookmyshow.com']]){
 if(link&&(!link.startsWith('https://'+host+'/movies/')||new URL(link).hostname!==host))throw Error('Invalid link for '+title)
 }
}
if(existsSync('catalog.js')){
 const old=JSON.parse(readFileSync('catalog.js','utf8').slice('receiveCatalog('.length,-2))
 if(rows.length<old.rows.length*0.7&&!process.argv.includes('--confirmed'))throw Error('Unexpectedly large drop in catalog size')
}
const payload={checked:new Date().toISOString(),rows}
writeFileSync('catalog.js.tmp','receiveCatalog('+JSON.stringify(payload)+');')
renameSync('catalog.js.tmp','catalog.js')
console.log(rows.length,'films published',payload.checked)
