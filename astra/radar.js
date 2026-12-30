// North is world -Z. Both displays sample the rendered island height grids.
export function instruments(height){
  const atlas=document.createElement('canvas'),size=768,span=120000
  atlas.width=atlas.height=size
  const a=atlas.getContext('2d'),im=a.createImageData(size,size),prev=new Float32Array(size)
  for(let y=0;y<size;y++){
    let left=0
    for(let x=0;x<size;x++){
      const h=height((x/size-.5)*span,(y/size-.5)*span)
      const shade=Math.min(1.55,Math.max(.46,1+(h-left+h-prev[x])*.002))
      const color=h<=0?[9,32,48]:h<20?[155,164,134]:[42+h*.043,95+h*.022,80+h*.017]
      const i=(y*size+x)*4
      for(let j=0;j<3;j++)im.data[i+j]=color[j]*(h?shade:1)
      im.data[i+3]=255;left=prev[x]=h
    }
  }
  a.putImageData(im,0,0)
  const radar=document.getElementById('scope'),chart=document.getElementById('chart')
  const ctx=radar.getContext('2d'),map=chart.getContext('2d')
  let last=-1
  function draw(c,j,foe,full){
    const p=j.position,n=c.canvas.width,r=n*.46,range=full?60000:10000,k=r/range
    const ox=full?0:p.x,oz=full?0:p.z
    const mint='#abffdc',amber='#ffda88',red='#ff755f'
    c.save();c.fillStyle='#061521';c.fillRect(0,0,n,n);c.translate(n/2,n/2)
    const circle=radius=>{c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke()}
    const line=(x,y,u,v)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
    c.lineWidth=full?2:3;c.strokeStyle='#8fd7d6';circle(r)
    c.save();c.clip()
    if(!full)c.rotate(j.rotation.y)
    c.drawImage(atlas,(-60000-ox)*k,(-60000-oz)*k,span*k,span*k)
    c.strokeStyle='#b8f9ff35'
    for(let i=-6;i<=6;i++){let q=i*r/6;line(-r,q,r,q);line(q,-r,q,r)}
    c.strokeStyle='#a5eedb85';circle(r*.5);circle(r)
    c.restore()
    function point(x,z){
      const dx=x-ox,dz=z-oz,t=full?0:j.rotation.y
      const s=Math.min(k,(r-13)/Math.max(1,Math.hypot(dx,dz)))
      return [(dx*Math.cos(t)-dz*Math.sin(t))*s,(dz*Math.cos(t)+dx*Math.sin(t))*s]
    }
    c.font='bold '+(full?21:28)+'px monospace';c.textAlign='center';c.textBaseline='middle'
    c.fillStyle=mint;c.fillText('N',...point(ox,oz-90000))
    const [x,y]=point(0,0),[u,v]=point(p.x,p.z)
    c.save();c.translate(x,y);if(!full)c.rotate(j.rotation.y)
    c.fillStyle=amber;c.fillRect(-5,-1000*k,10,2000*k);c.restore()
    if(full){c.fillStyle=amber;c.fillText('RWY 18/36',x,y+37)}
    if(foe){
      const [b,d]=point(foe.x,foe.z)
      c.strokeStyle=red;c.setLineDash([7,8]);line(u,v,b,d);c.setLineDash([])
      c.save();c.translate(b,d);c.rotate(Math.PI/4);c.fillStyle=red;c.fillRect(-11,-11,22,22);c.restore()
    }
    c.translate(u,v);if(full)c.rotate(-j.rotation.y)
    c.fillStyle=mint;c.strokeStyle='#04121b';c.beginPath();c.moveTo(0,-20);c.lineTo(14,16);c.lineTo(0,9);c.lineTo(-14,16);c.closePath();c.fill();c.stroke();c.restore()
  }
  return (j,foe,time,open,side)=>{
    const panel=document.getElementById('radar')
    panel.hidden=!!side||!j.systems.ready||open
    document.getElementById('mapView').hidden=!open
    if(time>=last&&time-last<.1&&map.visible===open)return
    last=time;map.visible=open
    const p=j.position
    const report=t=>{
      const dx=t.x-p.x,dz=t.z-p.z
      return String((Math.round(Math.atan2(dx,-dz)*180/Math.PI)+360)%360).padStart(3,'0')+'° · '+(Math.hypot(dx,dz)/1000).toFixed(1)+' KM'
    }
    const contact=foe?'◆ '+report(foe):'NO CONTACT'
    document.getElementById('track').textContent=contact
    document.getElementById('readout').textContent='▲ YOU    /    RWY '+report({x:0,z:0})+'    /    '+contact
    draw(ctx,j,foe,false)
    if(open)draw(map,j,foe,true)
    j.radar=radar
  }
}
