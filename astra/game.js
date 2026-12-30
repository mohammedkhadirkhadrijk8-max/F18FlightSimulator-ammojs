import {instruments} from './radar.js'
import {cold,startPanel} from './systems.js'
import {reset,fly,initPhysics} from './flight.js'
import {deck,onStrip} from './airport.js'
import * as T from 'three'
import {world,elevation} from './world.js'
import {fleet} from './jets.js'

const $=id=>document.getElementById(id)
const V=T.Vector3, clamp=T.MathUtils.clamp
let state='loading',socket,player,enemy,remote,slot=0,elapsed=0,lastShot=0,lastSend=0
let consoleSide=0
let lastGlance=0,glanceUntil=0
let snap=true,lookX=0,lookY=0,dragging=false
let hp=100,target=100,warning=0,view=0,boom=0,keys=new Set(),sound,engine,gain
let sys=cold(),engines=[],whine,apuVolume
function cockpitSwitch(k,j=player){
  if(state!=='fly')return
  const success=sys.change(k,j)
  if(sound&&sys.switches.AUDIO)burst(.065,success?.26:.08,success?3100:500)
}
const drawStart=startPanel(()=>sys,()=>player,cockpitSwitch)
const online=()=>$('mode').selectedIndex===2
const free=()=>$('mode').selectedIndex===0
const manual='<div>Tactical map <kbd>M</kbd></div><div>Engine panel <kbd>C</kbd></div><div>Side consoles <kbd>[ / ]</kbd></div><div>Pitch down / up <kbd>W / S &nbsp; or &nbsp; ↑ / ↓</kbd></div><div>Roll left / right <kbd>A / D</kbd></div><div>Turn left / right <kbd>Q / E &nbsp; or &nbsp; ← / →</kbd></div><div>Increase / reduce throttle <kbd>Shift / Space</kbd></div><div>Fire cannon <kbd>F / Left click</kbd></div><div>Cockpit / chase <kbd>V</kbd></div><div>Landing gear <kbd>G / R</kbd></div><div>Afterburner <kbd>Hold B</kbd></div><div>Wing views <kbd>Z / X</kbd></div><div>Look around <kbd>Right drag</kbd></div><div>Menu <kbd>Esc</kbd></div><p>Follow the highlighted switches in cockpit view. Throttle holds when released. Tap S at 260 km/h to rotate. Counter-roll to level the wings. Retract gear at full throttle for afterburner. Approach at 260–300 km/h, wings level, gear down. Aim for a 2–3 m/s descent. Hold Space to brake.</p>'
function panel(title,text,resume=false){
  $('menu').hidden=false;$('hud').hidden=true;$('home').hidden=true;$('panel').hidden=false
  $('menu').classList.add('overlay')
  $('title').textContent=title;$('info').innerHTML=text;$('resume').hidden=!resume
  $('again').hidden=state!=='end'||title==='Room full'
  $('again').textContent=online()?'REJOIN ROOM':'PLAY AGAIN'
  $('back').textContent=resume?'EXIT FLIGHT':'BACK'
  keys.clear()
  if(gain){gain.gain.cancelScheduledValues(sound.currentTime);gain.gain.value=0}
}
function closeRoom(){
  if(socket){socket.onclose=socket.onmessage=null;socket.close();socket=null}
}
function home(){
  closeRoom();state='home';$('menu').hidden=false;$('hud').hidden=true
  $('menu').classList.remove('overlay');$('panel').hidden=true;$('home').hidden=false
  if(enemy)enemy.visible=false
  if(player)player.visible=true
  ring.visible=false;shots.forEach(x=>x.visible=false)
}
function end(title){
  state='end';closeRoom()
  panel(title,free()?'Flight ended.':$('jet').value+' &nbsp; / &nbsp; Hull '+hp+'% &nbsp; · &nbsp; Opponent '+target+'%')
}
function audio(){
  if(!sound){
    sound=new AudioContext()
    gain=sound.createGain();gain.gain.value=0;gain.connect(sound.destination)
    engines=['L','R'].map((side,i)=>{
      const engine=new Audio('/engine.mp3');engine.loop=true;engine.preservesPitch=false
      const level=sound.createGain(),pan=sound.createStereoPanner()
      level.gain.value=0;pan.pan.value=i?.58:-.58
      sound.createMediaElementSource(engine).connect(level).connect(pan).connect(gain)
      engine.play().catch(()=>{})
      return {engine,level,side}
    })
    whine=sound.createOscillator();whine.type='triangle'
    apuVolume=sound.createGain();apuVolume.gain.value=0
    whine.connect(apuVolume).connect(gain);whine.start()
  }
  sound.resume()
}
function burst(duration,volume,hz){
  const buffer=sound.createBuffer(1,Math.floor(sound.sampleRate*duration),sound.sampleRate)
  const a=buffer.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/a.length,3)
  const src=sound.createBufferSource(),filter=sound.createBiquadFilter(),amp=sound.createGain()
  filter.frequency.value=hz;amp.gain.value=volume;src.buffer=buffer
  src.connect(filter).connect(amp).connect(sound.destination);src.start()
}

const modes=[...$('missions').children]
function mission(i){
  $('mode').selectedIndex=i
  modes.forEach((el,n)=>el.setAttribute('aria-pressed',n===i))
  $('roomLabel').hidden=!online()
  $('warm').checked=!free()
  $('brief').textContent=['Start the engines, take off and land back on the runway. Press M for the island map.','Intercept one AI fighter. Follow the red diamond and hold F inside 1.8 km. Ten hits win.','First to ten hits wins. Press F to fire. Enter a room code or leave it blank to invite a friend.'][i]
  $('play').innerHTML=(online()?'JOIN ROOM':'PLAY')+' <span>❯</span>'
}
const clean=value=>value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8)
$('room').value=clean(new URLSearchParams(location.search).get('room')||'')
modes.forEach((el,i)=>el.onclick=()=>mission(i))
mission($('room').value?2:0)
T.DefaultLoadingManager.onProgress=(url)=>{
  const stage={'/sky.hdr':'LOADING ISLANDS','/hornet.glb':'PREPARING HORNET','/airport.glb':'BUILDING RUNWAY'}
  if(state==='loading'&&stage[url])$('status').textContent=stage[url]
}
const [env,make]=await Promise.all([world($('view')),fleet(),initPhysics(window.Ammo)]).catch(e=>{
  $('status').textContent='LOAD FAILED · RELOAD';console.error(e);throw e
})
const {camera,scene}=env
const plot=instruments(elevation)
let chartOpen=false
$('radar').onclick=()=>{chartOpen=true;$('radar').blur()}
$('closeMap').onclick=()=>{chartOpen=false;$('closeMap').blur()}
const planes=[make()],rivals=[make()]
for(const jet of [...planes,...rivals]){scene.add(jet);jet.visible=false;jet.rotation.order='YXZ'}
const ring=new T.Mesh(new T.ConeGeometry(1,1,48,1,true).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffffff,transparent:true,side:T.DoubleSide,depthWrite:false}))
scene.add(ring)
const shots=Array.from({length:36},()=>{
  const bullet=new T.Mesh(new T.BoxGeometry(.17,.17,20),new T.MeshBasicMaterial({color:0xffac39}))
  scene.add(bullet);return bullet
})
function fire(jet,dir){
  const shot=shots.find(x=>!x.visible)
  if(!shot)return
  shot.visible=true;shot.life=.85;shot.position.copy(jet.position).addScaledVector(dir,18)
  shot.quaternion.copy(jet.quaternion);shot.dir=dir.clone()
}
$('jet').onchange=()=>{
  if(player)player.visible=false
  player=planes[$('jet').selectedIndex];player.visible=true
}
$('jet').onchange();home()
$('play').disabled=false;$('status').textContent='SYSTEM ONLINE'
$('controls').onclick=()=>{state='controls';panel('Controls',manual)}
$('back').onclick=home
$('again').onclick=()=>{home();$('play').click()}
function resume(){
  state='fly';$('menu').hidden=true;$('hud').hidden=false
  $('hint').textContent=online()?'ESC  LEAVE MATCH':'ESC  MENU'
  $('mission').textContent=$('jet').value+' / '+$('mode').value
  $('target').hidden=free();$('alert').textContent=''
}
$('resume').onclick=resume
function start(index,rival){
  chartOpen=false
  slot=index;elapsed=lastSend=0;lastShot=-1;hp=target=100;warning=boom=0;view=1;sys=cold();player.systems=sys;player.switchPanel=cockpitSwitch;remote=null;keys.clear()
  if($('warm').checked){
    Object.assign(sys.switches,{BATT:true,'L IDLE':true,'R IDLE':true,INS:true,PARK:false})
    sys.rpm.L=sys.rpm.R=64;sys.alignment=1;sys.expanded=false
  }
  enemy=rivals[0]
  enemy.visible=!free();player.visible=true
  reset(player,online()?(slot?12:-12):0)
  consoleSide=0;snap=true;lookX=lookY=0;dragging=false
  reset(enemy,slot?-12:12,true)
  if(!online()){enemy.position.set(290,410,-2600);enemy.gear=false;enemy.speed=80;enemy.throttle=920;enemy.gearTravel=0}
  resume()
}
$('play').onclick=()=>{
  audio()
  if(!online())return start(0)
  const code=clean($('room').value)||Math.random().toString(36).slice(2,8).toUpperCase()
  $('room').value=code;state='waiting'
  panel('Room '+code,'Waiting for pilot two. Open this link and select Join Room.<input readonly id="invite" aria-label="Room link"><button id="copyLink">COPY INVITE</button><p id="reach"></p>')
  const link=$('invite'),reach=$('reach')
  function invite(base){
    link.value=base+'/?room='+code
    reach.textContent=base.includes('127.0.0.1')||base.includes('localhost')?'This computer only. For Wi-Fi invites, run node astra/lan.js from the repository and use the printed address.':base.startsWith('https://')?'Send this link to one friend. Keep this tab open.':'Share with a friend on the same network.'
  }
  invite(location.origin)
  $('copyLink').onclick=async()=>{
    link.select()
    try{await navigator.clipboard.writeText(link.value);$('copyLink').textContent='COPIED'}
    catch{$('copyLink').textContent=document.execCommand('copy')?'COPIED':'COPY SELECTED LINK'}
  }
  const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/'+code)
  ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({jet:$('jet').value}))}
  ws.onclose=e=>end(e.code===4001?'Room full':'Disconnected')
  ws.onmessage=e=>{
    const d=JSON.parse(e.data)
    if(d.lan&&['localhost','127.0.0.1'].includes(location.hostname))invite(d.lan)
    if(d.start)return start(d.slot,d.jet)
    if(d.hp!==undefined){hp=d.hp;target=d.target}
    if(d.end)return end(d.end)
    if(d.state){
      remote=d.state
      if(d.fire)fire(enemy,forward(enemy))
    }
  }
}
addEventListener('keydown',e=>{
  if(e.repeat)return
  if(state==='fly'&&(e.code==='KeyM'||chartOpen&&e.code==='Escape')){chartOpen=!chartOpen;return}
  if(e.code==='Escape'){
    if(state==='fly'){
      if(online())return end('Left match')
      state='pause';panel('Paused',manual,true)
    }else if(state==='pause')resume()
    else if(state!=='home')home()
    return
  }
  if(state!=='fly')return
  e.preventDefault()
  if(e.code==='BracketLeft'||e.code==='BracketRight'){
    const side=e.code==='BracketLeft'?1:-1
    consoleSide=consoleSide===side?0:side
    view=1;snap=true;sys.expanded=false
  }
  if(['KeyV','KeyC','KeyZ','KeyX'].includes(e.code))consoleSide=0
  if(e.code==='KeyC'){if(!view){view=1;sys.expanded=true;snap=true}else sys.expanded=!sys.expanded;lookX=lookY=0}
  if(e.code==='KeyV'){view=1-view;snap=true;lookX=lookY=0}
  if(['KeyG','KeyR'].includes(e.code)&&!player.grounded&&player.position.y>deck+5)player.gear=!player.gear
  keys.add(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();dragging=false})
$('view').oncontextmenu=e=>e.preventDefault()
$('view').addEventListener('pointerdown',e=>{if(e.button===2&&state==='fly'){dragging=true;e.target.setPointerCapture(e.pointerId)}})
addEventListener('pointermove',e=>{
  if(!dragging)return
  lookX=clamp(lookX-e.movementX*.004,-2.65,2.65)
  lookY=clamp(lookY-e.movementY*.004,-.86,1.15)
})
addEventListener('pointerup',e=>{if(e.button===2)dragging=false})
$('view').onpointerdown=e=>{if(!e.button&&state==='fly'&&(!view||e.clientY<innerHeight*.54))keys.add('Mouse')}
addEventListener('pointerup',()=>keys.delete('Mouse'))
const down=(...names)=>+names.some(k=>keys.has(k))
const forward=j=>new V(0,0,-1).applyQuaternion(j.quaternion)
function damageTest(j,other){
  const delta=other.position.clone().sub(j.position),dir=forward(j),d=dir.dot(delta)
  return d>0&&d<1800&&delta.addScaledVector(dir,-d).length()<18+d*.045
}
function bot(dt){
  const diff=player.position.clone().sub(enemy.position)
  const t=elapsed
  const pursuit=!player.grounded&&t>5&&diff.length()>390
  const yaw=pursuit?Math.atan2(-diff.x,-diff.z):player.grounded?Math.atan2(enemy.position.x,enemy.position.z+2600)-Math.PI/2+clamp((Math.hypot(enemy.position.x,enemy.position.z+2600)-500)/500,-.5,.5):enemy.rotation.y+.55
  const turn=clamp(Math.atan2(Math.sin(yaw-enemy.rotation.y),Math.cos(yaw-enemy.rotation.y)),-.64,.64)
  enemy.rotation.y+=turn*dt
  enemy.rotation.z=T.MathUtils.damp(enemy.rotation.z,turn,3,dt)
  const pitch=pursuit?Math.atan2(diff.y,Math.hypot(diff.x,diff.z)):.065*Math.sin(t*.9)
  const next=enemy.position.clone().addScaledVector(forward(enemy),420)
  enemy.rotation.x=T.MathUtils.damp(enemy.rotation.x,Math.max(pitch,clamp((elevation(next.x,next.z)+95-next.y)/380,-.75,.9)),1.6,dt)
  enemy.speed=pursuit?89:73
  enemy.position.addScaledVector(forward(enemy),dt*enemy.speed)
  enemy.position.y=Math.max(enemy.position.y,elevation(enemy.position.x,enemy.position.z)+70)
  if(!player.grounded&&damageTest(enemy,player)&&Math.floor(t*2)>Math.floor((t-dt)*2)){
    fire(enemy,forward(enemy));hp-=10;burst(.15,.25,800)
  }
}
function flight(dt){
  elapsed+=dt
  const r=player.rotation,p=player.position
  const old=player.speed
  const grounded=player.grounded
  sys.update(dt,player)
  const live=sys.ready
  const crash=live?fly(player,dt,{
    reheat:down('KeyB'),thrust:down('ShiftLeft','ShiftRight'),brake:down('Space'),
    turn:down('KeyQ','ArrowLeft')-down('KeyE','ArrowRight'),
    pitch:down('KeyS','ArrowDown')-down('KeyW','ArrowUp'),
    bank:down('KeyA')-down('KeyD')
  },elevation):''
  if(!grounded&&player.grounded)burst(.32,.55,290)
  const dir=forward(player)
  if(old<343&&player.speed>=343){boom=1;burst(1.7,2.5,175);burst(.22,.75,950)}
  const time=sound.currentTime
  gain.gain.setTargetAtTime(sys.switches.AUDIO?sys.volume:0,time,.04)
  whine.frequency.setTargetAtTime(75+sys.apu*430,time,.1)
  apuVolume.gain.setTargetAtTime(.032*sys.apu,time,.07)
  for(const {engine,level,side} of engines){
    const rpm=sys.rpm[side]/100
    engine.playbackRate=.31+.71*rpm+(player.reheat?.16:0)
    level.gain.setTargetAtTime((view?.092:.23)*rpm*(player.reheat?1.5:1),time,.07)
  }
  const shooting=live&&!chartOpen&&down('KeyF','Mouse')&&elapsed-lastShot>.115
  if(shooting){
    fire(player,dir);burst(.11,.38,1650);lastShot=elapsed
    if(!online()&&!free()&&damageTest(player,enemy)){target-=10;warning=.12}
  }
  if(online()){
    if(remote){
      enemy.position.lerp(new V().fromArray(remote),1-Math.exp(-20*dt))
      // Interpolate the rendered pose along the shortest arc through heading wrap.
      const blend=1-Math.exp(-20*dt)
      const pose=new T.Euler(remote[3],remote[4],remote[5],'YXZ')
      enemy.quaternion.slerp(new T.Quaternion().setFromEuler(pose),blend)
      enemy.speed=remote[6];enemy.gear=!!remote[7]
      enemy.gearTravel=T.MathUtils.lerp(enemy.gearTravel,remote[8],blend);enemy.throttle=remote[9];enemy.reheat=!!remote[10]
      for(const [i,key] of ['pitch','turn','bank'].entries())
        enemy.controls[key]=T.MathUtils.lerp(enemy.controls[key],remote[11+i],blend)
      if(enemy.gear&&enemy.position.y<deck+3)
        for(let i=0;i<4;i++)enemy.spin[i]+=dt*enemy.speed/.34
    }
    if(socket?.readyState===1&&(crash||shooting||elapsed-lastSend>.04)){
      socket.send(JSON.stringify({state:[...p.toArray(),r.x,r.y,r.z,player.speed,+player.gear,player.gearTravel,player.throttle,+player.reheat,player.controls.pitch,player.controls.turn,player.controls.bank],fire:!!shooting,crash}))
      lastSend=elapsed
    }
  }else{
    if(!free()&&live)bot(dt)
    if(crash||hp<=0||target<=0){
      burst(1.2,1.8,330)
      if(crash)hp=0
      return end(crash||(hp<=0?'Aircraft lost':'Victory'))
    }
  }
  for(const shot of shots)if(shot.visible){
    shot.position.addScaledVector(shot.dir,dt*2150);shot.life-=dt;shot.visible=shot.life>0
  }
  for(const jet of [player,enemy]){
    jet.lighting(elapsed+(jet===player?0:.55),jet!==player||sys.power)
    jet.animateAirframe();jet.burn(jet.throttle,jet.reheat)
  }
  boom=Math.max(0,boom-dt*1.3);ring.visible=boom>0
  if(boom){
    ring.position.copy(p).addScaledVector(dir,-5);ring.quaternion.copy(player.quaternion)
    ring.scale.setScalar(8+20*(1-boom));ring.material.opacity=.44*boom
  }
  const up=new V(0,1,0).applyQuaternion(player.quaternion)
  const side=down('KeyZ')-down('KeyX')
  if(side){lastGlance=side;glanceUntil=elapsed+.42}
  if(!view||dragging||elapsed<.05)glanceUntil=0
  const glance=view&&(side||(elapsed<glanceUntil?lastGlance:0))
  if(consoleSide&&!dragging){
    lookX=T.MathUtils.damp(lookX,consoleSide*1.29,15,dt)
    lookY=T.MathUtils.damp(lookY,-.47,15,dt)
  }else if(glance){
    lookX=T.MathUtils.damp(lookX,glance*2.49,15,dt)
    lookY=T.MathUtils.damp(lookY,-.076,15,dt)
  }else if(!dragging){lookX*=Math.exp(-9*dt);lookY*=Math.exp(-9*dt)}
  const head=player.head=new T.Quaternion().setFromEuler(new T.Euler(lookY-(view?.159:0)+.02*player.controls.pitch,lookX,.038*player.controls.bank,'YXZ'))
  const eye=p.clone().addScaledVector(dir,view?4.09:-25).addScaledVector(up,view?1.28:5.35)
  const pose=player.quaternion.clone()
  if(view){
    // Lean outboard when checking six, keeping the head inside the canopy.
    const shoulder=player.shoulder=T.MathUtils.smoothstep(Math.abs(lookX),.55,2.2)
    player.lean=-Math.sign(lookX)*shoulder
    eye.addScaledVector(new V(1,0,0).applyQuaternion(player.quaternion),.32*player.lean)
    eye.addScaledVector(dir,-.42*shoulder).addScaledVector(up,.23*shoulder)
    eye.addScaledVector(up,-clamp((player.load-1)*.007,-.035,.045))
    pose.multiply(head)
  }else{
    pose.multiply(new T.Quaternion().setFromAxisAngle(new V(1,0,0),-.058))
    if(lookX||lookY)eye.sub(p).applyAxisAngle(up,lookX).addScaledVector(up,lookY*13).add(p)
    eye.y=Math.max(eye.y,elevation(eye.x,eye.z)+1.6)
  }
  camera.position.lerp(eye,view||snap?1:1-Math.pow(.6,60*dt))
  camera.quaternion.slerp(pose,view||snap?1:1-Math.pow(.8,60*dt))
  if(!view&&(Math.abs(lookX)+Math.abs(lookY)>.01)){
    camera.up.copy(up);camera.lookAt(p.clone().addScaledVector(dir,38))
  }
  snap=false
  camera.fov=view?69-16*player.shoulder:57+player.speed*.027+boom*6;camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const aim=player.sight=p.clone().addScaledVector(dir,700).project(camera)
  $('reticle').style.top=(50-aim.y*50)+'%'
  $('reticle').style.left=(50+aim.x*50)+'%'
  player.marker=p.clone().addScaledVector(player.velocity,10).project(camera)
  player.isLooking=Math.abs(lookX)+Math.abs(lookY)>.08
  if(!free()){
    const pos=enemy.position.clone().project(camera),d=p.distanceTo(enemy.position)
    const behind=pos.z>1
    $('target').style.left=clamp(50+pos.x*50*(behind?-1:1),8,92)+'%'
    $('target').style.top=(behind?85:clamp(50-pos.y*50,10,86))+'%'
    $('target').textContent=(behind?'BEHIND · ':'')+Math.round(d)+' M · '+target+'%'
  }
  warning-=dt
  const approach=onStrip(p.x,p.z)||Math.abs(p.x)<130&&Math.abs(p.z)<3200
  const guidance=player.grounded
    ?player.landed?(player.speed>1?'TOUCHDOWN  ·  SPACE TO BRAKE':'LANDED  ·  SHIFT TO TAXI')
    :player.speed>=72?'ROTATE  ·  TAP S':player.speed<2?'SHIFT  ·  THROTTLE UP     /     '+(view?'Z / X  ·  WING VIEWS':'V  ·  COCKPIT'):'PULL UP AT 260 KM/H  ·  S'
    :boom?'MACH 1  /  SONIC BOOM':Math.hypot(p.x,p.z)>55000?'TURN BACK'
    :approach&&p.y<120&&r.x<0&&!player.gear?'LOWER GEAR  ·  G'
    :player.speed<53?'LOW SPEED  ·  THROTTLE UP'
    :player.gear&&p.y>130&&r.x>=0?'G  ·  RETRACT GEAR'
    :!approach&&p.y-elevation(p.x,p.z)<95?'PULL UP':warning>0?'HIT':''
  plot(player,free()?null:enemy.position,elapsed,chartOpen,consoleSide||view&&sys.expanded)
  drawStart(!!view)
  $('alert').textContent=sys.timer&&view?sys.notice:!live?'V  ·  COCKPIT START REQUIRED':sys.timer?sys.notice:guidance
  $('hint').textContent=consoleSide?'[ / ] · RETURN TO PANEL':'M · MAP   '+(view?'C · SYSTEMS   ':'')+(online()?'ESC · LEAVE':'ESC · MENU')
  $('health').textContent='HULL '+hp+'%'
  $('telemetry').innerHTML='MACH '+(player.speed/343).toFixed(2)+' &nbsp; '+Math.round(player.speed*3.6)+' KM/H<br>ALT '+Math.round(p.y)+' M &nbsp; GEAR '+(player.gearTravel===1?'DOWN':player.gearTravel===0?'UP':'MOVING')+'<br>THR '+Math.round(player.throttle/10)+'% '+(player.reheat?'AB':'')+' · VS '+player.velocity.y.toFixed(1)+' M/S'+'<br>RWY '+(Math.hypot(p.x,p.z)/1000).toFixed(1)+' KM · '+(Math.round(Math.atan2(-p.x,p.z)*57.296)+360)%360+'°  /  HDG '+(360-Math.round(r.y*57.296)%360)%360+'°'
}
function preview(t){
  const portrait=camera.aspect<1
  player.wheels.visible=false;player.position.set(0,1570,0)
  player.rotation.set(.04,-.1,.32+.04*Math.sin(t*.5))
  player.lighting(t,true);player.burn(650)
  const distance=(portrait?30/camera.aspect:Math.max(21,38/camera.aspect))
  camera.position.set(-.84,.22,-.52).normalize().multiplyScalar(distance).add(player.position)
  camera.up.set(0,1,0);camera.lookAt(player.position)
  camera.fov=portrait?39:48;camera.updateProjectionMatrix()
  camera.translateX(portrait?distance*.006*camera.aspect:-distance*.175*camera.aspect)
  camera.translateY(portrait?-distance*.145:0)
}
let last=performance.now()
function loop(now){
  const dt=Math.min(.06,(now-last)/1000);last=now
  if(state==='fly')flight(dt)
  else if(['home','controls','waiting'].includes(state))preview(now/1000)
  const inside=state==='fly'&&view===1
  player.visible=true
  player.interiorMask(inside)
  $('reticle').hidden=!sys.ready||inside&&(player.isLooking||!sys.switches.HUD)
  $('hud').classList.toggle('inside',inside)
  env.draw(player.position,state==='fly'?player.speed:0,now/1000,player,inside)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
