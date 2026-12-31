import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from './surfaces.ts'
import { randomSequence } from './island.ts'

export type VehicleKind = 'coupe' | 'suv' | 'sedan' | 'pickup' | 'van'
export type AnimalKind = 'tortoise' | 'deer' | 'bird' | 'dog'
export type VehicleRig = {
  root: T.Group
  paint: T.MeshPhysicalMaterial
  setHeadlights(on: boolean): void
  animate(speed: number, turn: number, brake: boolean, dt: number): void
}

const pi = Math.PI
const surface = (color: number, roughness = .78, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })

const dark = surface(0x161a23)
const trim = surface(0x232730, .66, .12)
const sole = surface(0xf6f3de)
const steel = surface(0xb9c4ce, .24, .84)
const rubber = surface(0x141419, .86, .04)
const glassMat = surface(0x152534, .12, .62)
const darkGlassMat = surface(0x0f1a24, .14, .58)
const amberMat = new T.MeshBasicMaterial({ color: 0xff9d2e })
const vertexMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .08 })
const trafficMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .3 })

let contactShadowMat: T.MeshBasicMaterial | null = null
let beamTexture: T.CanvasTexture | null = null
let shirtTexture: T.CanvasTexture | null = null
const plateMatCache = new Map<string, T.MeshBasicMaterial>()

function add(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function rounded(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = .02,
) {
  return add(parent, new RoundedBoxGeometry(w, h, d, 2, r), mat, x, y, z)
}
function oval(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return add(parent, new T.SphereGeometry(1, 16, 12).scale(w, h, d), mat, x, y, z)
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

function getBeamTexture() {
  if (!beamTexture) {
    beamTexture = painted(64, 128, c => {
      const g = c.createLinearGradient(0, 128, 0, 0)
      g.addColorStop(0, 'rgba(255,248,216,0.42)')
      g.addColorStop(.38, 'rgba(255,244,198,0.18)')
      g.addColorStop(1, 'rgba(255,244,198,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 128)
    })
  }
  return beamTexture
}

function plateMaterial(plateCode: string, rear: boolean) {
  const key = `${rear ? 'R' : 'F'}:${plateCode}`
  let mat = plateMatCache.get(key)
  if (!mat) {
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
    mat = new T.MeshBasicMaterial({ map })
    plateMatCache.set(key, mat)
  }
  return mat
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

export function person() {
  const root = new T.Group()
  const hips = joint(root, 0, .94)
  const torso = joint(hips, 0, .018)
  const skin = surface(0xb86f48)
  const hair = surface(0x201918)
  const jeans = surface(0x263444)
  const denim = surface(0x35485a)
  const cloth = surface(0xffffff)
  if (!shirtTexture) {
    const rand = randomSequence(509)
    shirtTexture = painted(768, 512, c => {
      c.fillStyle = '#19616a'
      c.fillRect(0, 0, 768, 512)
      for (let i = 0; i < 96; i++) {
        c.save()
        c.translate(rand() * 768, rand() * 512)
        c.rotate(rand() * 6.28)
        c.fillStyle = ['#4d9393', '#f0cb91', '#124453', '#72b2a4'][i % 4]
        for (let j = 0; j < 8; j++) {
          for (const s of [-1, 1]) {
            c.beginPath()
            c.ellipse(7 * s, j * 6, 12 - j * .77, 2.4, -s * .67, 0, Math.PI * 2)
            c.fill()
          }
        }
        c.restore()
      }
      for (let i = 0; i < 22000; i++) {
        c.fillStyle = i % 2 ? '#ffffff1d' : '#0000001d'
        c.fillRect(rand() * 768, rand() * 512, 2, 2)
      }
    })
  }
  cloth.map = shirtTexture
  contact(root, 1, .82)
  oval(hips, jeans, 0, -.024, 0, .188, .142, .143)
  add(
    torso,
    loft([
      [-.093, .193, .147],
      [-.072, .208, .15],
      [.04, .184, .142],
      [.13, .167, .134],
      [.26, .197, .139],
      [.39, .222, .147],
      [.47, .246, .13],
      [.516, .21, .105],
      [.55, .09, .085],
    ]),
    cloth,
  )
  oval(torso, skin, 0, .562, 0, .077, .116, .081)
  const head = joint(torso, 0, .668, -.013)
  add(
    head,
    loft([
      [-.102, .034, .053, -.045],
      [-.078, .069, .088, -.029],
      [-.026, .091, .105, -.005],
      [.065, .093, .11],
      [.121, .081, .094],
      [.15, .03, .052],
    ]),
    skin,
  )
  oval(head, hair, 0, .071, .026, .101, .1, .105)
  oval(head, hair, 0, .015, .072, .083, .079, .054)
  oval(head, skin, 0, -.015, -.108, .017, .029, .019)
  rounded(head, hair, 0, -.059, -.112, .053, .007, .007)
  rounded(head, dark, 0, .019, -.106, .174, .015, .01)
  for (let i = 0; i < 22; i++) {
    const t = i * 2.4
    const r = .075 * Math.sqrt(i / 22)
    oval(head, hair, r * Math.sin(t), .149 - r * .57, .005 + r * Math.cos(t), .039, .033, .042)
  }
  // Sling bag, adjustable strap, zip and woven label (+Z back).
  const strap = rounded(torso, dark, .012, .249, .148, .055, .656, .019)
  strap.rotation.z = -.64
  const bag = joint(torso, -.05, .16, .17)
  bag.rotation.z = -.38
  rounded(bag, dark, 0, 0, 0, .278, .16, .093, .034)
  rounded(bag, surface(0x30333c), 0, -.02, .04, .232, .093, .038)
  rounded(bag, steel, 0, .021, .065, .209, .005, .008)
  rounded(bag, surface(0xff9c32), -.065, -.016, .062, .043, .022, .007)
  const limbs = [-1, 1].map(s => {
    oval(head, skin, s * .093, -.003, .011, .019, .035, .023)
    rounded(head, dark, s * .045, .009, -.103, .078, .046, .018, .013)
    const arm = joint(torso, s * .219, .429)
    arm.rotation.z = s * .14
    oval(arm, skin, 0, -.165, 0, .063, .185, .065)
    add(
      arm,
      loft([
        [-.18, .079, .083],
        [-.163, .082, .084],
        [-.05, .083, .089],
        [.025, .078, .075],
        [.067, .054, .051],
        [.078, .005, .005],
      ]),
      cloth,
    )
    const elbow = joint(arm, 0, -.305)
    add(
      elbow,
      loft([
        [-.277, .037, .033],
        [-.224, .039, .043],
        [-.079, .06, .061],
        [.014, .052, .054],
      ]),
      skin,
    )
    oval(elbow, skin, 0, -.316, -.008, .041, .084, .058)
    oval(elbow, skin, -s * .027, -.301, -.052, .018, .044, .022)
    if (s < 0) rounded(elbow, dark, 0, -.239, 0, .091, .034, .089)
    const thigh = joint(hips, s * .096, -.031)
    add(
      thigh,
      loft([
        [-.45, .08, .079],
        [-.395, .082, .086],
        [-.31, .088, .092],
        [-.13, .111, .115],
        [.014, .103, .118],
      ]),
      jeans,
    )
    rounded(thigh, denim, 0, -.101, .105, .127, .131, .019)
    const shin = joint(thigh, 0, -.421)
    add(
      shin,
      loft([
        [-.385, .068, .069],
        [-.36, .072, .071],
        [-.334, .063, .064],
        [-.23, .07, .079, .012],
        [-.13, .083, .087, .012],
        [-.036, .079, .08],
        [.043, .081, .083],
      ]),
      jeans,
    )
    rounded(shin, sole, 0, -.426, -.053, .151, .097, .287, .038)
    rounded(shin, dark, 0, -.409, -.016, .15, .102, .219, .034)
    rounded(shin, sole, 0, -.456, -.054, .157, .045, .29)
    rounded(shin, sole, 0, -.402, .091, .093, .03, .01)
    return { s, thigh, shin, arm, elbow }
  })
  let phase = 0
  return {
    root,
    animate(speed: number, jump: number, t: number, dt: number) {
      const stride = Math.min(speed / 4, 1)
      const run = speed > 5 ? 1 : 0
      phase += dt * (8 + run * 4) * stride
      hips.position.y = .94 + stride * (.027 * Math.abs(Math.cos(phase)) - .026) + .003 * Math.sin(3 * t)
      torso.rotation.x = -.036 - stride * .1 - run * .11
      torso.rotation.y = Math.sin(phase) * stride * .12
      head.rotation.y = Math.sin(t * .81) * .075
      for (const { s, thigh, shin, arm, elbow } of limbs) {
        const f = s * Math.sin(phase) * stride
        thigh.rotation.x = f * (.56 + run * .31) + stride * .13 + jump * (.38 + s * .35)
        shin.rotation.x = -.055 - Math.max(0, s * Math.cos(phase)) * stride * (.75 + run * .55) - jump * .62
        arm.rotation.x = -f * (.51 + run * .32) - .12 + .031 * Math.sin(t * 3) + jump * s * .92
        elbow.rotation.x = .27 + stride * .41 + run * .73
      }
    },
  }
}

const coupeShellRings: Ring[] = [
  [.145, .81, 1.97],
  [.205, .957, 2.135],
  [.295, .984, 2.21],
  [.46, .987, 2.235],
  [.637, 1, 2.194, .04],
  [.717, .976, 2.093, .077],
  [.776, .917, 1.904, .146],
  [.822, .84, 1.53, .19],
  [.84, .68, 1.354, .198],
]
const coupeGlassRings: Ring[] = [
  [.748, .904, 1.583, .145],
  [.838, .876, 1.443, .158],
  [1.189, .717, .806, .14],
  [1.251, .68, .667, .16],
  [1.29, .544, .5, .16],
  [1.3, 0, 0, .16],
]

const sedanShellRings: Ring[] = [
  [.16, .82, 2.14],
  [.24, .92, 2.27],
  [.44, .945, 2.3],
  [.68, .94, 2.26, .02],
  [.82, .9, 2.16, .04],
  [.87, .84, 1.96, .05],
]
const sedanGlassRings: Ring[] = [
  [.83, .84, 1.24, .08],
  [.92, .81, 1.15, .09],
  [1.34, .69, .78, .12],
  [1.41, .63, .66, .13],
  [1.43, 0, 0, .13],
]

const suvLowerRings: Ring[] = [
  [.28, .86, 2.12],
  [.38, .95, 2.24],
  [.68, .97, 2.26],
  [.98, .95, 2.22, .03],
  [1.12, .91, 2.14, .05],
]
const suvCabinRings: Ring[] = [
  [1.08, .89, 1.56, .34],
  [1.46, .82, 1.44, .37],
  [1.77, .76, 1.34, .4],
  [1.82, 0, 0, .4],
]

const vanBodyRings: Ring[] = [
  [.21, .84, 2.22],
  [.32, .93, 2.35],
  [.75, .95, 2.37],
  [1.16, .94, 2.34, .04],
  [1.72, .88, 2.18, .14],
  [1.94, .8, 2.04, .18],
  [1.98, 0, 0, .18],
]

function addWheel(
  parent: T.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  spokes = 6,
  rugged = false,
) {
  const s = Math.sign(x) || 1
  const wheel = joint(parent, x, y, z)
  add(wheel, new T.CylinderGeometry(radius, radius, width, 32), rubber).rotation.z = pi / 2
  const rimR = radius * (rugged ? .61 : .68)
  add(wheel, new T.TorusGeometry(rimR, .019, 8, 28), steel, s * (width * .51)).rotation.y = pi / 2
  add(wheel, new T.CylinderGeometry(rimR * .92, rimR * .92, .012, 24), dark, s * (width * .49)).rotation.z = pi / 2
  for (let i = 0; i < spokes; i++) {
    rounded(wheel, steel, s * (width * .53), 0, 0, .022, rimR * 1.9, rugged ? .032 : .02, .008).rotation.x =
      (i * pi) / spokes
  }
  oval(wheel, dark, s * (width * .58), 0, 0, .022, .062, .062)
  return wheel
}

function addPlates(body: T.Object3D, plateCode: string, frontY: number, frontZ: number, rearY: number, rearZ: number, rearX = 0) {
  const front = add(body, new T.PlaneGeometry(.46, .172), plateMaterial(plateCode, false), 0, frontY, frontZ)
  front.rotation.y = pi
  front.castShadow = false
  const rear = add(body, new T.PlaneGeometry(.46, .172), plateMaterial(plateCode, true), rearX, rearY, rearZ)
  rear.castShadow = false
}

function addHeadlightBeams(body: T.Object3D, xAbs: number, y: number, z: number, length = 7.4, radius = .68) {
  const group = new T.Group()
  group.visible = false
  body.add(group)
  const coneGeo = new T.ConeGeometry(radius, length, 20, 1, true)
  coneGeo.translate(0, -length / 2, 0)
  coneGeo.scale(1.65, 1, .38)
  coneGeo.rotateX(pi / 2 - .038)
  const mat = new T.MeshBasicMaterial({
    map: getBeamTexture(),
    color: 0xfff6d6,
    transparent: true,
    opacity: .68,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  })
  for (const s of [-1, 1]) {
    const beam = new T.Mesh(coneGeo, mat)
    beam.position.set(s * xAbs, y, z)
    beam.castShadow = false
    beam.receiveShadow = false
    group.add(beam)
  }
  return group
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
  const wheels: T.Group[] = []
  let wheelRadius = .346
  let rollFactor = .0013
  let beams: T.Group

  if (kind === 'coupe') {
    contact(root, 3.2, 6.1)
    add(body, loft(coupeShellRings, .36), paint)
    add(body, loft(coupeGlassRings, .54), glassMat)
    rounded(body, paint, 0, 1.266, .16, 1.33, .089, 1.21, .044)
    rounded(body, dark, 0, .212, 0, 1.94, .185, 4.33, .079)
    rounded(body, paint, 0, .735, 1.66, 1.78, .119, .822, .058)
    rounded(body, dark, 0, .563, 2.192, 1.79, .164, .07)
    rounded(body, tailMat, 0, .597, 2.231, 1.69, .022, .008)
    rounded(body, dark, 0, .855, 2.005, 1.85, .052, .152)
    rounded(body, dark, 0, .33, -2.2, 1.18, .15, .09, .03)
    addPlates(body, plateCode, .36, -2.252, .413, 2.245)
    for (const s of [-1, 1]) {
      rounded(body, dark, s * .97, .225, 0, .09, .14, 2.34)
      rounded(body, dark, s * .69, .821, 2.005, .052, .105, .074)
      rounded(body, tailMat, s * .607, .576, 2.225, .446, .071, .022)
      rounded(body, headMat, s * .652, .6, -2.105, .486, .115, .127, .055)
      rounded(body, dark, s * .575, .36, -2.187, .464, .18, .124)
      rounded(body, paint, s * 1.026, .855, -.741, .259, .116, .173, .055)
      rounded(body, glassMat, s * 1.041, .859, -.652, .18, .066, .012)
      rounded(body, steel, s * .99, .674, .373, .015, .035, .201)
      rounded(body, paint, s * .787, 1.02, .445, .084, .538, .108).rotation.z = s * .376
      add(body, new T.CylinderGeometry(.083, .083, .19, 24), steel, .682 * s, .243, 2.194).rotation.x = pi / 2
      add(body, new T.CircleGeometry(.065, 24), dark, .682 * s, .243, 2.291)
      for (const end of [-1, 1]) {
        wheels.push(addWheel(root, s * .956, .346, end * 1.395, .347, .224, 6, false))
      }
    }
    beams = addHeadlightBeams(body, .65, .58, -2.16)
  } else if (kind === 'suv') {
    wheelRadius = .41
    rollFactor = .00165
    contact(root, 3.35, 6.2)
    add(body, loft(suvLowerRings, .26), paint)
    add(body, loft(suvCabinRings, .32), darkGlassMat)
    rounded(body, paint, 0, 1.805, .38, 1.54, .09, 2.66, .04)
    rounded(body, dark, 0, .33, 0, 1.86, .18, 4.36, .06)
    // Front safari grille & heavy matte-black bullbar (-Z)
    rounded(body, dark, 0, .79, -2.23, 1.32, .34, .09, .03)
    for (let i = -2; i <= 2; i++) rounded(body, steel, i * .22, .79, -2.275, .045, .26, .03, .01)
    rounded(body, dark, 0, .44, -2.28, 1.92, .22, .18, .05)
    rounded(body, trim, 0, .64, -2.35, 1.46, .065, .07, .03)
    rounded(body, trim, 0, .95, -2.34, 1.18, .06, .065, .03)
    for (const s of [-1, 1]) {
      rounded(body, trim, s * .56, .72, -2.34, .068, .54, .08, .03)
      rounded(body, headMat, s * .72, .81, -2.22, .34, .18, .1, .04)
      rounded(body, amberMat, s * .84, .62, -2.23, .16, .07, .08, .02)
      // Black off-road wheel arches & side running boards
      rounded(body, dark, s * .96, .56, -1.44, .18, .44, .96, .07)
      rounded(body, dark, s * .96, .56, 1.42, .18, .44, .96, .07)
      rounded(body, trim, s * .98, .31, 0, .14, .07, 1.94, .02)
      // Pillars, mirrors & door handles
      rounded(body, paint, s * .83, 1.44, -.98, .09, .68, .12).rotation.x = .28
      rounded(body, paint, s * .84, 1.45, .24, .08, .66, .11)
      rounded(body, paint, s * .83, 1.45, 1.66, .09, .66, .16)
      rounded(body, dark, s * 1.03, 1.15, -.84, .22, .15, .14, .04)
      rounded(body, steel, s * .97, .98, -.18, .02, .04, .18)
      rounded(body, steel, s * .97, .98, .68, .02, .04, .18)
      // Roof rack longitudinal rails
      rounded(body, dark, s * .68, 1.88, .42, .055, .075, 2.48, .02)
      // Rear vertical taillights (+Z)
      rounded(body, tailMat, s * .84, .92, 2.23, .18, .38, .07, .03)
      for (const end of [-1, 1]) {
        wheels.push(addWheel(root, s * .96, .41, end < 0 ? -1.44 : 1.42, .41, .26, 5, true))
      }
    }
    for (let i = 0; i < 4; i++) rounded(body, trim, 0, 1.91, -.52 + i * .62, 1.38, .036, .065, .015)
    // Rear bumper + tailgate spare wheel (+Z)
    rounded(body, dark, 0, .44, 2.26, 1.92, .22, .16, .05)
    const spare = joint(body, .24, 1.02, 2.31)
    add(spare, new T.CylinderGeometry(.39, .39, .24, 28), rubber).rotation.x = pi / 2
    add(spare, new T.CylinderGeometry(.26, .26, .255, 24), trim).rotation.x = pi / 2
    add(spare, new T.TorusGeometry(.25, .018, 8, 24), steel, 0, 0, .125)
    addPlates(body, plateCode, .44, -2.38, .72, 2.265, -.46)
    beams = addHeadlightBeams(body, .72, .8, -2.28)
  } else if (kind === 'sedan') {
    wheelRadius = .34
    rollFactor = .00135
    contact(root, 3.15, 6.2)
    add(body, loft(sedanShellRings, .3), paint)
    add(body, loft(sedanGlassRings, .42), glassMat)
    // Distinct hood, roof & trunk deck
    rounded(body, paint, 0, 1.405, .12, 1.3, .08, 1.42, .04)
    rounded(body, paint, 0, .86, -1.52, 1.68, .09, 1.32, .04)
    rounded(body, paint, 0, .89, 1.72, 1.66, .1, 1.02, .04)
    rounded(body, dark, 0, .955, 2.2, 1.58, .036, .11, .015)
    rounded(body, dark, 0, .21, 0, 1.84, .16, 4.44, .06)
    // Chrome front grille (-Z)
    rounded(body, dark, 0, .58, -2.285, 1.12, .26, .07, .03)
    rounded(body, steel, 0, .58, -2.31, 1.16, .28, .025, .02)
    for (let i = -1; i <= 1; i++) rounded(body, dark, 0, .58 + i * .07, -2.32, 1.06, .03, .02)
    rounded(body, steel, 0, .74, 2.285, 1.24, .032, .03)
    rounded(body, dark, 0, .35, 2.26, 1.82, .18, .1, .04)
    addPlates(body, plateCode, .36, -2.322, .56, 2.302)
    for (const s of [-1, 1]) {
      rounded(body, dark, s * .93, .22, 0, .08, .12, 2.42)
      rounded(body, headMat, s * .68, .62, -2.23, .42, .13, .13, .04)
      rounded(body, amberMat, s * .83, .42, -2.25, .2, .06, .08, .02)
      rounded(body, tailMat, s * .67, .69, 2.275, .44, .13, .06, .025)
      // Cabin A, B, C pillars, mirrors & 4 door handles
      rounded(body, paint, s * .76, 1.13, -.78, .075, .56, .1).rotation.x = .45
      rounded(body, dark, s * .78, 1.14, .12, .065, .54, .09)
      rounded(body, paint, s * .75, 1.13, 1.02, .085, .56, .14).rotation.x = -.44
      rounded(body, paint, s * .98, .9, -.72, .22, .11, .15, .04)
      rounded(body, glassMat, s * .99, .9, -.64, .15, .07, .015)
      rounded(body, steel, s * .95, .74, -.24, .02, .035, .17)
      rounded(body, steel, s * .95, .74, .58, .02, .035, .17)
      add(body, new T.CylinderGeometry(.065, .065, .18, 20), steel, s * .62, .25, 2.25).rotation.x = pi / 2
      for (const end of [-1, 1]) {
        wheels.push(addWheel(root, s * .91, .34, end < 0 ? -1.4 : 1.38, .34, .215, 7, false))
      }
    }
    beams = addHeadlightBeams(body, .68, .61, -2.28)
  } else if (kind === 'pickup') {
    wheelRadius = .39
    rollFactor = .0016
    contact(root, 3.35, 6.55)
    // Raised chassis & front/cab lower body (z < 0.22)
    rounded(body, dark, 0, .33, 0, 1.82, .19, 4.74, .06)
    rounded(body, paint, 0, .74, -1.08, 1.9, .68, 2.66, .08)
    rounded(body, paint, 0, 1.06, -1.68, 1.82, .14, 1.42, .05)
    // Twin-cab greenhouse (z = -0.98 .. +0.20)
    rounded(body, darkGlassMat, 0, 1.39, -.38, 1.66, .58, 1.16, .06)
    rounded(body, paint, 0, 1.71, -.36, 1.62, .085, 1.14, .035)
    // Open recessed rear cargo bed (z > 0.22) with dark bedliner & tailgate
    rounded(body, trim, 0, .61, 1.34, 1.64, .09, 2.14, .02)
    rounded(body, trim, 0, .86, .29, 1.72, .48, .08, .02)
    for (let i = -3; i <= 3; i++) rounded(body, dark, i * .21, .66, 1.34, .05, .02, 1.94)
    rounded(body, paint, 0, .82, 2.39, 1.86, .54, .1, .03)
    rounded(body, trim, 0, 1.09, 2.39, 1.86, .04, .11, .015)
    // Sports roll-bar / chase rack behind twin cab
    rounded(body, dark, 0, 1.73, .38, 1.56, .07, .07, .03)
    // Bold front grille & skid plate (-Z)
    rounded(body, dark, 0, .82, -2.41, 1.36, .38, .08, .03)
    rounded(body, steel, 0, .82, -2.44, 1.28, .12, .03, .01)
    rounded(body, trim, 0, .43, -2.43, 1.92, .22, .15, .05)
    rounded(body, steel, 0, .33, -2.47, 1.08, .12, .08, .02)
    rounded(body, dark, 0, .43, 2.43, 1.92, .2, .14, .04)
    addPlates(body, plateCode, .43, -2.515, .44, 2.505)
    for (const s of [-1, 1]) {
      // Bed side walls + dark rail caps (z > 0.22)
      rounded(body, paint, s * .88, .82, 1.34, .14, .54, 2.16, .04)
      rounded(body, trim, s * .88, 1.095, 1.34, .15, .04, 2.16, .015)
      // Roll-bar uprights & angled rear struts
      rounded(body, dark, s * .74, 1.41, .38, .07, .64, .07, .03)
      const strut = rounded(body, dark, s * .74, 1.4, .78, .065, .065, .88, .025)
      strut.rotation.x = -.68
      // Wheel arch flares & side steps
      rounded(body, dark, s * .96, .54, -1.54, .16, .42, .94, .06)
      rounded(body, dark, s * .96, .54, 1.48, .16, .42, .94, .06)
      rounded(body, trim, s * .97, .3, -.36, .13, .065, 1.48, .02)
      // Cab pillars, mirrors & 4 handles
      rounded(body, paint, s * .81, 1.39, -.94, .08, .58, .1).rotation.x = .28
      rounded(body, dark, s * .83, 1.39, -.38, .065, .56, .08)
      rounded(body, paint, s * .82, 1.39, .16, .085, .58, .11)
      rounded(body, dark, s * 1.02, 1.12, -.84, .22, .15, .13, .04)
      rounded(body, steel, s * .96, .95, -.58, .02, .04, .16)
      rounded(body, steel, s * .96, .95, -.02, .02, .04, .16)
      // Headlights (-Z) & vertical bed taillights (+Z)
      rounded(body, headMat, s * .75, .86, -2.4, .32, .2, .1, .035)
      rounded(body, amberMat, s * .82, .64, -2.41, .18, .07, .08, .02)
      rounded(body, tailMat, s * .88, .86, 2.43, .13, .36, .06, .02)
      for (const end of [-1, 1]) {
        wheels.push(addWheel(root, s * .95, .39, end < 0 ? -1.54 : 1.48, .39, .25, 6, true))
      }
    }
    beams = addHeadlightBeams(body, .75, .85, -2.46)
  } else {
    // 'van': Tall cab-forward Mauritian coastal passenger van / minibus
    wheelRadius = .35
    rollFactor = .00175
    contact(root, 3.25, 6.35)
    add(body, loft(vanBodyRings, .24), paint)
    // Wraparound dark-tinted panoramic windows
    rounded(body, darkGlassMat, 0, 1.46, .16, 1.81, .56, 4.18, .07)
    rounded(body, darkGlassMat, 0, 1.44, -1.96, 1.66, .54, .54, .08).rotation.x = .34
    rounded(body, paint, 0, 1.95, .18, 1.56, .08, 4.02, .04)
    rounded(body, dark, 0, .25, 0, 1.84, .17, 4.58, .06)
    // Cab-forward grille & front bumper (-Z)
    rounded(body, dark, 0, .68, -2.35, 1.32, .28, .08, .03)
    rounded(body, steel, 0, .79, -2.37, 1.28, .045, .03)
    rounded(body, dark, 0, .39, -2.37, 1.88, .22, .14, .05)
    rounded(body, dark, 0, .39, 2.36, 1.88, .22, .13, .05)
    // Roof luggage rack
    for (const s of [-1, 1]) {
      rounded(body, trim, s * .68, 2.03, .28, .045, .07, 3.16, .015)
      rounded(body, headMat, s * .72, .72, -2.34, .34, .17, .09, .03)
      rounded(body, amberMat, s * .78, .44, -2.38, .16, .07, .06, .02)
      rounded(body, tailMat, s * .84, .92, 2.36, .15, .44, .06, .02)
      // Window pillars, sliding door rail & cab mirrors
      for (const pz of [-1.42, -.38, .72, 1.78]) {
        rounded(body, paint, s * .895, 1.46, pz, .05, .58, .09)
      }
      rounded(body, trim, s * .945, .98, .55, .02, .028, 1.85)
      rounded(body, dark, s * 1.0, 1.22, -1.72, .18, .22, .11, .03)
      rounded(body, steel, s * .95, .96, -1.48, .02, .04, .16)
      rounded(body, steel, s * .95, .96, -.52, .02, .04, .16)
      for (const end of [-1, 1]) {
        wheels.push(addWheel(root, s * .89, .35, end < 0 ? -1.42 : 1.38, .35, .22, 6, false))
      }
    }
    for (let i = 0; i < 5; i++) rounded(body, trim, 0, 2.055, -.96 + i * .62, 1.38, .032, .055, .01)
    addPlates(body, plateCode, .39, -2.445, .58, 2.385)
    beams = addHeadlightBeams(body, .72, .71, -2.38)
  }

  return {
    root,
    paint,
    setHeadlights(on: boolean) {
      headMat.color.setHex(on ? 0xfffbe6 : 0xe6e1cf)
      beams.visible = on
    },
    animate(speed: number, turn: number, brake: boolean, dt: number) {
      tailMat.color.setHex(brake ? 0xffb070 : 0xff3522)
      body.rotation.z = Math.max(-.09, Math.min(.09, -turn * speed * rollFactor))
      for (const wheel of wheels) {
        wheel.rotation.order = 'YXZ'
        wheel.rotation.x -= (speed * dt) / wheelRadius
        wheel.rotation.y = wheel.position.z < 0 ? -turn * .42 : 0
      }
    },
  }
}

export const coupe: () => VehicleRig = () => createVehicle('coupe')

// Single merged vertex-colored mesh per (kind, color) for low-draw-call traffic.
export function trafficVehicleMesh(kind: VehicleKind, color: number): T.Mesh {
  const pieces: T.BufferGeometry[] = []
  const glass = 0x1d2f42
  const tire = 0x161721
  const head = 0xfff6ce
  const tail = 0xf23826
  const rack = 0x232730

  if (kind === 'coupe') {
    part(pieces, loft(coupeShellRings, .43, 28), color)
    part(pieces, loft(coupeGlassRings, .44, 24), glass)
    part(pieces, new T.BoxGeometry(1.4, .08, 1.25), color, 0, 1.25, .16)
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) {
        part(pieces, new T.CylinderGeometry(.35, .35, .21, 12), tire, s * .937, .35, e * 1.4, 0, 0, pi / 2)
      }
      part(pieces, new T.BoxGeometry(.43, .13, .093), tail, s * .61, .55, 2.19)
      part(pieces, new T.BoxGeometry(.44, .13, .132), head, s * .61, .55, -2.13)
    }
  } else if (kind === 'suv') {
    part(pieces, loft(suvLowerRings, .3, 24), color)
    part(pieces, loft(suvCabinRings, .34, 20), glass)
    part(pieces, new T.BoxGeometry(1.52, .08, 2.62), color, 0, 1.8, .38)
    part(pieces, new T.BoxGeometry(1.88, .2, .16), rack, 0, .44, -2.28)
    part(pieces, new T.BoxGeometry(1.38, .38, .08), rack, 0, .74, -2.33)
    part(pieces, new T.BoxGeometry(1.88, .2, .15), rack, 0, .44, 2.26)
    part(pieces, new T.CylinderGeometry(.38, .38, .23, 14), tire, .24, 1.02, 2.3, pi / 2)
    for (const s of [-1, 1]) {
      part(pieces, new T.BoxGeometry(.06, .07, 2.42), rack, s * .68, 1.88, .42)
      part(pieces, new T.BoxGeometry(.16, .4, .92), rack, s * .95, .56, -1.44)
      part(pieces, new T.BoxGeometry(.16, .4, .92), rack, s * .95, .56, 1.42)
      for (const z of [-1.44, 1.42]) {
        part(pieces, new T.CylinderGeometry(.41, .41, .25, 14), tire, s * .95, .41, z, 0, 0, pi / 2)
      }
      part(pieces, new T.BoxGeometry(.34, .17, .1), head, s * .72, .81, -2.22)
      part(pieces, new T.BoxGeometry(.18, .36, .08), tail, s * .84, .92, 2.23)
    }
  } else if (kind === 'sedan') {
    part(pieces, loft(sedanShellRings, .34, 24), color)
    part(pieces, loft(sedanGlassRings, .44, 20), glass)
    part(pieces, new T.BoxGeometry(1.3, .08, 1.4), color, 0, 1.4, .12)
    part(pieces, new T.BoxGeometry(1.14, .26, .07), 0xb8c3cd, 0, .58, -2.29)
    for (const s of [-1, 1]) {
      for (const z of [-1.4, 1.38]) {
        part(pieces, new T.CylinderGeometry(.34, .34, .21, 12), tire, s * .91, .34, z, 0, 0, pi / 2)
      }
      part(pieces, new T.BoxGeometry(.42, .13, .12), head, s * .68, .62, -2.23)
      part(pieces, new T.BoxGeometry(.44, .13, .08), tail, s * .67, .69, 2.27)
    }
  } else if (kind === 'pickup') {
    part(pieces, new T.BoxGeometry(1.8, .18, 4.7), rack, 0, .33, 0)
    part(pieces, new T.BoxGeometry(1.88, .66, 2.64), color, 0, .74, -1.08)
    part(pieces, new T.BoxGeometry(1.64, .56, 1.14), glass, 0, 1.38, -.38)
    part(pieces, new T.BoxGeometry(1.6, .08, 1.12), color, 0, 1.7, -.36)
    // Open recessed rear bed & roll-bar (z > 0.22)
    part(pieces, new T.BoxGeometry(1.62, .09, 2.12), rack, 0, .61, 1.34)
    part(pieces, new T.BoxGeometry(1.84, .52, .1), color, 0, .82, 2.39)
    part(pieces, new T.BoxGeometry(1.54, .07, .07), rack, 0, 1.72, .38)
    part(pieces, new T.BoxGeometry(1.34, .36, .08), rack, 0, .82, -2.41)
    for (const s of [-1, 1]) {
      part(pieces, new T.BoxGeometry(.14, .52, 2.14), color, s * .87, .82, 1.34)
      part(pieces, new T.BoxGeometry(.07, .62, .07), rack, s * .74, 1.4, .38)
      part(pieces, new T.BoxGeometry(.065, .065, .86), rack, s * .74, 1.4, .78, -.68)
      for (const z of [-1.54, 1.48]) {
        part(pieces, new T.CylinderGeometry(.39, .39, .24, 14), tire, s * .95, .39, z, 0, 0, pi / 2)
      }
      part(pieces, new T.BoxGeometry(.32, .19, .1), head, s * .75, .86, -2.4)
      part(pieces, new T.BoxGeometry(.13, .35, .07), tail, s * .88, .86, 2.43)
    }
  } else {
    // 'van'
    part(pieces, loft(vanBodyRings, .26, 24), color)
    part(pieces, new T.BoxGeometry(1.82, .55, 4.14), glass, 0, 1.46, .16)
    part(pieces, new T.BoxGeometry(1.64, .52, .52), glass, 0, 1.44, -1.96, .34)
    part(pieces, new T.BoxGeometry(1.54, .08, 3.98), color, 0, 1.95, .18)
    part(pieces, new T.BoxGeometry(1.32, .26, .08), rack, 0, .68, -2.35)
    for (const s of [-1, 1]) {
      part(pieces, new T.BoxGeometry(.05, .07, 3.12), rack, s * .68, 2.03, .28)
      for (const z of [-1.42, 1.38]) {
        part(pieces, new T.CylinderGeometry(.35, .35, .21, 12), tire, s * .89, .35, z, 0, 0, pi / 2)
      }
      part(pieces, new T.BoxGeometry(.34, .17, .09), head, s * .72, .72, -2.34)
      part(pieces, new T.BoxGeometry(.15, .42, .07), tail, s * .84, .92, 2.36)
    }
  }

  return buildMergedMesh(pieces, trafficMat)
}

export const trafficMesh: (color: number) => T.Mesh = (color: number) => trafficVehicleMesh('coupe', color)

const skinPalette = [0x5d3924, 0x7c4d32, 0x9e6340, 0xb9774f, 0xd09269, 0xe1ad87]
const hairPalette = [0x171416, 0x261c18, 0x3b281e, 0x523624, 0x2e2d33]
const topPalette = [0x16808c, 0xe85d4a, 0xf2b138, 0x2d63a6, 0x459e68, 0xd94f7a, 0xf4f1e6, 0x7b56b3]
const bottomPalette = [0x25364a, 0xd4c29a, 0x3b4d3b, 0x454954, 0x8c6d4f, 0x1e2430]
const shoePalette = [0xf2efe4, 0x222630, 0x6e472b, 0x9c3328, 0x28557a]
const hatPalette = [0xe8d39e, 0xdcc084, 0x244c7a, 0xc94236, 0x2f6b55]
const bagPalette = [0x242833, 0x7d4c29, 0x235769, 0xa83e32, 0xd9c79e]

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
  const bodyPivot = joint(root, 0, .9 * scale, 0)
  bodyPivot.scale.setScalar(scale)

  // 1) Merged torso + head + hair/hat + optional bag
  const torsoPieces: T.BufferGeometry[] = []
  part(torsoPieces, new T.SphereGeometry(1, 12, 10).scale(.175, .13, .13), sundress ? top : bottom, 0, -.02, 0)
  part(
    torsoPieces,
    loft(
      [
        [-.06, .175, .13],
        [.12, .162, .122],
        [.32, .195, .132],
        [.46, .215, .124],
        [.52, .09, .082],
      ],
      .85,
      20,
    ),
    top,
    0,
    0,
    0,
  )
  // Tropical stripe / collar accent
  part(torsoPieces, new T.BoxGeometry(.39, .055, .255), accent, 0, .25, 0)
  part(torsoPieces, new T.CylinderGeometry(.085, .105, .07, 12), accent, 0, .49, -.005)
  if (sundress) {
    // Flared Mauritian sundress skirt with hem trim
    part(
      torsoPieces,
      loft(
        [
          [-.36, .275, .225],
          [-.22, .24, .19],
          [-.03, .182, .136],
        ],
        .9,
        20,
      ),
      top,
      0,
      0,
      0,
    )
    part(torsoPieces, new T.CylinderGeometry(.27, .282, .045, 18), accent, 0, -.35, 0)
  }

  // Neck & head (nose & sunglasses on -Z)
  part(torsoPieces, new T.CylinderGeometry(.058, .066, .11, 10), skin, 0, .55, -.005)
  part(torsoPieces, new T.SphereGeometry(1, 14, 12).scale(.095, .115, .102), skin, 0, .665, -.01)
  part(torsoPieces, new T.SphereGeometry(1, 8, 8).scale(.016, .024, .02), skin, 0, .655, -.112)
  part(torsoPieces, new T.BoxGeometry(.145, .034, .022), 0x181c24, 0, .675, -.104)
  // Hair cap
  part(torsoPieces, new T.SphereGeometry(1, 12, 10).scale(.101, .088, .106), hair, 0, .705, .008)
  if (hatKind === 1) {
    // Straw sunhat
    part(torsoPieces, new T.CylinderGeometry(.21, .22, .018, 18), hatCol, 0, .735, -.005)
    part(torsoPieces, new T.CylinderGeometry(.095, .108, .078, 16), hatCol, 0, .775, -.005)
    part(torsoPieces, new T.CylinderGeometry(.109, .11, .02, 16), accent, 0, .748, -.005)
  } else if (hatKind === 2) {
    // Baseball cap with visor pointing forward (-Z)
    part(torsoPieces, new T.SphereGeometry(1, 12, 8).scale(.104, .072, .108), hatCol, 0, .725, 0)
    part(torsoPieces, new T.BoxGeometry(.15, .016, .11), hatCol, 0, .712, -.12, .12)
  } else if (hatKind === 3) {
    // Back hair bun (+Z)
    part(torsoPieces, new T.SphereGeometry(.055, 10, 8), hair, 0, .71, .115)
  }

  if (bagKind === 1) {
    // Backpack at +Z
    part(torsoPieces, new T.BoxGeometry(.24, .3, .12), bagCol, 0, .27, .17)
    part(torsoPieces, new T.BoxGeometry(.18, .14, .04), 0x2c303a, 0, .22, .235)
  } else if (bagKind === 2) {
    // Shoulder tote bag
    part(torsoPieces, new T.BoxGeometry(.09, .24, .22), bagCol, .21, .09, .04)
    part(torsoPieces, new T.BoxGeometry(.035, .36, .18), bagCol, .19, .32, .03)
  }

  const torsoHead = buildMergedMesh(torsoPieces)
  bodyPivot.add(torsoHead)

  // 2 & 3) Left and right merged arms
  const arms = [-1, 1].map(s => {
    const armPivot = joint(bodyPivot, s * .225, .43, 0)
    const armPieces: T.BufferGeometry[] = []
    part(armPieces, new T.CylinderGeometry(.058, .052, .18, 10), top, 0, -.07, 0)
    part(armPieces, new T.CylinderGeometry(.046, .036, .34, 10), skin, 0, -.31, -.01)
    part(armPieces, new T.SphereGeometry(1, 8, 8).scale(.038, .052, .044), skin, 0, -.5, -.018)
    const mesh = buildMergedMesh(armPieces)
    armPivot.add(mesh)
    return { s, pivot: armPivot }
  })

  // 4 & 5) Left and right merged legs (toes extending toward -Z)
  const legs = [-1, 1].map(s => {
    const legPivot = joint(bodyPivot, s * .092, -.03, 0)
    const legPieces: T.BufferGeometry[] = []
    const upperCol = sundress ? skin : bottom
    const lowerCol = shorts || sundress ? skin : bottom
    part(legPieces, new T.CylinderGeometry(.078, .064, .38, 10), upperCol, 0, -.19, 0)
    part(legPieces, new T.CylinderGeometry(.058, .044, .39, 10), lowerCol, 0, -.56, .005)
    part(legPieces, new T.BoxGeometry(.115, .075, .23), shoe, 0, -.81, -.042)
    part(legPieces, new T.BoxGeometry(.12, .028, .24), 0xf4f1e4, 0, -.855, -.042)
    const mesh = buildMergedMesh(legPieces)
    legPivot.add(mesh)
    return { s, pivot: legPivot }
  })

  let phase = rand() * pi * 2
  return {
    root,
    animate(speed: number, scared: boolean, t: number, dt: number) {
      const stride = Math.min(speed / (scared ? 3.2 : 1.7), 1)
      const cadence = scared ? 12.5 : 7.4
      phase += dt * cadence * Math.max(stride, scared ? .55 : 0)
      const bob = stride * (scared ? .042 : .022) * Math.abs(Math.cos(phase))
      bodyPivot.position.y = (.9 + bob) * scale
      torsoHead.rotation.x = scared ? -.14 : -stride * .06
      torsoHead.rotation.y =
        stride > .06 ? Math.sin(phase) * .09 * stride : Math.sin(t * .9 + seed) * .16
      for (const { s, pivot } of legs) {
        const swing = s * Math.sin(phase) * (scared ? .78 : .52 * stride)
        pivot.rotation.x = swing
      }
      for (const { s, pivot } of arms) {
        if (scared) {
          // Scared raised-arms jog (arms raised overhead and slightly forward toward -Z)
          pivot.rotation.x = 2.42 + s * .34 * Math.sin(phase)
          pivot.rotation.z = s * (.28 + .1 * Math.sin(phase * 2))
        } else {
          pivot.rotation.x = -s * Math.sin(phase) * .44 * stride + .03 * Math.sin(t * 2.1 + s)
          pivot.rotation.z = s * .09
        }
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
