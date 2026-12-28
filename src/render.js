import * as T from 'three'
import {clamp,dist,bearing,step,smooth} from './course.js'
import {makeLand,disposeGroup,landAssets} from './land.js'
import {makePark,targetAsset} from './park.js'
import {createAthlete,makeDisc} from './athlete.js'
import {createFlora} from './flora.js'
const V=T.Vector3
const v=p=>new V(p.x,p.y,p.z)
const up=new V(0,1,0)
export const cameraModes=['Player','First person','Disc follow','Cinematic','Basket','Overhead','Free camera']
export const flightModes=['Disc follow','Cinematic','Basket','Overhead','Player']
export function makeRenderer(canvas){
 let renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.97
 renderer.outputColorSpace=T.SRGBColorSpace
 return renderer
}
export const loadArt=()=>Promise.all([landAssets(),targetAsset(),document.fonts.load('700 24px Sport'),document.fonts.load('italic 800 24px Fast')])
export function sample(shot,t){
 let f=shot.frames,i=clamp(Math.floor(t*60),0,f.length-1)
 if(i>=f.length-1)return f.at(-1)
 let a=f[i],b=f[i+1],k=clamp((t-a.t)/(b.t-a.t||1))
 const out={}
 for(const name of ['x','y','z','spin','tilt','yaw','pitch']){
  let d=b[name]-a[name]
  if(name==='yaw')d=Math.atan2(Math.sin(d),Math.cos(d))
  out[name]=a[name]+d*k
 }
 return out
}
function trail(scene){
 const count=120,mat=new T.MeshBasicMaterial({color:0xe3ff86,depthWrite:false,transparent:true,opacity:.92,toneMapped:false})
 const dots=new T.InstancedMesh(new T.SphereGeometry(1,6,4),mat,count)
 dots.frustumCulled=false
 const obj=new T.Object3D()
 scene.add(dots)
 return function(path,t){
  dots.visible=!!path
  if(!path)return
  let active=t>=0
  let size=0,prev=null
  for(let f of path.frames){
   if(active&&(f.t>t||f.t<t-.54))continue
   const gap=active?.13:Math.min(2.7,.38+f.t*.65)
   if(prev&&dist(prev,f)<gap)continue
   const r=active?.041*(1-(t-f.t)/.56):Math.min(.085,.016+f.t*.026)
   obj.position.copy(f);obj.scale.setScalar(Math.max(.002,r))
   obj.updateMatrix();dots.setMatrixAt(size++,obj.matrix)
   prev=f;if(size===count)break
  }
  dots.count=size;dots.instanceMatrix.needsUpdate=true
 }
}
function contact(scene){
 const c=document.createElement('canvas');c.width=c.height=96
 const pen=c.getContext('2d'),g=pen.createRadialGradient(48,48,3,48,48,48)
 g.addColorStop(0,'#000b');g.addColorStop(.5,'#0006');g.addColorStop(1,'#0000')
 pen.fillStyle=g;pen.fillRect(0,0,96,96)
 let shadow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
 scene.add(shadow)
 return shadow
}
export function makeView(renderer,world,cfg,[maps,target]){
 const camera=new T.PerspectiveCamera(49,1,.035,695),scene=new T.Scene()
 let ratio=1,lastRatio=1,scale=[.72,1,1.25,1.5,2][cfg.quality]
 const land=makeLand(scene,renderer,world,cfg,maps),park=makePark(scene,world,target)
 const flora=createFlora(scene,world,cfg.quality,renderer)
 world.near=(x,z)=>{
  const list=world.structures.get(x,z),trees=flora.near(x,z)
  return list.length?trees.concat(list):trees
 }
 const fill=new T.DirectionalLight(0xffedd0,.59)
 fill.position.set(3,6,5);scene.add(fill)
 const drawPath=trail(scene)
 let athlete,disc,model,discKey='',lastLook,soles=[contact(scene),contact(scene)],discShade=contact(scene)
 let marker=new T.Mesh(new T.RingGeometry(.23,.275,30).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xcaff52,transparent:true,opacity:.77}))
 scene.add(marker)
 function resize(){
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,scale)*ratio)
  renderer.setSize(innerWidth,innerHeight,false);lastRatio=ratio
 }
 resize()
 const look=new V(),eye=new V(),targetPos=new V(),dest=new V()
 let snap=true,lastFocus=new V(),frames=0,seconds=0
 function follow(g,dt,a,point){
  const {yaw,pos:p,hole:h,shot,flyTime,view,flyView,free}=g
  const b=h.basket,dir=bearing(p,b),d=dist(p,b),moving=g.state==='flight',flight=point&&shot,mode=flight?flyView:view
  const short=g.technique.includes('utt')||g.technique==='Straddle'
  const forward=new V(Math.sin(yaw),0,-Math.cos(yaw)),right=new V(Math.cos(yaw),0,Math.sin(yaw))
  const wide=clamp(camera.aspect/1.4,.43,1)
  let fov=49,k=9,lookK=12
  const player=()=>{
   const z=short?3.47:5.1
   eye.copy(p).addScaledVector(forward,-z).addScaledVector(right,(short?.96:1.23)*wide)
   eye.y+=short?1.49:1.68
   const base=short?-.109:-.133
   targetPos.copy(eye).addScaledVector(forward,13).addScaledVector(right,-.5*wide)
   targetPos.y+=13*Math.tan(base+g.cameraPitch)
   if(flight){targetPos.lerp(v(point),smooth(0,1,flyTime)*.88)}
  }
  player()
  if(mode==='First person'){
   eye.copy(p).addScaledVector(forward,.09);eye.y+=1.63
   targetPos.copy(eye).addScaledVector(forward,14);targetPos.y+=14*Math.tan(g.cameraPitch-.04)
   fov=63
  }else if(mode==='Overhead'){
   const center=flight?v(point):v(p).lerp(v(b),.44)
   eye.copy(center).add(new V(0,flight?29:Math.max(22,d*1.1),.15))
   targetPos.copy(center)
  }else if(mode==='Basket'||(flight&&mode==='Cinematic'&&dist(point,b)<8)){
   const side=new V(Math.cos(dir),0,Math.sin(dir))
   eye.copy(b).addScaledVector(side,1.31).add(new V(Math.sin(dir)*1.94,1.52,-Math.cos(dir)*1.94))
   targetPos.copy(b).add(new V(0,1.08,0))
   if(flight)targetPos.lerp(v(point),Math.min(.34,1.2/Math.max(.01,dist(point,b))))
   fov=46
  }else if(!flight&&mode==='Free camera'){
   eye.copy(free)
   targetPos.copy(eye).addScaledVector(forward,10)
   targetPos.y+=Math.tan(g.cameraPitch)*10
  }else if(flight&&mode!=='Player'){
   const close=short&&shot.distance<19
   if(close){
    const r=clamp(flyTime/(shot.duration*.72))
    let s=smooth(0,.96,r)
    eye.lerp(v(b).addScaledVector(forward,1.75).addScaledVector(right,1.21).addScaledVector(up,1.54),s)
    targetPos.copy(b).addScaledVector(up,1.04)
    targetPos.lerp(v(point),.24)
    k=16;lookK=17
   }else{
    const prev=sample(shot,Math.max(0,flyTime-.34)),next=sample(shot,flyTime+.17)
    let heading=dist(prev,next)>.74?bearing(prev,next):prev.yaw
    const p0=step(point,heading,mode==='Cinematic'?-2.4:-3.38,mode==='Cinematic'?4.7:.25)
    const focus=v(point).lerp(v(next),mode==='Cinematic'?.12:.32)
    const final=shot.caught||dist(shot.end,b)<3
    const blend=final?smooth(5,1,dist(point,b)):0
    eye.set(p0.x,point.y+(mode==='Cinematic'?1.1:1.38),p0.z)
    eye.lerp(v(b).addScaledVector(right,1.71).addScaledVector(forward,-1.18).addScaledVector(up,1.62),blend)
    targetPos.copy(focus);targetPos.y+=.14
    fov=mode==='Cinematic'?40:46
    k=12;lookK=16
   }
  }
  const floor=world.height(eye.x,eye.z)
  eye.y=Math.max(eye.y,floor+.38)
  // Pull the camera forward when the line back to a shoulder crosses a trunk.
  if(!flight&&(mode==='Player'||mode==='Disc follow'||mode==='Cinematic')){
   for(let j=1;j<=10;j++){
    const u=j*.1,x=p.x+(eye.x-p.x)*u,z=p.z+(eye.z-p.z)*u
    if(world.near(x,z).some(o=>['trunk','rock','wood'].includes(o.kind)&&Math.hypot(o.a.x-x,o.a.z-z)<o.r+.21&&Math.max(o.a.y,o.b.y)+o.r>p.y+1.25)){
     eye.lerp(v(p).addScaledVector(up,1.62),clamp(1-u+.12,0,.86));break
    }
   }
  }
  if(snap||camera.position.distanceTo(eye)>95){camera.position.copy(eye);look.copy(targetPos);snap=false}
  const damper=Math.max(dt,.001)
  camera.position.lerp(eye,1-Math.exp(-k*damper))
  camera.position.y=Math.max(world.height(camera.position.x,camera.position.z)+.23,camera.position.y)
  look.lerp(targetPos,1-Math.exp(-lookK*damper))
  camera.lookAt(look);camera.fov+=(fov-camera.fov)*(1-Math.exp(-9*dt));camera.updateProjectionMatrix();camera.updateMatrixWorld()
  return mode
 }
 function render(g,dt,elapsed){
  let {pos,yaw,technique,phase,left,walk,speed,t,tilt,pitch,power,shot,flyTime,state}=g
  if(lastLook!==g.look){
   if(athlete){athlete.root.removeFromParent();athlete.dispose()}
   athlete=createAthlete(g.look);scene.add(athlete.root);lastLook=g.look
  }
  const key=g.disc.name+g.color
  if(key!==discKey){
   if(disc)disposeGroup(disc)
   disc=new T.Group();model=makeDisc(g.color,g.disc);disc.add(model);scene.add(disc);discKey=key
  }
  let point=shot&&['flight','result'].includes(state)?sample(shot,flyTime):null
  let mode=follow(g,dt,athlete,point)
  const wind=world.wind(pos.x,pos.y+1,pos.z,t)
  athlete.root.visible=mode!=='First person'&&camera.position.distanceTo(pos)>1.85
  athlete.root.position.copy(pos);athlete.root.rotation.y=-yaw
  athlete.update({time:t,dt,walk,speed,phase,power,technique,left,tilt,pitch:pitch+g.nose,height:world.height})
  athlete.root.updateMatrixWorld()
  soles.forEach((s,i)=>{
   s.visible=athlete.root.visible&&!!athlete.soles
   if(s.visible){s.position.copy(athlete.soles[i]).applyMatrix4(athlete.root.matrixWorld);s.position.y=world.height(s.position.x,s.position.z)+.024;s.scale.set(.31,1,.52);s.rotation.y=-yaw}
  })
  if(point){
   disc.position.copy(point);disc.rotation.set(point.pitch,-point.yaw,-point.tilt,'YXZ');model.rotation.y=point.spin
  }else{
   athlete.hand.getWorldPosition(disc.position);athlete.hand.getWorldQuaternion(disc.quaternion);model.rotation.y=0
   if(mode==='First person'&&state!=='windup'){
    disc.position.set(.225,-.18,-.56).applyMatrix4(camera.matrixWorld);disc.rotation.set(pitch+.1,-yaw,-.21-g.tilt,'YXZ')
   }
  }
  discShade.visible=!!point&&!shot.caught
  if(discShade.visible){
   discShade.position.copy(point);discShade.position.y=world.height(point.x,point.z)+.033
   let h=clamp((point.y-discShade.position.y)/8);discShade.material.opacity=.87-h*.57;discShade.scale.setScalar(.34+h*.5)
  }
  marker.visible=!point&&dist(g.lie,pos)>1.22
  if(marker.visible)marker.position.copy(g.lie).addScaledVector(up,.05)
  drawPath(point?(state==='flight'?shot:null):g.assist==='Full'&&state==='aim'?g.preview:null,point?flyTime:-1)
  dest.copy(point||pos)
  land.update(camera,t,dt,dest);park.update(t,camera.position,wind)
  flora.update(camera.position.x,camera.position.z,t,wind,pos)
  // Avoid re-rendering the shadow atlas for every idle frame.
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=frames%5===0||state==='windup'||state==='flight'||speed>0||lastFocus.distanceToSquared(dest)>.1
  lastFocus.copy(dest)
  renderer.render(scene,camera)
  frames++;seconds+=elapsed
  if(frames>=60){
   if(cfg.adaptive&&cfg.quality!==4){
    let fps=frames/seconds
    if(fps<36)ratio=Math.max(.65,ratio-.1)
    if(fps>55)ratio=Math.min(1,ratio+.05)
    if(Math.abs(lastRatio-ratio)>.035)resize()
   }
   frames=0;seconds=0
  }
  return point
 }
 function project(p){
  const loc=v(p).project(camera)
  return {x:(loc.x*.5+.5)*innerWidth,y:(.5-.5*loc.y)*innerHeight,behind:loc.z>=1||loc.z< -1}
 }
 return {camera,render,project,park,land,resize,snap(){snap=true},dispose(){
  flora.dispose();athlete?.dispose();land.dispose();disposeGroup(scene)
 }}
}
