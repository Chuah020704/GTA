import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { WATER_LEVEL, type landscape } from './surfaces.ts'

type Lighting = ReturnType<typeof landscape>

// A small, periodic value-noise volume. Hardware trilinear filtering interpolates all eight corners.
function mistNoise() {
  const data = new Uint8Array(32 ** 3)
  let seed = 137
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const tex = new T.Data3DTexture(data, 32, 32, 32)
  tex.format = T.RedFormat
  tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

const fragmentShader = `
  varying vec2 vUv;
  uniform sampler2D frame, zBuffer;
  uniform sampler3D noiseMap;
  uniform sampler2DShadow sunDepth;
  uniform bool shadows;
  uniform mat4 invProjection, eyeToWorld, eyeToPrevious, shadowVP;
  uniform vec3 air, lightColor, lightDir;
  uniform float clockTime, density, shutter, sharpDepth;
  uniform vec2 size;

  vec3 viewPosition(vec2 uv, float z) {
    vec4 p = invProjection * vec4(uv * 2. - 1., z * 2. - 1., 1.);
    return p.xyz / p.w;
  }

  vec3 motion(vec3 eye) {
    vec3 color = texture2D(frame, vUv).rgb;
    // Protect the entire chase-camera foreground, including transparent vehicle windows.
    float amount = shutter * smoothstep(sharpDepth, sharpDepth + 5., -eye.z);
    if (amount <= 0.) return color;
    vec4 prev = eyeToPrevious * vec4(eye, 1.);
    if (prev.w <= 0.) return color;
    vec2 pixels = (.5 + .5 * prev.xy / prev.w - vUv) * size * amount;
    float span = length(pixels);
    if (span < .65) return color;
    vec2 delta = pixels * min(1., 20. / span) / size;
    float total = 1.;
    for (int i = 1; i <= 6; ++i) {
      vec2 uv = vUv + delta * (float(i) / 6.);
      float depth = -viewPosition(uv, texture2D(zBuffer, uv).r).z;
      float weight = step(sharpDepth, depth) * (1. - smoothstep(.08, .32, abs(depth + eye.z) / -eye.z));
      color += texture2D(frame, uv).rgb * weight;
      total += weight;
    }
    return color / total;
  }

  float visibility(vec3 p) {
    if (!shadows) return 1.;
    vec3 uvz = (shadowVP * vec4(p, 1.)).xyz;
    vec3 edge = min(uvz, 1. - uvz);
    float fade = smoothstep(0., .065, min(edge.x, min(edge.y, edge.z)));
    if (fade <= 0.) return 1.;
    return mix(1., texture(sunDepth, uvz - vec3(0., 0., .0005)), fade);
  }

  void main() {
    vec3 eye = viewPosition(vUv, texture2D(zBuffer, vUv).r);
    vec3 base = motion(eye);
    vec3 ray = mat3(eyeToWorld) * normalize(eye);
    float limit = min(length(eye), 420.);
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005838))));
    // Forward-biased Henyey-Greenstein single scattering, g = 0.6.
    float phase = .64 / pow(max(.16, 1.36 - 1.2 * dot(ray, lightDir)), 1.5);
    vec3 source = lightColor * (.066 + .046 * phase);
    vec3 scatter = vec3(0.);
    float trans = 1.;
    float start = 0.;
    for (int i = 0; i < STEPS; ++i) {
      // Quadratic spacing concentrates samples inside the local shadow frustum.
      float f = float(i + 1) / float(STEPS);
      float endDist = limit * f * f;
      vec3 p = eyeToWorld[3].xyz + ray * mix(start, endDist, jitter);
      float height = exp(-max(p.y + 1.57, 0.) * .042);
      vec3 wind = vec3(.85, 0., .33) * clockTime;
      float n = texture(noiseMap, (p + wind) * vec3(.0013, .003, .0013)).r;
      float extinction = density * height * (.12 + .88 * n * n);
      float absorbed = 1. - exp(-extinction * (endDist - start));
      scatter += trans * absorbed * (air * .78 + source * visibility(p));
      trans *= 1. - absorbed;
      start = endDist;
    }
    gl_FragColor = vec4(base * trans + scatter, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

/** Construct once after landscape(); call render after lighting and instead of renderer.render. */
export function createEffects(renderer: T.WebGLRenderer, scene: T.Scene, lighting: Lighting) {
  const { compact, sea, seaUniforms: water, sun, shell, fog } = lighting
  const quality = new URLSearchParams(location.search).get('effects')
  if (quality === 'low' || (compact && quality !== 'full')) {
    return {
      full: false,
      render(camera: T.PerspectiveCamera, _speed: number, _dt: number) { renderer.render(scene, camera) },
      resetBlur() {},
      dispose() {},
    }
  }

  const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType
  const mirror = new T.WebGLRenderTarget(1, 1, { type })
  const frame = new T.WebGLRenderTarget(1, 1, { type, depthTexture: new T.DepthTexture(1, 1) })
  const reflected = new T.PerspectiveCamera()
  const plane = new T.Plane(), clip = new T.Vector4(), corner = new T.Vector4()
  const forward = new T.Vector3(), skyCenter = new T.Vector3()
  const previous = new T.Matrix4(), size = new T.Vector2()
  let history = false

  function reflect(camera: T.PerspectiveCamera) {
    water.reflected.value = false
    reflected.position.setFromMatrixPosition(camera.matrixWorld)
    if (!sea.visible || reflected.position.y <= WATER_LEVEL + .01) return
    reflected.position.y = 2 * WATER_LEVEL - reflected.position.y
    forward.set(0, 0, -1).transformDirection(camera.matrixWorld)
    forward.y *= -1
    reflected.up.set(0, 1, 0).transformDirection(camera.matrixWorld)
    reflected.up.y *= -1
    reflected.lookAt(forward.add(reflected.position))
    reflected.far = camera.far
    reflected.near = camera.near
    reflected.updateMatrixWorld()

    // Replace the near plane with world y = WATER_LEVEL (oblique perspective clipping).
    plane.setComponents(0, 1, 0, -WATER_LEVEL).applyMatrix4(reflected.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const projection = reflected.projectionMatrix.copy(camera.projectionMatrix)
    const e = projection.elements
    e[8] *= -1
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(reflected.projectionMatrixInverse.copy(projection).invert())
    const extent = clip.dot(corner)
    if (extent <= .0001) return
    clip.multiplyScalar(2 / extent)
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w
    reflected.projectionMatrixInverse.copy(projection).invert()
    water.mirrorVP.value.multiplyMatrices(projection, reflected.matrixWorldInverse)

    const auto = renderer.shadowMap.autoUpdate
    skyCenter.copy(shell.position)
    try {
      sea.visible = false
      shell.position.copy(reflected.position)
      // Reuse the previous shadow map after the first frame.
      if (sun.shadow.map) renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(mirror)
      renderer.render(scene, reflected)
      water.mirror.value = mirror.texture
      water.reflected.value = true
    } finally {
      renderer.shadowMap.autoUpdate = auto
      shell.position.copy(skyCenter)
      sea.visible = true
    }
  }

  const uniforms = {
    frame: { value: frame.texture }, zBuffer: { value: frame.depthTexture },
    noiseMap: { value: mistNoise() }, sunDepth: { value: null as T.DepthTexture | null },
    shadows: { value: false }, shadowVP: { value: sun.shadow.matrix },
    invProjection: { value: new T.Matrix4() }, eyeToWorld: { value: new T.Matrix4() },
    eyeToPrevious: { value: new T.Matrix4() }, size: { value: size },
    air: { value: fog.color }, lightColor: { value: new T.Color() }, lightDir: water.uSunDir,
    clockTime: water.time, density: { value: 0 }, shutter: { value: 0 }, sharpDepth: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms, defines: { STEPS: compact ? 8 : 16 }, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader,
  })
  const quad = new FullScreenQuad(material)

  function render(camera: T.PerspectiveCamera, speed: number, dt: number) {
    renderer.getDrawingBufferSize(size)
    const scale = compact ? Math.min(1, Math.sqrt(480000 / Math.max(1, size.x * size.y))) : 1
    size.multiplyScalar(scale).floor().max(newSizeMin)
    if (frame.width !== size.x || frame.height !== size.y) {
      history = false
      frame.setSize(size.x, size.y)
      const ratio = Math.min(.5, (compact ? 320 : 768) / Math.max(size.x, size.y))
      mirror.setSize(Math.max(1, Math.round(size.x * ratio)), Math.max(1, Math.round(size.y * ratio)))
    }
    camera.updateWorldMatrix(true, false)
    const output = renderer.getRenderTarget()
    try {
      reflect(camera)
      renderer.setRenderTarget(frame)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(output)
    }
    const depth = sun.shadow.map?.depthTexture
    uniforms.sunDepth.value = renderer.shadowMap.enabled && depth?.compareFunction != null ? depth : null
    uniforms.shadows.value = !!uniforms.sunDepth.value
    uniforms.density.value = fog.density * 1.25
    uniforms.lightColor.value.copy(sun.color).multiplyScalar(sun.intensity)
    uniforms.invProjection.value.copy(camera.projectionMatrixInverse)
    uniforms.eyeToWorld.value.copy(camera.matrixWorld)
    uniforms.eyeToPrevious.value.multiplyMatrices(previous, camera.matrixWorld)
    uniforms.sharpDepth.value = camera.position.distanceTo(sun.target.position) + 4.5
    uniforms.shutter.value = history && dt > 0 ? T.MathUtils.smoothstep(Math.abs(speed), 3, 30) * Math.min(1, .018 / dt) : 0
    quad.render(renderer)
    previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    history = true
  }

  function dispose() {
    water.reflected.value = false
    water.mirror.value = null
    mirror.dispose(); frame.dispose(); uniforms.noiseMap.value.dispose()
    material.dispose(); quad.dispose()
  }
  return { full: true, render, resetBlur() { history = false }, dispose }
}

const newSizeMin = new T.Vector2(1, 1)