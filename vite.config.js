import {bookMyShowRoute} from './bms-feed.mjs'
import {accounts} from './accounts.mjs'
import {rulesRoute} from './rules.mjs'
import {metadataRoute} from './tmdb.mjs'
import {defineConfig,loadEnv} from 'vite'
export default defineConfig({
  plugins:[{name:'seatping-preview',configureServer(server){
   const account=accounts({botToken:loadEnv(server.config.mode,process.cwd(),'BOT_').BOT_TOKEN||'',clientId:loadEnv(server.config.mode,process.cwd(),'GOOGLE_').GOOGLE_CLIENT_ID||''})
   server.httpServer?.once('close',account.close)
   const tmdb=metadataRoute({token:loadEnv(server.config.mode,process.cwd(),'TMDB_').TMDB_READ_TOKEN})
   const bms=bookMyShowRoute({key:loadEnv(server.config.mode,process.cwd(),'BMS_').BMS_FEED_KEY})
   server.middlewares.use((req,res,next)=>{
    if(bms(req,res))return
    if(account.handle(req,res))return
    if(req.url==='/api/rules')return rulesRoute(req,res)
    if(tmdb(req,res))return
    if(req.url==='/'||req.url==='/index.html')req.url='/dev.html'
    next()
   })
 }}],
 server:{host:'127.0.0.1',fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.private/**','**/watch.json','**/alert-rules.json*']},watch:{ignored:['**/alert-rules.json*','**/.private/**']}},
 build:{lib:{entry:'src/main.jsx',formats:['iife'],name:'SeatPing',fileName:()=> 'seatping.js',cssFileName:'seatping'},outDir:'dist'},
 define:{'process.env.NODE_ENV':JSON.stringify('production')}
})
