import fs from 'node:fs'
const read=file=>fs.readFileSync(file,'utf8')
const html=read('dev.html').replace(/<script.*?<\/script>/,()=>'<style>'+read('dist/seatping.css')+'</style><script>'+read('dist/seatping.js').replaceAll('</script','<\\/script')+'</script>')
fs.writeFileSync('index.html',html)
