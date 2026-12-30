import {startBank,auxBank} from './systems.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// All positions are relative to the pilot's eye. Static fittings are batched
// by geometry and finish so the individual fasteners do not cost a draw each.
export function cockpit(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(75,1,.012,9)
  const pi=Math.PI,tau=pi*2,rad=pi/180
  const finish=(color,metalness=.34,roughness=.59)=>new T.MeshStandardMaterial({color,metalness,roughness})
  const lit=color=>new T.MeshBasicMaterial({color,toneMapped:false})
  const rubber=finish(0x101316,.06),panel=finish(0x343b40),edge=finish(0x545d64),coal=finish(0x202529)
  const alloy=finish(0xacb1ad,.69,.35),ivory=finish(0xe5e3d1),red=finish(0xb12b19),yellow=finish(0xf8b932)
  const green=lit(0x73fc94),amber=lit(0xffb339),off=finish(0x213026)
  const sun=new T.DirectionalLight(0xffecd0,2.35)
  const flood=new T.PointLight(0xc1dafa,1.28,3.5)
  flood.position.set(.24,.18,.27)
  scene.add(new T.HemisphereLight(0xf2f8ff,0x696057,1.8),sun,flood)
  const cube=new T.BoxGeometry(),soft=new RoundedBoxGeometry(1,1,1,1,.09)
  const disk=new T.CylinderGeometry(.5,.5,1,24).rotateX(pi/2)
  const hex=new T.CylinderGeometry(.5,.5,1,6).rotateX(pi/2)
  const plane=new T.PlaneGeometry()
  const batches=new Map(),tmp=new T.Object3D()
  function fixed(geometry,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const key=geometry.uuid+mat.uuid
    if(!batches.has(key))batches.set(key,{geometry,mat,list:[]})
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(rx,ry,rz)
    tmp.updateMatrix();batches.get(key).list.push(tmp.matrix.clone())
  }
  function item(g,m,x,y,z,w=1,h=1,d=1){
    const o=new T.Mesh(g,m);o.position.set(x,y,z);o.scale.set(w,h,d);scene.add(o);return o
  }
  function box(m,x,y,z,w,h,d,roll=0){fixed(soft,m,x,y,z,w,h,d,0,0,roll)}
  function round(m,x,y,z,size,length){fixed(disk,m,x,y,z,size,size,length)}
  function screw(x,y,z,size=.011){
    fixed(hex,edge,x,y,z,size,size,.005)
    box(rubber,x,y,z+.003,size*.7,.0016,.001,.6+Math.sin(x*17+y*129))
  }
  function knob(x,y,z,r=.021,angle=.37){
    round(rubber,x,y,z,r*2.48,.013)
    round(edge,x,y,z+.011,r*2.05,.018)
    round(coal,x,y,z+.03,r*1.84,.035)
    for(let i=0;i<15;i++){
      const a=tau*i/15
      box(panel,x+r*.91*Math.sin(a),y+r*.91*Math.cos(a),z+.031,.0035,.0035,.033,-a)
    }
    box(ivory,x+Math.sin(angle)*r*.5,y+Math.cos(angle)*r*.5,z+.048,.003,r*.76,.002,-angle)
  }
  const interactions=[]
  function hit(x,y,z,w,h,action,title=""){
    const p=item(plane,new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}),x,y,z,w,h)
    p.userData.action=action;p.userData.title=title;interactions.push(p);return p
  }
  const ray=new T.Raycaster()
  let enabled=false,jet,brightness=1,channel=0,radio=['305.000','127.500']
  const sideSwitches=[]
  const flip=k=>jet.switchPanel(k)
  const adjust=(key)=>{
    const sys=jet.systems
    sys[key]=sys[key]>.3?sys[key]-.25:1
    sys.message(key.toUpperCase()+' '+Math.round(sys[key]*100)+'%')
  }
  const view=document.querySelector('#view')
  function pick(e){
    const rect=view.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),camera)
    return ray.intersectObjects(interactions,false)[0]?.object
  }
  view.addEventListener('pointerdown',e=>{
    if(!enabled||e.button!==0)return
    const key=pick(e)
    if(key){e.stopImmediatePropagation();key.userData.action()}
  },true)
  view.addEventListener('pointermove',e=>{
    if(enabled&&!e.buttons){
      const key=pick(e)
      view.style.cursor=key?'pointer':''
      view.title=key?.userData.title||''
    }
  })
  function screen(x,y,z,w,h,width,height){
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    const c=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas)
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
    const mat=new T.MeshBasicMaterial({map:tex,toneMapped:false})
    const obj=item(plane,mat,x,y,z,w,h)
    c.textAlign='center';c.textBaseline='middle'
    return {c,tex,mat,obj}
  }
  function print(c,text,x,y,size=18,color='#9affab'){
    c.fillStyle=color;c.font='bold '+size+'px monospace';c.fillText(text,x,y)
  }
  function line(c,x,y,a,b){
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
  }
  function circle(c,x,y,r){
    c.beginPath();c.arc(x,y,r,0,tau);c.stroke()
  }
  // One type atlas for legends, radio keys, guarded switch plates and placards.
  const atlas=document.createElement('canvas')
  atlas.width=2048;atlas.height=1024
  const ink=atlas.getContext('2d'),labels=new T.CanvasTexture(atlas)
  labels.colorSpace=T.SRGBColorSpace;labels.anisotropy=8
  const labelMaterial=new T.MeshBasicMaterial({map:labels,transparent:true,depthWrite:false,toneMapped:false})
  let index=0
  function label(str,x,y,z,w,h,color='#ececd9'){
    const col=index%8,row=Math.floor(index/8)
    index++
    ink.textAlign='center';ink.textBaseline='middle'
    ink.font='bold 48px Arial';ink.fillStyle=color
    ink.fillText(str,col*256+128,row*64+33,246)
    const g=plane.clone(),uv=g.attributes.uv
    for(let i=0;i<4;i++)uv.setXY(i,(col+uv.getX(i))/8,1-(row+1-uv.getY(i))/16)
    item(g,labelMaterial,x,y,z,w,h)
  }
  // Canopy arch, laminated windscreen gasket and cockpit sills.
  for(const [r,diam,m] of [[1.015,.053,coal],[.964,.012,rubber],[.981,.006,edge],[1.063,.011,rubber]]){
    const bow=item(new T.TorusGeometry(r,diam,12,112,pi),m,0,-.335,-1.055)
    bow.scale.y=.982
  }
  for(let i=0;i<39;i++){
    const a=pi*(i+.5)/39
    screw(1.013*Math.cos(a),.995*Math.sin(a)-.335,-1,.014)
  }
  for(const s of [-1,1]){
    box(coal,s*.918,-.38,-1.058,.17,.51,.17,s*.37)
    box(rubber,s*.916,-.731,.79,.16,.78,3.88)
    box(edge,s*.88,-.361,.79,.09,.035,3.88)
    box(coal,s*.882,-.329,.79,.105,.041,3.88)
    box(rubber,s*.88,-.303,.79,.043,.016,3.88)
    for(let k=0;k<40;k++)fixed(hex,alloy,s*.846,-.306,-1.1+k*.094,.012,.012,.008,pi/2)
    box(panel,s*.836,-.432,1.23,.034,.11,2.24)
    for(let k=0;k<9;k++){
      fixed(hex,alloy,s*.816,-.43,.29+k*.24,.021,.021,.014,0,pi/2)
      box(edge,s*.818,-.588,.32+k*.24,.025,.21,.043)
    }
    box(coal,s*.708,-.779,1.365,.34,.5,2.19)
    box(panel,s*.698,-.522,1.34,.29,.035,2.14)
    for(let i=0;i<4;i++){
      box(rubber,s*.695,-.492,.57+i*.362,.245,.044,.306)
      for(const sign of [-1,1])fixed(hex,alloy,s*(.695+sign*.09),-.466,.57+i*.362,.019,.019,.012,pi/2)
    }
    // Side consoles follow the canopy rails back to the pilot.
    box(panel,s*.704,-.74,-.1,.35,.38,1.35)
    for(let i=0;i<5;i++){
      const z=-.66+i*.246
      box(coal,s*.706,-.54,z,.317,.022,.23)
      for(let col=0;col<2;col++){
        const x=s*(.641+col*.132),k=(s<0?startBank:auxBank)[i*2+col]
        fixed(hex,alloy,x,-.526,z,.045,.045,.012,pi/2)
        const stem=item(disk,alloy,x,-.491,z,.012,.012,.078)
        const cap=item(disk,ivory,x,-.464,z,.029,.029,.038)
        const led=item(disk,off,x,-.524,z-.072,.018,.018,.006)
        led.rotation.x=pi/2
        const plate=screen(x,-.524,z+.072,.118,.05,200,76)
        plate.obj.rotation.x=-pi/2
        plate.c.fillStyle='#202528';plate.c.fillRect(0,0,200,76)
        print(plate.c,k,100,38,37,'#f6f6d7')
        sideSwitches.push({k,stem,cap,z,led})
        hit(x,-.47,z,.13,.22,()=>flip(k),k).rotation.x=-pi/2
      }
    }
  }
  // Sloped glare shield, center pedestal and upper instrument panel.
  box(coal,0,-.85,2.22,1.83,1.06,.14)
  box(rubber,0,-.345,2.157,1.79,.055,.116)
  box(panel,0,-.69,.81,.867,1.23,.29)
  box(coal,0,-.108,.788,.579,.622,.28)
  box(rubber,0,-.101,.66,.5,.529,.092)
  for(const side of [-1,1]){
    box(edge,side*.345,-.29,.924,.075,.945,.081)
    box(yellow,side*.343,.173,.891,.064,.054,.104)
    for(let n=0;n<12;n++)box(rubber,side*.455,-.314-n*.052,.875,.07,.042,.081)
  }
  box(coal,0,-1.255,-.28,1.91,.34,2.55)
  box(rubber,0,-1.095,-.815,1.72,.25,.28)
  box(panel,0,-1.116,-.577,.48,.122,.448)
  for(const s of [-1,1]){
    box(rubber,s*.383,-1.028,-.503,.218,.036,.352)
    for(let i=0;i<8;i++)box(edge,s*.383,-1.003,-.645+i*.036,.194,.008,.012)
    box(coal,s*.694,-1.097,-.35,.173,.37,1.82)
  }
  box(rubber,0,-.665,-1.17,1.82,.83,.25)
  box(panel,0,-.664,-1.064,1.57,.84,.08)
  box(coal,0,-.864,-.97,1.46,.49,.11)
  box(coal,0,-.22,-1.095,.75,.082,.25)
  for(const s of [-1,1]){
    box(coal,s*.55,-.238,-1.103,.56,.093,.264,-s*.1)
    box(rubber,s*.542,-.212,-.985,.56,.044,.043,-s*.1)
    box(rubber,s*.82,-.325,-1.04,.22,.116,.176,-s*.76)
    box(panel,s*.577,-.266,-.973,.395,.06,.053)
    for(let i=0;i<6;i++){
      const x=s*(.447+i*.048)
      box(i===5?red:rubber,x,-.266,-.943,.044,.037,.014)
      box(i===5?red:off,x,-.266,-.934,.039,.024,.006)
    }
    label(s<0?'L FIRE':'R FIRE',s*.687,-.266,-.929,.038,.013)
    label(s<0?'CAUTION':'WARN',s*.495,-.266,-.929,.047,.013,'#ffbe51')
  }
  // HUD combiner and angle of attack indexer.
  const pane=new T.Shape()
  pane.moveTo(-.28,-.19);pane.lineTo(-.28,.138);pane.lineTo(-.208,.22)
  pane.lineTo(.208,.22);pane.lineTo(.28,.138);pane.lineTo(.28,-.19);pane.closePath()
  const glass=new T.MeshBasicMaterial({color:0x76d1b9,transparent:true,opacity:.093,depthWrite:false,side:T.DoubleSide})
  const combiner=item(new T.ShapeGeometry(pane),glass,0,0,-1.13)
  combiner.rotation.x=-.19
  const seam=new T.LineSegments(new T.EdgesGeometry(combiner.geometry),new T.LineBasicMaterial({color:0xaccbc6,transparent:true,opacity:.56}))
  combiner.add(seam)
  for(const s of [-1,1]){
    box(panel,s*.29,-.063,-1.064,.032,.28,.063,-s*.085)
    box(rubber,s*.309,-.134,-1.045,.053,.152,.081,-s*.19)
    for(let k=0;k<4;k++)screw(s*(.28+k*.006),.031-k*.064,-1.026)
  }
  box(coal,-.344,-.037,-1.04,.055,.139,.056)
  const aoaLights=[red,amber,green].map((m,i)=>item(disk,m,-.344,.006-.042*i,-1.008,.027,.027,.007))
  box(rubber,0,-.186,-1.039,.55,.057,.16)
  for(let i=-5;i<=5;i++)screw(i*.046,-.188,-.955,.009)
  // Display bezels with five physical pushbuttons per edge.
  const displays=[]
  function ddi(x,y,z,size,page){
    const f=size/.42
    box(rubber,x,y,z-.052,size+.016,size+.018,.093)
    box(edge,x,y,z-.014,size,size,.034)
    box(coal,x,y,z+.003,size-.012,size-.012,.024)
    box(rubber,x,y,z+.015,.324*f,.324*f,.016)
    const display=screen(x,y,z+.025,.302*f,.302*f,384,384)
    display.page=page;displays.push(display)
    for(const side of [-1,1]){
      for(let i=-2;i<=2;i++){
        for(const vertical of [true,false]){
          const a=x+(vertical?side*.18:i*.058)*f,b=y+(vertical?i*.058:side*.18)*f
          box(rubber,a,b,z+.021,.035*f,.035*f,.012)
          box(edge,a,b,z+.032,.028*f,.028*f,.018)
          box(ivory,a,b,z+.042,.018*f,.003*f,.001)
        }
      }
      knob(x+side*.179*f,y+.178*f,z+.023,.014*f,side*.7)
      screw(x+side*.18*f,y-.18*f,z+.021)
    }
    const id=['L DDI','R DDI','MAP'][page]
    display.id=id;display.brt=1
    hit(x,y,z+.046,size,size,()=>{
      if(!jet.systems.switches[id])return flip(id)
      display.page=(display.page+1)%4
    },'Cycle '+id)
    for(const side of [-1,1])hit(x+side*.179*f,y+.178*f,z+.06,.048,.048,()=>{
      if(side<0)flip(id)
      else display.brt=display.brt===1?.45:1
    },side<0?id+' power':id+' brightness')
  }
  ddi(-.469,-.513,-.979,.419,0)
  ddi(.469,-.513,-.979,.419,1)
  ddi(0,-.819,-.905,.392,2)
  // Up-front controller, radio windows and numeric keypad.
  box(rubber,0,-.398,-.971,.492,.363,.114)
  box(panel,0,-.396,-.926,.471,.35,.042)
  box(rubber,0,-.392,-.898,.347,.339,.019)
  for(const s of [-1,1]){
    for(const y of [-.259,-.543])screw(s*.212,y,-.899)
    knob(s*.199,-.317,-.892,.023,s*.5)
    knob(s*.199,-.476,-.892,.024,-s*.85)
    label(s<0?'VOL':'BRT',s*.2,-.278,-.88,.085,.018)
    label(s<0?'COMM 1':'COMM 2',s*.2,-.52,-.88,.064,.014)
  }
  for(const s of [-1,1]){
    hit(s*.199,-.317,-.845,.065,.067,()=>adjust(s<0?'volume':'brightness'),s<0?'Audio level':'Display brightness')
    hit(s*.199,-.476,-.845,.065,.067,()=>{channel=s<0?0:1;entry='';jet.systems.message('COMM '+(channel+1))},s<0?'COMM 1':'COMM 2')
  }
  const ufc=screen(-.011,-.258,-.881,.288,.044,576,88)
  let entry=''
  const keys=['1','2','3','4','5','6','7','8','9','CLR','0','ENT']
  keys.forEach((key,i)=>{
    const x=-.128+i%3*.052,y=-.319-Math.floor(i/3)*.052
    box(edge,x,y,-.878,.047,.046,.026)
    box(coal,x,y,-.863,.041,.04,.009)
    label(key,x,y,-.857,key.length===1?.083:.036,key.length===1?.031:.018)
    hit(x,y,-.85,.051,.051,()=>{
      if(!jet.systems.bus||!jet.systems.switches.UFC)return
      if(key==='ENT'&&entry)radio[channel]=entry.padEnd(6,'0').slice(0,6).replace(/^(...)/,'$1.')
      entry=key==='CLR'||key==='ENT'?'':(entry+key).slice(-6)
    },key)
  })
  for(let i=0;i<5;i++){
    const y=-.309-.041*i
    box(edge,.025,y,-.87,.028,.029,.027)
    box(off,.103,y,-.877,.104,.033,.018)
    const fn=['NAV','MAP','TEST','AUDIO','PANEL'][i]
    label(fn,.103,y,-.866,.094,.022,'#a3ff9f')
    hit(.025,y,-.85,.044,.039,()=>flip(fn),fn)
  }
  for(let i=0;i<7;i++){
    const x=-.138+.046*i
    box(panel,x,-.537,-.87,.041,.034,.026)
    const fn=['HUD','L DDI','MAP','R DDI','NAV','TEST','UFC'][i]
    label(fn,x,-.537,-.855,.038,.016)
    hit(x,-.537,-.853,.044,.035,()=>flip(fn),fn)
  }
  box(coal,0,-.599,-.917,.466,.05,.08)
  const switches=[]
  function toggle(x,y,z,title){
    fixed(hex,alloy,x,y,z,.032,.032,.009)
    round(rubber,x,y,z+.006,.021,.01)
    const lever=item(disk,alloy,x,y,z+.025,.01,.01,.054)
    const cap=item(disk,ivory,x,y,z+.046,.016,.016,.021)
    label(title,x,y+.038,z+.009,.067,.017)
    const lamp=item(disk,off,x+.032,y,z+.006,.011,.011,.006)
    const sw={title,lever,cap,y,lamp}
    switches.push(sw)
    hit(x,y,z+.02,.107,.089,()=>flip(title),title)
    return sw
  }
  toggle(-.772,-.518,-.968,'HUD')
  toggle(.772,-.518,-.968,'FLOOD')
  for(const s of [-1,1]){
    box(panel,s*.766,-.518,-.999,.133,.368,.052)
    knob(s*.766,-.402,-.966,.029)
    hit(s*.766,-.402,-.92,.079,.078,()=>flip(s<0?'AUDIO':'PANEL'),s<0?'Audio':'Panel lighting')
    hit(s*.766,-.624,-.92,.079,.078,()=>s<0?flip('TEST'):adjust('brightness'),s<0?'Lamp test':'Brightness')
    label(s<0?'AUDIO':'PANEL',s*.766,-.351,-.962,.091,.019)
    knob(s*.766,-.624,-.966,.024)
    label(s<0?'TEST':'BRT',s*.766,-.58,-.96,.082,.016)
    for(const k of [-1,1])screw(s*.813,-.521+k*.159,-.961)
  }
  const ifei=screen(-.448,-.817,-.902,.331,.129,496,194)
  box(panel,-.448,-.817,-.929,.388,.162,.05)
  box(yellow,-.687,-.792,-.891,.06,.088,.065)
  for(let i=0;i<3;i++)box(coal,-.687,-.766-i*.024,-.855,.058,.01,.009,.4)
  const gearHandle=item(soft,ivory,-.689,-.883,-.84,.054,.043,.113)
  hit(-.689,-.83,-.829,.08,.17,()=>{
    if(!jet.grounded&&jet.position.y>31)jet.gear=!jet.gear
    else jet.systems.message('Gear locked near runway')
  },'Landing gear')
  // Standby instruments have independent needles and machined outer rings.
  const gauges=[]
  for(let i=0;i<3;i++){
    const x=.294+i*.153,y=-.822
    round(rubber,x,y,-.898,.151,.047);round(edge,x,y,-.872,.139,.013)
    const face=screen(x,y,-.862,.13,.13,192,192)
    face.c.fillStyle='#11171b';face.c.fillRect(0,0,192,192)
    face.c.strokeStyle='#e4e7db'
    for(let k=0;k<=40;k++){
      const a=-2.4+k*.12,r=k%5?76:68
      face.c.lineWidth=k%5?2:4
      line(face.c,96+r*Math.sin(a),96-r*Math.cos(a),96+86*Math.sin(a),96-86*Math.cos(a))
    }
    print(face.c,['ALT','VSI','G'][i],96,139,21,'#fff')
    const needle=item(soft,ivory,x,y,-.852,.004,.055,.004)
    round(coal,x,y,-.847,.018,.009)
    gauges.push({x,y,needle})
  }
  for(let i=0;i<10;i++){
    const x=-.6+.134*i
    toggle(x,-.997,-.868,startBank[i])
  }
  // Stick and throttle quadrant are visual followers of the flight inputs.
  const stick=new T.Group();scene.add(stick);stick.position.set(0,-1.08,-.55)
  function grip(m,x,y,z,w,h,d){const o=item(soft,m,x,y,z,w,h,d);stick.add(o);return o}
  grip(coal,0,.14,0,.068,.33,.08)
  grip(rubber,0,.33,0,.106,.141,.11)
  grip(red,-.034,.37,.061,.031,.032,.018)
  grip(edge,.022,.337,.062,.039,.04,.02)
  const throttles=[-.73,-.632].map(x=>item(soft,coal,x,-.419,-.32,.09,.16,.113))
  for(const {geometry,mat,list} of batches.values()){
    const inst=new T.InstancedMesh(geometry,mat,list.length)
    list.forEach((matrix,i)=>inst.setMatrixAt(i,matrix))
    scene.add(inst)
  }
  labels.needsUpdate=true
  const overlay=document.createElement('canvas');overlay.id='glass';document.querySelector('#hud').prepend(overlay)
  const h=overlay.getContext('2d')
  function renderDisplay(d,j,hdg,kn,alt){
    const {c,page}=d
    c.fillStyle='#041410';c.fillRect(0,0,384,384)
    c.lineWidth=2;c.strokeStyle='#64da8b'
    print(c,['FCS','ATT','HSI','ENG'][page],192,25,24)
    if(j.systems.switches.TEST){
      for(let n=0;n<8;n++)for(let m=0;m<8;m++){
        c.fillStyle=(n+m)%2?'#6bff95':'#207e45';c.fillRect(n*48,m*48,46,46)
      }
    }else if(page===2&&(!j.systems.switches.NAV||j.systems.alignment<1)){
      print(c,j.systems.switches.INS?'ALIGN '+Math.floor(j.systems.alignment*100)+'%':'INS OFF',192,180,26)
      if(!j.systems.switches.NAV)print(c,'NAV OFF',192,233,22)
    }else if(page===0){
      const wing=(s)=>{
        c.beginPath();c.moveTo(192,80);c.lineTo(192+s*25,140);c.lineTo(192+s*146,198)
        c.lineTo(192+s*146,226);c.lineTo(192+s*28,220);c.lineTo(192+s*64,276);c.lineTo(192,262);c.stroke()
        const bank=Math.round(21*j.controls.bank*s)
        print(c,bank+'°',192+s*109,250,22)
        print(c,Math.round(j.controls.pitch*15)+'°',192+s*55,298,19)
        c.strokeRect(192+s*119-8,88,16,65)
        c.fillStyle='#83ff9a';c.fillRect(192+s*119-17,117-bank,34,5)
      }
      wing(1);wing(-1)
      print(c,'RUD '+Math.round(j.controls.turn*22)+'°',192,63)
      print(c,'FLAP  '+Math.round(j.gearTravel*10)+'°',192,341)
    }else if(page===1){
      c.save();c.beginPath();c.arc(192,188,120,0,tau);c.clip()
      c.translate(192,188);c.rotate(j.rotation.z)
      const shift=j.rotation.x*156
      c.fillStyle='#123f2b';c.fillRect(-210,shift,420,420)
      line(c,-178,shift,178,shift)
      for(let i=-9;i<=9;i++)if(i){
        const y=shift+i*29
        c.setLineDash(i>0?[6,4]:[]);line(c,-46,y,46,y);print(c,-i*10,70,y,16)
      }
      c.restore();circle(c,192,188,123)
      line(c,118,188,175,188);line(c,209,188,266,188)
      print(c,'⌃',192,193,30)
      print(c,kn,45,65,21);print(c,alt,328,65,21)
      print(c,'M '+(j.speed/343).toFixed(2)+'     '+j.load.toFixed(1)+' G',192,345)
    }else if(page===2){
      if(j.radar)c.drawImage(j.radar,30,35,324,324)
      else {circle(c,192,197,136);circle(c,192,197,69)
      for(let i=0;i<72;i++){
        const a=i*tau/72+j.rotation.y,dx=Math.sin(a),dy=-Math.cos(a)
        line(c,192+dx*136,197+dy*136,192+dx*(i%6?130:123),197+dy*(i%6?130:123))
        if(i%6===0)print(c,i/2||'N',192+dx*106,197+dy*106,18)
      }
      const bearing=Math.atan2(-j.position.x,j.position.z)+j.rotation.y
      line(c,192,197,192+Math.sin(bearing)*89,197-Math.cos(bearing)*89)
      print(c,'▲',192,198,27,'#fcdb8c');print(c,hdg+'°',192,51)}
      print(c,'RWY '+(Math.hypot(j.position.x,j.position.z)/1000).toFixed(1)+' KM',192,359)
    }else{
      const lines=['PWR   '+Math.round(j.throttle/10)+'%','ALT   '+alt+' M','VS    '+j.velocity.y.toFixed(1),'AOA   '+(j.aoa/rad).toFixed(1),'MACH  '+(j.speed/343).toFixed(2),'GEAR  '+(j.gear?'DOWN':'UP')]
      lines.forEach((t,i)=>print(c,t,192,78+i*47,25))
    }
    c.fillStyle='#0002';for(let i=0;i<384;i+=4)c.fillRect(0,i,384,1)
    d.mat.color.setScalar(j.systems.bus&&j.systems.switches[d.id]?brightness*d.brt:.006);d.tex.needsUpdate=true
  }
  let lastSystem
  return function draw(renderer,j,visible){
    if(enabled&&!visible)view.style.cursor=''
    enabled=visible;overlay.hidden=!visible
    if(!visible)return
    if(jet?.systems!==j.systems||lastSystem!==j.systems){
      entry='';channel=0;radio=['305.000','127.500']
      displays.forEach((d,i)=>{d.page=i;d.brt=1})
    }
    jet=j
    const sys=j.systems,s=sys.switches
    lastSystem=sys;brightness=sys.brightness
    const test=sys.power&&s.TEST
    const hudOn=sys.bus&&s.HUD
    for(const {k,stem,cap,z,led} of sideSwitches){
      const ang=s[k]?1:-1
      stem.rotation.x=cap.rotation.x=pi/2+ang*.48
      stem.position.z=z-ang*.018;cap.position.z=z-ang*.034
      led.material=sys.power&&(test||s[k])?green:off
    }
    const w=innerWidth,b=innerHeight
    camera.aspect=w/b;camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.max(.705,.82/camera.aspect)))
    camera.quaternion.copy(j.head)
    camera.position.x=.31*j.lean
    camera.position.z=.06*j.shoulder
    camera.position.y=.115*j.shoulder-T.MathUtils.clamp((j.load-1)*.002,-.012,.014)
    sun.position.set(.61,.74,.42).applyQuaternion(j.quaternion.clone().invert())
    flood.intensity=sys.power&&s.FLOOD?3.2:sys.power&&s.PANEL?1.85:.88
    labelMaterial.color.setScalar(sys.power&&s.PANEL?1:.67)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const alt=Math.round(j.position.y),kn=Math.round(j.speed*1.944),hdg=String((360-Math.round(j.rotation.y/rad)%360)%360).padStart(3,'0')
    for(const d of displays)renderDisplay(d,j,hdg,kn,alt)
    ufc.c.fillStyle='#061409';ufc.c.fillRect(0,0,576,88)
    ufc.mat.color.setScalar(sys.bus&&s.UFC?brightness:.004)
    print(ufc.c,entry||'COMM '+(channel+1)+'  '+radio[channel],288,46,46,'#aeff9d');ufc.tex.needsUpdate=true
    const c=ifei.c
    c.fillStyle='#0e1715';c.fillRect(0,0,496,194)
    ifei.mat.color.setScalar(sys.power?brightness:.005)
    print(c,Math.round(sys.rpm.L)+'  RPM  '+Math.round(sys.rpm.R),248,34,36,'#d9e9c7')
    print(c,'APU '+Math.round(sys.apu*100)+'%  '+(sys.generator?'GEN ON':'GEN OFF'),248,96,30,'#d9e9c7')
    print(c,s.PARK?'PARK BRAKE':(j.reheat?'AB  ':'')+'GEAR '+(j.gearTravel===1?'DOWN':j.gearTravel===0?'UP':'TRANSIT'),248,155,30,'#ccedb2')
    ifei.tex.needsUpdate=true
    for(const sw of switches){
      sw.on=s[sw.title];sw.lamp.material=test||sys.power&&sw.on?green:off
      sw.lever.rotation.x=sw.cap.rotation.x=sw.on?-.57:.57
      sw.lever.position.y=sw.y+(sw.on?.011:-.011)
      sw.cap.position.y=sw.y+(sw.on?.023:-.023)
    }
    gauges.forEach(({x,y,needle},i)=>{
      const a=[alt%1000/1000*4.8-2.4,T.MathUtils.clamp(j.velocity.y/12,-2.4,2.4),T.MathUtils.clamp((j.load-1)*.36,-2.4,2.4)][i]
      needle.rotation.z=-a;needle.position.set(x+Math.sin(a)*.024,y+Math.cos(a)*.024,-.851)
    })
    aoaLights.forEach((o,i)=>o.material=test?amber:sys.power&&j.gear&&!j.grounded&&i===(j.aoa>.16?0:j.aoa<.105?2:1)?[red,amber,green][i]:off)
    gearHandle.position.y=-.769-j.gearTravel*.11
    throttles.forEach((o,i)=>o.position.z=(s[i?'R IDLE':'L IDLE']?-.17:-.092)-j.throttle*.00023)
    stick.rotation.z=j.controls.bank*.23;stick.rotation.x=j.controls.pitch*.25
    renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=true
    if(overlay.width!==w||overlay.height!==b){overlay.width=w;overlay.height=b}
    h.clearRect(0,0,w,b)
    if(!hudOn||j.isLooking)return
    const origin=j.sight
    const scale=b/(2*Math.tan(camera.fov*rad/2)*1.13)/665
    h.save();h.translate(w*(1+origin.x)/2,b*(1-origin.y)/2);h.scale(scale,scale)
    h.strokeStyle=h.fillStyle='#87ff9e';h.shadowColor='#003b25';h.shadowBlur=2;h.lineWidth=1.65;h.textAlign='center';h.font='bold 18px monospace'
    h.fillText(hdg+'°',0,-94)
    for(let i=-6;i<=6;i++)h.fillRect(i*16,-84,1,i%3===0?10:5)
    for(const s of [-1,1]){h.strokeRect(s*139-33,-14,66,28);h.fillText(s<0?kn:alt,s*139,5);h.fillText(s<0?'KT':'M',s*139,33)}
    h.fillText('α '+(j.aoa/rad).toFixed(1),-126,72);h.fillText('M '+(j.speed/343).toFixed(2),-126,95)
    h.fillText(j.load.toFixed(1)+' G',123,72)
    if(!j.grounded&&j.marker.z<1){
      const mx=T.MathUtils.clamp((j.marker.x-origin.x)*w/(2*scale),-150,150)
      const my=T.MathUtils.clamp((origin.y-j.marker.y)*b/(2*scale),-82,87)
      circle(h,mx,my,8);line(h,mx-22,my,mx-8,my);line(h,mx+8,my,mx+22,my);line(h,mx,my-8,mx,my-16)
    }
    h.rotate(j.rotation.z)
    for(let i=-90;i<=90;i+=5){
      const y=(j.rotation.x/rad-i)*6
      if(Math.abs(y)>73)continue
      h.setLineDash(i<0?[5,3]:[])
      for(const s of [-1,1])line(h,s*24,y,s*57,y)
      h.fillText(i,77,y+5)
    }
    h.restore()
  }
}
