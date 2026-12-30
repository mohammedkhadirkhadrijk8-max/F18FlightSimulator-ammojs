// Cockpit-only simulation. No forces, mass or time integration in this module.
export const startBank=['BATT','APU','R CRANK','R IDLE','L CRANK','L IDLE','L GEN','R GEN','INS','PARK']
export const auxBank=['HUD','FLOOD','L DDI','R DDI','MAP','UFC','AUDIO','TEST','NAV','PANEL']
export function cold(){
  return {switches:Object.fromEntries([...startBank,...auxBank].map(k=>[k,['PARK','L GEN','R GEN','HUD','L DDI','R DDI','MAP','UFC','AUDIO','NAV'].includes(k)])),
    rpm:{L:0,R:0},apu:0,alignment:0,volume:1,brightness:1,expanded:true,notice:'',timer:0,
    get power(){return this.switches.BATT||this.generator},
    get generator(){return ['L','R'].some(k=>this.rpm[k]>=60&&this.switches[k+' GEN'])},
    get bus(){return this.generator||this.apu>=1},
    get ready(){return this.running&&this.generator&&this.alignment>=1&&!this.switches.APU&&!this.switches.PARK},
    get running(){return this.switches['L IDLE']&&this.switches['R IDLE']&&this.rpm.L>=60&&this.rpm.R>=60},
    get next(){
      const s=this.switches
      if(!s.BATT)return ['BATT','Switch on battery power']
      if(!this.running){
        if(!s.APU)return ['APU','Start auxiliary power']
        if(this.apu<1)return ['', 'APU starting · '+Math.floor(this.apu*100)+'%']
        for(const k of (s['L CRANK']?['L','R']:['R','L'])){
          const name=k==='R'?'right':'left'
          if(s[k+' IDLE']&&this.rpm[k]>=60)continue
          if(!s[k+' CRANK']&&this.rpm[k]>1)return ['', 'Waiting for '+name+' engine to stop']
          if(!s[k+' CRANK'])return [k+' CRANK','Crank the '+name+' engine']
          if(this.rpm[k]<15)return ['', 'Wait for '+name+' RPM to reach 15%']
          if(!s[k+' IDLE'])return [k+' IDLE','Set '+name+' throttle to idle']
          return ['', 'Stabilizing '+name+' engine']
        }
      }
      if(!this.generator)return ['R GEN','Connect a generator']
      if(s.APU)return ['APU','Switch off auxiliary power']
      if(!s.INS)return ['INS','Align navigation instruments']
      if(this.alignment<1)return ['', 'Aligning · '+Math.floor(this.alignment*100)+'%']
      if(s.PARK)return ['PARK','Release parking brake']
      return ['', 'Ready · Shift to advance throttle']
    },
    message(text){this.notice=text;this.timer=1.65},
    change(k,j){
      const s=this.switches,on=!s[k],side=k[0],idle=side+' IDLE',crank=side+' CRANK'
      const blocked=text=>{this.message(text);return false}
      if(startBank.includes(k)&&(!j.grounded||j.speed>.5||j.throttle>0))return blocked('Stop and reduce throttle to idle first')
      if(!s.BATT&&startBank.includes(k)&&k!=='BATT')return blocked('Switch on BATT first')
      if(!this.power&&k!=='BATT')return blocked('Switch on BATT first')
      if(k==='PARK'&&!on&&this.next[0]!=='PARK')return blocked(this.next[1])
      if(startBank.includes(k)&&!s.PARK&&k!=='PARK')return blocked('Set PARK before changing engine systems')
      if(k==='BATT'&&!on&&(s.APU||s['L IDLE']||s['R IDLE']))return blocked('Stop both engines and APU first')
      if(k==='APU'&&!on&&(s['R CRANK']||s['L CRANK']))return blocked('Starter engaged')
      if(k===crank){
        if(s[idle])return blocked('Engine already firing')
        if(on&&(!s.APU||this.apu<1))return blocked('Wait for APU ready')
        if(on&&s[(side==='L'?'R':'L')+' CRANK'])return blocked('Only one starter at a time')
        if(on&&this.rpm[side]>1)return blocked('Wait for engine to stop')
      }
      if(k===idle&&on&&(!s[crank]||this.rpm[side]<15))return blocked('Crank to 15% RPM first')
      if(k===idle&&!on)s[crank]=false
      if(k==='INS'&&on&&!this.bus)return blocked('Generator or APU required')
      s[k]=on
      if(!this.power){s.INS=false;s.TEST=false}
      this.timer=0
      if(!startBank.includes(k))this.message(k+' · '+(on?'ON':'OFF'))
      if(this.ready&&k==='PARK')this.expanded=false
      return true
    },
    update(dt,j){
      const s=this.switches
      this.timer=Math.max(0,this.timer-dt)
      this.apu=s.APU?Math.min(1,this.apu+dt/2.5):Math.max(0,this.apu-dt*.8)
      for(const k of ['R','L']){
        const crank=k+' CRANK',idle=k+' IDLE'
        const goal=s[idle]?64+.036*j.throttle:s[crank]?23:0
        const change=(goal===0?16:goal===23?9:22)*dt
        this.rpm[k]+=Math.max(-change,Math.min(change,goal-this.rpm[k]))
        if(this.rpm[k]>=60)s[crank]=false
      }
      this.alignment=s.INS&&this.bus?Math.min(1,this.alignment+dt/2.8):0
    }}
}

export function startPanel(system,getJet,click){
  const host=document.getElementById('startup')
  host.innerHTML='<div class="startHead"><b>F/A-18  /  START</b><span id="rpm"></span><button id="fold" type="button">Hide · C</button></div><div id="step"></div><div id="bank"></div>'
  const bank=host.querySelector('#bank'),step=host.querySelector('#step'),rpm=host.querySelector('#rpm'),fold=host.querySelector('#fold')
  fold.onclick=()=>{system().expanded=!system().expanded;fold.blur()}
  const buttons=startBank.map(k=>{
    const el=document.createElement('button')
    el.type='button';el.innerHTML='<span>'+k+'</span><i></i><small></small>'
    el.onclick=()=>{click(k,getJet());el.blur()}
    bank.append(el);return el
  })
  return (inside)=>{
    const sys=system()
    host.hidden=!inside||(!sys.expanded&&sys.ready)
    if(host.hidden)return
    bank.hidden=!sys.expanded
    fold.textContent=sys.expanded?'Hide · C':'Show · C'
    const [next,msg]=sys.next
    step.textContent=sys.timer?sys.notice:msg
    rpm.textContent='L '+Math.round(sys.rpm.L)+'%  ·  R '+Math.round(sys.rpm.R)+'% RPM'
    buttons.forEach((el,i)=>{
      const k=startBank[i],on=sys.switches[k]
      el.classList.toggle('next',next===k)
      el.setAttribute('aria-pressed',String(on))
      const text=on?(k==='APU'&&sys.apu===1?'RDY':'ON'):'OFF'
      if(el.lastChild.textContent!==text)el.lastChild.textContent=text
    })
  }
}
