import {networkInterfaces} from 'node:os'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {Vector3, Euler} from 'three'

const assets={'/ammo.js':'../dist/script/ammo.js','/engine.mp3':'../src/assets/sound/f18.mp3','/airport.glb':'../src/assets/mesh/map/map.glb','/hornet.glb':'../src/assets/mesh/flymesh/f18_v13.glb','/waves.png':'../src/assets/texture/waterbump.png'}
const mime={md:'text/plain; charset=utf-8',mp3:'audio/mpeg',js:'text/javascript',html:'text/html',css:'text/css',png:'image/png'}
const server=http.createServer(async(req,res)=>{
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  const path=req.url.split('?')[0]
  if(!/^\/[a-zA-Z0-9_.\/-]*$/.test(path)||path.includes('..'))return res.writeHead(404).end()
  if(path==='/healthz')return res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('Afterburn ready')
  const file=assets[path] || (path==='/'?'index.html':path.slice(1))
  if(!assets[path] && !/^(index.html|style.css|game.js|radar.js|world.js|jets.js|flight.js|systems.js|airport.js|cockpit.js|heights.bin|TERRAIN.md|CREDITS.md|sky.hdr|node_modules\/three\/[\w/.-]+\.js)$/.test(file) || path.includes('..'))return res.writeHead(404).end()
  try{
    const data=await readFile(new URL(file,import.meta.url))
    res.setHeader('Cache-Control',/\.(glb|mp3|png|hdr|bin)$/.test(file)?'public, max-age=86400':'no-cache')
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()]||'application/octet-stream'}).end(data)
  }catch{res.writeHead(404).end()}
})
const rooms=new Map()
const ws=new WebSocketServer({server,maxPayload:1024})
function send(p,data){
  if(p.readyState===1 && p.bufferedAmount<65536)p.send(JSON.stringify(data))
}
setInterval(()=>{
  for(const p of ws.clients){
    if(!p.alive||!p.jet)p.terminate()
    else {p.alive=false;p.ping()}
  }
},30000).unref()
ws.on('connection',(p,req)=>{
  p.on('error',()=>p.terminate())
  p.alive=true
  p.on('pong',()=>{p.alive=true})
  if(ws.clients.size>64)return p.close(1013)
  if(!['http://','https://'].some(s=>req.headers.origin===s+req.headers.host))return p.close()
  const code=req.url.slice(1)
  if(!/^[A-Z0-9]{1,8}$/.test(code))return p.close()
  const room=rooms.get(code)||[]
  if(room.length>=2)return p.close(4001,'Room full')
  rooms.set(code,room)
  room.push(p)
  if(process.env.SHARE_LAN==='1'&&server.address().address==='0.0.0.0'&&p._socket.remoteAddress==='127.0.0.1'){
    const lan=Object.values(networkInterfaces()).flat().find(i=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))
    if(lan)send(p,{lan:'http://'+lan.address+':'+server.address().port})
  }
  p.on('close',()=>{
    room.splice(room.indexOf(p),1)
    if(!room.length)rooms.delete(code)
    else send(room[0],{end:'Pilot disconnected'})
  })
  let epoch=Date.now(),messages=0
  p.on('message',raw=>{
    if(Date.now()-epoch>=1000){epoch=Date.now();messages=0}
    if(++messages>90)return p.close(1008)
    let d
    try{d=JSON.parse(raw)}catch{return}
    if(!d)return
    if(!p.jet && ['F/A-18'].includes(d.jet)){
      p.jet=d.jet
      if(room.length===2 && room.every(x=>x.jet))room.forEach((x,i)=>{
        x.hp=100;x.state=null;x.last=0
        send(x,{start:true,slot:i,jet:room[1-i].jet})
      })
      return
    }
    const other=room.find(x=>x!==p)
    if(!p.hp||!other?.hp)return
    const a=d.state
    if(!Array.isArray(a)||a.length!==14||!a.every(n=>Number.isFinite(n)&&Math.abs(n)<100000))return
    p.state=a
    if(d.crash)p.hp=0
    if(d.fire && other.state && Date.now()-p.last>=95){
      p.last=Date.now()
      const aim=new Vector3(0,0,-1).applyEuler(new Euler(a[3],a[4],a[5],'YXZ'))
      const delta=new Vector3().fromArray(other.state).sub(new Vector3().fromArray(a))
      const ahead=delta.dot(aim)
      if(ahead>0 && ahead<1800 && delta.addScaledVector(aim,-ahead).length()<18+ahead*.045)other.hp-=10
    }
    send(other,{state:a,fire:!!d.fire,hp:other.hp,target:p.hp})
    send(p,{hp:p.hp,target:other.hp})
    if(!other.hp||!p.hp)room.forEach(x=>send(x,{end:x.hp?'Victory':'Aircraft lost'}))
  })
})
server.listen(Number(process.env.PORT)||8081,process.env.HOST||'127.0.0.1',()=>console.log('Afterburn',server.address()))
