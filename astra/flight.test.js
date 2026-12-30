import {Group} from 'three'
import {reset,fly,initPhysics} from './flight.js'
import ammo from '../dist/script/ammo.js'
import assert from 'node:assert/strict'
await initPhysics(ammo)
const j=new Group()
function run(frames,controls={},hz=60){
  for(let i=0;i<frames;i++){
    const result=fly(j,1/hz,{pitch:0,turn:0,bank:0,thrust:0,brake:0,...controls},()=>0)
    assert.equal(result,'')
  }
}
reset(j)
run(120);assert.equal(j.speed,0)
run(200,{thrust:1});assert(j.grounded);assert.equal(j.throttle,1000)
run(10,{pitch:1});run(110)
assert(!j.grounded);assert(j.position.y>40)
run(11,{pitch:-1});run(520)
run(480,{brake:1});assert(j.landed);assert.equal(j.speed,0)
console.log('Runway takeoff, touchdown, braking passed')
for(const hz of [30,60,120]){
  reset(j);run(hz*4,{thrust:1},hz);run(hz/3,{pitch:1},hz)
  run(hz,{},hz);assert(!j.grounded)
  assert.equal(j.throttle,1000)
  j.gear=false;run(2*hz,{},hz);assert.equal(j.gearTravel,0)
  run(hz/3,{bank:1},hz)
  const roll=j.rotation.z
  run(hz,{},hz)
  assert(j.rotation.z>roll&&roll>.1)
  run(hz*3,{reheat:1},hz);assert(j.speed>343)
  console.log(hz,'Hz throttle, pitch, roll inertia and afterburner passed',j.speed)
}
reset(j);run(65,{thrust:1});run(20,{turn:1})
assert(j.position.x<0);assert(j.rotation.y>0)
console.log('Nosewheel steering passed')
