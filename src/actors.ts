import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from './surfaces.ts'
import { ground, randomSequence, shore } from './island.ts'
import { coachwork, trafficGeometry } from './coachwork.ts'
import { Suspension } from './suspension.ts'

export type VehicleKind = 'coupe' | 'suv' | 'sedan' | 'pickup' | 'van'
export type AnimalKind = 'tortoise' | 'deer' | 'bird' | 'dog'
export type VehicleRig = {
  root: T.Group
  lampMount: T.Group
  paint: T.MeshPhysicalMaterial
  setHeadlights(on: boolean): void
  dispose(): void
  animate(speed: number, turn: number, brake: boolean, dt: number): void
}

const pi = Math.PI
const surface = (color: number, roughness = .78, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })

const glassMat = surface(0x243e52, .105, .48)
const vertexMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .08 })
const trafficMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .3 })

let contactShadowMat: T.MeshBasicMaterial | null = null

function add(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function joint(parent: T.Object3D, x: number, y: number, z = 0) {
  const group = new T.Group()
  parent.add(group)
  group.position.set(x, y, z)
  return group
}

// Smooth cross-section lofts. A ring is [height, half-width, half-depth, depth offset].
type Ring = [number, number, number, number?]
function loft(rings: Ring[], exponent = 1, n = 40) {
  const positions: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), exponent)
  rings.forEach(([y, w, d, z = 0], i) => {
    for (let j = 0; j <= n; j++) {
      const a = (j * 2 * pi) / n - pi / 2
      positions.push(w * curve(Math.cos(a)), y, z + d * curve(Math.sin(a)))
      uv.push(j / n, i / (rings.length - 1))
      const k = i * (n + 1) + j
      if (i && j) indices.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1)
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function contact(parent: T.Group, w: number, d: number) {
  if (!contactShadowMat) {
    const map = painted(128, 128, c => {
      const gradient = c.createRadialGradient(64, 64, 8, 64, 64, 64)
      gradient.addColorStop(0, '#0e0606bd')
      gradient.addColorStop(.6, '#0e060675')
      gradient.addColorStop(1, '#0e060600')
      c.fillStyle = gradient
      c.fillRect(0, 0, 128, 128)
    })
    contactShadowMat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  }
  const plane = add(parent, new T.PlaneGeometry(w, d).rotateX(-pi / 2), contactShadowMat, 0, .028, 0)
  plane.castShadow = false
  plane.receiveShadow = false
}

function plateMaterial(plateCode: string, rear: boolean) {
  const map = painted(256, 96, c => {
      c.fillStyle = rear ? '#f2c318' : '#f5f7fa'
      c.fillRect(0, 0, 256, 96)
      c.strokeStyle = '#1b202b'
      c.lineWidth = 6
      c.strokeRect(4, 4, 248, 88)
      c.fillStyle = rear ? '#8c221d' : '#1b4178'
      c.font = 'bold 16px sans-serif'
      c.textAlign = 'center'
      c.fillText('MAURITIUS', 128, 23)
      c.fillStyle = '#141923'
      c.font = 'bold 42px monospace'
      c.fillText(plateCode, 128, 73)
  })
  return new T.MeshBasicMaterial({ map })
}

function part(
  pieces: T.BufferGeometry[],
  raw: T.BufferGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  const g = raw.index ? raw.toNonIndexed() : raw.clone()
  g.deleteAttribute('uv')
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
  }
  if (!g.attributes.normal) g.computeVertexNormals()
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  if (x || y || z) g.translate(x, y, z)
  const count = g.attributes.position.count
  const values = new Float32Array(count * 3)
  const tint = new T.Color(color)
  for (let i = 0; i < values.length; i += 3) {
    values[i] = tint.r
    values[i + 1] = tint.g
    values[i + 2] = tint.b
  }
  g.setAttribute('color', new T.Float32BufferAttribute(values, 3))
  pieces.push(g)
}

function buildMergedMesh(pieces: T.BufferGeometry[], mat: T.Material = vertexMat) {
  const merged = mergeGeometries(pieces, false)
  const mesh = new T.Mesh(merged ?? new T.BufferGeometry(), mat)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function addPlates(body: T.Object3D, plateCode: string, frontY: number, frontZ: number, rearY: number, rearZ: number, rearX = 0) {
  const front = add(body, new T.PlaneGeometry(.46, .172), plateMaterial(plateCode, false), 0, frontY, frontZ)
  front.rotation.y = pi
  front.castShadow = false
  const rear = add(body, new T.PlaneGeometry(.46, .172), plateMaterial(plateCode, true), rearX, rearY, rearZ)
  rear.castShadow = false
}

const defaultVehiclePaint: Record<VehicleKind, number> = {
  coupe: 0xef3b21,
  suv: 0x2c5c4f,
  sedan: 0x23496d,
  pickup: 0xc24e27,
  van: 0xeae5d9,
}

export function createVehicle(kind: VehicleKind, plateCode = '1968 MR 26'): VehicleRig {
  const root = new T.Group()
  const body = joint(root, 0, 0)
  const paint = new T.MeshPhysicalMaterial({
    color: defaultVehiclePaint[kind],
    roughness: .22,
    metalness: .46,
    clearcoat: 1,
    clearcoatRoughness: .13,
  })
  const headMat = new T.MeshBasicMaterial({ color: 0xe6e1cf })
  const tailMat = new T.MeshBasicMaterial({ color: 0xff3522 })
  const model = coachwork(kind)
  const { length, track, axle, radius: wheelRadius, belt } = model.spec
  contact(root, 3.3, length * 2.75)
  add(body, model.shell, paint)
  add(body, model.windows, glassMat)
  add(body, model.details, trafficMat)
  add(body, model.head, headMat).castShadow = false
  add(body, model.tail, tailMat).castShadow = false
  addPlates(body, plateCode, belt * .47, -length - .035, belt * .51, length + .035)
  const lampMount = joint(body, 0, belt * .72, -length - .04)
  const suspension = new Suspension(track, axle, wheelRadius)
  const wheels = suspension.corners.map(({ x, z }) => {
    const wheel = add(root, model.wheel, trafficMat, x, wheelRadius, z)
    wheel.scale.x = Math.sign(x)
    wheel.rotation.order = 'YXZ'
    return wheel
  })

  return {
    root,
    lampMount,
    paint,
    dispose() {
      root.removeFromParent()
      // The body, glass and wheels are shared. Only the plates and shadow planes are unique.
      root.traverse(mesh => {
        if (!(mesh instanceof T.Mesh) || !(mesh.geometry instanceof T.PlaneGeometry)) return
        mesh.geometry.dispose()
        if (mesh.material === contactShadowMat) return
        mesh.material.map?.dispose()
        mesh.material.dispose()
      })
      headMat.dispose(); tailMat.dispose(); paint.dispose()
    },
    setHeadlights(on: boolean) {
      headMat.color.setHex(on ? 0xfffbe6 : 0xe6e1cf)
    },
    animate(speed: number, turn: number, brake: boolean, dt: number) {
      tailMat.color.setHex(brake ? 0xffb070 : 0xff3522)
      suspension.step(root.position.x, root.position.z, root.rotation.y, roadHeight, speed, turn, brake, dt)
      body.position.y = suspension.lift
      body.rotation.set(suspension.pitch, 0, suspension.roll)
      for (let i = 0; i < wheels.length; i++) {
        const wheel = wheels[i]
        wheel.position.y = wheelRadius + suspension.corners[i].height
        wheel.rotation.x -= (speed * dt) / wheelRadius
        wheel.rotation.y = wheel.position.z < 0 ? -turn * .42 : 0
      }
    },
  }
}

function roadHeight(x: number, z: number) {
  const beach = shore(x, z)
  return beach < 0 ? null : ground(x, z, beach)
}

export const coupe: () => VehicleRig = () => createVehicle('coupe')

// Single merged vertex-colored mesh per (kind, color) for low-draw-call traffic.
export function trafficVehicleMesh(kind: VehicleKind, color: number): T.Mesh {
  const mesh = new T.Mesh(trafficGeometry(kind, color), trafficMat)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

export const trafficMesh: (color: number) => T.Mesh = (color: number) => trafficVehicleMesh('coupe', color)

const skinPalette = [0x5d3924, 0x7c4d32, 0x9e6340, 0xb9774f, 0xd09269, 0xe1ad87]
const hairPalette = [0x171416, 0x261c18, 0x3b281e, 0x523624, 0x2e2d33]
const topPalette = [0x16808c, 0xe85d4a, 0xf2b138, 0x2d63a6, 0x459e68, 0xd94f7a, 0xf4f1e6, 0x7b56b3]
const bottomPalette = [0x25364a, 0xd4c29a, 0x3b4d3b, 0x454954, 0x8c6d4f, 0x1e2430]
const shoePalette = [0xf2efe4, 0x222630, 0x6e472b, 0x9c3328, 0x28557a]
const hatPalette = [0xe8d39e, 0xdcc084, 0x244c7a, 0xc94236, 0x2f6b55]
const bagPalette = [0x242833, 0x7d4c29, 0x235769, 0xa83e32, 0xd9c79e]

function ellipsoid(x: number, y: number, z: number) {
  return new T.SphereGeometry(1, 10, 7).scale(x, y, z)
}

export function createPedestrian(seed: number) {
  const rand = randomSequence((Math.imul(Math.floor(seed) + 97, 2654435761) >>> 0) || 1)
  const pick = (arr: number[]) => arr[Math.floor(rand() * arr.length) % arr.length]
  const skin = pick(skinPalette)
  const hair = pick(hairPalette)
  const top = pick(topPalette)
  const accent = pick(topPalette)
  const bottom = pick(bottomPalette)
  const shoe = pick(shoePalette)
  const hatCol = pick(hatPalette)
  const bagCol = pick(bagPalette)

  const styleRoll = rand()
  const sundress = styleRoll < .28
  const shorts = !sundress && styleRoll < .66
  const hatKind = Math.floor(rand() * 4) // 0 none, 1 sunhat, 2 cap (-Z visor), 3 hair bun (+Z)
  const bagKind = Math.floor(rand() * 3) // 0 none, 1 backpack (+Z), 2 side tote
  const scale = .94 + rand() * .11

  const root = new T.Group()
  contact(root, .86, .74)
  const bodyPivot = joint(root, 0, .88 * scale)
  bodyPivot.scale.setScalar(scale)

  // Merge by moving segment, not by fabric or facial feature.
  const torso = joint(bodyPivot, 0, 0)
  const torsoPieces: T.BufferGeometry[] = []
  part(torsoPieces, ellipsoid(.18, .126, .134), sundress ? top : bottom, 0, -.012, .01)
  part(
    torsoPieces,
    loft(
      [
        [-.047, .19, .148],
        [-.026, .192, .149],
        [.12, sundress ? .145 : .164, .122],
        [.32, .193, .139],
        [.425, .219, .127],
        [.48, .194, .106],
        [.518, .084, .078],
      ],
      .85,
      20,
    ),
    top,
  )
  part(torsoPieces, new T.CylinderGeometry(.077, .103, .029, 16), accent, 0, .518)
  if (!sundress) {
    if (rand() < .5) {
      part(torsoPieces, loft([[.294, .194, .14], [.34, .201, .14]], .85, 20), accent)
    } else {
      for (const s of [-1, 1]) {
        part(torsoPieces, new T.BoxGeometry(.062, .084, .018), accent, s * .053, .473, -.102, .39, 0, s * .4)
      }
      for (let i = 0; i < 4; i++) part(torsoPieces, new T.SphereGeometry(.007, 6, 4), 0xf8eed8, 0, .395 - i * .052, -.135)
    }
  }
  if (sundress) {
    // Flared Mauritian sundress skirt with hem trim
    part(
      torsoPieces,
      loft(
        [
          [-.35, .261, .256],
          [-.22, .235, .198],
          [-.03, .196, .154],
        ],
        .9,
        20,
      ),
      top,
      0,
      0,
      0,
    )
    part(torsoPieces, loft([[-.367, .268, .264], [-.337, .262, .255]], .9, 20), accent)
    part(torsoPieces, loft([[.09, .159, .133], [.13, .152, .127]], .85, 20), accent)
  }

  part(torsoPieces, new T.CylinderGeometry(.055, .066, .135, 12), skin, 0, .558)
  const head = joint(torso, 0, .667, -.014)
  const face: T.BufferGeometry[] = []
  part(face, loft([
    [-.102, 0, 0, -.058], [-.095, .036, .047, -.046],
    [-.064, .066 + rand() * .009, .081, -.022], [-.018, .089, .103, -.004],
    [.035, .091, .106], [.088, .083, .094], [.125, .04, .048],
  ], .88, 20), skin)
  const lips = new T.Color(skin).lerp(new T.Color(0x641f22), .58).getHex()
  part(face, ellipsoid(.014, .029, .015), skin, 0, -.009, -.106, .25)
  part(face, ellipsoid(.017, .011, .014), skin, 0, -.027, -.116)
  part(face, ellipsoid(.024, .006, .006), lips, 0, -.054, -.104)
  for (const s of [-1, 1]) {
    part(face, ellipsoid(.016, .029, .019), skin, s * .089, -.009, .004)
    part(face, ellipsoid(.018, .007, .006), 0xeee1cc, s * .035, .008, -.1, 0, -s * .32)
    part(face, ellipsoid(.006, .007, .004), 0x291d19, s * .035, .008, -.106)
    part(face, ellipsoid(.023, .004, .005), hair, s * .036, .026, -.1, 0, -s * .32, -s * .09)
  }
  part(face, ellipsoid(.099, .076, .112), hair, 0, .072, .008)
  part(face, ellipsoid(.091, .094, .074), hair, 0, .023, .045)
  if (hatKind === 1) {
    part(face, new T.CylinderGeometry(.21, .22, .014, 20), hatCol, 0, .073)
    part(face, new T.CylinderGeometry(.099, .115, .082, 16), hatCol, 0, .115)
    part(face, new T.CylinderGeometry(.114, .117, .02, 16), accent, 0, .09)
  } else if (hatKind === 2) {
    part(face, new T.SphereGeometry(1, 16, 8, 0, 2 * pi, 0, pi / 2).scale(.111, .099, .123), hatCol, 0, .058)
    part(face, ellipsoid(.089, .009, .073), hatCol, 0, .056, -.116, -.09)
  } else if (hatKind === 3) {
    part(face, new T.SphereGeometry(.061, 10, 8), hair, 0, .072, .118)
  } else {
    part(face, ellipsoid(.087, .036, .054), hair, .008, .094, -.064, 0, 0, .18)
  }
  head.add(buildMergedMesh(face))

  if (bagKind === 1) {
    // Backpack at +Z
    for (const s of [-1, 1]) part(torsoPieces, ellipsoid(.022, .181, .113), bagCol, s * .129, .332)
    part(torsoPieces, new T.BoxGeometry(.24, .3, .12), bagCol, 0, .27, .17)
    part(torsoPieces, new T.BoxGeometry(.18, .14, .04), 0x2c303a, 0, .22, .235)
  } else if (bagKind === 2) {
    // Shoulder tote bag
    part(torsoPieces, new T.BoxGeometry(.09, .24, .22), bagCol, .19, .09, .04)
    part(torsoPieces, ellipsoid(.017, .195, .09), bagCol, .17, .304, .03, 0, 0, .1)
  }

  torso.add(buildMergedMesh(torsoPieces))

  const segment = .4
  const limbs = [-1, 1].map(s => {
    const arm = joint(torso, s * .215, .429)
    const upper: T.BufferGeometry[] = []
    part(upper, ellipsoid(.054, .184, .058), skin, 0, -.158)
    if (!sundress) {
      part(upper, loft([[-.153, .067, .071], [-.05, .074, .08], [.02, .069, .07], [.069, 0, 0]], 1, 12), top)
      part(upper, new T.CylinderGeometry(.069, .068, .017, 12), accent, 0, -.15)
    } else part(upper, ellipsoid(.059, .073, .065), skin)
    arm.add(buildMergedMesh(upper))
    const elbow = joint(arm, 0, -.298)
    const lower: T.BufferGeometry[] = []
    part(lower, loft([[-.26, .029, .034], [-.077, .048, .051], [0, .042, .045], [.04, 0, 0]], 1, 12), skin)
    part(lower, ellipsoid(.031, .078, .043), skin, 0, -.306, -.007)
    part(lower, ellipsoid(.015, .038, .017), skin, -s * .019, -.297, -.042, .29)
    if (s < 0) part(lower, new T.CylinderGeometry(.038, .037, .022, 10), accent, 0, -.231)
    elbow.add(buildMergedMesh(lower))

    const hip = joint(bodyPivot, s * .093, 0)
    const knee = joint(hip, 0, -segment)
    const ankle = joint(knee, 0, -segment)
    const legColor = shorts || sundress ? skin : bottom
    const thigh: T.BufferGeometry[] = []
    part(thigh, loft([[-.425, .056, .059], [-.35, .067, .072], [-.13, .094, .107], [.018, .089, .105]], 1, 12), legColor)
    if (shorts) {
      part(thigh, loft([[-.29, .092, .098], [-.08, .102, .116], [.014, .094, .112]], .87, 12), bottom)
    }
    hip.add(buildMergedMesh(thigh))
    const calf: T.BufferGeometry[] = []
    const cuff = shorts || sundress ? .039 : .061
    part(calf, ellipsoid(.064, .069, .068), legColor)
    part(calf, loft([[-.402, cuff, cuff], [-.32, cuff, cuff, .009], [-.138, .069, .076, .016], [0, .061, .065]], 1, 12), legColor)
    knee.add(buildMergedMesh(calf))
    const foot: T.BufferGeometry[] = []
    part(foot, loft([[-.071, .066, .134, -.055], [-.042, .065, .129, -.055], [.017, .056, .072], [.03, .04, .049]], .7, 14), shoe)
    part(foot, new T.CylinderGeometry(1, 1, .023, 14).scale(.069, 1, .138), 0xf4f1e4, 0, -.0785, -.055)
    ankle.add(buildMergedMesh(foot))
    return { s, arm, elbow, hip, knee, ankle }
  })

  const offset = rand() * pi * 2
  const tempo = .89 + rand() * .23
  const handedness = rand() < .5 ? -1 : 1
  let phase = offset
  let motion = 0
  let alarm = 0
  return {
    root,
    animate(speed: number, scared: boolean, t: number, dt: number) {
      const blend = 1 - Math.exp(-12 * dt)
      motion += (Math.min(1, speed / .95) - motion) * blend
      alarm += (Number(scared) - alarm) * blend
      const reach = (.245 + .076 * alarm) * motion
      phase += dt * speed * pi / (2 * scale * (.245 + .076 * alarm))
      const clock = t * tempo + offset
      const idle = 1 - motion
      const breath = Math.sin(clock * 2.1)
      const glance = idle * Math.sin(clock * .83) ** 5
      const gesture = idle * Math.max(0, Math.cos(clock * .62)) ** 10
      const swing = Math.cos(phase) * motion
      const shift = .027 * idle * Math.sin(clock * .73) - .019 * motion * Math.sin(phase)
      const height = .79 - (.043 + .025 * alarm) * swing * swing
      bodyPivot.position.set(shift * scale, (height + .09) * scale, 0)
      torso.scale.y = 1 + breath * .006
      torso.rotation.set(-.02 - .04 * motion - .13 * alarm, .115 * swing + .09 * glance, shift * 1.5)
      head.rotation.set(.025 + .12 * alarm + .023 * breath - .12 * gesture, .37 * glance - .085 * swing, -.04 * glance)
      for (const { s, arm, elbow, hip, knee, ankle } of limbs) {
        // Linear stance travels backwards at ground speed. Ease the returning foot forward.
        const cycle = (phase / pi + (s < 0 ? 1 : 0)) % 2
        const lift = cycle > 1 ? Math.sin((cycle - 1) * pi) : 0
        const forward = reach * (cycle <= 1 ? 1 - 2 * cycle : Math.cos(cycle * pi)) + s * .044 * idle
        const drop = height - lift * motion * (.084 + .099 * alarm)
        // Equal-length thigh/shin solve, with the planted sole level under lateral weight shifts.
        const vertical = Math.hypot(drop, shift)
        const bend = Math.acos(Math.min(1, Math.hypot(vertical, forward) / (2 * segment)))
        const pitch = Math.atan2(forward, vertical) + bend
        const roll = -Math.atan2(shift, drop)
        hip.rotation.set(pitch, 0, roll, 'ZXY')
        knee.rotation.x = -2 * bend
        ankle.rotation.set(2 * bend - pitch - lift * motion * .25, 0, -roll)

        const wave = s === handedness ? gesture : 0
        arm.rotation.x = -.12 - s * swing * (.35 + .31 * alarm) + .026 * breath + .42 * wave
        arm.rotation.z = s * (.12 + .11 * alarm + .19 * wave + (bagKind === 2 && s > 0 ? .14 : 0))
        elbow.rotation.x = .23 + .21 * motion + .79 * alarm - .13 * s * swing + 1.14 * wave
      }
    },
  }
}

export function createAnimal(kind: AnimalKind, seed = 1) {
  const rand = randomSequence((Math.imul(Math.floor(seed) + 31, 2246822519) >>> 0) || 1)
  const root = new T.Group()
  let phase = rand() * pi * 2

  if (kind === 'tortoise') {
    // Aldabra giant tortoise (~1.05m): domed carapace, neck/head at -Z, 4 walking legs
    const scale = .86 + rand() * .08
    contact(root, .92 * scale, 1.12 * scale)
    const body = joint(root, 0, 0, 0)
    body.scale.setScalar(scale)

    const shellCol = [0x3d3a35, 0x47423a, 0x353632][Math.floor(rand() * 3) % 3]
    const scuteCol = 0x524c42
    const skinCol = 0x625d52

    const bodyPieces: T.BufferGeometry[] = []
    part(
      bodyPieces,
      loft(
        [
          [.15, .31, .43],
          [.22, .34, .46],
          [.38, .32, .42, .01],
          [.52, .24, .32, .02],
          [.58, .11, .16, .03],
          [.595, 0, 0, .03],
        ],
        .78,
        22,
      ),
      shellCol,
    )
    // Plastron underside & scute ridges + stubby tail at +Z
    part(bodyPieces, new T.BoxGeometry(.48, .06, .68), 0x7b715e, 0, .15, .01)
    for (let i = -1; i <= 1; i++) {
      part(bodyPieces, new T.SphereGeometry(1, 10, 8).scale(.13, .055, .12), scuteCol, 0, .56 - Math.abs(i) * .04, i * .19 + .02)
      for (const s of [-1, 1]) {
        part(bodyPieces, new T.SphereGeometry(1, 9, 7).scale(.1, .05, .11), scuteCol, s * .19, .46, i * .17 + .02)
      }
    }
    part(bodyPieces, new T.ConeGeometry(.042, .13, 8), skinCol, 0, .18, .48, pi * .42)
    body.add(buildMergedMesh(bodyPieces))

    const neckHead = joint(body, 0, .23, -.38)
    const headPieces: T.BufferGeometry[] = []
    part(headPieces, new T.CylinderGeometry(.052, .068, .22, 10), skinCol, 0, .05, -.09, -pi * .34)
    part(headPieces, new T.SphereGeometry(1, 10, 8).scale(.064, .058, .085), skinCol, 0, .1, -.2)
    for (const s of [-1, 1]) {
      part(headPieces, new T.SphereGeometry(.013, 6, 6), 0x111216, s * .048, .115, -.22)
    }
    neckHead.add(buildMergedMesh(headPieces))

    const legs: { pivot: T.Group; diag: number }[] = []
    for (const s of [-1, 1]) {
      for (const f of [-1, 1]) {
        const pivot = joint(body, s * .26, .21, f * .25)
        const legPieces: T.BufferGeometry[] = []
        part(legPieces, new T.CylinderGeometry(.068, .078, .21, 10), skinCol, 0, -.105, 0)
        part(legPieces, new T.BoxGeometry(.11, .03, .05), 0x9c927e, 0, -.195, -.055)
        pivot.add(buildMergedMesh(legPieces))
        legs.push({ pivot, diag: s * f })
      }
    }

    return {
      root,
      animate(speed: number, t: number, dt: number) {
        const stride = Math.min(speed / .65, 1)
        phase += dt * 4.2 * Math.max(stride, .05)
        body.position.y = stride * .014 * Math.abs(Math.sin(phase))
        body.rotation.z = Math.sin(phase) * .045 * stride
        neckHead.rotation.x = Math.sin(t * 1.1 + seed) * .08 - stride * .06
        neckHead.rotation.y = Math.sin(t * .7 + seed) * .12
        for (const { pivot, diag } of legs) {
          pivot.rotation.x = diag * Math.sin(phase) * .36 * stride
        }
      },
    }
  }

  if (kind === 'deer') {
    // Mauritian Rusa deer (~1.45m): russet coat, pale belly, neck/head/ears at -Z (+ antlers on even seeds)
    const hasAntlers = Math.floor(seed) % 2 === 0
    const coat = [0x8b4c28, 0x995730, 0x7d4322][Math.floor(rand() * 3) % 3]
    const belly = 0xd9c2a3
    const darkFur = 0x2b1f18
    const antlerCol = 0xe3d6bc

    contact(root, .82, 1.56)
    const body = joint(root, 0, .76, 0)

    const bodyPieces: T.BufferGeometry[] = []
    part(
      bodyPieces,
      loft(
        [
          [-.12, .15, .44],
          [-.04, .185, .48],
          [.08, .18, .47],
          [.15, .12, .41],
        ],
        .85,
        18,
      ),
      coat,
    )
    part(bodyPieces, new T.SphereGeometry(1, 12, 10).scale(.15, .07, .42), belly, 0, -.1, 0)
    // Bushy tail at +Z
    part(bodyPieces, new T.ConeGeometry(.048, .19, 8), coat, 0, .06, .51, pi * .72)
    part(bodyPieces, new T.SphereGeometry(.045, 8, 6), belly, 0, .02, .48)
    body.add(buildMergedMesh(bodyPieces))

    const neckHead = joint(body, 0, .11, -.39)
    const headPieces: T.BufferGeometry[] = []
    part(headPieces, new T.CylinderGeometry(.078, .115, .38, 10), coat, 0, .17, -.08, -.42)
    part(headPieces, new T.CylinderGeometry(.048, .068, .3, 8), belly, 0, .15, -.11, -.42)
    part(headPieces, new T.SphereGeometry(1, 12, 10).scale(.082, .085, .125), coat, 0, .36, -.19)
    part(headPieces, new T.CylinderGeometry(.038, .062, .16, 10), coat, 0, .33, -.3, pi / 2 + .18)
    part(headPieces, new T.SphereGeometry(.028, 8, 8), darkFur, 0, .315, -.385)
    for (const s of [-1, 1]) {
      part(headPieces, new T.SphereGeometry(.016, 6, 6), 0x141210, s * .068, .375, -.22)
      part(headPieces, new T.SphereGeometry(1, 8, 6).scale(.032, .095, .022), coat, s * .098, .43, -.14, -.18, 0, -s * .52)
      if (hasAntlers) {
        // Rusa 3-tine forked antlers
        part(headPieces, new T.CylinderGeometry(.012, .019, .28, 7), antlerCol, s * .075, .54, -.1, -.28, 0, -s * .28)
        part(headPieces, new T.ConeGeometry(.013, .16, 6), antlerCol, s * .12, .67, -.04, .18, 0, -s * .22)
        part(headPieces, new T.ConeGeometry(.011, .12, 6), antlerCol, s * .08, .55, -.2, -.85, 0, -s * .15)
        part(headPieces, new T.ConeGeometry(.011, .13, 6), antlerCol, s * .155, .62, -.09, -.2, 0, -s * .62)
      }
    }
    neckHead.add(buildMergedMesh(headPieces))

    const legs: { pivot: T.Group; front: boolean; s: number }[] = []
    for (const s of [-1, 1]) {
      for (const front of [true, false]) {
        const pivot = joint(body, s * (front ? .135 : .145), -.04, front ? -.33 : .33)
        const legPieces: T.BufferGeometry[] = []
        part(legPieces, new T.CylinderGeometry(front ? .058 : .072, .042, .36, 9), coat, 0, -.17, 0)
        part(legPieces, new T.CylinderGeometry(.036, .026, .35, 8), 0xa67852, 0, -.51, 0)
        part(legPieces, new T.BoxGeometry(.052, .055, .072), darkFur, 0, -.695, -.012)
        pivot.add(buildMergedMesh(legPieces))
        legs.push({ pivot, front, s })
      }
    }

    return {
      root,
      animate(speed: number, t: number, dt: number) {
        if (speed > 3) {
          // Bounding gallop
          const gallop = Math.min((speed - 2.5) / 5, 1)
          phase += dt * (9.5 + gallop * 3.5)
          const bound = Math.sin(phase)
          body.position.y = .76 + Math.max(0, bound) * .13 + .02
          body.rotation.x = bound * .14
          neckHead.rotation.x = .22 - bound * .12
          neckHead.rotation.y = 0
          for (const { pivot, front, s } of legs) {
            const offset = s > 0 ? .22 : 0
            pivot.rotation.x = front
              ? Math.sin(phase + offset) * .78
              : -Math.sin(phase + offset * .8) * .82
          }
        } else if (speed < .35) {
          // Idle & periodic grazing dip toward -Z grass
          const graze = Math.pow(Math.max(0, Math.sin(t * .72 + seed)), 2)
          body.position.y = .76
          body.rotation.x = -graze * .08
          neckHead.rotation.x = -graze * 1.12
          neckHead.rotation.y = (1 - graze) * Math.sin(t * .85 + seed) * .18
          for (const { pivot, front, s } of legs) {
            pivot.rotation.x = front && graze > .2 ? s * .06 : 0
          }
        } else {
          // Graceful walk / trot
          const stride = Math.min(speed / 3, 1)
          phase += dt * 7.2 * stride
          body.position.y = .76 + Math.abs(Math.sin(phase)) * .028 * stride
          body.rotation.x = 0
          neckHead.rotation.x = .06 * Math.sin(phase * 2) * stride
          neckHead.rotation.y = Math.sin(t * .9 + seed) * .08
          for (const { pivot, front, s } of legs) {
            const diag = (front ? 1 : -1) * s
            pivot.rotation.x = diag * Math.sin(phase) * .52 * stride
          }
        }
      },
    }
  }

  if (kind === 'bird') {
    // White-tailed tropicbird (Paille-en-queue): white body, black wing markings, orange beak at -Z, twin tail streamers at +Z
    const white = 0xf7f8fa
    const black = 0x171a21
    const beak = 0xf2741f
    const body = joint(root, 0, .24, 0)

    const bodyPieces: T.BufferGeometry[] = []
    part(
      bodyPieces,
      loft(
        [
          [-.05, .045, .17],
          [0, .085, .24],
          [.055, .068, .21],
          [.075, 0, 0],
        ],
        .85,
        16,
      ),
      white,
    )
    // Head (-Z), black eye crescents & bright coral-orange beak (-Z)
    part(bodyPieces, new T.SphereGeometry(1, 12, 10).scale(.066, .064, .085), white, 0, .038, -.22)
    for (const s of [-1, 1]) {
      part(bodyPieces, new T.BoxGeometry(.016, .018, .052), black, s * .058, .044, -.235)
      // Long twin white Paille-en-queue tail streamers (+Z)
      part(bodyPieces, new T.BoxGeometry(.014, .007, .58), white, s * .022, .018, .51, -.03, s * .045)
    }
    part(bodyPieces, new T.ConeGeometry(.024, .13, 8), beak, 0, .03, -.34, -pi / 2)
    // Tail fan base (+Z)
    part(bodyPieces, new T.BoxGeometry(.11, .014, .14), white, 0, .016, .24)
    body.add(buildMergedMesh(bodyPieces))

    const wings = [-1, 1].map(s => {
      const pivot = joint(body, s * .072, .035, -.03)
      const wingPieces: T.BufferGeometry[] = []
      // Inner white wing + signature black diagonal bar
      part(wingPieces, new T.BoxGeometry(.28, .016, .16), white, s * .14, 0, .01, 0, -s * .12)
      part(wingPieces, new T.BoxGeometry(.22, .02, .038), black, s * .15, .004, .015, 0, -s * .22)
      // Swept outer wing + black primary wingtips
      part(wingPieces, new T.BoxGeometry(.29, .012, .12), white, s * .39, 0, .065, 0, -s * .32)
      part(wingPieces, new T.BoxGeometry(.16, .014, .052), black, s * .44, .002, .042, 0, -s * .32)
      pivot.add(buildMergedMesh(wingPieces))
      return { s, pivot }
    })

    return {
      root,
      animate(speed: number, t: number, dt: number) {
        const glideMix = .5 + .5 * Math.sin(t * .75 + seed * 1.7)
        const flapAmp = .14 + (1 - glideMix * .78) * .58
        phase += dt * (7.2 + Math.min(speed, 10) * .35)
        const stroke = Math.sin(phase) * flapAmp + glideMix * .08
        body.position.y = .24 - Math.sin(phase) * flapAmp * .045 + Math.sin(t * 1.6 + seed) * .02
        body.rotation.z = Math.sin(t * .9 + seed) * .12
        for (const { s, pivot } of wings) {
          pivot.rotation.z = s * stroke
          pivot.rotation.x = .05 * Math.cos(phase)
        }
      },
    }
  }

  // 'dog': Coastal island dog (~0.78m): tan/spotted coat, collar, snout/ears at -Z, 4 trotting legs, wagging tail at +Z
  const coatPalette = [0xc58d52, 0xd9aa72, 0x9e6336, 0xe3d5be]
  const coat = coatPalette[Math.floor(rand() * coatPalette.length) % coatPalette.length]
  const spot = [0x4a3222, 0x2b2420, 0x7a4928][Math.floor(rand() * 3) % 3]
  const collar = [0xd6362b, 0x1e6fa8, 0x258f6c, 0xe89b25][Math.floor(rand() * 4) % 4]
  const spotted = rand() < .55

  contact(root, .52, .88)
  const body = joint(root, 0, .36, 0)

  const bodyPieces: T.BufferGeometry[] = []
  part(
    bodyPieces,
    loft(
      [
        [-.065, .085, .24],
        [0, .108, .26],
        [.065, .095, .24],
        [.095, 0, 0],
      ],
      .85,
      16,
    ),
    coat,
  )
  if (spotted) {
    part(bodyPieces, new T.SphereGeometry(1, 10, 8).scale(.106, .062, .11), spot, .012, .042, .05)
    part(bodyPieces, new T.SphereGeometry(1, 8, 8).scale(.085, .055, .075), spot, -.025, .035, -.11)
  }
  // Neck, bright collar, head, snout & ears at -Z
  part(bodyPieces, new T.CylinderGeometry(.062, .078, .16, 10), coat, 0, .09, -.22, -.52)
  part(bodyPieces, new T.TorusGeometry(.068, .016, 8, 16), collar, 0, .075, -.21, pi / 2 - .52)
  part(bodyPieces, new T.SphereGeometry(1, 12, 10).scale(.078, .076, .092), coat, 0, .165, -.29)
  part(bodyPieces, new T.CylinderGeometry(.036, .054, .11, 10), coat, 0, .145, -.375, pi / 2 + .12)
  part(bodyPieces, new T.SphereGeometry(.02, 8, 8), 0x151518, 0, .15, -.43)
  for (const s of [-1, 1]) {
    part(bodyPieces, new T.SphereGeometry(.013, 6, 6), 0x141418, s * .048, .185, -.35)
    part(bodyPieces, new T.BoxGeometry(.038, .085, .052), spotted ? spot : coat, s * .068, .215, -.27, .24, 0, -s * .35)
  }
  body.add(buildMergedMesh(bodyPieces))

  const tail = joint(body, 0, .065, .245)
  const tailPieces: T.BufferGeometry[] = []
  part(tailPieces, new T.CylinderGeometry(.016, .028, .22, 8), spotted ? spot : coat, 0, .09, .065, .58)
  tail.add(buildMergedMesh(tailPieces))

  const legs: { pivot: T.Group; diag: number }[] = []
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) {
      const pivot = joint(body, s * .082, -.04, f * .185)
      const legPieces: T.BufferGeometry[] = []
      part(legPieces, new T.CylinderGeometry(.034, .025, .3, 9), coat, 0, -.15, 0)
      part(legPieces, new T.BoxGeometry(.048, .035, .07), 0xf0e9dc, 0, -.305, -.014)
      pivot.add(buildMergedMesh(legPieces))
      legs.push({ pivot, diag: s * f })
    }
  }

  return {
    root,
    animate(speed: number, t: number, dt: number) {
      const stride = Math.min(speed / 3.2, 1)
      phase += dt * (9.5 + stride * 4.5) * Math.max(stride, .08)
      body.position.y = .36 + Math.abs(Math.sin(phase)) * .026 * stride
      body.rotation.x = Math.sin(phase * 2) * .04 * stride
      tail.rotation.z = Math.sin(t * (9.5 + speed * 2.2) + seed) * .45
      for (const { pivot, diag } of legs) {
        pivot.rotation.x = diag * Math.sin(phase) * .62 * stride
      }
    },
  }
}
