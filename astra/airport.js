import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
export const deck=26, axle=2.06, end=1000
export const onStrip=(x,z)=>Math.abs(x)<39 && Math.abs(z)<end
const height=new Float32Array(1001*1001)
const grid=(x,z)=>Math.round(500+x/6)+1001*Math.round(500+z/6)
export function localHeight(x,z){
  if(onStrip(x,z))return deck
  if(Math.abs(x)<178&&Math.abs(z)<1250)return Math.max(25.45,height[grid(x,z)])
  if(Math.abs(x)>2995||Math.abs(z)>2995)return 0
  return height[grid(x,z)]
}
// Rasterize the transformed airport triangles once for the flight collision surface.
function bake(g){
  const v=g.attributes.position,idx=g.index
  for(let i=0;i<(idx?.count||v.count);i+=3){
    const [a,b,c]=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(v,idx?idx.getX(i+k):i+k))
    const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
    if(Math.abs(det)<.01)continue
    for(let x=Math.max(-3000,6*Math.ceil(Math.min(a.x,b.x,c.x)/6));x<=Math.min(3000,Math.max(a.x,b.x,c.x));x+=6)
    for(let z=Math.max(-3000,6*Math.ceil(Math.min(a.z,b.z,c.z)/6));z<=Math.min(3000,Math.max(a.z,b.z,c.z));z+=6){
      const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/det
      const w=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/det
      if(u>=0&&w>=0&&u+w<=1){
        const n=grid(x,z)
        height[n]=Math.max(height[n],u*a.y+w*b.y+(1-u-w)*c.y)
      }
    }
  }
}
export async function airport(scene,normal){
  const {scene:map}=await new GLTFLoader().loadAsync('/airport.glb')
  map.updateMatrixWorld(true)
  const origin=map.getObjectByName('flymesh_0').position
  let asphalt
  map.traverse(m=>{
    if(!m.isMesh||/water|flymesh/.test(m.name))return
    if(/Terrain_00[45]/.test(m.name)){asphalt=m.material.map;return}
    const building=m.name.includes('building')
    const g=m.geometry.clone().applyMatrix4(m.matrixWorld)
    const v=g.attributes.position
    for(let i=0;i<v.count;i++){
      const dx=v.getX(i)-origin.x,dz=v.getZ(i)-origin.z
      const x=(dx*.925-dz*.38)*2.3,z=(dx*.38+dz*.925)*4.8+680
      const edge=Math.max(Math.abs(x)-145,Math.abs(z)-1260,0)
      const slope=T.MathUtils.smoothstep(edge,0,900)
      let y=building?25+(v.getY(i)+474)*1.4:25.5+slope*(v.getY(i)+475)
      y-=T.MathUtils.smoothstep(Math.hypot(x,z),1480,2690)*600
      v.setXYZ(i,x,y,z)
    }
    g.computeVertexNormals();g.computeBoundingSphere();bake(g)
    const material=m.material.clone()
    if(!building&&material.map){
      material.map.anisotropy=8
      material.color.setHex(0xabb397)
    }
    const obj=new T.Mesh(g,material)
    obj.receiveShadow=true;obj.castShadow=building;scene.add(obj)
  })
  const verge=new T.Mesh(new T.BoxGeometry(356,29,2500),new T.MeshStandardMaterial({color:0x716f49,roughness:.92}))
  verge.position.y=10.95;verge.receiveShadow=true;scene.add(verge)
  const mat=new T.MeshStandardMaterial({map:asphalt,roughness:.88,normalMap:normal.clone(),normalScale:new T.Vector2(.16,.16)})
  mat.normalMap.repeat.set(8,90);mat.normalMap.needsUpdate=true
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 metre=(vMapUv-.5)*vec2(228.,2450.)+vec2(32.,-100.);
      float tire=texture2D(normalMap,metre*vec2(.034,.00018)).r;
      float fleck=texture2D(normalMap,metre*.047).g;
      float lanes=1.-smoothstep(1.,7.,abs(abs(metre.x)-3.));
      float wear=lanes*smoothstep(170.,590.,abs(metre.y))*(1.-smoothstep(780.,960.,abs(metre.y)));
      diffuseColor.rgb*=(.56+.53*fleck)*(1.-wear*clamp(.44+tire-.5,.1,.76));
    `)
  }
  asphalt.anisotropy=8
  const strip=new T.PlaneGeometry(228,2450).rotateX(-Math.PI/2)
  const runway=new T.Mesh(strip,mat)
  runway.position.set(32,deck,100);runway.receiveShadow=true;scene.add(runway)
  const lamps=new T.InstancedMesh(new T.SphereGeometry(.36,6,4),new T.MeshBasicMaterial({color:0xfff8cf}),102)
  for(let i=0;i<102;i++)lamps.setMatrixAt(i,new T.Matrix4().makeTranslation(i%2?40:-40,deck+.18,-1000+40*Math.floor(i/2)))
  scene.add(lamps)
  airfield(scene)
}

// Visual scenery only. None of these meshes enter the baked collision grid.
function airfield(scene){
  const boxes=[],drums=[],pose=new T.Object3D()
  function add(list,color,x,y,z,w,h,d,roll=0){
    pose.position.set(x,deck+y,z);pose.scale.set(w,h,d);pose.rotation.z=roll
    pose.updateMatrix()
    list.push([pose.matrix.clone(),new T.Color(color)])
  }
  const box=(...args)=>add(boxes,...args)
  const drum=(...args)=>add(drums,...args)
  const steel=0x59616a,concrete=0x999389,glass=0x243f4b,trim=0xe1dac6
  for(const side of [-1,1]){
    // Aprons, taxi guidance and hangar rows with recessed doors and skylights.
    for(const z of [-780,-375,40,460,780]){
      const x=side*151
      if(localHeight(x,z)>deck+2)continue
      box(0x777774,side*139,-1.98,z,133,4,248)
      box(0xc79845,side*99,.055,z,.32,.02,234)
      for(const offset of [-68,0,68]){
        const b=z+offset
        if(localHeight(x,b)>deck+2)continue
        const h=offset?12:15
        box(offset?0x858981:0x747d80,x,h/2,b,41,h,54)
        box(steel,x,h,b,43,.78,56)
        for(const k of [-1,1]){
          box(0xb5b4a8,x+side*10.5*k,h+1.46,b,22,.48,56,-side*k*.12)
          box(glass,x+side*10.5*k,h+1.8,b,2,.15,45,-side*k*.12)
        }
        const face=x-side*20.6
        box(0x1d292e,face,5.25,b,.4,10.5,42)
        for(let i=0;i<8;i++){
          const dz=b-18.2+5.2*i
          box(0x687275,face-side*.28,5.1,dz,.35,10,5.05)
          box(glass,face-side*.48,7.6,dz,.2,1.45,4.7)
        }
        box(trim,face-side*.5,10.8,b,1.8,.42,45)
        for(const k of [-1,1])box(0xd29536,face-side*.7,1.3,b+k*21.5,.5,2.6,.5)
        box(0x594f42,side*121,.07,b,13,.02,.3)
      }
    }
    // Terminal blocks with continuous bands of tinted windows.
    for(const z of [-577,255]){
      const x=side*146
      if(localHeight(x,z)>deck+3)continue
      box(concrete,x,9,z,32,18,89)
      for(let floor=0;floor<4;floor++){
        box(glass,x,3+floor*4,z,32.3,2.35,89.3)
        box(trim,x,4.35+floor*4,z,33,.32,90)
      }
      for(let i=-5;i<=5;i++)box(concrete,x-side*16.3,9,z+8*i,.65,18,.62)
      box(steel,x,18,z,34,.7,91)
      for(let i=-2;i<=2;i++)box(0x959b9b,x,19.3,z+i*12,7,2,6)
    }
    for(let i=0;i<4;i++){
      const z=-988+20*i,x=side*142
      drum(0xc3c1b7,x,5,z,8,10,8)
      drum(0xa54c33,x,8,z,8.02,.9,8.02)
      drum(steel,x,10,z,8.12,.25,8.12)
    }
    for(let z=-855;z<=855;z+=90){
      box(0x363839,side*49,.58,z,1.7,1.16,.5)
      box(0xf5bb43,side*49,.64,z,1.36,.6,.52)
    }
    for(const end of [-1,1]){
      for(let i=0;i<6;i++)box(trim,side*(4+i*5),.047,end*961,2.7,.018,27)
      for(const d of [365,580,818])for(let i=0;i<2;i++)
        box(0xd6d2c6,side*(11+i*2.6),.052,end*d,1.6,.01,22)
      box(0xd6d2c6,side*16,.05,end*690,5,.015,38)
    }
  }
  // Tower and rotating radar bar in the clear apron beside the runway.
  const tx=-111,tz=-181
  drum(concrete,tx,17,tz,5,34,5)
  for(const [y,r,h,c] of [[32,8,2,steel],[34,9,2,trim],[37,9.4,4,glass],[39.5,10,1,steel],[41,5,2,concrete],[44,.55,6,steel]])
    drum(c,tx,y,tz,r,h,r)
  const antenna=new T.Mesh(new T.BoxGeometry(10,1.65,.55),new T.MeshStandardMaterial({color:0xb85f43}))
  antenna.position.set(tx,deck+47,tz);scene.add(antenna)
  const beacon=new T.Mesh(new T.SphereGeometry(.5,8,6),new T.MeshBasicMaterial({color:0xff3014}))
  beacon.position.set(tx,deck+48.4,tz);scene.add(beacon)
  for(const [items,g] of [[boxes,new T.BoxGeometry()],[drums,new T.CylinderGeometry(1,1,1,16)]]){
    const mesh=new T.InstancedMesh(g,new T.MeshStandardMaterial({roughness:.76}),items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.receiveShadow=true;scene.add(mesh)
    // Project structures along the world sun vector beyond the jet shadow camera.
    const solids=items.filter(([m])=>m.elements[13]>deck+2)
    const flat=new T.InstancedMesh(g,new T.MeshBasicMaterial({color:0x41464a,side:T.DoubleSide}),solids.length)
    const projection=new T.Matrix4().set(
      1,-.61/.74,0,deck*.61/.74,
      0,.0001,0,deck+.029,
      0,-.42/.74,1,deck*.42/.74,
      0,0,0,1)
    solids.forEach(([m],i)=>flat.setMatrixAt(i,m.clone().premultiply(projection)))
    scene.add(flat)
  }
  scene.userData.animateField=t=>{
    antenna.rotation.y=t*.93
    beacon.visible=t%1.45<.19
  }
}
