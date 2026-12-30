// Fixed-step port of src/vehicleObject/f18/f18Physics.ts and f18InputController.ts.
// Bullet drives a +Z-forward vehicle. Rotate the world 180 degrees about Y for
// the -Z-forward Three scene. Keep the fork's physics units and mass/inertia.
import {MathUtils,Vector3,Quaternion} from 'three'
import {deck,end,onStrip} from './airport.js'
const step=1/60, mass=200,offset=1.47
let A
export async function initPhysics(factory){A=await factory()}
const systems=new WeakMap()
function create(){
  const config=new A.btDefaultCollisionConfiguration()
  const dispatcher=new A.btCollisionDispatcher(config)
  const broadphase=new A.btDbvtBroadphase()
  const solver=new A.btSequentialImpulseConstraintSolver()
  const world=new A.btDiscreteDynamicsWorld(dispatcher,broadphase,solver,config)
  const vec=new A.btVector3(0,0,0)
  function v(x,y,z){vec.setValue(x,y,z);return vec}
  world.setGravity(v(0,-10,0))
  const tf=new A.btTransform()
  function pose(x,y,z){tf.setIdentity();tf.setOrigin(v(x,y,z));return tf}
  function rigid(shape,weight,inertia,transform){
    const motion=new A.btDefaultMotionState(transform)
    const info=new A.btRigidBodyConstructionInfo(weight,motion,shape,inertia)
    const body=new A.btRigidBody(info)
    A.destroy(info);body.setActivationState(4);world.addRigidBody(body)
    return body
  }
  const inertia=new A.btVector3(0,0,0)
  // Triangle pavement matches the original mesh impostor. A single 2 km
  // convex box causes precision loss on Bullet's short wheel raycasts.
  const pavement=new A.btTriangleMesh(),a=new A.btVector3(),b=new A.btVector3(),c=new A.btVector3()
  for(let z=-end;z<end;z+=20){
    a.setValue(-39,0,z);b.setValue(-39,0,z+20);c.setValue(39,0,z)
    pavement.addTriangle(a,b,c,true)
    a.setValue(39,0,z+20);pavement.addTriangle(c,b,a,true)
  }
  rigid(new A.btBvhTriangleMeshShape(pavement,true,true),0,inertia,pose(0,deck,0))
  const hull=new A.btCompoundShape()
  for(const [x,y,z,w,h,l] of [[0,.4,0,2,.6,8],[0,.6,-1.2,6.8,.3,2],[0,.6,-4.2,4.2,.2,2],[0,1.8,-3.6,2.2,.8,.8],[0,.8,0,1,.8,9]]){
    const shape=new A.btBoxShape(v(w/2,h/2,l/2))
    if(z===0&&w===2)shape.calculateLocalInertia(mass,inertia)
    hull.addChildShape(pose(x,y,z),shape)
  }
  const body=rigid(hull,mass,inertia,pose(0,deck+.65,-866))
  const tune=new A.btVehicleTuning(),caster=new A.btDefaultVehicleRaycaster(world)
  const vehicle=new A.btRaycastVehicle(tune,body,caster)
  vehicle.setCoordinateSystem(0,1,2);world.addAction(vehicle)
  const down=new A.btVector3(0,-1,0),axle=new A.btVector3(-1,0,0)
  for(const [x,z,front] of [[0,2.12,true],[0,2.12,true],[-1.13,-1.32,false],[1.13,-1.32,false]]){
    const wheel=vehicle.addWheel(v(x,.05,z),down,axle,.6,front?.181:.212,tune,front)
    wheel.set_m_suspensionStiffness(18);wheel.set_m_wheelsDampingRelaxation(.3)
    wheel.set_m_wheelsDampingCompression(4.4);wheel.set_m_maxSuspensionForce(600000)
    wheel.set_m_frictionSlip(10);wheel.set_m_rollInfluence(.1)
  }
  const q=new Quaternion(),angular=new Vector3(),force=new Vector3()
  function restart(x){
    const transform=pose(-x,deck+.65,-866)
    body.setCenterOfMassTransform(transform);body.getMotionState().setWorldTransform(transform)
    body.setLinearVelocity(v(0,0,0));body.setAngularVelocity(v(0,0,0));body.clearForces()
    vehicle.resetSuspension()
    for(let i=0;i<4;i++){
      vehicle.setBrake(0,i);vehicle.setSteeringValue(0,i)
      vehicle.getWheelInfo(i).set_m_wheelsRadius(i<2?.181:.212)
    }
  }
  function tick(j,input,terrain){
    const {thrust,brake,pitch,turn,bank}=input
    if(j.parked&&!thrust)return ''
    j.parked=false
    const kmh=vehicle.getCurrentSpeedKmHour()
    const prior=j.throttle
    j.throttle=MathUtils.clamp(prior+(thrust?5:brake?-5:0),0,1000)
    j.steering+=.1*(.4*turn-j.steering)
    j.gearTravel=MathUtils.clamp(j.gearTravel+(j.gear?1:-1)/90,0,1)
    for(let i=0;i<4;i++){
      if(i<2)vehicle.setSteeringValue(j.steering,i)
      vehicle.setBrake(brake&&!thrust?(i<2?1.25:2.5):0,i)
      // Progressive bump stops keep compressed wheel ray origins above the pavement.
      const strut=vehicle.getWheelInfo(i)
      const compression=MathUtils.clamp((.34-j.suspension[i])/.24,0,1)
      strut.set_m_suspensionStiffness(18+compression*155)
      strut.set_m_wheelsDampingCompression(4.4+compression*6)
      strut.set_m_wheelsRadius(.001+((i<2?.181:.212)-.001)*j.gearTravel)
    }
    const orientation=body.getWorldTransform().getRotation()
    q.set(orientation.x(),orientation.y(),orientation.z(),orientation.w())
    const av=body.getAngularVelocity()
    // The old visual chassis was rotated by pi around X. Its two lateral
    // yaw forces cancelled, leaving steering and yaw rate as the inputs.
    angular.set(kmh>40?-2*pitch:0,kmh>10?.8*turn:0,kmh>40?-4*bank:0)
      .multiplyScalar(Math.PI*.3).applyQuaternion(q)
    angular.multiplyScalar(.05).addScaledVector({x:av.x(),y:av.y(),z:av.z()},.95).multiplyScalar(.95)
    body.setAngularVelocity(v(angular.x,angular.y,angular.z))
    const cruise=kmh>300,mid=kmh>150&&kmh<300
    const lift=cruise?2000:mid?500:kmh
    body.setDamping(cruise?.7:mid?.5:.2,0)
    // Optional reheat is isolated from the original dry-throttle force curve.
    j.reheat=!!input.reheat&&j.throttle===1000&&j.gearTravel===0&&!j.grounded
    force.set(0,kmh>40?18*pitch*prior:0,18*j.throttle+(j.reheat?81000:0)).applyQuaternion(q)
    body.applyCentralForce(v(force.x,force.y+lift,force.z))
    const before=body.getLinearVelocity().y()
    world.stepSimulation(step,4,step/4)
    const tm=body.getWorldTransform(),pos=tm.getOrigin(),o=tm.getRotation(),vel=body.getLinearVelocity()
    j.quaternion.set(-o.x(),o.y(),-o.z(),o.w()).normalize()
    j.position.set(0,offset,0).applyQuaternion(j.quaternion)
    j.position.add({x:-pos.x(),y:pos.y(),z:-pos.z()})
    j.velocity.set(-vel.x(),vel.y(),-vel.z())
    j.speed=j.velocity.length()
    const local=j.velocity.clone().applyQuaternion(j.quaternion.clone().invert())
    j.aoa=Math.atan2(-local.y,Math.max(1,-local.z))
    j.load+=.12*((j.velocity.y-before)/step/10+1-j.load)
    let contacts=0
    for(let i=0;i<4;i++){
      const wheel=vehicle.getWheelInfo(i),ray=wheel.get_m_raycastInfo()
      if(ray.get_m_isInContact())contacts++
      j.suspension[i]=ray.get_m_suspensionLength()
      j.spin[i]=wheel.get_m_rotation()
    }
    const {x,y,z}=j.position
    if(Math.hypot(x,z)>60000)return 'Outside flight area'
    if(!onStrip(x,z)&&y<=terrain(x,z)+1.75)return 'Terrain impact'
    if(onStrip(x,z)&&pos.y()<deck-.4)return 'Airframe impact'
    if(contacts){
      if(j.gearTravel<.96)return 'Gear up landing'
      if(j.airTime>.25){
        if(before< -9||Math.abs(j.rotation.z)>.3||j.speed>116)return 'Hard landing'
        j.landed=true
      }
      j.airTime=0;j.grounded=true
    }else{
      j.airTime+=step
      if(j.airTime>.08&&(!onStrip(x,z)||y>deck+2.5)){j.grounded=false;j.landed=false}
    }
    if(j.grounded&&!onStrip(x,z))return 'Runway excursion'
    if(brake&&!j.throttle&&j.grounded&&j.speed<.12){
      j.parked=true;j.speed=0;j.velocity.set(0,0,0);j.load=1;j.aoa=0
      body.setLinearVelocity(v(0,0,0));body.setAngularVelocity(v(0,0,0))
    }
    return ''
  }
  return {restart,tick}
}

export function reset(j,x=0,remote=false){
  j.position.set(x,deck+.65+offset,866);j.rotation.set(0,0,0,'YXZ')
  Object.assign(j,{parked:false,speed:0,throttle:0,grounded:true,gear:true,gearTravel:1,landed:false,
    reheat:false,steering:0,airTime:0,load:1,aoa:0,velocity:new Vector3(),remainder:0,
    suspension:[.5,.5,.5,.5],spin:[0,0,0,0],controls:{pitch:0,turn:0,bank:0}})
  if(remote)return
  if(!systems.has(j))systems.set(j,create())
  const sim=systems.get(j)
  sim.restart(x)
  const idle={thrust:0,brake:1,pitch:0,turn:0,bank:0}
  for(let i=0;i<80;i++)sim.tick(j,idle,()=>deck)
  j.parked=true;j.speed=0;j.velocity.set(0,0,0);j.load=1;j.aoa=0
}
export function fly(j,dt,input,terrain){
  j.remainder+=dt
  const sim=systems.get(j)
  while(j.remainder>=step-1e-10){
    j.remainder-=step
    for(const axis of ['pitch','turn','bank'])j.controls[axis]+=(input[axis]-j.controls[axis])*.18
    const result=sim.tick(j,input,terrain)
    if(result)return result
  }
  return ''
}
