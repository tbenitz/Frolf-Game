import * as T from 'three'

// Cheap forward scattering through canopy openings. The beam bases follow
// the forest cells while the shafts tilt with the actual directional light.
export function canopyLight(parent, sun) {
  const uniforms = {
    ray: { value: new T.Vector3() },
    color: { value: new T.Color() },
    time: { value: 0 },
  }
  const geo = new T.PlaneGeometry(2, 1)
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec3 ray;
      varying vec2 beam;
      varying float fade;
      varying float seed;
      void main() {
        vec3 origin=instanceMatrix[3].xyz;
        vec3 view=cameraPosition-origin;
        vec3 side=normalize(cross(ray,view)+vec3(.0001,0.,0.));
        seed=origin.x*.431+origin.z*1.034;
        float t=uv.y;
        float reach=13.+4.*sin(seed);
        float radius=(1.9+.9*cos(seed))*(1.-t*.63);
        vec3 p=origin+ray*(t*reach)-vec3(0.,1.,0.)+side*position.x*radius;
        float len=length(view);
        fade=smoothstep(1.,7.,len)*(1.-smoothstep(20.,34.,len))
            *(.52+.48*max(0.,dot(ray,-normalize(view))));
        beam=vec2(position.x,t);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float time;
      varying vec2 beam;
      varying float fade;
      varying float seed;
      void main(){
        float t=beam.y;
        float across=beam.x+.018*sin(time+seed);
        float v=exp(-6.*across*across)+.44*exp(-112.*pow(abs(across-.44),2.))
                +.25*exp(-230.*pow(abs(across+.35),2.));
        float density=smoothstep(0.,.31,t)*(1.-smoothstep(.54,1.,t));
        gl_FragColor=vec4(color,v*fade*density);
      }`,
  })
  const mesh = new T.InstancedMesh(geo, mat, 96)
  mesh.count = 0
  mesh.frustumCulled = false
  parent.add(mesh)
  const matrix = new T.Matrix4()
  return {
    reset() {
      mesh.count = 0
      mesh.instanceMatrix.needsUpdate = true
    },
    add(x, y, z) {
      if (mesh.count < 96) mesh.setMatrixAt(mesh.count++, matrix.makeTranslation(x, y, z))
    },
    update(time) {
      const direction = uniforms.ray.value.subVectors(sun.position, sun.target.position).normalize()
      const warmth = 1 - Math.max(0.15, direction.y)
      mesh.visible = sun.intensity > 0.8 && mesh.count > 0
      uniforms.time.value = time
      uniforms.color.value.copy(sun.color).multiplyScalar((0.013 + 0.035 * warmth) * sun.intensity)
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
