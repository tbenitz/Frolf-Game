import * as T from 'three'
import { V, rig } from './model.js'

const clamp = (x, lo=0, hi=1)=>Math.min(hi,Math.max(lo,x))
const mix=T.MathUtils.lerp
const ease=(a,b,p)=>{const u=clamp((p-a)/(b-a));return u*u*(3-2*u)}
const wave=(a,b,p)=>Math.sin(Math.PI*clamp((p-a)/(b-a)))
const vq=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const {cos,sin,PI}=Math
const release={
  Forehand:[.52,1.105,-.595], Overhand:[.2,1.97,-.38], Roller:[.47,1.25,-.609],
  Hyzer:[.32,1.16,-.685], Anhyzer:[.213,1.39,-.705], Approach:[.203,1.203,-.712],
  Putt:[.11,1.12,-.68], Straddle:[.04,1.035,-.624], 'Jump putt':[.106,1.27,-.725],
  Backhand:[.24,1.26,-.74]
}
const bank={Hyzer:-.34,Anhyzer:.33,Overhand:-1.32,Roller:1.24}
export function releasePoint(technique='Backhand',left=false){
  const [x,y,z]=release[technique]||release.Backhand
  return V(left?-x:x,y,z)
}

// Analytic two-link IK. Compute joint rotation from the bend plane, then
// constrain segment reach. Both soles and the throwing wrist use this solver.
function limb(a,b,start,goal,pole,lenA,lenB,reach){
  const line=goal.clone().sub(start)
  let dist=Math.max(.065,line.length())
  line.normalize()
  if(!reach && dist>lenA+lenB-.001){
    dist=lenA+lenB-.001;goal.copy(start).addScaledVector(line,dist)
  }
  const along=(lenA**2-lenB**2+dist**2)/(2*dist)
  const radius=Math.sqrt(Math.max(.000005,lenA**2-along**2))
  const perp=pole.addScaledVector(line,-pole.dot(line)).normalize()
  const joint=start.clone().addScaledVector(line,along).addScaledVector(perp,radius)
  const link=(bone,p,q,l)=>{
    bone.position.copy(p)
    const up=p.clone().sub(q)
    bone.scale.y=up.length()/l
    bone.quaternion.setFromUnitVectors(V(0,1,0),up.normalize())
  }
  link(a,start,joint,lenA);link(b,joint,goal,lenB)
}

function step(foot,from,to,t0,t1,p,lift) {
  if(p<t0)return
  foot.lerpVectors(from,to,ease(t0,t1,p));foot.y+=lift*wave(t0,t1,p)
}
function footwork(s,p,run,putt,straddle,jump,walkCycle,walkWeight,pace,offset){
  const spread=straddle?.37:putt?.179:.187
  const z=straddle?0:putt?.12:.131
  const start=V(s*spread,0,offset-s*z)
  const foot=start.clone()
  const end=V(s*(straddle?.37:.178),0,-s*(straddle?0:putt?.118:.232)+.061)
  if(run){
    const cross=V(s*.063,0,s>0?.368:.28)
    if(s>0){
      step(foot,start,cross,.015,.275,p,.115)
      step(foot,cross,end,.504,.849,p,.159)
    }else{
      step(foot,start,cross,.253,.56,p,.143)
      step(foot,cross,end,.87,1.016,p,.04)
    }
  }else step(foot,start,end,.166,.747,p,.02)
  const pivot=V(-.332,0,-.121)
  if(s<0&&!putt) {
    step(foot,end,pivot,.964,1.334,p,.252)
    step(foot,pivot,start,1.334,1.776,p,.13)
  }else step(foot,end,start,s<0?1.314:1.526,s<0?1.701:1.954,p,.122)
  if(jump)foot.y+=.138*wave(.888,1.199,p)
  const cycle=(walkCycle/(2*PI)+(s<0?.5:0)+10)%1
  const swing=cycle<.5?cycle*2:0
  const travel=cycle<.5?.375-.75*ease(0,1,swing):1.5*cycle-1.125
  return foot.lerp(V(s*.114,sin(PI*swing)*(.132+.061*pace),travel),walkWeight)
}

// Swing guide poses in the pelvis frame. The wrist follows the same path as
// the disc through the pocket, then unwraps during the follow-through.
const paths={
  Backhand:[[.313,.227,.408],[.376,.352,-.164],[.363,.312,-.428],[-.416,.406,-.412]],
  Forehand:[[.61,.237,.282],[.652,.176,.07],[.665,.163,-.237],[-.193,.27,-.464]],
  Overhand:[[.21,.748,.327],[.222,.957,.236],[.214,1.05,.027],[.151,.139,-.557]],
  Roller:[[.532,.413,.268],[.55,.456,-.034],[.568,.396,-.291],[-.174,.064,-.43]],
  Putt:[[.033,.011,-.212],[.065,.068,-.341],[.114,.121,-.482],[.127,.472,-.521]],
  Straddle:[[.01,-.166,-.132],[.03,.009,-.311],[.06,.083,-.465],[.066,.469,-.551]],
  'Jump putt':[[.021,-.075,-.138],[.044,.106,-.362],[.09,.229,-.509],[.127,.593,-.54]],
  Approach:[[.261,.12,.206],[.348,.252,-.198],[.292,.26,-.44],[-.237,.342,-.505]],
  Hyzer:[[.345,.213,.381],[.412,.226,-.143],[.407,.221,-.393],[-.34,.463,-.443]],
  Anhyzer:[[.329,.385,.326],[.417,.428,-.113],[.348,.431,-.412],[-.423,.128,-.407]]
}

export function createAthlete(look=0){
  const {mesh,bones,hips,chest,head,limbs,slim,stature}=rig(look)
  const root=new T.Group(), hand=new T.Object3D(), soles=[V(),V()]
  const pelvis=bones[hips],torso=bones[chest],face=bones[head]
  root.add(mesh,hand)
  root.name='Club player'
  let movement=0,standOff,mirrored=false
  function update({time=0,dt=1/60,walk=0,speed=0,phase=-1,power=.75,technique='Backhand',left=false,tilt=0,pitch=0,height}={}){
    if(mirrored!==left){
      mirrored=left
      const uv=mesh.geometry.attributes.uv
      for(let i=0;i<uv.count;i++) if(Math.abs(uv.getX(i)-.007)>.00001)uv.setX(i,.5-uv.getX(i))
      uv.needsUpdate=true
    }
    const sign=left?-1:1, p=clamp(phase,0,2), pace=clamp(speed/5)
    const putt=['Putt','Straddle','Jump putt'].includes(technique)
    const run=!putt&&technique!=='Approach',fore=technique==='Forehand',over=technique==='Overhand'
    const straddle=technique==='Straddle', jump=technique==='Jump putt'
    const roll=technique==='Roller'
    const stand=run?.845:.165
    standOff=standOff==null?stand:mix(standOff,stand,1-Math.exp(-dt*8))
    movement=phase>=0?0:mix(movement,clamp(speed*2),1-Math.exp(-dt*12))
    const gait=walk*4.18
    const stretch=ease(.02,.702,p), drive=ease(.746,1.013,p), recover=ease(1.212,2,p)
    const load=stretch*(1-drive), finish=ease(.976,1.194,p)*(1-recover)
    const atRelease=ease(.91,.998,p)*(1-ease(1.01,1.127,p))
    const stride=ease(0,.937,p)*(1-ease(1.382,1.925,p))
    const sway=.008*sin(time*2.17)*(1-stride)
    const arc=run?.37:putt?.064:.2
    const coil=putt?-.132:fore?.89:over?.77:run?-1.696:-.89
    const yaw=mix(arc*(1-stride)+coil*load+.281*drive*(1-recover)+(putt?.102:1.02)*finish,
      .233*sin(gait),movement)
    const lean=mix(-.125-.104*load-(putt?.073:.14)*finish+.157*over*load,-.124-.144*pace,movement)
    const rollBody=load*(straddle?0:fore?-.155:.067)+finish*.098+drive*(1-recover)*(technique==='Hyzer'?-.127:technique==='Anhyzer'?.133:0)
    const feet=limbs.map(({s})=>footwork(s,p,run,putt,straddle,jump,gait,movement,pace,standOff))
    const ground=(v)=>{
      if(!height)return 0
      const w=V(v.x*sign*stature,0,v.z*stature).applyQuaternion(root.quaternion).add(root.position)
      return clamp((height(w.x,w.z)-root.position.y)/stature,-.325,.325)
    }
    const offsetY=feet.map(ground)
    const lift=jump?.139*wave(.886,1.199,p):0
    const baseHeight=.923-(straddle?.052:0)+sway-.105*load*(.5+power*.5)-.033*finish+lift
    const base=V(
      mix(-.089*load+.088*drive*(1-recover)+.022*finish,-.036*sin(gait),movement),
      mix(baseHeight,.916-.044*cos(2*gait),movement)+mix((offsetY[0]+offsetY[1])*.5,0,atRelease),
      mix(standOff*(1-stride)-.054*drive*(1-recover),0,movement))
    mesh.scale.set(sign*stature,stature,stature)
    pelvis.position.copy(base)
    pelvis.quaternion.copy(vq(.36*lean,.58*yaw+.09*drive*(1-recover),rollBody*.42))
    torso.position.copy(base).add(V(0,.292,0).applyQuaternion(vq(lean*.7,yaw*.67,rollBody*.62)))
    torso.quaternion.copy(vq(lean,yaw,rollBody))
    face.position.copy(torso.position).add(V(0,.315,-.014).applyQuaternion(torso.quaternion))
    face.quaternion.copy(vq(.052+.18*load+.13*putt*stride-.226*over*drive*(1-recover)+.03*sin(time*1.114),yaw*.37,-.032*load))
    const path=paths[technique]||paths.Backhand
    const disc=V(putt?.129:.452,putt?.122:.068,putt?-.303:-.111)
    const rest=disc.clone()
    disc.lerp(V(...path[0]),ease(.014,.697,p))
      .lerp(V(...path[1]),ease(.682,.894,p))
      .lerp(V(...path[2]),ease(.87,.967,p))
      .add(base)
    const point=releasePoint(technique).multiplyScalar(1/stature)
    disc.lerp(point,ease(.942,1,p))
    disc.lerp(V(...path[3]).add(base),ease(1,1.222,p))
    disc.lerp(rest.add(base),ease(1.237,2,p))
    disc.lerp(V(.329,.035+.061*sin(gait)**2,-.104+.279*sin(gait)).add(base),movement)
    const aim=ease(.451,.997,p)*(1-ease(1.01,1.374,p))
    const inclination=mix(-.146+.068*sin(time*2.08),pitch,aim)
    const heldBank=mix(.675+movement*.31,clamp((bank[technique]||0)+tilt*sign,-1.52,1.52),aim)
    const wristYaw=(-(putt?0:1.295)*(1-stretch+recover)+load*(fore?-1.36:over?.64:-1.29)+finish*1.31)*(1-atRelease)
    const snap=fore||over?-1.31*aim:0
    const orientation=vq(inclination,wristYaw,-heldBank)
    const wristRotation=orientation.clone().multiply(vq(0,snap))
    const grip=V(.113,-.016,.118).applyQuaternion(wristRotation)
    for(let i=0;i<2;i++){
      const {s,thigh,shin,foot,arm,fore:elbow,palm}=limbs[i]
      const rootJoint=base.clone().add(V(.092*s,-.02,0).applyQuaternion(pelvis.quaternion))
      const ankle=feet[i].clone();ankle.y+=offsetY[i]+.078
      const bearing=-s*(.16+.37*stride*(run?1:0))*(1-movement)+yaw*.35
      const toe=V(-sin(bearing)*.145,0,-cos(bearing)*.145)
      const slope=ground(feet[i].clone().add(toe))-offsetY[i]
      soles[i].copy(feet[i]).addScaledVector(toe,.38)
      soles[i].x*=sign;soles[i].y+=offsetY[i]+slope*.38
      soles[i].multiplyScalar(stature)
      limb(bones[thigh],bones[shin],rootJoint,ankle,V(-sin(bearing),.14,-cos(bearing)),.428,.43,true)
      bones[foot].position.copy(ankle)
      bones[foot].quaternion.copy(vq(clamp(slope*6,-.36,.36)-feet[i].y*1.37,bearing,0))
      const shoulder=torso.position.clone().add(V(s*.205*slim,.213,0).applyQuaternion(torso.quaternion))
      let wrist
      if(s>0){
        wrist=disc.clone().add(grip)
        // The clavicle follows the wrist on very steep or banked releases.
        const reach=wrist.distanceTo(shoulder)
        if(reach>.548) shoulder.lerp(wrist,Math.min(.074,.8*(reach-.548))/reach)
        const bend=V(.776,-1+.84*load*run,.624)
        if(over)bend.lerp(V(.97,-.346,.61),aim)
        limb(bones[arm],bones[elbow],shoulder,wrist,bend,.307,.273,atRelease>.05)
        bones[palm].quaternion.copy(wristRotation).multiply(vq(PI*.5))
        hand.position.copy(wrist).sub(grip).multiplyScalar(stature)
        hand.position.x*=sign
        hand.quaternion.copy(vq(inclination,wristYaw*sign,-heldBank*sign))
      }else{
        wrist=V(-.263-.19*load,-.012+.19*load,-.087+.329*load)
          .lerp(V(-.499,.253,.026),finish)
          .lerp(V(-.277,.039+.104*sin(gait)**2,-.037-.366*sin(gait)),movement)
          .applyQuaternion(vq(0,yaw)).add(base)
        limb(bones[arm],bones[elbow],shoulder,wrist,V(-.338,-.356,1),.307,.273,false)
        bones[palm].quaternion.copy(bones[elbow].quaternion).slerp(vq(.312-.424*sin(gait)*movement),.69)
      }
      bones[palm].position.copy(wrist)
    }
  }
  update()
  return {root,hand,soles,update,dispose(){mesh.skeleton.dispose();mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()}}
}
