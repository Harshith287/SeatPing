import {pathToFileURL} from 'node:url'
import path from 'node:path'
const modules=path.join(process.env.SEATPING_APP||path.join(process.env.USERPROFILE,'Documents/Codex/2026-12-15/hey/outputs/TicketWatch'),'node_modules')
const {build}=await import(pathToFileURL(path.join(modules,'vite/dist/node/index.js')))
await build({configFile:false,publicDir:false,resolve:{alias:{'react-dom':path.join(modules,'react-dom'),react:path.join(modules,'react')}},define:{'process.env.NODE_ENV':'"production"'},build:{outDir:'SeatPingMonitor',emptyOutDir:false,lib:{entry:'Dashboard.jsx',name:'SeatPingLive',formats:['iife'],fileName:()=> 'dashboard.js'}}})
