// Small procedural outdoor soundscape. All sources are synthesized on-device.
// Two buses keep game cues audible above the weather at any independent mix.
const {random,min,max,sin,hypot}=Math
const range=(a,b)=>a+(b-a)*random()
const clamp=(x,cap=1)=>max(0,min(cap,x))
const panValue=x=>max(-1,min(1,x))
const footMaterials={
  grass:[1800,.13], snow:[3200,.18], ice:[5100,.08], dirt:[910,.08],
  rock:[2600,.06], gravel:[3700,.13], sand:[1200,.16], leaves:[4100,.24], water:[2800,.19]
}

export class Soundscape {
  constructor() {
    this.ambient=.68
    this.game=.82
    this.paused=false
    this.last=-1
    this.stepAt=0
    this.birdAt=0
    this.thunderAt=0
    this.dropletAt=0
    this.foot=1
    this.surface='grass'
  }
  start() {
    if(this.ctx) {
      if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{})
      return
    }
    if(!globalThis.AudioContext) return
    const c=this.ctx=new AudioContext({latencyHint:'interactive'})
    const limiter=c.createDynamicsCompressor()
    limiter.threshold.value=-12
    limiter.ratio.value=7
    limiter.attack.value=.003
    limiter.release.value=.13
    limiter.connect(c.destination)
    this.master=this.gain(limiter,this.paused?0:.84)
    this.bed=this.gain(this.master,this.ambient)
    this.fx=this.gain(this.master,this.game)
    const count=Math.floor(c.sampleRate*4.7)
    this.noise=c.createBuffer(2,count,c.sampleRate)
    for(let channel=0;channel<2;channel++) {
      const data=this.noise.getChannelData(channel)
      for(let i=0;i<count;i++) data[i]=random()*2-1
    }
    const layer=(hz,q,output=this.bed)=>{
      const input=c.createBufferSource(), gain=this.gain(output,0)
      const f=this.filter(gain,hz,q)
      input.buffer=this.noise
      input.loop=true
      input.connect(f)
      input.start(0,range(0,4.6))
      return {amount:gain.gain,hz:f.frequency}
    }
    this.air=layer(320,.87)
    this.canopy=layer(2450,.62)
    this.brook=layer(1950,.7)
    this.swash=layer(580,.51)
    this.rain=layer(4350,.58)
    this.disc=layer(1700,1.2,this.fx)
    if(c.state==='suspended') c.resume().catch(()=>{})
  }
  gain(output,amount) {
    const g=this.ctx.createGain()
    g.gain.value=amount
    g.connect(output)
    return g
  }
  filter(output,hz,q) {
    const node=this.ctx.createBiquadFilter()
    node.type='bandpass'; node.frequency.value=hz; node.Q.value=q
    node.connect(output)
    return node
  }
  volume(ambient,game) {
    this.ambient=clamp(ambient)
    this.game=clamp(game)
    if(!this.ctx) return
    const now=this.ctx.currentTime
    this.fx.gain.setTargetAtTime(this.game,now,.02)
    this.bed.gain.setTargetAtTime(this.ambient,now,.02)
  }
  pause(value) {
    this.paused=value
    if(this.ctx) this.master.gain.setTargetAtTime(value?0:.84,this.ctx.currentTime,.036)
  }
  // Short voices use an exponential tail. Nodes become collectible after stop().
  envelope(output,pan,t,volume,attack,duration) {
    const stereo=this.ctx.createStereoPanner()
    stereo.pan.value=panValue(pan)
    stereo.connect(output)
    const gain=this.gain(stereo,0)
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(volume,t+attack)
    gain.gain.exponentialRampToValueAtTime(.00001,t+duration)
    return gain
  }
  tone(output,pan,t,hz,end,volume,duration,attack=.002) {
    const o=this.ctx.createOscillator()
    o.frequency.setValueAtTime(hz,t)
    o.frequency.exponentialRampToValueAtTime(end,t+duration*.73)
    o.connect(this.envelope(output,pan,t,volume,attack,duration))
    o.start(t); o.stop(t+duration)
  }
  burst(output,pan,t,hz,end,volume,duration,attack=.003,q=.85) {
    const n=this.ctx.createBufferSource(), f=this.filter(
      this.envelope(output,pan,t,volume,attack,duration),hz,q)
    f.frequency.setValueAtTime(hz,t)
    f.frequency.exponentialRampToValueAtTime(end,t+duration*.85)
    n.buffer=this.noise
    n.connect(f)
    n.start(t,range(0,max(0,4.6-duration)),duration)
  }
  birds(t,biome) {
    const gull=biome===3, jungle=biome===6
    const base=gull?range(810,990):jungle?range(950,1710):range(1550,2550)
    const pan=range(-.94,.94), level=range(.011,.025)
    const notes=gull?[1.25,.95]:random()<.48?[1,1.21,1.4,1.32]:[1.36,1.11,1.09]
    for(const note of notes) {
      const f=note*base, duration=gull?.4:range(.115,.24)
      this.tone(this.bed,pan,t,f,gull?f*.65:f*range(.72,1.3),level,duration,duration*.22)
      this.tone(this.bed,pan,t,f*2,f*2.46,level*.18,duration*.77,.012)
      t+=duration*range(.68,1.3)
    }
  }
  footfall(t,speed) {
    const [hz,len]=footMaterials[this.surface]||footMaterials.grass
    const pan=this.foot*.14, gain=.082+.021*min(speed,6)
    this.foot*=-1
    this.burst(this.fx,pan,t,290,95,gain*2.6,.19,.012)
    this.burst(this.fx,pan,t+.032,hz*range(.79,1.17),hz*.62,gain,len,.018)
    this.burst(this.fx,pan,t+.085,hz*1.08,hz*.84,gain*.53,len*.87)
    if(this.surface==='water') this.tone(this.fx,pan,t+.035,430,931,.045,.098)
  }
  update({time=0,wind={},biome=0,weather='',surface='grass',speed=0,flight=0,water=Infinity}={}) {
    if(!this.ctx||this.paused) return
    const t=this.ctx.currentTime
    if(t-this.last<.035) return
    this.last=t
    this.surface=surface
    const w=clamp(hypot(wind.x||0,wind.z||0)/9)
    const gust=.7+.19*sin(time*.87)+.11*sin(time*2.68)
    const coastal=biome===3, winter=biome===9||/snow/i.test(weather)
    const forest=[0,6,8].includes(biome)
    const storm=/thunder|storm/i.test(weather)
    const rain=storm?1:/heavy/i.test(weather)?.74:/rain/i.test(weather)?.34:0
    const wet=clamp(1-water/24)
    const surf=(coastal?max(.4,wet):biome===2?wet*.33:0)*(.63+.34*sin(.88*time+sin(time*.22)))
    const airspeed=clamp(flight/28)
    const set=(param,value,tau=.14)=>param.setTargetAtTime(value,t,tau)
    set(this.air.amount,.043+(.12+w*.23)*gust)
    set(this.air.hz,205+325*w*gust)
    set(this.canopy.amount,(.013+w*.049)*gust*(forest?1:.31)*(winter?.31:1))
    set(this.canopy.hz,1930+780*gust)
    set(this.brook.amount,coastal||winter?0:wet*(.068+.017*sin(3.4*time)))
    set(this.swash.amount,.34*surf)
    set(this.swash.hz,310+surf*480)
    set(this.rain.amount,rain*(.12+gust*.04))
    set(this.disc.amount,airspeed*.115,.045)
    set(this.disc.hz,430+airspeed*1640,.08)
    if(speed>.21 && t>=this.stepAt) {
      this.footfall(t,speed)
      this.stepAt=t+max(.245,.85/max(1.12,speed)**.61)
    }
    if(t>=this.birdAt) {
      if(!storm && rain<.6 && !winter) this.birds(t,biome)
      this.birdAt=t+range(2.8,8)*(forest?.74:1.55)
    }
    if(t>=this.dropletAt && (rain>.2||wet>.23&&!coastal&&!winter)) {
      const hz=range(530,1760)
      this.tone(this.bed,range(-1,1),t,hz,hz*1.78,.007*(wet+rain),.046)
      this.dropletAt=t+range(.048,.24)
    }
    if(storm && t>=this.thunderAt) {
      this.burst(this.bed,range(-.6,.6),t,178,50,.77,3.55,.085)
      this.burst(this.bed,0,t+.26,91,56,.58,4.11,.46)
      this.thunderAt=t+range(10,22)
    }
  }
  hit({type,speed=15},pan=0) {
    if(!this.ctx || this.paused) return
    const t=this.ctx.currentTime, level=.32+.68*clamp(speed/20)
    const tone=(...args)=>this.tone(this.fx,pan,...args)
    const burst=(...args)=>this.burst(this.fx,pan,...args)
    if(type==='release') {
      burst(t,440,3100,.36*level,.34,.052)
      burst(t+.046,4250,1370,.17*level,.095)
    } else if(type==='water') {
      burst(t,533,134,.98,.76,.015)
      burst(t,2730,1120,.45,.93,.062)
      for(let i=0;i<10;i++){
        const hz=range(420,1350)
        tone(t+range(.04,.33),hz,hz*1.86,.038,.11)
      }
    } else if(type==='metal'||type==='chains'||type==='catch') {
      // Inharmonic modes of the tray and rod, followed by staggered link impacts.
      const chains=type==='chains', gain=type==='catch'?.72:level
      burst(t,2600,850,.31*gain,.16)
      for(const [f,a,len] of [[414,.089,.54],[795,.048,.65],[1267,.045,.36],[2314,.032,.31]])
        tone(t,f,f*.996,a*gain,len)
      const count=chains?15:type==='catch'?6:2
      for(let i=0;i<count;i++) {
        const time=t+i*.024+range(0,.018)
        const hz=range(990,2550), v=(1-i/count*.84)*gain
        burst(time,5300,1700,.29*v,.063,.001)
        tone(time,hz,hz*.994,.065*v,.17)
        tone(time,hz*2.39,hz*2.37,.025*v,.21)
      }
    } else if(type==='trunk'||type==='wood'||type==='log'||type==='root'||type==='branch') {
      const f=type==='branch'?316:167
      burst(t,1420,310,.54*level,.23)
      tone(t,f,f*.55,.24*level,.26)
      tone(t,f*2.3,f*1.8,.093*level,.15)
      burst(t+.06,3800,2350,.085*level,.45,.06)
    } else if(type==='leaves') {
      burst(t,4300,2100,.18*level,.37,.018)
    } else if(type==='rock') {
      burst(t,3300,923,.41*level,.14)
      tone(t,780,290,.089*level,.17)
    } else {
      const [hz,len]=footMaterials[this.surface]||footMaterials.grass
      if(type==='roll') burst(t,hz,800,.18*level,1.4,.12)
      else {
        burst(t,314,80,.47*level,.19,.006)
        burst(t,hz,hz*.57,.19*level,len+.05)
      }
    }
  }
}
