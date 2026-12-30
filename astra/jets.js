import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const metal=(color,roughness=.52)=>new T.MeshStandardMaterial({color,roughness,metalness:.38})
const glass=new T.MeshPhysicalMaterial({color:0x183445,roughness:.085,metalness:.48,clearcoat:1,clearcoatRoughness:.055,envMapIntensity:1.42})
function part(root,g,m,x=0,y=0,z=0){
  const obj=new T.Mesh(g,m)
  obj.position.set(x,y,z)
  obj.castShadow=obj.receiveShadow=true
  root.add(obj)
  return obj
}
function weathering(){
  const size=512, data=new Uint8Array(size*size*4)
  let seed=24
  const rand=()=> (seed=16807*seed%2147483647)/2147483647
  for(let i=0;i<size*size;i++)data.set([180,142+rand()*75,110+rand()*70,255],i*4)
  for(let i=0;i<1500;i++){
    const start=Math.floor(rand()*size*size)
    for(let j=0;j<rand()*14;j++)data.set([248,78,240,255],4*((start+j)% (size*size)))
  }
  const tex=new T.DataTexture(data,size,size)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter
  tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}
export async function fleet(){
  const {scene}=await new GLTFLoader().loadAsync('/hornet.glb')
  scene.updateMatrixWorld(true)
  const hornet=new T.Group(),wear=weathering(),gear=new T.Group();gear.name="landing";hornet.add(gear)
  scene.traverse(o=>{
    if(!o.isMesh||/尾焰|火柱|_old|子轮|_clone/.test(o.name))return
    const g=o.geometry.clone()
    // Skin vertices are already in aircraft space in the neutral pose.
    if(!o.isSkinnedMesh)g.applyMatrix4(o.matrixWorld)
    g.translate(0,-.24,0).scale(8.7,8.7,8.7).rotateY(Math.PI)
    const m=/boli|0853/.test(o.name)?glass:o.material
    if(m!==glass){m.metalness=.58;m.roughness=.75;m.envMapIntensity=1.23;if(m.map)m.map.anisotropy=8;m.roughnessMap=wear;m.metalnessMap=wear;m.bumpMap=wear;m.bumpScale=.0016}
    const gearPart=/轮|轴|板|活塞|起降|支架/.test(o.name)
    const obj=part(gearPart?gear:hornet,g,m)
    g.computeBoundingBox()
    const center=g.boundingBox.getCenter(new T.Vector3())
    // Keep the original wings, wing stores, tail and moving surfaces in view.
    obj.userData.cockpitOccluder=m===glass || (g.boundingBox.min.z< -2.9&&g.boundingBox.max.y>.44&&Math.abs(center.x)<.84)
    const pivot=center.clone()
    let control=''
    if(gearPart){
      obj.userData.wheel=/前|支架/.test(o.name)?0:/(右)/.test(o.name)?2:3
      control=/^(前轮子|后轮[左右]_)/.test(o.name)?'tire':'strut'
    }else if(/0801|0806/.test(o.name)){
      control=/0801/.test(o.name)?'aileron':'flap'
      pivot.z=g.boundingBox.min.z+.09
    }else if(/0869/.test(o.name)){
      if(g.boundingBox.max.y<.25)control='stabilator'
      else if(Math.abs(center.x)>.5){control='rudder';pivot.z=g.boundingBox.min.z+.18}
    }
    if(control){
      g.translate(-pivot.x,-pivot.y,-pivot.z)
      obj.position.copy(pivot)
      obj.userData.control=control
      obj.userData.origin=pivot.toArray()
    }
  })

  return name=>{
    const jet=hornet.clone()
    jet.wheels=jet.getObjectByName('landing')
    const masked=[]
    jet.traverse(m=>{if(m.userData.cockpitOccluder)masked.push(m)})
    jet.interiorMask=inside=>{for(const m of masked)m.visible=!inside}
    const moving=[]
    jet.traverse(m=>{if(m.userData.control)moving.push(m)})
    jet.animateAirframe=()=>{
      const {pitch,turn,bank}=jet.controls
      const extension=T.MathUtils.smoothstep(jet.gearTravel,0,1)
      jet.wheels.visible=extension>.01
      for(const m of moving){
        const {control,wheel,origin}=m.userData
        const sign=Math.sign(origin[0])
        switch(control){
          case 'aileron':m.rotation.x=bank*sign*.36;break
          case 'flap':m.rotation.x=.18*extension;break
          case 'stabilator':m.rotation.x=-pitch*.25;break
          case 'rudder':m.rotation.y=turn*.39;break
          case 'strut':
          case 'tire':{
            const travel=1-extension
            const front=wheel===0
            const h=jet.suspension[wheel]
            const compression=(.49-h)*extension
            m.position.fromArray(origin)
            m.position.y+=compression*(control==='tire'?1:.45)
            m.position.y+=(-.22-origin[1])*(1-Math.cos(travel*1.54))
            if(front)m.position.z+=Math.sin(travel*1.54)*(-origin[1]-.22)
            else m.position.x-=sign*Math.sin(travel*1.54)*(-origin[1]-.22)*.74
            if(control==='tire'){
              m.rotation.order='ZYX';m.rotation.x=-jet.spin[wheel]
              m.rotation.y=front?jet.steering:0
              m.rotation.z=front?0:-sign*travel*1.54
            }else{
              m.rotation.x=front?-travel*1.54:0
              m.rotation.z=front?0:-sign*travel*1.54
            }
            break
          }
        }
      }
    }
    // Nav lamps and a double strobe follow the airframe, including remote pilots.
    const lamps=[]
    for(const side of [-1,1]){
      const lamp=part(jet,new T.SphereGeometry(.084,8,6),new T.MeshBasicMaterial({color:side<0?0xff2515:0x26ff8c}),side*6.32,.075,2.18)
      lamp.material.color.multiplyScalar(4)
      lamp.castShadow=false
      const strobe=part(jet,new T.SphereGeometry(.104,8,6),new T.MeshBasicMaterial({color:0xffffff}),side*6.27,.11,3.22)
      strobe.material.color.multiplyScalar(8)
      strobe.castShadow=false
      lamps.push({lamp,strobe})
    }
    jet.lighting=(t,powered)=>{
      const pulse=t%1.42
      for(const {lamp,strobe} of lamps){
        lamp.visible=powered
        strobe.visible=powered&&(pulse<.065||pulse>.17&&pulse<.225)
      }
    }
    const flames=[]
    for(const s of [-1,1]){

      const f=part(jet,new T.ConeGeometry(.44,1,16,1,true),new T.MeshBasicMaterial({color:0xff882d,transparent:true,opacity:.67,blending:T.AdditiveBlending,depthWrite:false}),s*.54,0,8.25)
      f.geometry.translate(0,.5,0)
      f.rotation.x=Math.PI/2;f.castShadow=false;flames.push(f)
    }
    jet.burn=(power,boost)=>flames.forEach(f=>{
      const t=performance.now()*.001
      const shimmer=.94+.041*Math.sin(72*t+f.position.x)+.018*Math.sin(113*t)
      f.visible=power>250
      f.material.color.setHex(boost?0x779aff:0xff9d50)
      f.scale.y=(boost?5.5:power*.0011)*shimmer
      f.material.opacity=boost?.78:.35
    })
    const cores=flames.map(f=>{
      const core=part(jet,new T.ConeGeometry(.305,1,20,1,true),new T.MeshBasicMaterial({color:0xffdba5,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),f.position.x,0,8.25)
      core.geometry.translate(0,.5,0);core.rotation.x=Math.PI/2;core.castShadow=false
      return core
    })
    const exhaust=jet.burn
    jet.burn=(power,boost)=>{
      exhaust(power,boost)
      cores.forEach((core,i)=>{
        core.visible=flames[i].visible;core.scale.y=flames[i].scale.y*.58
        core.material.opacity=boost?.92:.26
      })
    }
    return jet
  }
}
