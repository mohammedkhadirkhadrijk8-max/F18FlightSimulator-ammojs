import {airport,localHeight} from './airport.js'
import {cockpit} from './cockpit.js'
import * as T from 'three'
import {Water} from 'three/addons/objects/Water.js'
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js'
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js'

const noise=new ImprovedNoise()
let seed=83
const random=()=> (seed=seed*16807%2147483647)/2147483647
const islands=[[-5920,-5900,5050,2250],[6150,-7100,5700,2640],[5350,2000,3350,1260],[-6500,3900,4860,1840],[1300,9400,6100,1690],[-1250,-16600,6150,2800]]
for(let i=0;i<32;i++){
  const angle=i*2.4,radius=19000+(i%4)*10900
  islands.push([Math.cos(angle)*radius,Math.sin(angle)*radius,4900+random()*4900,1450+random()*2400])
}
let alps
const surfaces=[]
function sample(data,stride,x,z){
  const ix=Math.floor(x),iz=Math.floor(z),i=ix+iz*stride
  x-=ix;z-=iz
  if(x+z<=1)return data[i]*(1-x-z)+x*data[i+1]+z*data[i+stride]
  return data[i+stride+1]*(x+z-1)+(1-x)*data[i+stride]+(1-z)*data[i+1]
}
function mountain(x,z,a,b,r,y){
  const d=Math.hypot(x-a,z-b)/r
  if(d>=1)return -55
  const u=x+noise.noise(x/1700,z/1700,2)*540,v=z+noise.noise(x/1600,z/1600,5)*440
  const coast=d+T.MathUtils.smoothstep(d,.36,.86)*(.13+.22*noise.noise(u/2050,v/2050,7)+.11*noise.noise(u/620,v/620,1))
  const valley=Math.abs(u-a+Math.sin(v/1120)*540)
  let amp=.61,scale=2600,ridge=0
  for(let i=0;i<6;i++){
    const n=1-Math.abs(noise.noise(u/scale,v/scale,3+i))
    ridge+=amp*n*n
    amp*=.49;scale*=.48
  }
  const erosion=.17+.83*T.MathUtils.smoothstep(valley,90,1250)
  const cliffs=T.MathUtils.smoothstep(ridge,.64,.78)*.165
  // Sample distinct alpine subregions, taper their coasts, carve valleys.
  const sx=255+122*Math.sin(a*.0027)+(x-a)*125/r
  const sz=255+122*Math.cos(b*.0017)+(z-b)*125/r
  const base=Math.max(.02,(sample(alps,512,sx,sz)-630)/3000)
  return y*(1-T.MathUtils.smoothstep(coast,.38,1))*(base*.93+.21*ridge+cliffs*.44)*(.68+.32*erosion)-70
}
export function elevation(x,z){
  let h=localHeight(x,z)
  for(const {a,b,r,res,data} of surfaces){
    if(Math.abs(x-a)>=r||Math.abs(z-b)>=r)continue
    h=Math.max(h,sample(data,res+1,((x-a)/r+1)*res*.5,((z-b)/r+1)*res*.5))
  }
  return h
}
async function landscape(scene){
  alps=new Uint16Array(await (await fetch('/heights.bin')).arrayBuffer())
  const pixels=new Uint8Array(256*256*4)
  const n=(x,y)=>noise.noise(x*.19,y*.19,1)*65+random()*24
  for(let i=0;i<65536;i++){
    const x=i%256,y=i>>8
    pixels.set([128+n(x+1,y)-n(x,y),128+n(x,y+1)-n(x,y),248,255],i*4)
  }
  const normal=new T.DataTexture(pixels,256,256)
  normal.wrapS=normal.wrapT=T.RepeatWrapping;normal.generateMipmaps=true;normal.minFilter=T.LinearMipmapLinearFilter;normal.magFilter=T.LinearFilter;normal.repeat.set(65,65);normal.needsUpdate=true
  await airport(scene,normal)
  // Tileable rock and vegetation mask with independent scales for slope transitions.
  const strata=new Uint8Array(512*512)
  for(let i=0;i<strata.length;i++){
    const x=(i%512)/512,z=(i>>9)/512
    let f=5,amp=112,v=125
    for(let j=0;j<6;j++,f*=2,amp*=.66){
      for(let u=0;u<=1;u++)for(let w=0;w<=1;w++)
        v+=amp*(u?x:1-x)*(w?z:1-z)*noise.noise((x-u)*f,(z-w)*f,11+j)
    }
    strata[i]=T.MathUtils.clamp(v,0,255)
  }
  const relief=new T.DataTexture(strata,512,512,T.RedFormat)
  relief.wrapS=relief.wrapT=T.RepeatWrapping;relief.generateMipmaps=true
  relief.minFilter=T.LinearMipmapLinearFilter;relief.magFilter=T.LinearFilter;relief.needsUpdate=true
  const land=new T.MeshStandardMaterial({normalMap:normal,vertexColors:true,roughness:.96})
  land.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 terrainPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      terrainPos=(modelMatrix*vec4(position,1.)).xyz;
    `)
    shader.uniforms.relief={value:relief}
    shader.fragmentShader='uniform sampler2D relief; varying vec3 terrainPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 rockUV=terrainPos.xz+terrainPos.y*vec2(.48,.87);
      float patchA=texture2D(relief,rockUV*.00084).r;
      float patchB=texture2D(relief,rockUV*.0042).r;
      float grain=texture2D(relief,rockUV*.028).r;
      float breakup=patchA*.55+patchB*.32+grain*.13;
      float slope=1.-abs((vec4(normalize(vNormal),0.)*viewMatrix).y);
      float cliff=smoothstep(.14,.31,slope+.51*(breakup-.5)+smoothstep(580.,1790.,terrainPos.y)*.24);
      float strataMask=texture2D(relief,vec2(rockUV.x+rockUV.y*.27,terrainPos.y*1.42+rockUV.y*.35+patchB*98.+patchA*195.)*.0024).r;
      vec3 rock=mix(vec3(.049,.052,.057),vec3(.28,.235,.186),strataMask);
      vec3 forest=mix(vec3(.012,.031,.026),vec3(.105,.142,.055),smoothstep(.29,.75,patchA));
      // Warp cliff strata and expose pale scree below weathered rock.
      float seam=texture2D(relief,vec2(rockUV.x-rockUV.y,terrainPos.y*2.2+rockUV.x*.44+patchA*142.+grain*18.)*.0035).r;
      float ledge=smoothstep(.44,.57,seam+.17*(grain-.5));
      rock*=.64+.23*ledge+.34*patchB;
      vec3 surface=mix(forest,rock,cliff);
      float scree=smoothstep(.45,.65,patchB+grain*.21)*smoothstep(.08,.26,slope)*(1.-cliff);
      surface=mix(surface,vec3(.19,.163,.134),scree*.65);
      surface=mix(surface,vec3(.72,.79,.83),smoothstep(1720.,1850.,terrainPos.y+breakup*450.+grain*95.-slope*1500.));
      surface=mix(vec3(.37,.294,.194),surface,smoothstep(3.,24.,terrainPos.y+patchB*13.));
      diffuseColor.rgb*=surface*(.38+breakup*.9+grain*.38);
    `)
  }
  const pine=new T.LatheGeometry([[0,-.5],[.21,-.5],[.21,-.34],[1,-.34],[.57,-.11],[.86,-.11],[.38,.1],[.63,.1],[0,.53]].map(p=>new T.Vector2(...p)),6)
  const trees=new T.InstancedMesh(pine,new T.MeshStandardMaterial({roughness:1}),42000)
  const o=new T.Object3D()
  let count=0
  for(const [a,b,r,y] of islands){
    const res=Math.hypot(a,b)<18000?160:68
    const g=new T.PlaneGeometry(r*2,r*2,res,res).rotateX(-Math.PI/2)
    const v=g.attributes.position,colors=[]
    for(let i=0;i<v.count;i++){
      const x=v.getX(i)+a,z=v.getZ(i)+b,h=mountain(x,z,a,b,r,y)
      v.setY(i,h)
    }
    // Bake ridge shadows along the light vector and darken enclosed ravines.
    const stride=res+1,cell=r*2/res
    for(let i=0;i<v.count;i++){
      const x=i%stride,z=Math.floor(i/stride),h=v.getY(i)
      let shadow=0,occlusion=0
      for(const step of [1,2,4,8,16,32]){
        const dz=Math.round(step*.69)
        if(x+step<=res&&z+dz<=res)
          shadow=Math.max(shadow,(v.getY(i+step+stride*dz)-h)/(cell*step)-1.04)
        if(step<=8&&x>=step&&z>=step&&x+step<=res&&z+step<=res)
          occlusion+=Math.max(0,(v.getY(i-step)+v.getY(i+step)+v.getY(i-stride*step)+v.getY(i+stride*step)-4*h)/(cell*step))
      }
      const shade=(1-.55*Math.min(1,shadow*3))*(1-Math.min(.44,occlusion*.13))
      colors.push(shade,shade,shade)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
    const data=Float32Array.from({length:v.count},(_,i)=>v.getY(i))
    surfaces.push({a,b,r,res,data})
    const island=new T.Mesh(g,land)
    island.position.set(a,0,b);island.receiveShadow=true;scene.add(island)
    if(res<100)continue
    for(let i=0;i<10500&&count<36000;i++){
      const x=a+(random()*2-1)*r,z=b+(random()*2-1)*r,h=sample(data,res+1,((x-a)/r+1)*res*.5,((z-b)/r+1)*res*.5)
      if(h<18||h>790||noise.noise(x/300,z/300,7)<-.25)continue
      const size=13+random()*21
      o.scale.set(size*.26,size,size*.26);o.position.set(x,h+size*.33,z);o.updateMatrix()
      trees.setMatrixAt(count,o.matrix)
      trees.setColorAt(count++,new T.Color(0x214b37).multiplyScalar(.5+random()))
    }
  }
  // Populate only the outer airport slopes, after generating all island heights.
  for(let i=0;i<9500&&count<42000;i++){
    const x=(i%2?1:-1)*(235+random()*1050),z=(random()-.5)*2730
    const h=localHeight(x,z)
    if(h<3||h>65||noise.noise(x*.009,z*.009,8)<-.14)continue
    const size=8+random()*14
    o.position.set(x,h+size*.31,z);o.scale.set(size*.34,size,size*.34);o.updateMatrix()
    trees.setMatrixAt(count,o.matrix)
    trees.setColorAt(count++,new T.Color(0x364d32).multiplyScalar(.6+random()*.8))
  }
  trees.count=count;trees.receiveShadow=true;trees.castShadow=true;scene.add(trees)
}

// Sample view depth around each pixel for contact shading. Integrate sun shafts
// through unoccluded sky and smear moving scenery away from the vanishing point.
function compositor(renderer,camera){
  const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1)})
  const screen=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const size=48,volume=new Uint8Array(size**3)
  for(let i=0;i<volume.length;i++){
    const x=(i%size)/size,y=(Math.floor(i/size)%size)/size,z=Math.floor(i/size/size)/size
    let sum=0
    for(let j=0;j<3;j++){
      const f=3<<j
      for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)
        sum+=noise.noise((x-a)*f,(y-b)*f,(z-c)*f+12)*(.61/(1<<j))*(a?x:1-x)*(b?y:1-y)*(c?z:1-z)
    }
    volume[i]=Math.max(0,Math.min(255,128+220*sum))
  }
  const cloud=new T.Data3DTexture(volume,size,size,size)
  cloud.format=T.RedFormat;cloud.wrapS=cloud.wrapT=cloud.wrapR=T.RepeatWrapping
  cloud.minFilter=cloud.magFilter=T.LinearFilter;cloud.needsUpdate=true
  const u={volume:{value:cloud},seconds:{value:0},eye:{value:camera.position},basis:{value:camera.matrixWorld},inv:{value:camera.projectionMatrixInverse},light:{value:null},image:{value:rt.texture},depthMap:{value:rt.depthTexture},sun:{value:new T.Vector2()},motion:{value:0},px:{value:new T.Vector2()}}
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:u,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 v;
    uniform sampler2D image,depthMap;
    uniform highp sampler3D volume;
    uniform float seconds;
    float cloudAt(vec3 p){
      vec3 q=(p+vec3(seconds*11.,0.,seconds*4.))/8200.;
      float n=texture(volume,q).r*.72+texture(volume,q*3.4).r*.28;
      float shape=smoothstep(2250.,2490.,p.y)*(1.-smoothstep(2850.,3680.,p.y));
      return smoothstep(.46,.66,n-.095*(1.-shape))*shape;
    }
    uniform vec2 sun,px;
    uniform mat4 basis, inv;
    uniform vec3 eye,light;
    uniform float motion;
    float depth(vec2 p){return 1./(1.-texture2D(depthMap,p).r*(1.-1./40000.));}
    void main(){
      float d=depth(v),ao=0.,rays=0.;
      vec2 delta=v-.5;
      vec3 c=texture2D(image,v).rgb;
      for(int i=1;i<=8;i++){
        float f=float(i)/8.;
        vec2 dir=vec2(cos(float(i)*2.4),sin(float(i)*2.4));
        float dz=(d-depth(v+dir*px*(3.+f*9.)))/d;
        ao+=smoothstep(.004,.035,dz)*(1.-smoothstep(.05,.18,dz));
        if(motion>0. && d>55.) c+=texture2D(image,v-delta*f*motion).rgb;
      }
      if(motion>0. && d>55.) c/=9.;
      if(distance(sun,v)<.72){
        for(int i=0;i<20;i++){
          vec2 p=mix(v,sun,float(i)*.048);
          rays+=step(35000.,depth(p))*.05;
        }
      }
      // Integrate single scattering through a layer of drifting marine haze.
      vec3 ray=mat3(basis)*(inv*vec4(v*2.-1.,1.,1.)).xyz;
      vec3 surfacePos=eye+ray*d;
      if(d<23000.&&surfacePos.y<2250.){
        vec3 projected=surfacePos+light*((2810.-surfacePos.y)/light.y);
        float cover=cloudAt(projected)*.62+cloudAt(projected+light*400.)*.38;
        c*=mix(vec3(1.),vec3(.54,.61,.72),cover*(1.-smoothstep(8000.,23000.,d)));
      }
      float path=min(d*length(ray),5500.);
      ray=normalize(ray);
      float phase=.18/pow(max(.08,1.49-1.4*dot(ray,light)),1.5);
      float fog=0.;
      for(int j=0;j<8;j++){
        vec3 p=eye+ray*path*(float(j)+.5)/8.;
        vec2 cloud=p.xz-p.y*light.xz/light.y;
        float density=.88-.72*cloudAt(vec3(cloud.x,0.,cloud.y)+light*(2810./light.y));
        fog+=density*exp(-max(0.,p.y)/950.);
      }
      c+=vec3(1.,.89,.72)*phase*fog*path*.000006;
      if(abs(ray.y)>.001){
        float a=(2250.-eye.y)/ray.y, b=(3680.-eye.y)/ray.y;
        float start=max(0.,min(a,b)),stop=min(min(d*length((inv*vec4(v*2.-1.,1.,1.)).xyz),18500.),max(a,b));
        if(stop>start){
          float stepLen=(stop-start)/20.;
          float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec3 radiance=vec3(0.);
          float tr=1.;
          for(int j=0;j<20;j++){
            vec3 samplePos=eye+ray*(start+stepLen*(float(j)+jitter));
            float density=cloudAt(samplePos);
            if(density>.005){
              // Smaller eddies move independently and fray the sunlit edges.
              float wisps=texture(volume,(samplePos+vec3(seconds*15.,-seconds*2.,seconds*5.))/890.).r;
              density*=smoothstep(.18,.62,wisps+density*.32);
              float lightReach=exp(-1.38*cloudAt(samplePos+light*125.)-.91*cloudAt(samplePos+light*465.));
              float rim=pow(max(0.,dot(ray,light)),14.)*(1.-density);
              float opacity=1.-exp(-density*stepLen*.0022);
              radiance+=tr*opacity*(mix(vec3(.19,.245,.325),vec3(.52,.59,.68),smoothstep(2250.,3310.,samplePos.y))+vec3(1.,.93,.86)*lightReach*(.92+phase+rim));
              tr*=1.-opacity;
              if(tr<.015)break;
            }
          }
          c=mix(c,c*tr+radiance,exp(-start*.000075));
        }
      }
      c*=1.-.054*ao;
      c+=vec3(1.,.76,.47)*rays*.25*pow(max(0.,1.-distance(v,sun)*1.4),3.);
      c*=1.-.31*dot(delta,delta);
      vec3 tint=mix(vec3(.93,.99,1.065),vec3(1.055,1.012,.955),smoothstep(.03,.86,dot(c,vec3(.21,.72,.07))));
      c*=tint;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })))
  return {resize(w,h){rt.setSize(w,h);u.px.value.set(1/w,1/h)},draw(scene,dir,speed,t){
    u.seconds.value=t
    u.light.value=dir
    const pt=dir.clone().add(camera.position).project(camera)
    u.sun.value.set(pt.z>1?10:pt.x*.5+.5,pt.y*.5+.5)
    u.motion.value=Math.max(0,speed-270)*.00027
    renderer.setRenderTarget(rt);renderer.render(scene,camera)
    renderer.setRenderTarget(null);renderer.render(screen,ortho)
  }}
}
// Distance from submerged pixels to the actual coastline, in 24 m cells.
function shoreField(){
  const n=1536,step=24,data=new Uint8Array(n*n).fill(255)
  const index=v=>Math.max(0,Math.min(n,Math.floor(v/step+n/2)))
  function stamp(x,z,r,read){
    for(let y=index(z-r);y<index(z+r);y++)for(let i=index(x-r);i<index(x+r);i++)
      if(read((i-n/2+.5)*step,(y-n/2+.5)*step)>0)data[y*n+i]=0
  }
  stamp(0,0,3000,localHeight)
  for(const {a,b,r,res,data} of surfaces)
    stamp(a,b,r,(x,z)=>sample(data,res+1,((x-a)/r+1)*res*.5,((z-b)/r+1)*res*.5))
  // Two chamfer sweeps approximate Euclidean distance without per-frame queries.
  for(const sign of [1,-1]){
    for(let j=n+1;j<n*n-n-1;j++){
      const i=sign>0?j:n*n-1-j,k=i-sign*n
      data[i]=Math.min(data[i],data[i-sign]+10,data[k]+10,data[k-1]+14,data[k+1]+14)
    }
  }
  const tex=new T.DataTexture(data,n,n,T.RedFormat)
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true
  return tex
}
export async function world(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,1,40000)
  const post=compositor(renderer,camera)
  function resize(){
    const ratio=Math.min(devicePixelRatio,1.4,Math.sqrt(2200000/(innerWidth*innerHeight)))
    const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio)
    renderer.setSize(w,h,false);post.resize(w,h)
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  }
  addEventListener('resize',resize);resize()
  const sky=await new RGBELoader().loadAsync('sky.hdr')
  sky.mapping=T.EquirectangularReflectionMapping
  scene.background=scene.environment=sky
  scene.backgroundIntensity=.68;scene.environmentIntensity=.54
  scene.fog=new T.FogExp2(0x96b3cd,.000058)
  const dir=new T.Vector3(.61,.74,.42).normalize()
  const light=new T.DirectionalLight(0xffe2bb,2.65)
  light.castShadow=true;light.shadow.mapSize.set(2048,2048)
  Object.assign(light.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:210})
  light.shadow.normalBias=.035;light.shadow.bias=-.0002
  scene.add(light,light.target)
  const normal=await new T.TextureLoader().loadAsync('/waves.png')
  normal.wrapS=normal.wrapT=T.RepeatWrapping
  const sea=new Water(new T.PlaneGeometry(180000,180000),{textureWidth:768,textureHeight:768,waterNormals:normal,sunDirection:dir,waterColor:0x064563,distortionScale:2.4,fog:true})
  sea.material.uniforms.size.value=.17
  sea.material.fragmentShader='uniform sampler2D shore;\n'+sea.material.fragmentShader.replace('vec3 outgoingLight = albedo;',`
    vec2 uvCoast=worldPosition.xz/36864.;
    float distShore=texture2D(shore,uvCoast+.5).r*612.;
    distShore=mix(distShore,612.,smoothstep(.45,.5,max(abs(uvCoast.x),abs(uvCoast.y))));
    float chop=surfaceNormal.x*.67+surfaceNormal.z*.33;
    float shoal=1.-smoothstep(0.,405.,distShore+chop*38.);
    vec3 ocean=mix(vec3(.004,.048,.092),vec3(.014,.285,.263),shoal)*(.72+.28*surfaceNormal.y);
    float fresnel=pow(1.-theta,4.);
    vec3 outgoingLight=mix(ocean,albedo,.31+.62*fresnel)+specularLight*.55;
    float swell=sin(distShore*.24+time*1.86+chop*3.+sin(worldPosition.x*.09));
    float foam=(1.-smoothstep(8.,83.,distShore))*smoothstep(.35,1.1,swell+chop);
    outgoingLight=mix(outgoingLight,vec3(.74,.88,.89),foam*.68);
  `)
  sea.geometry.dispose()
  sea.geometry=new T.PlaneGeometry(100000,100000,200,200)
  const ocean=sea.geometry.attributes.position
  for(let i=0;i<ocean.count;i++)for(const k of ['X','Y']){
    const a=ocean['get'+k](i)/50000
    ocean['set'+k](i,Math.sign(a)*(Math.abs(a)*280+Math.pow(Math.abs(a),4)*49720))
  }
  sea.material.vertexShader=sea.material.vertexShader.replace('mirrorCoord = modelMatrix * vec4( position, 1.0 );',`
    vec3 wavePos=position;
    vec3 w=(modelMatrix*vec4(position,1.)).xyz;
    wavePos.z+= (sin(w.x*.19+w.z*.08+time*1.3)*.53+sin(w.z*.35-time*1.85)*.28+sin(w.x*.065-w.z*.05+time)*.87)*(1.-smoothstep(280.,1300.,length(position.xy)));
    mirrorCoord=modelMatrix*vec4(wavePos,1.);`).replace('modelViewMatrix * vec4( position, 1.0 )','modelViewMatrix * vec4( wavePos, 1.0 )')
  sea.rotation.x=-Math.PI/2;scene.add(sea)
  await landscape(scene)
  sea.material.uniforms.shore={value:shoreField()}
  const instruments=cockpit()
  return {scene,camera,draw(pos,speed,t,jet,inside){
    scene.userData.animateField(t)
    light.target.position.copy(pos);light.position.copy(pos).addScaledVector(dir,100)
    sea.position.set(Math.round(pos.x/4)*4,0,Math.round(pos.z/4)*4)
    sea.material.uniforms.time.value=t
    camera.updateMatrixWorld()
    post.draw(scene,dir,speed,t)
    instruments(renderer,jet,inside)
  }}
}
