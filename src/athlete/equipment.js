import * as T from 'three'
import { Tailor, V, decal } from './model.js'

function foil(c,disc,color) {
  const N=256,L=Math.PI*2
  c.translate(N,N)
  c.fillStyle='#fff'; c.fillRect(-N,-N,512,512)
  const ink=new T.Color(color)
  const dark=ink.r+ink.b+ink.g>.4?'#162433':'#ecefe0'
  const light=dark==='#162433'?'#fffce1':'#d9f264'
  const ring=(r,w,a,b,shade)=>{
    c.strokeStyle=shade;c.lineWidth=w
    c.beginPath();c.arc(0,0,r,a,b);c.stroke()
  }
  ring(236,5,0,L,dark);ring(229,3,0,L,light)
  ring(198,2,0,L,dark)
  const count=disc.speed??7
  for(let i=0;i<count;i++)ring(210,9,i*L/count,(i+.903)*L/count,dark)
  for(let i=0;i<26;i++)ring(177-i*3,1.6,-2.61+i*.012,-.47-i*.012,dark)
  c.fillStyle=dark
  c.beginPath();c.moveTo(-167,-29);c.lineTo(-68,-104);c.lineTo(-79,-68)
  c.lineTo(14,-141);c.lineTo(97,-73);c.lineTo(93,-92);c.lineTo(165,-29);c.fill()
  c.beginPath();c.moveTo(-51,-78);c.lineTo(12,-129);c.lineTo(42,-95);c.lineTo(16,-106);c.lineTo(20,-89)
  c.fillStyle=light;c.fill()
  c.textAlign='center';c.font='italic bold 71px Arial'
  c.fillStyle=dark
  c.fillText((disc.name??'Wild').toUpperCase(),0,36,356)
  c.fillRect(-133,54,266,4)
  c.font='bold 30px Arial'
  c.fillText([disc.speed,disc.glide,disc.turn,disc.fade].join('   '),0,96,265)
  c.font='bold 18px Arial'
  c.fillText('D I S C   W I L D',0,142)
  ring(186,3,.81,2.34,dark)
}

export function makeDisc(color=0xff8938,disc={}) {
  const radius=(disc.diameter??.215)*.5
  const rim=disc.rim??.014, shoulder=.006+.003*((disc.speed??5)/14)
  const profile=[
    [0,.006],[radius-rim-.006,.004],[radius-rim-.002,.002],
    [radius-rim-.001,-.007],[radius-rim,-.009],[radius-rim+.003,-.009],
    [radius-.003,-.01+shoulder*.6],[radius,-.007+shoulder*.7],
    [radius-.001,.002],[radius-.006,.0045],[radius-.019,.008],
    [radius-.047,.0094],[0,.010]
  ].map(([x,y])=>new T.Vector2(x,y))
  const shape=new T.LatheGeometry(profile,64)
  const {position,uv}=shape.attributes
  for(let i=0;i<position.count;i++){
    const top=(i%profile.length)>=8
    if(top)uv.setXY(i,.5+position.getX(i)/(2*radius),.5-position.getZ(i)/(2*radius))
    else uv.setXY(i,.01,.01)
  }
  const tex=decal(c=>foil(c,disc,color),512)
  const material=new T.MeshStandardMaterial({
    map:tex,color,roughness:.285,metalness:.07,emissive:color,emissiveIntensity:.19
  })
  const mesh=new T.Mesh(shape,material)
  mesh.name=disc.name??'Club disc'; mesh.castShadow=true;mesh.receiveShadow=true
  return mesh
}

export function makeBag(){
  const m=new Tailor(),id=m.bone(0,0)
  const dark='#172938', trim='#e7a542', fabric='#1d5859', shadow='#10151d'
  const section=(x,y,z,a)=>{
    const fx=Math.sin(a),fz=Math.cos(a)
    return [x/Math.pow(Math.max(.0001,Math.abs(fx)),.62),y,z/Math.pow(Math.max(.0001,Math.abs(fz)),.62)]
  }
  const pack=(col,lo,hi,w,d,x,z,r=.014)=>{
    m.loft(id,col,[[lo,0,0,z,x],[lo,w-r,d-r,z,x],[lo+r,w,d,z,x],[hi-r,w,d,z,x],[hi,w-r,d-r,z,x],[hi,0,0,z,x]],32,null,section)
  }
  pack(dark,0,.391,.176,.098,0,-.051,.029)
  pack(shadow,.014,.279,.171,.036,0,.04)
  pack(dark,.274,.405,.167,.092,0,.055,.032)
  pack(fabric,.293,.371,.143,.025,0,.137)
  pack(trim,.293,.3,.14,.026,0,.139,.003)
  pack(shadow,.004,.059,.188,.155,0,.002)
  pack(fabric,.016,.123,.169,.029,0,.139)
  pack(dark,.102,.122,.168,.031,0,.142,.004)
  for(let s of [-1,1]){
    pack(fabric,.046,.29,.036,.091,s*.176,.027)
    pack(dark,.09,.26,.045,.06,s*.19,.06)
    pack(trim,.246,.252,.043,.06,s*.19,.06,.002)
    pack(fabric,.051,.36,.036,.042,s*.091,-.132)
    m.loft(id,dark,[[.384,.013,.012,0,s*.063],[.427,.013,.012,0,s*.055],[.447,.016,.012,0,s*.042]],10)
  }
  pack(trim,.431,.453,.051,.016,0,0,.006)
  m.loft(id,'#b2b8b2',[[.248,.029,.029,.06,.19],[.333,.029,.029,.06,.19],[.352,.018,.018,.06,.19]],16)
  m.loft(id,shadow,[[.349,.022,.022,.06,.19],[.367,.022,.022,.06,.19],[.367,0,0,.06,.19]],16)
  for(let i=0;i<11;i++){
    const color=['#ffe096','#f26144','#9cb9bb','#fff3e0','#539b99','#f5b135'][i%6]
    const start=m.p.length
    m.loft(id,color,[[-.012,0,0],[-.009,.09,.09],[0,.106,.106],[.009,.098,.098],[.012,0,0]],28)
    for(let j=start;j<m.p.length;j+=3){
      const x=m.p[j]
      m.p[j]=m.p[j+1]+(i-5)*.024
      m.p[j+1]=.154+x
      m.p[j+2]+=.062
    }
  }
  const mesh=new T.Mesh(m.geometry(false),new T.MeshStandardMaterial({vertexColors:true,roughness:.76,side:T.DoubleSide}))
  mesh.name='Field pack';mesh.castShadow=mesh.receiveShadow=true
  return mesh
}
