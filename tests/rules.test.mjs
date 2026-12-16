import test from 'node:test'
import assert from 'node:assert/strict'
import {validRule,matches} from '../rules.mjs'
const rule={id:'1',enabled:true,movie:'King',theatre:'PVR',day:'2027-01-01',from:'00:00',to:'00:30',type:'Seats back',source:'BMS'}
const show={movie:'King',theatre:'PVR Inorbit',start:'2026-12-31T18:45:00Z',source:'BMS'}
test('rules handle midnight IST, cinema, platform, events and pause',()=>{
 assert.ok(validRule(rule))
 assert.ok(matches(rule,show,'Seats back'))
 for(const override of [{enabled:false},{source:'District'},{movie:'Kingdom'},{day:'2026-12-31'},{from:'00:20'},{to:'00:10'},{theatre:'AMB'}])
 assert.equal(matches({...rule,...override},show,'Seats back'),false)
 assert.equal(matches(rule,show,'Bookings open'),false)
 assert.ok(matches({...rule,type:'both',day:'',source:'both',theatre:'',movie:''},show,'Bookings open'))
 assert.ok(!validRule({...rule,from:'22:00'}))
 assert.ok(!validRule({...rule,day:'2027-02-31'}))
})
import {validCategories,alertFor} from '../rules.mjs'
test('category alerts need confirmed availability and handle category-only restocks',()=>{
 const premium={...rule,category:'Recliner',type:'both'}
 const before={...show,open:true,seats:8,categories:{Standard:8,Recliner:0}}
 const after={...before,seats:10,categories:{Standard:8,RECLINER:2}}
 assert.ok(validRule(premium))
 assert.ok(validCategories(after.categories,10))
 assert.ok(!validCategories(after.categories,9))
 assert.ok(!validCategories({Gold:1,gold:2},5))
 assert.ok(!validCategories({Gold:-1},5))
 assert.equal(alertFor([premium],before),null)
 assert.equal(alertFor([premium],{...after,categories:undefined}),null)
 assert.equal(alertFor([premium],after).type,'Bookings open')
 assert.equal(alertFor([premium],after,{...before,categories:undefined}),null)
 assert.equal(alertFor([rule],after,before),null)
 assert.deepEqual(alertFor([premium,premium],after,before),{type:'Seats back',categories:['Recliner × 2']})
 assert.equal(alertFor([premium],after,after),null)
})
