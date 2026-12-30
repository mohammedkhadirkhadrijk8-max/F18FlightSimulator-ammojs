import assert from 'node:assert/strict'
import {cold,auxBank,startBank} from './systems.js'
const j={grounded:true,speed:0,throttle:0}
const s=cold()
function click(k,result=true){assert.equal(s.change(k,j),result,k)}
function wait(seconds){for(let i=0;i<60*seconds;i++)s.update(1/60,j)}
assert(!s.ready&&!s.power)
click('R CRANK',false);click('BATT');click('PARK',false)
click('APU');click('R CRANK',false);wait(3)
for(const k of ['R','L']){
  click(k+' CRANK');click('APU',false)
  click(k+' IDLE',false);wait(2);click(k+' IDLE');wait(3)
  assert.equal(s.rpm[k],64);assert(!s.switches[k+' CRANK'])
}
click('APU');click('INS');wait(3)
assert(!s.ready);click('PARK');assert(s.ready)
j.grounded=false;j.speed=88
for(const k of startBank)click(k,false)
for(const k of auxBank){click(k);click(k)}
assert(s.ready)
j.grounded=true;j.speed=0
click('PARK');click('L IDLE');click('PARK',false);click('R IDLE');click('BATT');wait(5)
assert(!s.power&&!s.ready&&!s.running)
console.log('Cold start, out-of-order inputs, parking brake, airborne interlocks, shutdown passed')
