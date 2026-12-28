// All dimensions are metres. A plant's collision capsules and its visible
// branches come from the same seed and the same skeleton.
import * as T from 'three';
import { rng, canvasTexture } from './botany.js';
const v=(...xyz)=>new T.Vector3(...xyz), up=v(0,1,0), tau=Math.PI*2;
const C=h=>new T.Color(h), randColor=(r,colors)=>C(colors[Math.floor(r()*colors.length)]);
const direction=(a,y=0)=>v(Math.cos(a),y,Math.sin(a));
const step=(o,a,k,h)=>o.clone().add(v(Math.cos(a)*k,h,Math.sin(a)*k));

class Shape {
  constructor() {
    this.pos=[]; this.uv=[]; this.norm=[]; this.tint=[]; this.bend=[]; this.index=[];
    this.collisions=[]; this.branches=[]; this.sprays=[];
  }
  vertex(p,n,c,t,u,w,b=0) {
    this.pos.push(...p); this.norm.push(...n); this.tint.push(c.r,c.g,c.b);
    this.uv.push(((t%4)+.009+.982*u)/4,(3-(t>>2)+.009+.982*w)/4);
    this.bend.push(b);
  }
  finish() {
    const g=new T.BufferGeometry();
    const attr=(name,arr,n)=>g.setAttribute(name,new T.Float32BufferAttribute(arr,n));
    attr('position',this.pos,3); attr('normal',this.norm,3); attr('color',this.tint,3);
    attr('uv',this.uv,2); attr('flex',this.bend,1);
    g.setIndex(this.index);
    return g;
  }
  // Splitting trunks are constructed from successively smaller bark-covered
  // spans. Uneven radial lobes extend down to the root flare.
  stem(a,b,r,R,color,kind='branch',t=0,N=5) {
    const axis=b.clone().sub(a).normalize();
    const x=v().crossVectors(axis,Math.abs(axis.y)>.9?v(0,0,1):up).normalize();
    const y=v().crossVectors(axis,x).normalize();
    const offset=this.pos.length/3, striation=t===1?14:6;
    for(let i=0;i<=N;i++) {
      const angle=i/N*tau;
      const normal=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y,Math.sin(angle));
      const lobe=1+.072*Math.cos(angle*5)+.06*Math.cos(angle*3);
      const c=color.clone().multiplyScalar(.94+.12*Math.sin(angle*striation));
      const bottom=a.clone().addScaledVector(normal,r*lobe).addScaledVector(axis,-r*.32);
      const top=b.clone().addScaledVector(normal,R*lobe).addScaledVector(axis,R*.32);
      if(kind==='trunk' && a.y<.6) c.multiplyScalar(.47);
      this.vertex(bottom,normal,c,t,i/N,0);
      this.vertex(top,normal,color,t,i/N,1);
      if(i<N) {
        const k=offset+i*2; this.index.push(k,k+2,k+1,k+2,k+3,k+1);
      }
    }
    if(kind && r>.021) this.collisions.push({a,b,r:Math.max((r+R)*.5,r*.7),kind});
    if(r>.037) this.branches.push({a,b,r,R,color});
  }
  // Cutouts have rounded lighting normals, independent of the quad face.
  spray(a,b,w,across,t,c,flex=.06,tip=1.25,roll=0) {
    const i=this.pos.length/3;
    const side=direction(across,roll).normalize().multiplyScalar(w*.5);
    const n=b.clone().sub(a);
    n.y=Math.max(.8,n.y*.25+n.length()*.9);
    const n1=n.clone().addScaledVector(side,-.65).normalize();
    const n2=n.clone().addScaledVector(side,.65).normalize();
    const d=c.clone().multiplyScalar(tip);
    this.vertex(a.clone().sub(side),n1,c,t,0,0,0);
    this.vertex(a.clone().add(side),n2,c,t,1,0,0);
    this.vertex(b.clone().add(side),n2,d,t,1,1,flex);
    this.vertex(b.clone().sub(side),n1,d,t,0,1,flex);
    this.index.push(i,i+1,i+2,i+2,i+3,i);
    if(w>.5) this.sprays.push({a,b,w,t,c});
  }
}

function oak(g,R,birch,season,jungle) {
  const H=birch?14:jungle?20:11+4*R();
  const wood=birch?C(0xfff7e5):C(0xa69583),t=birch?1:0;
  const radius=birch?.18:.31+R()*.17;
  const leaf=season==='Autumn'?randColor(R,[0xee7624,0xca4423,0xf2bb2b,0xda8123,0xdb992d]):
    season==='Spring'?randColor(R,[0xbcda62,0xe59eac,0x99c948]):
    birch?C(0xb0c745):jungle?C(0x60a84c):randColor(R,[0x819d36,0x99ac3a,0x6b9c38,0x84ac39]);
  const wiggle=birch?.23:.52;
  let a=v(0,-.39,0),A=R()*tau,thick=radius*1.52;
  for(let j=0;j<11;j++) {
    const h=[.56,2.46,3.8,5.1,6.3,7.5,8.4,9.6,10.4,11.1,11.97][j]*H/12;
    const b=step(a,A,R()*wiggle*(j<2?.38:1),h-a.y);
    const end=radius*(1-j/11);
    g.stem(a,b,thick,end,wood,'trunk',t,j<4?10:6);
    a=b; thick=end; A+=1.8+R()*1.15;
    if(j===0) {
      for(let k=0;k<6;k++) {
        const angle=tau*(k+R()*.68)/6;
        const mid=step(v(),angle,radius*1.87,.105), toe=step(v(),angle+.18,1.4+R()*.77,-.21);
        g.stem(a,mid,radius*.45,radius*.28,wood,'root',t);
        g.stem(mid,toe,radius*.28,.017,wood,'root',t);
      }
      continue;
    }
    const count=j===1?1:2;
    for(let k=0;k<count;k++) {
      const az=A+k*3.12+R()*.56;
      const len=(birch?2.45:jungle?5:4.3)*(1.12-.9*(j/11)**3)*(.68+R()*.51);
      const base=radius*(.44-.25*j/11)*(k?.75:1);
      const elbow=step(b,az,len*.54,len*(.19+R()*.38));
      g.stem(b,elbow,base,base*.68,wood,'branch',t,6);
      for(let p=-1;p<=1;p+=1) {
        const heading=az+p*(.75+R()*.34);
        const tip=step(elbow,heading,len*.54,len*(p===0?.22:.36)*(.48+R()));
        g.stem(elbow,tip,base*.65,base*.15,wood,'branch',t,4);
        if(season==='Winter'&&R()>.36) continue;
        const color=leaf.clone().multiplyScalar((.59+j*.05)*(.82+R()*.46));
        const span=(birch?1.76:2.81)*(.74+R()*.45);
        for(let f=0;f<4;f++) {
          const dir=heading+f*1.75+R()*.5;
          const first=tip.clone().lerp(elbow,f===0?.76:.35*R());
          const dh=f===0?.85:f===1?.39:(birch?-.72:-.4)*R();
          const last=step(first,dir,span*(f===0?.37:.82),span*dh);
          g.spray(first,last,span*(f===0?1.25:.92),dir+1.57,4,
            season==='Winter'?C(0xced9d1):color,.11,.96+j*.05,(R()-.5)*1.7);
        }
        if(jungle && R()<.24) {
          const d=tip.clone(); d.y=Math.max(.66,tip.y-3-R()*6);
          g.spray(tip,d,1.64,heading,13,C(0x70a141),.16,.78);
          g.collisions.push({a:tip,b:d,r:.17,kind:'leaves'});
        }
        g.collisions.push({a:tip,b:tip,r:span*.61,kind:'leaves'});
      }
    }
  }
}

function conifer(g,R,winter,dead) {
  const bark=C(dead?0xc5b59e:0x9d846d),base=.23+R()*.16,lean=R()*.9-.45;
  const leaf=randColor(R,[0x507b3c,0x61883c,0x56804c,0x447b4e,0x638440]);
  const crown=R()*3.9+2.34,span=2.8+R()*1.8;
  const axis=y=>v(lean*y/19,y,Math.sin(y*.36)*.163);
  for(let j=0;j<8;j++) {
    const y=[-.35,.55,3.5,6,9,12,15,17.5,19.8];
    const W=h=>base*(1-h/20);
    g.stem(axis(y[j]),axis(y[j+1]),W(y[j])*(j===0?1.7:1),W(y[j+1]),bark,'trunk',0,j<4?10:6);
  }
  for(let k=0;k<5;k++) {
    const angle=tau*(k+R())/5;
    g.stem(axis(.49),step(v(),angle,1.1+R()*.51,-.27),.17,.044,bark,'root');
  }
  for(let k=0;k<8;k++) {
    const y=1.54+R()*(crown+1);
    g.stem(axis(y),step(axis(y),R()*tau,.26+R()*1.17,R()-.22),.046,.012,bark);
  }
  const layers=13;
  for(let j=0;j<layers;j++) {
    const f=j/layers,y=crown+(19.35-crown)*f;
    const N=j===layers-1?4:5;
    for(let k=0;k<N;k++) {
      if(R()<.12) continue;
      const az=j*1.68+(k+R()*.33)*tau/N;
      const reach=span*(.77+.39*R())*(1-f*.87);
      const a=axis(y+R()*.66);
      const b=step(a,az,reach*.67,reach*(-.29+R()*.38)+.33*f);
      const tip=step(b,az,reach*.41,.29+.65*f);
      g.stem(a,b,.027+.069*(1-f),.027,bark,'branch',0,4);
      if(dead) continue;
      g.stem(b,tip,.026,.006,bark,'branch',0,3);
      const color=leaf.clone().multiplyScalar((.8+f*.39)*(.72+R()*.5));
      g.spray(a,tip,reach*1.16,az+1.57,5,color,.085,1.37,(R()-.5)*.83);
      for(let p=-1;p<=1;p+=2) {
        const dir=az+p*.68;
        const start=a.clone().lerp(b,.28+R()*.37);
        const last=step(start,dir,reach*.63,-.34-reach*.19+f*.51);
        g.spray(start,last,reach*.72,dir+1.57,5,color,.088,1.22,p*.61);
      }
      const lift=step(b,az,reach*.47,.86+.36*f);
      g.spray(b,lift,reach*.91,az+1.57,5,winter?C(0xf4f8ff):color,.064,1.52);
      if(winter) {
        const e=a.clone(),snow=tip.clone(); e.y+=.13; snow.y+=.14;
        g.spray(e,snow,reach*1.21,az+1.57,5,C(0xecf6ff),.066);
      }
      g.collisions.push({a:b,b:tip,r:reach*.19,kind:'leaves'});
    }
  }
  if(!dead) for(let j=0;j<7;j++) {
    g.spray(axis(18.47),step(axis(18.47),j,.21+.54*R(),.7+.43*R()),.68,j+1.57,5,winter?C(0xffffff):leaf,.13);
  }
}

function palm(g,R) {
  const wood=C(0xb59b77),lean=2.2*R()+.5;
  let base=v(0,-.3,0);
  for(let j=1;j<=9;j++) {
    const end=v(lean*Math.sin(j*.25),j*1.29,0);
    g.stem(base,end,.31-.009*j,.28-.009*j,wood,'trunk',3,8);
    base=end;
  }
  for(let j=0;j<21;j++) {
    const a=j*2.39996,w=3.3+R()*1.1,h=j/4.2-.4;
    const tip=step(base,a,w*(1-j*.015),h-2.15);
    const mid=step(base,a,w*.55,h*.55);
    g.stem(base,mid,.075,.033,C(0x899441));
    const color=C(0x7db046).multiplyScalar(.64+R()*.42);
    g.spray(base,mid,1.41,a+1.57,7,color,.08);
    g.spray(mid,tip,1.98,a+1.57,7,color,.15);
    g.collisions.push({a:mid,b:tip,r:.53,kind:'leaves'});
  }
}

function cactus(g,R) {
  const color=C(0x62924e);
  g.stem(v(0,-.32,0),v(0,4,0),.235,.212,color,'trunk',11,10);
  g.stem(v(0,4,0),v(0,4.2,0),.212,.018,color,'trunk',11,10);
  for(let j=0;j<3;j++) {
    const y=1+R()*1.73,dir=j*2.5;
    const a=v(0,y,0),b=step(a,dir,.61,.11),c=step(b,dir,.12,.22);
    const d=step(c,dir,.04,R()*1.23+.38);
    g.stem(a,b,.165,.153,color,'branch',11,7); g.stem(b,c,.153,.149,color,'branch',11,7);
    g.stem(c,d,.149,.13,color,'branch',11,7); g.stem(d,step(d,dir,0,.17),.13,.019,color,'branch',11,7);
  }
}

function rock(g,R,desert,winter) {
  const geo=new T.IcosahedronGeometry(1,1);
  const pos=geo.attributes.position;
  const distort=p=>{
    const u=1+.102*Math.sin(p.x*8+p.y*4)+.083*Math.cos(p.z*7+p.x*3);
    p.multiplyScalar(u); p.y*=.86; return p;
  };
  for(let j=0;j<pos.count;j+=3) {
    const tri=[0,1,2].map(k=>distort(v().fromBufferAttribute(pos,j+k)));
    const n=new T.Triangle(...tri).getNormal(v());
    const color=C(desert?0xd58259:winter&&n.y>.28?0xffffff:0xa7a397);
    if(!desert && !winter && n.y>.43 && R()<.79) color.set(0x79834b);
    for(let k=0;k<3;k++) {
      const p=tri[k];
      const q=n.clone().lerp(p.clone().normalize(),.59).normalize();
      g.vertex(p,q,color.clone().multiplyScalar((.82+p.y*.41)*(.94+R()*.14)),
        2,k===0?0:k===1?1:.47,k===2?1:0);
    }
    g.index.push(j,j+1,j+2);
  }
  geo.dispose();
  g.collisions.push({a:v(0,-.06,0),b:v(0,-.06,0),r:.9,kind:'rock'});
}

function fallen(g) {
  const a=v(-2.1,.145,0),b=v(2.1,.165,0);
  g.stem(a,b,.305,.209,C(0x8d775a),'log',0,9);
  const top=a.clone(); top.y+=.185;
  const end=b.clone(); end.y+=.18;
  g.stem(top,end,.14,.08,C(0x788e48),'',14,7);
  for(const p of [a,b]) {
    const tip=p.clone(); tip.x+=Math.sign(p.x)*.027;
    g.stem(p,tip,p===a?.3:.21,.0001,C(0xe8bc88),'',0,9);
  }
  g.stem(v(.26,.18,0),v(.71,.78,-.3),.103,.047,C(0x947d61),'log');
}

function undergrowth(g,species,R) {
  if(species==='fern' || species==='shrub') {
    const shrub=species==='shrub';
    for(let i=0;i<16;i++) {
      const a=2.399*i;
      const reach=(shrub?1.06:.71)*(1-i*.043);
      const end=step(v(),a,reach,(shrub?.49:.17)+i*.029+R()*.18);
      const col=C(shrub?0x8ca43c:0x7eaf43).multiplyScalar(.68+R()*.45);
      g.spray(v(0,-.05,0),end,shrub?.92:.35,a+1.57,shrub?4:6,col,.054,1.38,R()*.74-.37);
    }
  } else if(species==='reed') {
    for(let i=0;i<3;i++) {
      const a=i*2.094;
      g.spray(v(0,-.06,0),step(v(),a,.08,.76),.62,a+1.57,8,C(0xbec166),.095,1.5);
      const p=step(v(),a,.22,.84+R()*.39);
      g.stem(v(),p,.012,.009,C(0xa5b143),'',15,3);
      g.stem(p,step(p,a,.03,.17),.026,.02,C(0x783e1c),'',15,4);
    }
  } else if(species==='leaves') {
    g.spray(v(0,0,-.31),v(0,.022,.31),.68,0,12,C(0xeed49e),.015);
  } else if(species==='lawn') {
    for(let i=0;i<2;i++) {
      const a=i*Math.PI*.5;
      g.spray(v(0,-.013,0),step(v(),a,.005,.164),.62,a+1.57,10,C(0xeafecb),.023,1.37);
    }
  } else if(species==='debris') {
    for(let i=0;i<6;i++) {
      const a=2.399*i,b=step(v(),a,.37*R(),.012);
      const s=.1+R()*.18;
      const top=b.clone(); top.y+=s;
      g.stem(b,top,.022,.017,C(0xd7cca4),'',15,5);
      g.stem(top,step(top,a,0,.074),s*.42,.027,C(i%2?0xed6727:0xc39954),'',15,7);
    }
  } else {
    const flowers=species==='flowers';
    for(let i=0;i<3;i++) {
      const a=i*2.094;
      g.spray(v(0,-.04,0),step(v(),a,.067,flowers?.69:.5),flowers?.56:.43,a+1.57,flowers?9:8,
        C(flowers?0x849249:0xb1c665),.044,1.56);
    }
  }
}

export function specimen(species,variant,season,desert) {
  const g=new Shape(),R=rng(216+variant*8549);
  switch(species) {
    case 'oak': case 'birch': case 'jungle':
      oak(g,R,species==='birch',season,species==='jungle'); break;
    case 'fir': case 'dead': conifer(g,R,season==='Winter',species==='dead'); break;
    case 'palm': palm(g,R); break;
    case 'cactus': cactus(g,R); break;
    case 'stone': rock(g,R,desert,season==='Winter'); break;
    case 'log': fallen(g); break;
    default: undergrowth(g,species,R);
  }
  return {mesh:g.finish(),capsules:g.collisions,stems:g.branches,sprays:g.sprays};
}

// The distant cross-cards are projections of the actual branch prototypes.
// Use two axes to preserve their silhouettes during camera rotation.
export function impostors(models,atlas) {
  const canvas=document.createElement('canvas'),w=256,h=512;
  canvas.width=w*models.length; canvas.height=h;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  const source=document.createElement('canvas'),tile=112;
  source.width=source.height=tile*4;
  source.getContext('2d',{willReadFrequently:true}).drawImage(atlas.image,0,0,source.width,source.height);
  for(let i=0;i<models.length;i++) {
    const m=models[i],g=m.mesh;
    g.computeBoundingBox();
    const b=g.boundingBox;
    const x=Math.max(1,Math.abs(b.min.x),Math.abs(b.max.x),Math.abs(b.min.z),Math.abs(b.max.z));
    const H=b.max.y+.25;
    c.save(); c.translate(w*(i+.5),h-2); c.scale((w-4)/(2*x),-(h-4)/H);
    for(const {a,b,r,R,color} of m.stems) {
      c.fillStyle='#'+color.getHexString(); c.beginPath();
      c.moveTo(a.x-r,a.y); c.lineTo(b.x-R,b.y); c.lineTo(b.x+R,b.y);
      c.lineTo(a.x+r,a.y); c.fill();
    }
    for(const {a,b,w,t} of m.sprays) {
      if(w<.95 && t===4)continue;
      const dx=b.x-a.x,dy=b.y-a.y;
      c.save(); c.translate(a.x,a.y); c.rotate(Math.atan2(dy,dx)-Math.PI*.5);
      c.scale(1,-1);
      const len=Math.max(Math.hypot(dx,dy),w*.31);
      c.drawImage(source,(t%4)*tile,Math.floor(t/4)*tile,tile,tile,-w*.5,-len,w,len);
      c.restore();
    }
    c.restore();
    // Tint greyscale foliage without tinting the woody trunk.
    const card=new Shape();
    for(let j=0;j<2;j++) {
      const side=direction(j*Math.PI*.5).multiplyScalar(x);
      const start=j*4;
      for(let k=0;k<4;k++) {
        const right=k===1||k===2,high=k>1;
        const p=side.clone().multiplyScalar(right?1:-1);
        p.y=high?H:0;
        const color=m.sprays.length?m.sprays[0].c.clone():C(0xe9e9e9);
        color.multiplyScalar(high?1.39:.72);
        card.vertex(p,up,color,0,0,0,high?.14:0);
        card.uv.splice(-2,2,(i+(right?.997:.003))/models.length,high?.998:.002);
      }
      card.index.push(start,start+1,start+2,start+2,start+3,start);
    }
    m.distant=card.finish();
  }
  return canvasTexture(canvas);
}

// Photograph each full-size 3D specimen into a transparent atlas in one GPU
// pass. This preserves the branch gaps, the root flare and the fine needles
// even when most of the landscape uses two crossed planes per tree.
export function photograph(renderer,models,atlas,quality) {
  const cell=[160,256,320,384,448][quality];
  const rt=new T.WebGLRenderTarget(cell*models.length,cell*2,{
    minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true
  });
  const width=models.length*2;
  const camera=new T.OrthographicCamera(0,width,4,0,.01,80);
  camera.position.z=32;
  const scene=new T.Scene();
  const leaves=new T.MeshLambertMaterial({
    map:atlas,vertexColors:true,side:T.DoubleSide,alphaTest:.4
  });
  leaves.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;');
  };
  const light=new T.DirectionalLight(0xfffbe7,2.07);
  light.position.set(-.8,.91,.32);
  scene.add(light,new T.HemisphereLight(0xf5faff,0xa4b885,1.46));
  models.forEach((m,i)=>{
    const g=m.mesh;
    g.computeBoundingBox();
    const b=g.boundingBox;
    const x=Math.max(1,Math.abs(b.min.x),Math.abs(b.max.x))*1.045;
    const H=b.max.y*1.035;
    const tree=new T.Mesh(g,leaves);
    tree.position.x=i*2+1;
    tree.scale.set(1/x,4/H,1/x);
    scene.add(tree);
    const card=new Shape();
    for(let j=0;j<2;j++) {
      const side=direction(j*Math.PI*.5).multiplyScalar(x);
      const start=j*4;
      for(let k=0;k<4;k++) {
        const right=k===1||k===2,high=k>1;
        const p=side.clone().multiplyScalar(right?1:-1);
        p.y=high?H:0;
        const color=new T.Color().setScalar(high?1.13:.63);
        card.vertex(p,up,color,0,0,0,high?.14:0);
        card.uv.splice(-2,2,(i+(right?.998:.002))/models.length,high?.999:.001);
      }
      card.index.push(start,start+1,start+2,start+2,start+3,start);
    }
    m.distant=card.finish();
  });
  const previous=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0,0);
    renderer.clear();
    renderer.render(scene,camera);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearColor(clear,alpha);
    leaves.dispose();
  }
  return rt;
}
