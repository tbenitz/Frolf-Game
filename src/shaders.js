export const skyVS = `
varying vec3 ray;
void main(){
 ray=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
export const skyFS = `
varying vec3 ray;
uniform sampler2D panorama;
uniform vec3 sun, high, low, lightColor;
uniform float cloud, day, time;
void main(){
 vec3 n=normalize(ray);
 vec2 tc=vec2(atan(n.z,n.x)*.15915494+.5+time*.00055,asin(max(.015,n.y))*.31830989+.5);
 vec3 pic=texture2D(panorama,tc).rgb;
 float t=smoothstep(-.08,.56,n.y);
 vec3 c=mix(low,high,t);
 float clouds=smoothstep(.74,1.35,pic.r/(pic.b+.001)+pic.r*.095);
 c=mix(c,(pic*.38+c*.3+vec3(.4))*day,clouds*(1.-cloud*.6));
 c=mix(c,vec3(.62,.69,.73)*day,cloud*.87);
 float alignment=max(0.,dot(n,sun));
 c+=lightColor*day*(pow(alignment,10.)*.37+pow(alignment,120.)*2.+pow(alignment,16000.)*12.)*(1.-cloud);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export const waterVS = `
varying vec3 vWorld;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 vWorld=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
}`
export const waterFS = `
varying vec3 vWorld;
uniform float time, gust, ice, day;
uniform vec3 sun;
uniform sampler2D panorama, ripples;
void main(){
 vec2 uv=vWorld.xz;
 float t=time*gust*(1.-ice);
 vec2 nv=(texture2D(ripples,uv*.18+vec2(.01,.025)*t).rg+texture2D(ripples,uv*.07+vec2(-.012,.02)*t).rg-1.);
 vec3 view=normalize(vWorld-cameraPosition),N=normalize(vec3(nv.x*.27,1.,nv.y*.28));
 vec3 R=reflect(view,N);
 vec2 tc=vec2(atan(R.z,R.x)*.15915+.5,asin(abs(R.y))*.31831+.5);
 float f=.12+.66*pow(1.-max(0.,dot(-view,N)),3.);
 vec3 color=mix(vec3(.018,.145,.15),texture2D(panorama,tc).rgb*.44,f);
 color+=vec3(.84,.94,1.)*ice*.48;
 color+=pow(max(dot(R,sun),0.),280.)*vec3(7.,5.,3.);
 gl_FragColor=vec4(color*day,.92);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export function turfShader(s, maps) {
  Object.assign(s.uniforms, {
    duff: { value: maps[3] },
    barkN: { value: maps[4] },
    barkR: { value: maps[5] },
  })
  s.vertexShader =
    'attribute float dirt; varying float soil;\n' +
    s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsoil=dirt;')
  s.fragmentShader =
    'uniform sampler2D duff,barkN,barkR; varying float soil;\n' +
    s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
 vec3 blade=texture2D(map,vMapUv).rgb;
 vec3 ground=mix(blade*vec3(.98,1.94,.7),texture2D(duff,vMapUv*.88).rgb,soil);
 diffuseColor.rgb*=mix(ground,vec3(dot(ground,vec3(.32,.58,.1))),.21)*2.06;
 `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
 vec3 mapN=mix(texture2D(normalMap,vNormalMapUv).xyz,texture2D(barkN,vMapUv*.88).xyz,soil)*2.-1.;
 mapN.xy*=normalScale;
 normal=normalize(tbn*mapN);
 `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
 float roughnessFactor=roughness*mix(texture2D(roughnessMap,vMapUv).g,texture2D(barkR,vMapUv*.88).g,soil);
 `,
      )
}
