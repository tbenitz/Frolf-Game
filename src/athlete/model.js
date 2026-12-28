// DISC WILD – original club kit. Dimensions in metres. The ring hems, joints,
// footwear, hand details and embroidered clothing share a single skinned draw.
import * as T from 'three'
export const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const tau = Math.PI*2, white='#faf6e8', black='#121a23', navy='#1b2a35'
const kit = [
  ['#cb8a61','#342423','#0e5352','#ffbc46',navy,1],
  ['#e6a87c','#68341f','#b4412e','#f5c887','#202337',.955],
  ['#874f35','#221919','#204dac','#ffe058','#192845',1.023]
]

export function decal(draw, w=1024, h=w) {
  if(typeof document==='undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width=w; canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  map.wrapS=T.RepeatWrapping
  return map
}

function jersey(base, accent) {
  return decal(c=>{
    c.fillStyle=base; c.fillRect(0,0,2048,1024)
    c.fillStyle=black+'51';c.beginPath()
    c.moveTo(0,550); c.lineTo(1100,890); c.lineTo(2048,550); c.lineTo(2048,1024);c.lineTo(0,1024);c.fill()
    for(let i=0;i<45;i++){
      c.beginPath();c.strokeStyle=i===13?accent:('#ecffe8'+(i%5?'23':'44'));c.lineWidth=i===13?6:2
      for(let x=0;x<=2050;x+=5){
        let y=960-i*11+120*Math.sin(x*.006+i*.04)+55*Math.sin(x*.011+i*.06)
        c.lineTo(x,y)
      }
      c.stroke()
    }
    for(let x of [512,1536]){
      c.strokeStyle=white;c.lineWidth=3;c.beginPath()
      c.moveTo(x-210,150);c.lineTo(x-289,322);c.lineTo(x-299,690);c.lineTo(x-268,1010);c.stroke()
      c.strokeStyle=white+'7f';c.beginPath()
      c.moveTo(x+210,150);c.lineTo(x+289,322);c.lineTo(x+299,690);c.lineTo(x+268,1010);c.stroke()
    }
    c.fillStyle=accent; c.fillRect(0,58,2048,14);c.fillRect(0,81,2048,5)
    c.textAlign='center'; c.fillStyle=white
    c.font='italic 1000 94px Arial,sans-serif'
    c.fillText('DISC',512,268); c.fillText('WILD',512,343)
    c.fillStyle=accent
    c.font='bold 22px Arial,sans-serif';c.fillText('F I E L D   T E A M',512,382)
    for(const [x,y,scale] of [[512,430,1],[1675,266,1.4]]){
      c.save();c.translate(x,y);c.scale(scale,scale)
      c.beginPath();c.moveTo(-58,3);c.lineTo(-17,-28);c.lineTo(-22,-10);c.lineTo(15,-31);c.lineTo(57,3);c.lineTo(26,-9);c.lineTo(32,4);c.fill()
      c.restore()
    }
    let state=1488
    for(let i=0;i<70000;i++){
      state=(state*16807)%2147483647
      c.fillStyle= i%2?'#ffffff15':'#0000002a'
      c.fillRect(state%2048,Math.floor(state/2048)%1024,1.5,2.5)
    }
    c.fillStyle='#fff';c.fillRect(0,0,36,36)
  },2048,1024)
}

// Cross sections are [height, half width, half depth, sagittal offset,
// lateral offset]. Multiple shapes may share a skeleton and an atlas.
export class Tailor {
  constructor(){
    this.p=[];this.c=[];this.u=[];this.i=[];this.w=[];this.b=[];this.rest=[]
  }
  bone(x,y,z=0){this.rest.push(V(x,y,z));return this.rest.length-1}
  loft(id,color,rows,n=16,skin=null,deform=null,tex=false) {
    let start=this.p.length/3
    let C=new T.Color(color),origin=this.rest[id]
    for(let j=0;j<rows.length;j++){
      let [y,w,d,z=0,x=0]=rows[j]
      const [other,k,primary=id]=skin?skin(y):[id,0]
      for(let a=0;a<=n;a++){
        let u=a/n, angle=tau*(u-.25)
        let px=w*Math.sin(angle),pz=d*Math.cos(angle)
        let q=deform?deform(px,y,pz,angle,j):[px,y,pz]
        this.p.push(q[0]+x+origin.x,q[1]+origin.y,q[2]+z+origin.z)
        let shade=q[3]??1
        this.c.push(C.r*shade,C.g*shade,C.b*shade)
        this.u.push(...(tex?[u,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0])]:[.007,.984]))
        this.b.push(primary,other,0,0); this.w.push(1-k,k,0,0)
        if(j && a){
          const A=start+j*(n+1)+a,B=A-n-1
          this.i.push(B-1,B,A,A,A-1,B-1)
        }
      }
    }
  }
  oval(id,col,x,y,z,w,h,d,n=10) {
    this.loft(id,col,[-90,-60,-30,0,30,60,90].map(t=>{
      let s=t*Math.PI/180
      return [y+h*Math.sin(s),w*Math.cos(s),d*Math.cos(s),z,x]
    }),n)
  }
  geometry(rig=true){
    const g=new T.BufferGeometry()
    for(const [name,arr,size] of [['position',this.p,3],['color',this.c,3],['uv',this.u,2]]) g.setAttribute(name,new T.Float32BufferAttribute(arr,size))
    if(rig){
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.b,4))
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.w,4))
    }
    g.setIndex(this.i);g.computeVertexNormals()
    // Join the UV seam without merging differently mapped vertices.
    const norms=g.attributes.normal, averages=new Map()
    for(let i=0;i<norms.count;i++){
      const key=this.p.slice(i*3,i*3+3).map(v=>Math.round(v*1e6)).join(',')
      const list=averages.get(key)
      if(list)list.push(i)
      else averages.set(key,[i])
    }
    averages.forEach(list=>{
      if(list.length<2)return
      const normal=V()
      for(const i of list) normal.add(V().fromBufferAttribute(norms,i))
      normal.normalize()
      for(const i of list) norms.setXYZ(i,normal.x,normal.y,normal.z)
    })
    return g
  }
}

export function rig(look) {
  const [skin,hair,base,accent,shorts,stature]=kit[look]||kit[0]
  const m=new Tailor(),slim=look===1?.91:1
  const band=(id,col,y,w,d,h=.012,z=0,x=0)=>m.loft(id,col,[[y,w,d,z,x],[y+h,w,d,z,x]],20)
  const hips=m.bone(0,.958),chest=m.bone(0,1.25),head=m.bone(0,1.565)
  const tint=(color,v)=>new T.Color(color).multiplyScalar(v)
  const falloff=(v,w)=>Math.exp(-v*v/(w*w))
  const blend=(bone,weight)=>[bone,T.MathUtils.clamp(weight,0,1)]
  function wrinkle(x,y,z,a,j) {
    let curl=Math.sin(7*a+.3*y)+.7*Math.cos(13*a-5*y)+.35*Math.sin(17*a+j)
    let size=1+.016*curl
    let shadow=.22*falloff(y-.125,.08)*falloff(Math.abs(Math.sin(a))-1,.3)
    return [x*size,y+.004*curl,z*size,1+curl*.081-shadow]
  }
  // Soft shoulder yoke, folded hem, compression collar.
  m.loft(chest,'#ffffff',[
    [-.273,.171,.134,.012],[-.269,.186,.14,.011],[-.252,.184,.143,.01],
    [-.21,.174,.135,.006],[-.197,.18,.138,.003],[-.154,.163,.133,.004],
    [-.117,.165,.129],[-.09,.169,.123],[-.04,.166,.118,-.004],
    [.037,.182,.127,-.01],[.108,.201,.14,-.01],[.161,.214,.141,-.01],
    [.197,.23,.13,-.003],[.23,.226,.117],[.249,.202,.108],
    [.274,.152,.097],[.285,.084,.078],[.285,0,0]
  ].map(([y,w,...rest])=>[y,w*slim,...rest]),48,y=>blend(hips,(-y+.08)/.31),wrinkle,true)
  m.loft(chest,skin,[[.26,.077,.074],[.29,.066,.066],[.354,.059,.066,-.015],[.403,.058,.059,-.019]],24,y=>blend(head,(y-.28)*10))
  m.loft(chest,base,[[.274,.106,.099],[.289,.091,.083],[.302,.078,.074]],28)
  band(chest,accent,.296,.081,.078,.005)
  // Chino waist, seat & crotch.
  m.loft(hips,shorts,[[-.109,.095,.076],[-.08,.151,.109,.012],[-.048,.17,.126,.017],[.012,.179,.129,.019],[.087,.166,.112]],32,null,wrinkle)
  // Head with tapered jaw, cheeks and brow ridge.
  m.loft(head,skin,[
    [-.009,0,0,-.081],[0,.039,.047,-.077],[.021,.062,.074,-.05],
    [.052,.072,.087,-.036],[.081,.077,.093,-.03],[.094,.078,.092,-.028],[.1,.079,.092,-.027],
    [.119,.078,.098,-.026],[.155,.077,.095,-.026],[.184,.064,.079,-.021],[.205,.026,.026,-.021],[.209,0,0]
  ],48,null,(x,y,z,a)=>{
    const front=Math.max(0,-Math.cos(a))
    const socket=falloff(Math.abs(x)-.031,.022)*falloff(y-.099,.012)*front
    const cheek=falloff(Math.abs(x)-.043,.021)*falloff(y-.074,.018)*front
    const visor=falloff(y-.127,.036)*front
    return [x,y,z+.005*socket-.003*cheek,1-.29*socket+.046*cheek-.21*visor]
  })
  m.loft(head,skin,[[.057,.005,.007,-.12],[.065,.017,.016,-.124],[.074,.012,.016,-.13],[.103,.009,.011,-.119],[.124,.008,.007,-.116]],16)
  m.oval(head,tint(skin,.51),0,.037,-.123,.024,.003,.002,16)
  m.oval(head,tint(skin,.81),0,.033,-.122,.02,.004,.003,16)
  for(const s of [-1,1]) {
    m.oval(head,skin,s*.078,.075,-.012,.014,.033,.018)
    m.oval(head,tint(skin,.6),s*.086,.077,-.021,.006,.021,.009)
    m.oval(head,hair,s*.031,.111,-.119,.018,.0037,.003)
    m.oval(head,tint(skin,.35),s*.032,.097,-.109,.0163,.006,.006)
    m.oval(head,white,s*.031,.096,-.11,.015,.005,.006)
    m.oval(head,hair,s*.031,.096,-.116,.0049,.005,.002)
    m.oval(head,black,s*.031,.096,-.118,.003,.003,.001)
    m.oval(head,white,s*.031+.001,.097,-.119,.0009,.0009,.0005)
    m.oval(head,hair,s*.075,.111,-.037,.006,.034,.015)
  }
  if(look===0) m.loft(head,tint(hair,1.55),[[-.013,0,0,-.081],[-.006,.045,.051,-.078],[.018,.066,.079,-.048],[.028,.07,.074,-.042],[.047,.072,.066,-.036]],24)
  if(look===0) for(const s of [-1,1]){
    m.oval(head,hair,s*.069,.058,-.049,.006,.037,.017)
    m.oval(head,hair,s*.014,.048,-.121,.016,.005,.003)
  }
  m.loft(head,hair,[[.061,.051,.035,.036],[.084,.069,.055,.02],[.125,.08,.07,.01],[.163,.074,.077,-.014],[.189,.05,.061,-.016]],28)
  for(let i=0;i<19;i++){
    let a=i*.157
    m.oval(head,tint(hair,1+.3*Math.cos(i*4)),.072*Math.cos(a),.088+.021*Math.cos(a)**2,.061*Math.sin(a)+.011,.009,.03+.012*Math.sin(i*3),.011,7)
  }
  if(look===1){
    m.oval(head,hair,0,.111,.098,.041,.041,.055)
    m.oval(head,accent,0,.089,.132,.034,.016,.027)
    m.loft(head,hair,[[-.143,.008,.008,.17],[-.077,.042,.031,.152],[-.01,.046,.035,.132],[.062,.04,.03,.14],[.093,.025,.025,.132]],24,null,wrinkle)
  }
  // Six-panel cap with piped bill, adjustment strap and stitched seams.
  const hat=look===0?navy:base
  m.loft(head,hat,[[.1,.088,.107,-.024],[.154,.094,.117,-.024],[.194,.083,.104,-.022],[.216,.061,.08,-.021],[.23,.032,.038,-.018],[.234,0,0,-.019]],36,null,(x,y,z,a)=>[x,y-.011*Math.cos(a),z,.95-.09*Math.cos(6*a)])
  m.oval(head,accent,0,.235,-.018,.012,.006,.012)
  m.oval(head,hair,0,.115,.086,.046,.023,.005)
  band(head,base,.104,.094,.117,.013,-.024)
  m.oval(head,accent,.031,.111,.089,.008,.008,.003)
  m.oval(head,accent,0,.181,-.133,.022,.015,.003)
  for(let i=-1;i<=1;i++)m.oval(head,white,i*.013,.146,.089-.002*Math.abs(i),.004,.01-.002*Math.abs(i),.002)
  for(const [col,y] of [[accent,.123],[hat,.126]]){
    m.loft(head,col,[[y,.083,.066,-.141],[y+.004,.083,.066,-.141],[y+.004,0,0,-.141]],38,null,(x,y,z)=>[x,y-x*x*3+z*.19,z])
  }
  const limbs=[]
  for(const s of [1,-1]){
    const arm=m.bone(.205*slim*s,1.463),fore=m.bone(.205*slim*s,1.156),
      palm=m.bone(.205*slim*s,.883),thigh=m.bone(.092*s,.938),shin=m.bone(.092*s,.51),foot=m.bone(.092*s,.08)
    limbs.push({arm,fore,palm,thigh,shin,foot,s})
    m.loft(arm,skin,[[-.59,.029,.023],[-.56,.032,.025],[-.52,.032,.025],[-.477,.038,.033],[-.417,.049,.045],[-.378,.05,.048],[-.325,.044,.04],[-.305,.044,.044],[-.27,.048,.046],[-.23,.055,.054],[-.167,.061,.059],[-.094,.054,.063],[-.022,.053,.062]].map(([y,w,d])=>[y,w*slim,d*slim]),20,y=>y<-.51?[palm,(-y-.51)*10,fore]:blend(fore,(-y-.24)*7.5))
    // wrist band and watch
    if(s<0){
      band(fore,black,-.26,.038,.033,.029)
      m.oval(fore,black,-.033,-.247,0,.012,.024,.023)
      m.oval(fore,base,-.043,-.247,0,.004,.018,.018)
    }
    m.loft(arm,base,[[-.194,.062,.064],[-.167,.064,.065],[-.121,.071,.075],[-.074,.077,.08],[-.018,.082,.087],[.027,.074,.083],[.051,.056,.064],[.062,.029,.046],[.065,0,0]],28,y=>blend(chest,(y+.043)*7.25),wrinkle)
    band(arm,white,-.194,.068,.069,.023)
    band(arm,accent,-.167,.069,.07,.008)
    band(arm,base,-.193,.069,.07,.006)
    for(let i=-1;i<=1;i++)m.oval(arm,i===0?accent:white,s*.077,-.061,i*.012,.003,.017-.005*Math.abs(i),.003)
    // Palm axis points down locally; fingers curl around the underside of rim.
    m.loft(palm,skin,[[-.11,.014,.033],[-.091,.018,.041],[-.069,.023,.043],[-.032,.022,.035],[0,.025,.026],[.015,.024,.022]],16)
    for(let i=0;i<4;i++){
      const z=(i-1.5)*.019,l=.151-.005*(i-1)**2
      m.loft(palm,skin,[[-l-.009,0,0,z,-.044*s],[-l,.009,.009,z,-.043*s],[-l+.013,.01,.01,z,-.018*s],[-.106,.01,.01,z,-.002*s],[-.087,.009,.009,z,0]],9)
    }
    m.loft(palm,skin,[[-.099,0,0,-.021,-.064*s],[-.092,.01,.011,-.028,-.061*s],[-.072,.014,.014,-.037,-.041*s],[-.044,.017,.016,-.03,-.016*s],[-.023,.014,.015,-.015,0]],10)
    // Legs, cloth shorts, articulated knees and anatomical calves
    m.loft(thigh,skin,[[-.84,.026,.022],[-.78,.031,.028],[-.73,.031,.034,.004],[-.663,.045,.048,.013],[-.603,.056,.06,.015],[-.552,.059,.06,.015],[-.511,.055,.057,.011],[-.468,.05,.054,.004],[-.433,.055,.062,-.004],[-.413,.055,.063,-.005],[-.382,.059,.063],[-.346,.067,.072],[-.29,.078,.08],[-.21,.082,.086]],24,y=>blend(shin,(-y-.361)*7.45))
    m.loft(thigh,shorts,[[-.322,.091,.095],[-.311,.092,.096],[-.287,.09,.097],[-.251,.096,.098],[-.181,.097,.102],[-.095,.099,.108,.008],[-.031,.093,.118,.015],[.018,.078,.1,.018],[.067,.056,.082,.017]],28,y=>blend(hips,(y+.16)*5),wrinkle)
    band(thigh,tint(shorts,1.38),-.322,.093,.098,.011)
    m.oval(thigh,tint(shorts,1.42),s*.094,-.22,.002,.004,.082,.003)
    for(const i of [-1,1]){
      m.oval(thigh,tint(shorts,2.06),s*.093,-.249,i*.011,.004,.054,.002)
      m.oval(thigh,white,s*.087,-.269+i*.006,-.043,.004,.003,.014)
    }
    m.loft(shin,white,[[-.43,.036,.036],[-.37,.039,.038],[-.315,.037,.036,.001],[-.272,.042,.043,.005],[-.268,.041,.042,.005]],18)
    band(shin,base,-.29,.042,.044,.01,.005)
    band(shin,accent,-.303,.041,.043,.006,.005)
    // Shoes with tread, foam stack, toe box, heel clip, lacing & tongue
    for(const [col,y,h,w] of [[black,-.08,.009,.055],[white,-.071,.026,.056]]){
      m.loft(foot,col,[[y,0,0,-.058],[y,w,.148,-.058],[y+h,w,.149,-.058]],28,null,(x,y,z)=>[x*(1-z*1.22),y+.014*(Math.max(0,-z)/.15)**4,z])
    }
    m.loft(foot,base,[[-.046,.055,.147,-.058],[-.025,.053,.145,-.058],[-.006,.052,.134,-.053],[.009,.052,.098,-.024],[.045,.046,.064,.002],[.057,.035,.048,.007]],28,null,(x,y,z)=>[x*(1-z),y,z])
    m.oval(foot,accent,0,.016,.063,.03,.021,.011)
    m.oval(foot,base,0,.029,.068,.012,.027,.006)
    m.oval(foot,accent,0,.042,.073,.009,.003,.002)
    m.oval(foot,white,s*.049,-.015,-.063,.008,.013,.062)
    for(let i=0;i<5;i++)m.oval(foot,white,0,.004+.011*i,-.132+i*.02,.039,.004,.005,8)
  }
  const material=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.82,map:jersey(base,accent),side:T.DoubleSide})
  const mesh=new T.SkinnedMesh(m.geometry(),material)
  const bones=m.rest.map(p=>{const b=new T.Bone(); b.position.copy(p);mesh.add(b);return b})
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.boundingSphere=new T.Sphere(V(0,1,.65),2.5)
  return {mesh,bones,hips,chest,head,limbs,slim,stature}
}
