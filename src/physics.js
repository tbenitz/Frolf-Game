import {discs, techniques} from './discs.js'
export {discs, techniques}

const {abs, sin, cos, min, max, sqrt, exp, atan2, hypot} = Math
const clamp = (v,a,b) => min(max(a,v),b)
const dt = 1/180, g = 9.81, TAU = Math.PI*2
// Exit speed interval (m/s), spin (turns/s), intrinsic bank (rad), spin handedness.
const releases = {
  Backhand: [4.5,31,21,0,1], Forehand: [4.5,29,16,0,-1],
  Hyzer: [4.5,30,20,-.34,1], Anhyzer: [4.5,30,20,.33,1],
  Overhand: [4.5,27,15,-1.32,-1], Roller: [5,28,18,1.24,1],
  Approach: [3,19,15,0,1], Putt: [2.4,12,10,0,1],
  Straddle: [2.6,11,9,0,1], 'Jump putt': [3,14,12,0,1]
}
// Normal restitution, retained tangential speed, sliding friction, rolling resistance.
const surfaces = {
  grass: [.21,.64,.57,.32], dirt: [.35,.77,.41,.25], sand: [.06,.39,.87,.61],
  gravel: [.36,.64,.62,.44], rock: [.54,.81,.37,.19], ice: [.38,.92,.105,.104],
  snow: [.05,.41,.9,.78], leaves: [.17,.56,.68,.45]
}
function groundNormal(height,x,z) {
  let dx = height(x-.18,z)-height(x+.18,z), dz = height(x,z-.18)-height(x,z+.18)
  let length = hypot(dx,.36,dz)
  return [dx/length,.36/length,dz/length]
}
const isPutt = technique => ['Putt','Straddle','Jump putt'].includes(technique)
function speedLimits(technique,disc) {
  const [low,high] = releases[technique]
  return [low, high * sqrt(.172/disc.mass)]
}

export function suggest(distance,elevation=0,technique='Backhand',disc=discs[0]) {
  const d = max(.1,distance), [low,high] = speedLimits(technique,disc)
  if (isPutt(technique)) {
    const v = clamp(sqrt(max(0,10*d + 8 + 5*elevation)),low,high)
    return {
      pitch:clamp(atan2(elevation-.09,d)+.5*g*d/v**2-.072-.011*max(0,d-5),-.65,.62),
      power:clamp((v-low)/(high-low),.035,1)
    }
  }
  // Calibrated against level-ground flights. High-drag molds need more launch
  // energy as range increases. Apply the lift and release-angle adjustments separately.
  let cost = 6.47+(disc.drag-.043)*28*clamp((d-15)/40,0,1.6)+max(d-93,0)*.014
  if (technique==='Forehand') cost+=.16
  if (technique==='Approach') cost-=.26
  if (technique==='Hyzer' || technique==='Anhyzer') cost+=.42
  if (technique==='Roller') cost=5+.10*d
  if (technique==='Overhand') cost=5.86
  const velocity=sqrt(max(1,d+2.5*elevation+4)*cost)
  const power=clamp((velocity-low)/(high-low),.08,1)
  const pitch = ({Roller:.03,Overhand:.68,Approach:.22}[technique] ??
    (.225-.082*power)) + atan2(elevation,d)*.79
  return {pitch:clamp(pitch,-.36,.96),power}
}

// A deterministic fixed step makes the preview, throw and replay agree at every graphics preset.
export function simulate({
  world,hole,start, yaw=0,pitch=.15,tilt=0,nose=0,spin=1,power=.8,disc=discs[0],
  technique='Backhand',left=false,time=0,wet=false,winter=true, aimPlane=null
}) {
  const frames=[], events=[], basket=hole.basket
  const [low,high] = speedLimits(technique,disc)
  const [,,rps,bank,hand] = releases[technique]
  const side=left?-1:1, sign=side*hand, putt=isPutt(technique)
  const launch=low+(high-low)*clamp(power,0,1)
  const radius=disc.diameter*.5, areaMass=.5*1.207*Math.PI*radius**2/disc.mass
  let x=start.x,y=start.y,z=start.z
  let vx=launch*cos(pitch)*sin(yaw), vy=launch*sin(pitch), vz=-launch*cos(pitch)*cos(yaw)
  let tiltAngle=clamp(tilt+bank*side,-1.52,1.52), noseAngle=pitch+nose, heading=yaw
  let spinRate=TAU*rps*max(.04,spin)*(.33+.67*power), angle=0
  let t=0, caught=false, penalty='', surface='', rolling=false, grounded=false
  let lastMetal=-1, lastChains=-1, lastGround=-1
  const lastContact=new Map()
  let near=[], nearX=Infinity, nearZ=Infinity, wind
  let chainEngaged=false, settling=false, restTime=0
  const height = (x,z) => world.height(x,z)
  const frame = () => ({t,x,y,z,tilt:tiltAngle,pitch:noseAngle,spin:angle,yaw:heading})
  const event = type => events.push({type,t,x,y,z,speed:hypot(vx,vy,vz)})
  const metal = () => { if(t-lastMetal>.07) event('metal'); lastMetal=t }
  frames.push(frame())

  // Resolve the nearest point on each capsule. The largest travel per step is ~17 cm,
  // shorter than a disc diameter. Re-use the spatial query while in the same patch.
  function obstacles() {
    if((x-nearX)**2+(z-nearZ)**2>.30) {
      near=world.near(x,z)
      nearX=x; nearZ=z
    }
    for (const body of near) {
      const {a,b,r,kind}=body
      if(lastContact.size && t-lastContact.get(body)<(kind==='leaves' ? .36 : .06)) continue
      const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z
      const p=clamp(((x-a.x)*dx+(y-a.y)*dy+(z-a.z)*dz)/(dx*dx+dy*dy+dz*dz||1),0,1)
      let nx=x-a.x-p*dx, ny=y-a.y-p*dy, nz=z-a.z-p*dz
      const dist2=nx*nx+ny*ny+nz*nz
      if(dist2>(radius+r)**2) continue
      const dist=sqrt(dist2)||.0001
      nx/=dist; ny/=dist; nz/=dist
      const impact=vx*nx+vy*ny+vz*nz
      if(impact>=0) continue
      lastContact.set(body,t)
      event(kind)
      if(kind==='leaves'||(kind==='branch' && r<.027)) {
        const factor=kind==='leaves' ? .93 : .89-4*r
        vx*=factor; vy=vy*factor-.26; vz*=factor
        tiltAngle+=.075*sign; spinRate*=.91
        continue
      }
      const bounce=kind==='rock' ? .37 : kind==='branch'?clamp(.15+1.1*r,.17,.33):.25
      const tangential=kind==='branch' ? .71 : kind==='rock' ? .78 : .59
      const shift=(bounce+tangential)*impact
      x+=nx*(r+radius-dist); y+=ny*(r+radius-dist); z+=nz*(r+radius-dist)
      vx=vx*tangential-shift*nx; vy=vy*tangential-shift*ny; vz=vz*tangential-shift*nz
      tiltAngle=clamp(tiltAngle+sign*clamp(-impact*.019,0,.57),-1.52,1.52)
      spinRate*=.62
      break
    }
  }

  function basketImpact(prevX,prevY,prevZ) {
    const bx=x-basket.x, by=y-basket.y, bz=z-basket.z
    if(abs(bx)>.51 || abs(bz)>.51 || by<0 || by>2.06) return
    const r=hypot(bx,bz)||.0001, nx=bx/r, nz=bz/r
    const radial=vx*nx+vz*nz
    function rebound(limit, restitution) {
      if(radial>=0 || r>limit) return
      metal()
      x+=nx*(limit-r); z+=nz*(limit-r)
      vx=.68*vx-(.68+restitution)*radial*nx
      vz=.68*vz-(.68+restitution)*radial*nz
      vy*=.69; spinRate*=.68
    }
    // The thin flagpole stands above the band. The basket floor is solid from
    // below, and a fast, low strike cannot tunnel through the outer lip.
    if(by>=1.57) {
      rebound(.011+radius,.34)
      return
    }
    if(prevY-basket.y<=.60 && by>.60 && vy>0 && r<.32+radius) {
      metal(); y=basket.y+.599; vy*=-.29; vx*=.67; vz*=.67
      return
    }
    // Upper band, lower tray rim and exposed pole.
    if(by>1.40 && by<1.57 && r<.3+radius) {
      if(prevY-basket.y>=1.57 && vy<0) {
        metal(); y=basket.y+1.57; vy=-vy*.33; vx*=.79; vz*=.79
        if(vy<.14 && radial<.65) {
          vx+=nx*(.65-radial); vz+=nz*(.65-radial)
        }
      } else rebound(.30+radius,.44)
      return
    }
    if(by>=.60 && by<=.816 && (r>.28 || hypot(prevX-basket.x,prevZ-basket.z)>.32+radius)) {
      rebound(.32+radius,.39)
      return
    }
    if(by>=.81 && by<=1.4 && r<.15+.21*(by-.8)+radius && radial<0 && t-lastChains>.28) {
      event('chains'); lastChains=t
      // Momentum coupled into the chain curtain depends on the offset and the link struck.
      const hSpeed=hypot(vx,vz)
      const offset=abs(bx*vz-bz*vx)/(hSpeed||1)
      const gap=sin(atan2(bx,bz)*24)*.017
      const grip=.27+gap - max(0,hSpeed-10)*.009 - abs(tiltAngle)*.032
      chainEngaged=offset<grip && hSpeed<23+gap*90
      if(chainEngaged) {
        const feed=min(hSpeed*.27,1.92)
        vx=vx*.047-nx*feed; vz=vz*.047-nz*feed
        vy=vy*.15-.12; spinRate*=.44
      } else {
        vx=vx*.58-.74*radial*nx; vz=vz*.58-.74*radial*nz
        vy*=.68; spinRate*=.74
      }
    }
    if(chainEngaged) {
      const drag=exp(-9*dt)
      vx*=drag; vz*=drag; spinRate*=drag
      tiltAngle*=drag; noseAngle*=drag
      if(r>.40) chainEngaged=false
    }
    if(by<=.82 && by>.55 && r<.28) {
      if(radial>0 && r>.221) {
        vx-=1.2*radial*nx; vz-=1.2*radial*nz
      }
      if(by<=.639 && vy<=0) {
        y=basket.y+.639
        if(!settling) {
          metal(); vy*=-.16; vx*=.23; vz*=.23; settling=true
        } else {
          caught=true; tiltAngle=0; noseAngle=0; event('catch')
        }
      }
    }
    if(r<.023+radius) rebound(.023+radius,chainEngaged ? .12 : .41)
  }

  function air(step) {
    if(!wind||step%6===0) wind=world.wind(x,y,z,time+t)
    const ax=vx-wind.x, ay=vy-wind.y, az=vz-wind.z
    const horizontal=hypot(ax,az)||.0001, speed=hypot(horizontal,ay)
    const gamma=atan2(ay,horizontal)
    // Aerodynamic forces act in the air-relative frame, perpendicular and parallel to flow.
    const alpha=clamp(noseAngle-gamma,-.5,.65)
    const cl=clamp(disc.lift+1.87*alpha,-.57,.82)
    const cd=disc.drag+.48*alpha*alpha+.061*cl*cl+(wet ? .006 : 0)
    const q=areaMass*speed*speed
    const lift=q*cl, drag=q*cd/speed
    const bankLift=lift*sin(tiltAngle), vertical=lift*cos(tiltAngle)
    const along=-vertical*ay/speed
    vx+=dt*((ax*along-az*bankLift)/horizontal-ax*drag)
    vy+=dt*(vertical*horizontal/speed-ay*drag-g)
    vz+=dt*((az*along+ax*bankLift)/horizontal-az*drag)
    // Aerodynamic torque produces precession. Spin and rim mass resist changes in attitude.
    const gyro=clamp(.124/(disc.inertia*spinRate+.01),.54,2.15)
    const fast=clamp((speed-(12+disc.speed*.65))/8,0,1)
    const slow=clamp((16+disc.speed*.62-speed)/8,0,1)
    const turn=-disc.turn*.136*fast, fade=(.04+disc.fade*.101)*slow*slow
    const precession=technique==='Overhand' ? -.39 : (turn-fade)*(putt ? .14 : 1)
    tiltAngle=clamp(tiltAngle+sign*gyro*precession*dt,-1.56,1.56)
    noseAngle+=dt*(gamma+.02-noseAngle)*gyro*1.62
    spinRate*=exp(-.103*dt)
  }

  function ground(groundY) {
    surface=world.surface(x,z)
    if(surface==='water') {
      penalty='water'; event('water')
      return true
    }
    const mat=!winter&&(surface==='ice'||surface==='snow')?'grass':surface
    const [bounce,retention,friction,resistance]=surfaces[mat]||surfaces.grass
    const [nx,ny,nz]=groundNormal(height,x,z)
    const vn=vx*nx+vy*ny+vz*nz
    const rough=sin(x*53.2+z*47.6)
    const edge=abs(sin(tiltAngle))
    const impact=max(-vn,0)
    const speed=hypot(vx,vy,vz)
    vx-=nx*vn; vy-=ny*vn; vz-=nz*vn
    if(!grounded) {
      if(impact>.4 && t-lastGround>.10) event('ground')
      lastGround=t
      rolling=edge>.81 && speed>2.7 && mat!=='sand' && mat!=='snow'
      const skip=impact*bounce*(1.19-edge*.65)*(mat==='grass' ? .79 : 1)*(mat==='gravel'?1+.42*rough:1)
      const factor=rolling ? .84 : retention*(1-.13*edge)
      vx*=factor; vy*=factor; vz*=factor; spinRate*=factor
      if(rolling) {
        event('roll')
      } else if(skip>.82 && speed>4.2 && impact<speed*.93) {
        event('skip')
        if(mat==='gravel') {vx+=rough*.56; vz-=rough*.53}
        vx+=nx*skip; vy+=ny*skip; vz+=nz*skip
        tiltAngle*=.67; noseAngle=atan2(vy,hypot(vx,vz))*.77
        y=groundY+.018+radius*abs(sin(tiltAngle))
        return false
      }
      grounded=true
    }
    // Static friction arrests motion on shallow slopes. An edge-on disc can roll away.
    const mu=(rolling?resistance:friction)*(wet ? .75 : 1)*(mat==='leaves'?1+.33*rough:1)
    vx+=dt*nx*ny*g; vy+=dt*(ny*ny-1)*g; vz+=dt*nz*ny*g
    const tangential=hypot(vx,vy,vz)
    const resist=mu*ny*g+(rolling ? .011 : mat==='ice' ? .015 : .036)*tangential**2
    const scale=max(0,1-dt*resist/(tangential||1))
    vx*=scale; vy*=scale; vz*=scale
    if(rolling) {
      tiltAngle=Math.sign(tiltAngle)*1.49; spinRate=tangential/radius
      if(tangential<1.1) rolling=false
    } else {
      tiltAngle*=exp(-10*dt); spinRate*=exp(-3*dt)
    }
    noseAngle*=exp(-10*dt)
    y=groundY+.014+radius*abs(sin(tiltAngle))
    restTime=tangential<.17?restTime+dt:0
    return restTime>.085
  }

  for(let step=1;step<=180*18;step++) {
    const prevX=x,prevY=y,prevZ=z
    t=step*dt
    if(!grounded) air(step)
    x+=vx*dt; y+=vy*dt; z+=vz*dt; angle-=sign*spinRate*dt
    if(vx*vx+vz*vz>.02) {
      const nextHeading=atan2(vx,-vz)
      heading=nextHeading+TAU*Math.round((heading-nextHeading)/TAU)
    }
    if(aimPlane) {
      if((x-start.x)*aimPlane.x+(z-start.z)*aimPlane.z>=aimPlane.distance || t>3 || y<start.y-8) break
      continue
    }
    obstacles()
    basketImpact(prevX,prevY,prevZ)
    if(caught) break
    const floor=height(x,z)
    if(grounded||y<=floor+.014+radius*abs(sin(tiltAngle))) {
      if(ground(floor)) break
    }
    if(step%3===0) frames.push(frame())
  }
  if(frames.at(-1).t!==t) frames.push(frame())
  let lie={x,y:height(x,z),z}
  if(penalty==='water') {
    // Move a metre back along the incoming line when possible, always on dry ground.
    let dry=null, first=null
    for(let i=frames.length-1;i>=0;i--) {
      const p=frames[i]
      if(world.surface(p.x,p.z)==='water') {
        if(dry) break
      } else {
        first=first||p
        dry=p
        if(hypot(p.x-first.x,p.z-first.z)>=1) break
      }
    }
    const p=dry||start
    lie={x:p.x,y:height(p.x,p.z),z:p.z}
  }
  return {frames,events,end:{x,y,z},distance:hypot(x-start.x,z-start.z),duration:t,caught,penalty,lie}
}

// Solve a line into the chain curtain with the exact same integrator used in play.
// No magnetism. After ranging in free air, a second pass with obstacles verifies the putt.
export function solvePutt(options) {
  const {hole,start,technique='Putt',disc=discs[24]}=options
  const b=hole.basket, dx=b.x-start.x, dz=b.z-start.z
  const d=hypot(dx,dz)||.001
  const elevation=b.y+1.15-start.y
  let {pitch,power}=suggest(d,elevation,technique,disc)
  let yaw=atan2(dx,-dz)
  const settings={...options,disc,technique,power}
  const aimPlane={x:dx/d,z:dz/d,distance:max(.05,d-.29)}
  for(let i=0;i<4 && d>.4;i++) {
    const {end}=simulate({...settings,yaw,pitch,aimPlane})
    const lateral=(end.z-b.z)*aimPlane.x-(end.x-b.x)*aimPlane.z
    const err=b.y+1.11-end.y
    if(abs(lateral)<.065 && abs(err)<.055) break
    yaw-=clamp(atan2(lateral,aimPlane.distance),-.27,.27)
    pitch=clamp(pitch+atan2(err,aimPlane.distance)*.86,-.88,.88)
  }
  return {pitch,power,yaw,caught:simulate({...settings,yaw,pitch}).caught}
}
