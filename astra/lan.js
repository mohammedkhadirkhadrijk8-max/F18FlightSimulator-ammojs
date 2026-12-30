import {networkInterfaces} from 'node:os'
const address=Object.entries(networkInterfaces()).filter(([name])=>!name.startsWith('utun')).flatMap(([,list])=>list)
  .find(i=>!i.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address
if(!address){
  console.error('No private LAN address found. Connect to the same Wi-Fi as the other pilot and try again.')
  process.exitCode=1
}else{
  process.env.HOST=address
  process.env.PORT='8082'
  console.log('Open http://'+address+':8082 and choose Multiplayer. Use only on trusted networks.')
  await import('./server.js')
}
