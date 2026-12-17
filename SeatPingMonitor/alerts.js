const cinemaOf=show=>show.split(' | ')[0]
async function deliverAlert(provider,kind,shows,test=false,listing=null,scanStartedAt,detectedAt,collector=false){
 if(!test&&!collector&&provider==='BMS'&&listing?.id&&await collectorOwns(listing.id))return
 const config=await db.get(['selectedCinemas','history'])
 const selected=config.selectedCinemas
 const eligible=test?shows:shows.filter(s=>!Array.isArray(selected)||selected.includes(provider+'|'+cinemaOf(s)))
 if(!eligible.length)return
 const title=test?'SeatPing test notification':provider+' - '+kind
 const record={...(collector?{source:'collector'}:{}),id:crypto.randomUUID(),time:Date.now(),provider,kind,test,shows:eligible,delivery:'Requested'}
 try{
  const permission=await chrome.notifications.getPermissionLevel()
  if(permission!=='granted')throw Error('Chrome notifications are disabled')
  await chrome.notifications.create({type:'basic',iconUrl:'icon.png',title,message:test?'Test only. No booking availability has changed.':(listing?listing.movie+' | '+listing.day:'Avengers: Doomsday | Dec 17')+'\n'+eligible.slice(0,3).join('\n')})
  const createdAt=Date.now()
  if(!test&&Number.isSafeInteger(scanStartedAt)&&scanStartedAt>0&&scanStartedAt<=record.time&&createdAt>=record.time){
   record.scanToNotificationMs=createdAt-scanStartedAt
  }
  if(!test&&Number.isSafeInteger(detectedAt)&&detectedAt>0&&detectedAt<=record.time&&createdAt>=record.time){
   record.detectionToNotificationMs=createdAt-detectedAt
  }
 }catch(e){record.delivery='Failed';record.error=e.message}
 await db.set({alertError:record.error||null,history:[record,...(config.history||[])].slice(0,100)})
 if(test&&record.delivery==='Failed')throw Error(record.error)
 return record.delivery==='Requested'?eligible:[]
}
