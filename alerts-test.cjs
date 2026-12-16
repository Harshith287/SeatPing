const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
let saved={},sent=[],permission='granted'
const ctx=vm.createContext({crypto:require('node:crypto'),db:{get:async()=>saved,set:async x=>Object.assign(saved,x)},chrome:{notifications:{getPermissionLevel:async()=>permission,create:async x=>sent.push(x)}}})
vm.runInContext(fs.readFileSync('SeatPingMonitor/alerts.js','utf8'),ctx)
;(async()=>{
 const shows=['AMB | 10:00','AAA | 11:00']
 saved.selectedCinemas=['BMS|AMB']
 await ctx.deliverAlert('BMS','New shows',shows)
 assert.equal(sent.length,1);assert.deepEqual(Array.from(saved.history[0].shows),['AMB | 10:00'])
 await ctx.deliverAlert('District','New shows',shows)
 assert.equal(sent.length,1)
 saved.selectedCinemas=[]
 await ctx.deliverAlert('BMS','Availability returned',shows)
 assert.equal(sent.length,1)
 await ctx.deliverAlert('BMS','Test',['Test notification'],true)
 assert.equal(sent.length,2);assert.equal(saved.history[0].test,true)
 permission='denied'
 await assert.rejects(ctx.deliverAlert('BMS','Test',['Test notification'],true))
 assert.equal(saved.history[0].delivery,'Failed')
 saved.selectedCinemas=null;permission='granted'
 for(let i=0;i<103;i++)await ctx.deliverAlert('BMS','New shows',shows)
 assert.equal(saved.history.length,100)
 console.log('Passed theatre filtering, provider isolation, test bypass, permission failure and history retention')
})().catch(e=>{console.error(e);process.exitCode=1})
