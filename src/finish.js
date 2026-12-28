// The WebGL scene remains visible and interactive until the optional WebGPU
// finish is ready. The input is already tone mapped and encoded for display.
const shader = /* wgsl */ `
struct Screen {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f
}

@vertex fn triangle(@builtin(vertex_index) index: u32) -> Screen {
  let p = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Screen(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}

@group(0) @binding(0) var linearSampler: sampler;
@group(0) @binding(1) var source: texture_2d<f32>;
@group(0) @binding(2) var glow: texture_2d<f32>;

fn rgb(uv: vec2f) -> vec3f {
  return textureSampleLevel(source, linearSampler, uv, 0.0).rgb;
}
fn luma(c: vec3f) -> f32 {
  return dot(c, vec3f(0.2126, 0.7152, 0.0722));
}
fn bright(c: vec3f) -> vec3f {
  return c * smoothstep(0.77, 0.99, luma(c));
}

// Extract light at a quarter of each dimension. Threshold before averaging
// to preserve small sun glints on the water and the metal chains.
@fragment fn highlights(in: Screen) -> @location(0) vec4f {
  let d = 1.0 / vec2f(textureDimensions(source));
  let q = vec2f(d.x, -d.y);
  let b = bright(rgb(in.uv - d)) + bright(rgb(in.uv + d)) +
          bright(rgb(in.uv - q)) + bright(rgb(in.uv + q));
  return vec4f(b * 0.25, 1.0);
}
fn halo(uv: vec2f) -> vec3f {
  return textureSampleLevel(glow, linearSampler, uv, 0.0).rgb;
}

@fragment fn finish(in: Screen) -> @location(0) vec4f {
  let uv = in.uv;
  let d = 1.0 / vec2f(textureDimensions(source));
  let unit = vec2f(0.0, 1.0);
  let c = rgb(uv);
  let n = rgb(uv - d * unit.xy);
  let s = rgb(uv + d * unit.xy);
  let e = rgb(uv + d * unit.yx);
  let w = rgb(uv - d * unit.yx);

  // Follow the edge tangent through high-contrast pixels. A bounded
  // unsharp mask restores detail in the lower-contrast grass and bark.
  let lo = min(c, min(min(n,s), min(w,e)));
  let hi = max(c, max(max(n,s), max(w,e)));
  let contrast = luma(hi - lo);
  let edge = smoothstep(0.12, 0.40, contrast);
  let gradient = vec2f(luma(e-w), luma(s-n));
  let tangent = vec2f(-gradient.y,gradient.x) / max(length(gradient), 0.035);
  let stepUV = d * tangent * 0.65;
  let filtered = (rgb(uv - stepUV) + rgb(uv + stepUV)) * 0.5;
  let detail = clamp((c - (n+s+e+w)*0.25)*0.27, vec3f(-0.028), vec3f(0.028));
  var lit = mix(c + detail, filtered, edge * 0.60);
  lit = clamp(lit, lo - 0.009, hi + 0.009);

  // A small S-curve preserves the black point and rolls off toward white.
  lit += 0.125 * lit * (1.0 - lit) * (lit - 0.46);
  let r = 1.4 / vec2f(textureDimensions(glow));
  let q = vec2f(r.x, -r.y);
  let bloom = 0.24 * halo(uv) +
              0.13 * (halo(uv-r*unit.xy) + halo(uv+r*unit.xy) +
                      halo(uv-r*unit.yx) + halo(uv+r*unit.yx)) +
              0.06 * (halo(uv-r) + halo(uv+r) + halo(uv-q) + halo(uv+q));
  lit += bloom * vec3f(0.125, 0.117, 0.103) * (1.0 - lit);
  return vec4f(lit, 1.0);
}
`

export function createFinish(canvas) {
  const fx = document.createElement('canvas')
  fx.id = 'fx'
  fx.hidden = true
  fx.setAttribute('aria-hidden', 'true')
  fx.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
  canvas.after(fx)

  let active = false,
    disposed = false,
    state = 'idle'
  let device, context, sampler, extract, combine
  let source, glow, brightView, passA, passB
  let width = 0,
    height = 0

  function release() {
    source?.destroy()
    glow?.destroy()
    source = glow = brightView = passA = passB = null
    width = height = 0
  }

  function stop() {
    fx.hidden = true
    state = 'fallback'
    release()
    context?.unconfigure()
    context = null
    device?.destroy()
    device = null
  }

  function fail(error) {
    if (disposed || state === 'fallback') return
    stop()
    if (error) console.warn('DISC WILD switched to WebGL 2.', error.message || error)
  }

  async function start() {
    state = 'starting'
    const adapter = await navigator.gpu?.requestAdapter()
    if (disposed) return
    if (!adapter) return fail()
    const gpu = await adapter.requestDevice()
    if (disposed) {
      gpu.destroy()
      return
    }
    device = gpu
    gpu.lost.then(fail)
    gpu.addEventListener('uncapturederror', (event) => fail(event.error))
    const format = navigator.gpu.getPreferredCanvasFormat()
    const module = gpu.createShaderModule({ code: shader, label: 'Woodland light' })
    const pipeline = (entryPoint, format) =>
      gpu.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module, entryPoint: 'triangle' },
        fragment: { module, entryPoint, targets: [{ format }] },
      })
    const results = await Promise.all([pipeline('highlights', 'rgba8unorm'), pipeline('finish', format)])
    if (disposed || state !== 'starting') return
    ;[extract, combine] = results
    sampler = gpu.createSampler({ magFilter: 'linear', minFilter: 'linear' })
    context = fx.getContext('webgpu')
    if (!context) return fail()
    context.configure({ device: gpu, format, alphaMode: 'opaque' })
    state = 'ready'
  }

  function resize(w, h) {
    release()
    width = fx.width = w
    height = fx.height = h
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT
    source = device.createTexture({
      size: [w, h],
      format: 'rgba8unorm',
      usage: usage | GPUTextureUsage.COPY_DST,
    })
    glow = device.createTexture({
      size: [Math.ceil(w / 4), Math.ceil(h / 4)],
      format: 'rgba8unorm',
      usage,
    })
    const raw = source.createView()
    brightView = glow.createView()
    const group = (pipeline, items) =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: items.map((resource, binding) => ({ binding, resource })),
      })
    passA = group(extract, [sampler, raw])
    passB = group(combine, [sampler, raw, brightView])
  }

  // Call synchronously after WebGLRenderer.render(), before the browser
  // composites and discards the WebGL drawing buffer. No CPU pixel readback.
  function draw(enabled) {
    if (disposed) return
    active = !!enabled
    if (!active || !canvas.width || !canvas.height) {
      if (source) release()
      fx.hidden = true
      return
    }
    if (state === 'idle') {
      start().catch(fail)
      return
    }
    if (state !== 'ready') return
    try {
      const limit = device.limits.maxTextureDimension2D
      if (canvas.width > limit || canvas.height > limit) return fail()
      if (width !== canvas.width || height !== canvas.height) resize(canvas.width, canvas.height)
      device.queue.copyExternalImageToTexture({ source: canvas }, { texture: source }, [width, height])
      const encoder = device.createCommandEncoder()
      const render = (view, pipeline, group) => {
        const pass = encoder.beginRenderPass({
          colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, group)
        pass.draw(3)
        pass.end()
      }
      render(brightView, extract, passA)
      render(context.getCurrentTexture().createView(), combine, passB)
      device.queue.submit([encoder.finish()])
      fx.hidden = false
    } catch (error) {
      fail(error)
    }
  }

  return {
    draw,
    get status() {
      if (!active || disposed) return 'WebGL 2'
      if (state === 'fallback') return 'WebGL 2 fallback'
      return fx.hidden ? 'Starting WebGPU' : 'WebGL 2 + WebGPU'
    },
    dispose() {
      if (disposed) return
      disposed = true
      stop()
      fx.remove()
    },
  }
}
