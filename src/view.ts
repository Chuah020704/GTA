import * as T from 'three'
import { buildCity } from './city.ts'
import {
  createAnimal,
  createPedestrian,
  createVehicle,
  trafficVehicleMesh,
  type VehicleRig,
} from './actors.ts'
import { landscape, materials, painted } from './surfaces.ts'
import { distance, ground, isWater, nearestRoad, obstacles, seaLevel, type Point } from './island.ts'
import { createEffects } from './effects.ts'
import { protagonist } from './protagonist.ts'
import { createVenues } from './venues.ts'
import { strangers, room } from './places.ts'
import { paints, type Game, type Pose, type VehicleKind } from './game.ts'

type VehicleSlot = {
  id: number
  kind: VehicleKind
  plate: string
  paintIndex: number
  headlights: boolean
  parkedReset: boolean
  rig: VehicleRig
}

type PedestrianRig = {
  root: T.Object3D
  animate: (speed: number, scared: boolean, t: number, dt: number) => void
}

type AnimalRig = {
  root: T.Object3D
  animate: (speed: number, t: number, dt: number) => void
}

function floor(p: Point) {
  if (isWater(p)) return seaLevel
  const r = nearestRoad(p).dist
  return ground(p.x, p.z) + (r > 7 && r < 12.2 ? 0.06 : 0.005)
}

function pose(o: T.Object3D, p: Pose) {
  o.position.set(p.x, floor(p), p.z)
  o.rotation.y = -p.yaw
}

export async function createView(canvas: HTMLCanvasElement) {
  const touch = matchMedia('(pointer:coarse)').matches
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, 0.075, 1700)
  const renderer = new T.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' })
  const gl = renderer.getContext()
  const dbg = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  const software = /SwiftShader|Software|llvmpipe/i.test(gpu)
  const compact = touch || software
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  let resolution = software ? 0.85 : touch ? 1 : Math.min(devicePixelRatio, 1.5)

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 1 ? 67 : 57
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(resolution, Math.sqrt(2350000 / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  addEventListener('resize', resize)
  resize()

  const tex = await materials(scene)
  const lighting = landscape(scene, tex, compact)
  const effects = createEffects(renderer, scene, lighting)
  canvas.dataset.effects = effects.full ? 'full' : 'low'
  const cull = buildCity(scene, tex, compact)
  const venues = createVenues(scene)

  const player = protagonist()
  scene.add(player.root)

  const locals = strangers.map((p, i) => {
    const rig = createPedestrian(360 + i)
    const map = painted(256, 80, ctx => {
      ctx.fillStyle = '#112038e6'
      ctx.beginPath(); ctx.roundRect(5, 4, 246, 68, 32); ctx.fill()
      ctx.fillStyle = '#e2baff'
      ctx.font = 'bold 40px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(p.name, 128, 52)
    })
    const tag = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
    tag.scale.set(1.18, .37, 1)
    tag.position.y = 2.08
    rig.root.add(tag)
    pose(rig.root, p)
    scene.add(rig.root)
    return { p, rig, tag }
  })

  // Share two real lights across all vehicles. Keep the shader light count constant.
  const headlights = [-1, 1].map(side => {
    const light = new T.SpotLight(0xfff3d6, 0, 43, .36, .75, 1.7)
    scene.add(light, light.target)
    return { light, side }
  })

  const vehicleSlots: VehicleSlot[] = []
  const trafficProtos = new Map<string, T.Mesh>()
  const trafficSlots: Array<{ key: string; mesh: T.Mesh }> = []
  const pedRigs: Array<PedestrianRig | undefined> = []
  const animalRigs: Array<AnimalRig | undefined> = []

  const gate = new T.Group()
  const ringMat = new T.MeshBasicMaterial({ color: 0xffbf30, side: T.DoubleSide })
  const ring = new T.Mesh(new T.RingGeometry(8.65, 9, 72).rotateX(-Math.PI / 2), ringMat)
  const curtainUniforms = {
    uColor: { value: new T.Color(0xffbf30) },
    uPulse: { value: 1 },
  }
  const curtain = new T.Mesh(
    new T.CylinderGeometry(9, 9, 1.8, 64, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: curtainUniforms,
      vertexShader: `varying float opacity;void main(){opacity=(1.-uv.y)*.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 uColor;uniform float uPulse;varying float opacity;void main(){gl_FragColor=vec4(uColor,opacity*uPulse);\n#include <colorspace_fragment>\n}`,
    }),
  )
  curtain.position.y = 0.9
  gate.add(ring, curtain)
  scene.add(gate)
  let lastGateColor = 0xffbf30

  const lookAt = new T.Vector3()
  const offset = new T.Vector3()
  const pin = new T.Vector3()
  const anchor = new T.Vector3()
  let lastMode = ''
  let arm = 0
  let t = 0
  let slowTime = 0

  function follow(g: Game, dt: number) {
    const { x, z } = g.focus
    const { yaw, pitch, driving } = g
    const inside = Boolean(g.interior)
    const mode = g.interior?.name ?? (driving ? `car-${g.activeVehicle}` : g.swimming ? 'swim' : 'walk')
    const cut = mode !== lastMode || Math.hypot(lookAt.x - x, lookAt.z - z) > 9
    if (cut) effects.resetBlur()
    lastMode = mode
    const largeVehicle = driving && (g.vehicleKind === 'suv' || g.vehicleKind === 'pickup' || g.vehicleKind === 'van')
    const shoulder = driving ? 0 : inside ? .38 : camera.aspect < 1 ? .72 : .49
    const baseDist = driving ? 7.75 * (largeVehicle ? 1.08 : 1) : inside ? 2.85 : g.swimming ? 3.7 : 4.1
    const dist = baseDist * (camera.aspect < 1 ? 1.31 : 1)
    const lookHeight = driving ? (largeVehicle ? 1.48 : 1.29) : g.swimming ? .45 : 1.42 + g.height * 0.55

    anchor.set(x + Math.cos(yaw) * shoulder, (inside ? 0 : floor(g.focus)) + lookHeight, z + Math.sin(yaw) * shoulder)
    lookAt.lerp(anchor, cut ? 1 : 1 - Math.exp(-(driving ? 22 : 15) * dt))
    offset.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))

    let length = dist
    for (let s = 0.4; s < dist; s += 0.27) {
      const u = lookAt.x + offset.x * s
      const v = lookAt.z + offset.z * s
      if (inside ? Math.abs(u) > room.halfWidth - .93 || Math.abs(v) > room.halfDepth - (v > 0 && Math.abs(u) < 1 ? .52 : .93)
        : obstacles.some((b) => Math.abs(b.x - u) < b.w / 2 + 0.21 && Math.abs(b.z - v) < b.d / 2 + 0.21)) {
        length = s - 0.18
        break
      }
    }
    arm = cut || length < arm ? length : T.MathUtils.damp(arm, length, 7, dt)
    camera.position.copy(lookAt).addScaledVector(offset, arm)
    if (inside) {
      camera.position.x = T.MathUtils.clamp(camera.position.x, -5.18, 5.18)
      camera.position.z = T.MathUtils.clamp(camera.position.z, -4.04, 4.48)
      camera.position.y = Math.min(3.5, camera.position.y)
    } else {
      camera.position.y = Math.max(seaLevel + .52, ground(camera.position.x, camera.position.z) + .45, camera.position.y)
    }
    if (!driving && arm < .75) player.root.visible = false
    camera.lookAt(lookAt)
  }

  return (game: Game, dt: number, braking: boolean): { left: number; top: number } | null => {
    t += dt
    if (dt > 0.041 && dt < 0.2) slowTime += dt
    else slowTime = Math.max(0, slowTime - dt * 0.5)
    if (slowTime > 3 && resolution > 0.75) {
      resolution = Math.max(0.75, resolution * 0.8)
      resize()
      slowTime = 0
    }

    const activeScene = game.interior ? venues.inside(game.interior, t) : scene
    if (player.root.parent !== activeScene) activeScene.add(player.root)
    player.root.visible = !game.driving
    if (player.root.visible) {
      const p = game.human
      player.root.position.set(p.x, game.interior ? 0 : floor(p) + game.height, p.z)
      player.root.rotation.y = -p.yaw
      player.animate(game.walking, game.height, t, dt, game.swimming)
    }
    follow(game, dt)
    if (game.interior) {
      renderer.render(activeScene, camera)
      return null
    }
    venues.outside(game.focus, game.isNight, t)
    for (const { rig, p, tag } of locals) {
      const d = distance(p, game.focus)
      rig.root.visible = d < 115
      tag.visible = d < 25 && !game.driving
      if (rig.root.visible) rig.animate(0, false, t, dt)
    }
    for (const { light } of headlights) light.intensity = 0

    while (vehicleSlots.length > game.vehicles.length) {
      const removed = vehicleSlots.pop()
      removed?.rig.dispose()
    }

    for (let i = 0; i < game.vehicles.length; i++) {
      const v = game.vehicles[i]!
      const isDriven = game.driving && i === game.activeVehicle
      const visible = isDriven || distance(game.focus, v) < 260
      let slot = vehicleSlots[i]
      if (!visible) {
        if (slot) slot.rig.root.visible = false
        continue
      }
      if (!slot || slot.id !== v.id || slot.kind !== v.kind || slot.plate !== v.plate) {
        slot?.rig.dispose()
        const rig = createVehicle(v.kind, v.plate)
        rig.paint.color.set(paints[v.paintIndex] ?? paints[0]!)
        rig.setHeadlights(false)
        pose(rig.root, v)
        rig.animate(0, 0, false, 0)
        scene.add(rig.root)
        slot = {
          id: v.id,
          kind: v.kind,
          plate: v.plate,
          paintIndex: v.paintIndex,
          headlights: false,
          parkedReset: true,
          rig,
        }
        vehicleSlots[i] = slot
      } else if (slot.paintIndex !== v.paintIndex) {
        slot.paintIndex = v.paintIndex
        slot.rig.paint.color.set(paints[v.paintIndex] ?? paints[0]!)
      }

      slot.rig.root.visible = true

      const lightsOn = isDriven && game.isNight
      if (slot.headlights !== lightsOn) {
        slot.headlights = lightsOn
        slot.rig.setHeadlights(lightsOn)
      }

      pose(slot.rig.root, v)
      const afloat = isWater(v)
      slot.rig.root.rotation.x = afloat ? Math.sin(t * 1.7 + i) * .021 : 0
      slot.rig.root.rotation.z = afloat ? Math.sin(t * 1.2 + i) * .028 : 0
      if (afloat) slot.rig.root.position.y += -.33 + Math.sin(t * 2.1 + i) * .045
      if (isDriven) {
        slot.rig.animate(game.speed, game.steering, braking, dt)
        if (lightsOn) {
          const { lampMount } = slot.rig
          headlights.forEach(({ light, side }) => {
            lampMount.localToWorld(light.position.set(side * .65, 0, 0))
            lampMount.localToWorld(light.target.position.set(side * 1.7, -1.6, -17))
            light.intensity = 215
          })
        }
        slot.parkedReset = false
      } else if (!slot.parkedReset) {
        slot.rig.animate(0, 0, false, 0)
        slot.parkedReset = true
      }
    }

    for (let i = 0; i < game.traffic.length; i++) {
      const p = game.traffic[i]!
      const key = `${p.kind}:${p.color}`
      let slot = trafficSlots[i]
      if (!slot || slot.key !== key) {
        if (slot) scene.remove(slot.mesh)
        let proto = trafficProtos.get(key)
        if (!proto) {
          const built: T.Mesh = trafficVehicleMesh(p.kind, p.color)
          trafficProtos.set(key, built)
          proto = built
        }
        const mesh = proto.clone()
        scene.add(mesh)
        slot = { key, mesh }
        trafficSlots[i] = slot
      }
      slot.mesh.visible = distance(game.focus, p) < 235
      if (slot.mesh.visible) {
        slot.mesh.position.set(p.x, floor(p), p.z)
        slot.mesh.rotation.y = -p.yaw
      }
    }

    for (let i = 0; i < game.pedestrians.length; i++) {
      const ped = game.pedestrians[i]!
      const near = distance(game.focus, ped) < 165
      let rig = pedRigs[i]
      if (!near) {
        if (rig) rig.root.visible = false
        continue
      }
      if (!rig) {
        const built: PedestrianRig = createPedestrian(ped.seed)
        scene.add(built.root)
        pedRigs[i] = built
        rig = built
      }
      rig.root.visible = true
      pose(rig.root, ped)
      rig.animate(ped.speed, ped.scared > 0, t, dt)
    }

    for (let i = 0; i < game.animals.length; i++) {
      const a = game.animals[i]!
      const maxDist = a.kind === 'bird' ? 290 : 195
      const near = distance(game.focus, a) < maxDist
      let rig = animalRigs[i]
      if (!near) {
        if (rig) rig.root.visible = false
        continue
      }
      if (!rig) {
        const built: AnimalRig = createAnimal(a.kind, a.seed)
        scene.add(built.root)
        animalRigs[i] = built
        rig = built
      }
      rig.root.visible = true
      rig.root.position.set(a.x, ground(a.x, a.z) + a.y + (a.y === 0 ? 0.01 : 0), a.z)
      rig.root.rotation.y = -a.yaw
      rig.root.rotation.z = a.kind === 'bird' ? Math.sin(t * 1.3 + a.seed) * 0.22 : 0
      rig.animate(a.speed, t, dt)
    }

    const step = game.currentStep
    gate.visible = Boolean(step)
    if (step) {
      const isFoot = step.mode === 'foot'
      const hex = isFoot ? 0x38e8b0 : 0xffbf30
      if (lastGateColor !== hex) {
        lastGateColor = hex
        ringMat.color.setHex(hex)
        curtainUniforms.uColor.value.setHex(hex)
      }
      curtainUniforms.uPulse.value = 0.88 + 0.12 * Math.sin(t * 3.4)
      const rScale = step.radius / 9
      gate.position.set(step.x, ground(step.x, step.z) + 0.09, step.z)
      gate.scale.set(rScale, isFoot ? 1.15 : 1, rScale)
    }

    cull(lookAt, game.isNight)
    lighting(t, lookAt, camera, game.dayTime)
    const pace = game.driving ? game.speed : game.walking
    const water = lighting.seaUniforms
    water.hull.value = game.inWater ? (game.driving ? 1.05 : .28) : 0
    water.wake.value.set(game.focus.x, game.focus.z, game.focus.yaw + (pace < 0 ? Math.PI : 0), Math.abs(pace))
    effects.render(camera, pace, dt)

    if (!game.target) return null
    const target = game.target
    const targetingVehicle = !game.driving && step?.mode === 'drive'
    pin.set(target.x, floor(target) + (targetingVehicle ? 1.88 : game.driving ? 4 : 2.35), target.z).project(camera)
    if (pin.z > 1 || pin.z < -1) return null
    return { left: (pin.x + 1) * 50, top: (1 - pin.y) * 50 }
  }
}