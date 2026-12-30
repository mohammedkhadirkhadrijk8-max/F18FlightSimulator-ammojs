import WebSocket from 'ws'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
const origin=process.env.GAME_URL||'http://127.0.0.1:'+(process.env.PORT||8081)
const room=Math.random().toString(36).slice(2,10).toUpperCase()
function pilot(jet){
  const ws=new WebSocket(origin.replace(/^http/,'ws')+'/'+room,{origin,handshakeTimeout:15000})
  const messages=[]
  ws.on('message',s=>messages.push(JSON.parse(s)))
  const send=d=>ws.send(JSON.stringify(d))
  ws.on('open',()=>send({jet}))
  return {ws,send,messages}
}
const a=pilot('F/A-18'),b=pilot('F/A-18')
try{
  await Promise.all([once(a.ws,'message'),once(b.ws,'message')])
  assert.equal(a.messages[0].jet,'F/A-18')
  assert.notEqual(a.messages[0].slot,b.messages[0].slot)
  b.send({state:[0,320,-700,0,Math.PI,0,200,0,0,1000,0,0,0,0]})
  while(!a.messages.some(m=>m.state))await once(a.ws,'message')
  for(let i=0;i<10;i++){
    a.send({state:[0,320,700,0,0,0,200,0,0,1000,0,0,0,0],fire:true})
    while(!a.messages.some(m=>m.target===90-10*i))await once(a.ws,'message')
    await delay(130)
  }
  while(!b.messages.at(-1).end)await once(b.ws,'message')
  assert.equal(a.messages.at(-1).end,'Victory')
  assert.equal(b.messages.at(-1).end,'Aircraft lost')
  console.log('Two pilots joined, synced aircraft and completed a round.')
}finally{a.ws.close();b.ws.close()}
