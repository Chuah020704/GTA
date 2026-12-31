import {
  blocked,
  chapel,
  clamp,
  distance,
  ground,
  harbour,
  isWater,
  lighthouse,
  nearestRoad,
  point,
  randomSequence,
  shore,
  towns,
  type Point,
} from './island.ts'
import { interactionRadius, places, room, strangers, type Place } from './places.ts'

export type VehicleKind = 'coupe' | 'suv' | 'sedan' | 'pickup' | 'van'
export type AnimalKind = 'tortoise' | 'deer' | 'bird' | 'dog'
export type Input = { steer: number; throttle: number; sprint: boolean; brake: boolean }
export type Pose = Point & { yaw: number }

export type VehicleSpec = {
  name: string
  topSpeed: number
  reverseSpeed: number
  accel: number
  offroadCap: number
  turnRate: number
  halfWidth: number
  halfLength: number
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  coupe: {
    name: 'Moka GT Coupe',
    topSpeed: 44,
    reverseSpeed: 13.5,
    accel: 11.5,
    offroadCap: 14,
    turnRate: 2.2,
    halfWidth: 0.98,
    halfLength: 2.23,
  },
  sedan: {
    name: 'Savanne Touring Sedan',
    topSpeed: 39,
    reverseSpeed: 12.5,
    accel: 9.8,
    offroadCap: 15,
    turnRate: 2.05,
    halfWidth: 1.0,
    halfLength: 2.28,
  },
  suv: {
    name: 'Chamarel 4x4 SUV',
    topSpeed: 36,
    reverseSpeed: 12.5,
    accel: 9.4,
    offroadCap: 28,
    turnRate: 1.95,
    halfWidth: 1.03,
    halfLength: 2.32,
  },
  pickup: {
    name: 'Tamarin Utility Pickup',
    topSpeed: 35,
    reverseSpeed: 12,
    accel: 9.0,
    offroadCap: 25,
    turnRate: 1.9,
    halfWidth: 1.04,
    halfLength: 2.42,
  },
  van: {
    name: 'Caudan Transit Van',
    topSpeed: 32,
    reverseSpeed: 11,
    accel: 7.8,
    offroadCap: 14,
    turnRate: 1.75,
    halfWidth: 1.05,
    halfLength: 2.45,
  },
}

export type WorldVehicle = Pose & {
  id: number
  kind: VehicleKind
  paintIndex: number
  plate: string
}

export type TrafficCar = Pose & {
  kind: VehicleKind
  color: number
  n: number
  length: number
  pace: number
  pose: (n: number) => Pose
  yieldTimer: number
  stopped: boolean
  owner?: Pedestrian
}

export type Pedestrian = Pose & {
  seed: number
  speed: number
  baseSpeed: number
  scared: number
  pause: number
  n: number
  length: number
  pose: (n: number) => Pose
  evadeX: number
  evadeZ: number
}

export type Animal = Pose & {
  kind: AnimalKind
  seed: number
  y: number
  speed: number
  home: Point
  radius: number
  phase: number
  stateTimer: number
  fleeing: number
}

export type MissionStep = {
  interaction?: Place | typeof strangers[number]
  name: string
  detail: string
  x: number
  z: number
  mode: 'drive' | 'foot' | 'any'
  radius: number
  reward: number
}

export type Mission = {
  id: string
  title: string
  region: string
  summary: string
  timed: boolean
  steps: MissionStep[]
}

export const paints = ['#ef3b21', '#00a89c', '#f5b82e', '#245cc4', '#f2ece2', '#2d6a4f', '#6d2e46']

export const stops = [
  { name: 'Coastal Road, Flic en Flac', x: -642, z: 370 },
  { name: 'Curepipe Arcade', x: -160, z: 370 },
  { name: 'Mahébourg Waterfront Market', x: -160, z: 810 },
  { name: 'Belle Mare Lagoon Avenue', x: 440, z: 60 },
  { name: 'Port Louis Caudan Approach', x: 240, z: -400 },
  { name: 'Grand Baie Northern Boulevard', x: 240, z: -850 },
  { name: 'Central Plateau Highway', x: 40, z: 100 },
  { name: 'Flic en Flac Promenade', x: -642, z: 190 },
]

function visit(interaction: NonNullable<MissionStep['interaction']>, detail: string, reward: number): MissionStep {
  const { name, x, z } = interaction
  return { interaction, name, detail, reward, x, z, mode: 'foot', radius: interactionRadius }
}

export const missions: Mission[] = [
  {
    id: 'west-coast-dispatch',
    title: 'West Coast Dispatch',
    region: 'Flic en Flac → Port Louis',
    summary: 'Carry coastal dispatches from Flic en Flac up through Curepipe and deliver them on foot at Caudan Quay.',
    timed: false,
    steps: [
      {
        name: 'Coastal Road South',
        detail: 'Take a vehicle south along Flic en Flac Coastal Road',
        x: -642,
        z: 370,
        mode: 'drive',
        radius: 12,
        reward: 1500,
      },
      {
        name: 'Curepipe Central Crossroad',
        detail: 'Climb inland to the Central Plateau junction in Curepipe',
        x: -160,
        z: 190,
        mode: 'drive',
        radius: 13,
        reward: 2000,
      },
      {
        name: 'Port Louis Harbour Approach',
        detail: 'Head north into Port Louis harbour district',
        x: -160,
        z: -290,
        mode: 'drive',
        radius: 13,
        reward: 2500,
      },
      {
        name: 'Caudan Quay Briefing',
        detail: 'Park and walk on foot onto Caudan Quay to meet the harbour dispatcher',
        x: -171,
        z: -345,
        mode: 'foot',
        radius: 7,
        reward: 3500,
      },
    ],
  },
  {
    id: 'northern-cape',
    title: 'Cap Malheureux Run',
    region: 'Port Louis → North Cape',
    summary: 'Head north through Pamplemousses and Grand Baie, then step out at the red-roof chapel overlook.',
    timed: false,
    steps: [
      {
        name: 'Pamplemousses Highway',
        detail: 'Drive north-east out of Port Louis',
        x: 40,
        z: -510,
        mode: 'drive',
        radius: 13,
        reward: 2000,
      },
      {
        name: 'Grand Baie Lagoon Strip',
        detail: 'Cruise along Grand Baie coastal boulevard',
        x: 240,
        z: -850,
        mode: 'drive',
        radius: 13,
        reward: 2500,
      },
      {
        name: 'Cap Malheureux Red-Roof Chapel',
        detail: 'Step out and walk to the Cap Malheureux chapel overlook',
        x: 168,
        z: -882,
        mode: 'foot',
        radius: 8,
        reward: 4500,
      },
    ],
  },
  {
    id: 'highland-safari',
    title: 'Black River Wildlife Survey',
    region: 'Highlands & Reserve',
    summary: 'Cross the central mountain pass, survey the highland Rusa deer meadow, and report to Mahébourg.',
    timed: false,
    steps: [
      {
        name: 'Moka & Pieter Both Pass',
        detail: 'Drive south toward the central mountain pass (4x4 SUV recommended)',
        x: 240,
        z: -180,
        mode: 'drive',
        radius: 13,
        reward: 2000,
      },
      {
        name: 'Highland Deer Meadow',
        detail: 'Survey the Rusa deer habitat near the highland reserve',
        x: 145,
        z: 222,
        mode: 'any',
        radius: 15,
        reward: 3500,
      },
      {
        name: 'Mahébourg Southern Port',
        detail: 'Deliver the reserve field logs to Mahébourg',
        x: 40,
        z: 650,
        mode: 'drive',
        radius: 13,
        reward: 4000,
      },
    ],
  },
  {
    id: 'lagoon-logistics',
    title: 'East Lagoon Express',
    region: 'Mahébourg → Belle Mare',
    summary: 'Collect marine instruments in Mahébourg and run them up the windward East Coast to Belle Mare.',
    timed: false,
    steps: [
      {
        name: 'Mahébourg Market Pickup',
        detail: 'Collect marine equipment at East Mahébourg junction',
        x: 440,
        z: 650,
        mode: 'drive',
        radius: 13,
        reward: 2500,
      },
      {
        name: 'Flacq Coastal Highway',
        detail: 'Carry the shipment north up the East Coast road',
        x: 440,
        z: 190,
        mode: 'drive',
        radius: 13,
        reward: 2500,
      },
      {
        name: 'Belle Mare Marina Pier',
        detail: 'Park on Belle Mare boulevard and deliver on foot at the east promenade',
        x: 779.6,
        z: 60,
        mode: 'foot',
        radius: 7,
        reward: 5000,
      },
    ],
  },
  {
    id: 'tour-de-maurice',
    title: 'Tour de Maurice',
    region: 'Full Island Circuit',
    summary: 'Timed full-island grand tour linking all eight coastal boulevards and highland highways across Mauritius.',
    timed: true,
    steps: stops.map((s) => ({
      name: s.name,
      detail: `Pass checkpoint at ${s.name}`,
      x: s.x,
      z: s.z,
      mode: 'drive' as const,
      radius: 12,
      reward: 2500,
    })),
  },
  {
    id: 'fruit-run', title: 'Fresh off the Cart', region: 'Flic en Flac', timed: false,
    summary: 'Help Asha collect fresh fruit for the promenade stall.',
    steps: [
      visit(strangers[0]!, 'Talk to Asha on the promenade', 250),
      visit(places[0]!, 'Collect the fruit at the counter inside the fruit bar', 500),
      visit(strangers[0]!, 'Hand the fruit to Asha', 1000),
    ],
  },
  {
    id: 'grid-check', title: 'Power Lines', region: 'Flic en Flac → Port Louis', timed: false,
    summary: 'Help Dev compare power readings from the coast and harbour.',
    steps: [
      visit(strangers[1]!, 'Meet Dev outside the plant', 500),
      visit(places[1]!, 'Read the west coast monitor inside', 750),
      { ...stops[1]!, detail: 'Take the plateau road through Curepipe', mode: 'drive', radius: 12, reward: 1500 },
      visit(places[4]!, 'Check the harbour monitor inside', 1500),
      visit(strangers[3]!, 'Give Ravi the readings', 1000),
    ],
  },
  {
    id: 'tea-delivery', title: 'Tea by the Lagoon', region: 'Curepipe → Belle Mare', timed: false,
    summary: 'Bring a highland tea sample to Mira on the east coast.',
    steps: [
      visit(places[2]!, 'Pick up tea at the counter inside', 750),
      { ...stops[3]!, detail: 'Drive to Belle Mare', mode: 'drive', radius: 12, reward: 2000 },
      visit(strangers[2]!, 'Deliver the tea to Mira', 1500),
    ],
  },
]

const TRAFFIC_COLORS = [0xf2ece2, 0x245cc4, 0x334155, 0xd9381e, 0x00a89c, 0xeab308, 0x6d2e46, 0x94a3b8]
const TRAFFIC_KINDS: VehicleKind[] = ['sedan', 'suv', 'pickup', 'van', 'coupe', 'sedan']
const TIME_PRESETS = [
  { hour: 8.5, label: 'Morning Lagoon (08:30)' },
  { hour: 12.75, label: 'Tropical Noon (12:45)' },
  { hour: 17.6, label: 'Golden Sunset (17:36)' },
  { hour: 21.5, label: 'Starlit Night (21:30)' },
]

const spawn = (): Pose => ({ x: -643.1, z: 225, yaw: Math.PI })
const parked = (): Pose => ({ x: -646.3, z: 228.6, yaw: Math.PI })
const forward = (yaw: number) => point(Math.sin(yaw), -Math.cos(yaw))
const approach = (v: number, end: number, step: number) => v + clamp(end - v, -step, step)
export const deltaAngle = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export function formatTime(t: number) {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
}

export function formatClock(dayTime: number) {
  const wrapped = ((dayTime % 24) + 24) % 24
  const h = Math.floor(wrapped)
  const m = Math.floor((wrapped - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function rectLoopPose(x0: number, z0: number, x1: number, z1: number, reverse = false) {
  const w = x1 - x0
  const d = z1 - z0
  const length = 2 * (w + d)
  const pose = (raw: number): Pose => {
    const u = (((reverse ? length - raw : raw) % length) + length) % length
    const yawFlip = reverse ? Math.PI : 0
    if (u < w) return { x: x0 + u, z: z0, yaw: deltaAngle(0, Math.PI / 2 + yawFlip) }
    if (u < w + d) return { x: x1, z: z0 + u - w, yaw: deltaAngle(0, Math.PI + yawFlip) }
    if (u < 2 * w + d) return { x: x1 - (u - w - d), z: z1, yaw: deltaAngle(0, -Math.PI / 2 + yawFlip) }
    return { x: x0, z: z1 - (u - 2 * w - d), yaw: deltaAngle(0, yawFlip) }
  }
  return { length, pose }
}

function makeVehicles(): WorldVehicle[] {
  const initial: Array<Omit<WorldVehicle, 'id'>> = [
    { kind: 'coupe', x: -646.3, z: 228.6, yaw: Math.PI, paintIndex: 0, plate: '1968 MR 26' },
    { kind: 'suv', x: -646.3, z: 210.5, yaw: Math.PI, paintIndex: 5, plate: '4x4 MR 09' },
    { kind: 'pickup', x: -552.5, z: 325, yaw: Math.PI, paintIndex: 2, plate: '2140 FL 24' },
    { kind: 'sedan', x: -164.5, z: 212, yaw: Math.PI, paintIndex: 3, plate: '3812 CP 22' },
    { kind: 'suv', x: -55.5, z: 255, yaw: 0, paintIndex: 4, plate: '7045 CP 25' },
    { kind: 'van', x: -264.5, z: 145, yaw: Math.PI, paintIndex: 1, plate: '5190 CP 21' },
    { kind: 'pickup', x: -164.5, z: 785, yaw: 0, paintIndex: 6, plate: '6420 MB 23' },
    { kind: 'suv', x: 44.5, z: 682, yaw: Math.PI, paintIndex: 5, plate: '8810 MB 25' },
    { kind: 'van', x: 444.5, z: 678, yaw: Math.PI, paintIndex: 4, plate: '1209 MB 20' },
    { kind: 'sedan', x: -164.5, z: -340, yaw: 0, paintIndex: 3, plate: '1001 PL 26' },
    { kind: 'coupe', x: 44.5, z: -335, yaw: 0, paintIndex: 0, plate: '9090 PL 25' },
    { kind: 'van', x: 144.5, z: -445, yaw: Math.PI, paintIndex: 2, plate: '4318 PL 22' },
    { kind: 'coupe', x: 244.5, z: -818, yaw: 0, paintIndex: 1, plate: '7777 GB 26' },
    { kind: 'suv', x: 182, z: -854.5, yaw: Math.PI / 2, paintIndex: 5, plate: '4x4 CM 24' },
    { kind: 'sedan', x: 554.5, z: 95, yaw: Math.PI, paintIndex: 6, plate: '3304 BM 23' },
    { kind: 'pickup', x: 774.5, z: 82, yaw: 0, paintIndex: 2, plate: '5520 BM 25' },
  ]
  return initial.map((v, id) => {
    let { x, z } = v
    if (blocked(x, z, 1.2) || shore(x, z) < 15) {
      const road = nearestRoad(point(x, z))
      x = road.x - 4.5
      z = road.z
    }
    return { ...v, id, x, z }
  })
}

// Clockwise rectangular cruising routes on the outer streets of all 6 Mauritian towns.
function makeTraffic(): TrafficCar[] {
  return towns.flatMap(({ xs, zs }, town) => {
    const x0 = xs[0]! + 2.8
    const z0 = zs[0]! + 2.8
    const x1 = xs.at(-1)! - 2.8
    const z1 = zs.at(-1)! - 2.8
    const { length, pose } = rectLoopPose(x0, z0, x1, z1, false)
    return Array.from({ length: 6 }, (_, i) => {
      const n = (length * (i + 0.3)) / 6
      const kind = TRAFFIC_KINDS[(town * 2 + i) % TRAFFIC_KINDS.length]!
      const color = TRAFFIC_COLORS[(town * 3 + i) % TRAFFIC_COLORS.length]!
      return {
        ...pose(n),
        kind,
        color,
        n,
        pose,
        length,
        pace: 8.4 + town * 0.55 + (i % 3) * 0.45,
        yieldTimer: 0,
        stopped: false,
      }
    })
  })
}

function makePedestrians(): Pedestrian[] {
  const rand = randomSequence(20260312)
  const offset = 9.5
  const loops: Array<{ x0: number; z0: number; x1: number; z1: number; count: number }> = []
  for (const t of towns) {
    loops.push({
      x0: t.xs[0]! + offset,
      z0: t.zs[0]! + offset,
      x1: t.xs[1]! - offset,
      z1: t.zs[1]! - offset,
      count: 3,
    })
    const xi = Math.min(1, t.xs.length - 2)
    const zi = Math.min(1, t.zs.length - 2)
    loops.push({
      x0: t.xs[xi]! + offset,
      z0: t.zs[zi]! + offset,
      x1: t.xs[xi + 1]! - offset,
      z1: t.zs[zi + 1]! - offset,
      count: 3,
    })
  }
  loops.push(
    { x0: -656, z0: 150, x1: -651.5, z1: 410, count: 6 },
    { x0: -176, z0: -390, x1: -170, z1: -295, count: 4 },
    { x0: 80, z0: -864, x1: 230, z1: -859.5, count: 4 },
    { x0: 779.5, z0: -40, x1: 784, z1: 175, count: 4 },
  )

  const list: Pedestrian[] = []
  let seed = 1
  for (const spec of loops) {
    for (let i = 0; i < spec.count; i++) {
      const reverse = i % 2 === 1
      const { length, pose } = rectLoopPose(spec.x0, spec.z0, spec.x1, spec.z1, reverse)
      let n = (((i + 0.15 + rand() * 0.7) / spec.count) * length) % length
      let start = pose(n)
      for (let tries = 0; tries < 8 && (blocked(start.x, start.z, 0.35) || shore(start.x, start.z) <= 6); tries++) {
        n = (n + 6) % length
        start = pose(n)
      }
      const baseSpeed = 1.15 + rand() * 0.5
      list.push({
        ...start,
        seed: seed++,
        speed: baseSpeed,
        baseSpeed,
        scared: 0,
        pause: rand() < 0.18 ? 0.6 + rand() * 1.4 : 0,
        n,
        length,
        pose,
        evadeX: 0,
        evadeZ: 0,
      })
    }
  }
  return list
}

function makeAnimals(): Animal[] {
  const rand = randomSequence(19680312)
  const list: Animal[] = []
  let seed = 1

  const addGround = (kind: 'tortoise' | 'deer' | 'dog', homes: Array<[number, number, number]>, baseSpeed: number) => {
    for (const [hx, hz, radius] of homes) {
      const phase = rand() * Math.PI * 2
      const yaw = rand() * Math.PI * 2 - Math.PI
      list.push({
        kind,
        seed: seed++,
        x: hx,
        z: hz,
        y: 0,
        yaw,
        speed: baseSpeed,
        home: point(hx, hz),
        radius,
        phase,
        stateTimer: 1.5 + rand() * 4,
        fleeing: 0,
      })
    }
  }

  // Aldabra giant tortoises in coastal & lowland nature parks
  addGround(
    'tortoise',
    [
      [chapel.x + 38, chapel.z + 3, 10],
      [chapel.x + 48, chapel.z + 10, 10],
      [chapel.x + 26, chapel.z - 3, 9],
      [-625, 495, 12],
      [-610, 505, 12],
      [-635, 485, 10],
      [-285, 535, 14],
      [-270, 550, 14],
      [-660, 213, 8], [-662, 239, 8], [-661, 305, 9], [814, 95, 12],
    ],
    0.35,
  )

  // Mauritian Rusa deer in Highland meadows, Black River foothills & Moka range
  addGround(
    'deer',
    [
      [145, 235, 22],
      [162, 245, 22],
      [132, 250, 20],
      [155, 218, 18],
      [-245, 540, 24],
      [-225, 555, 24],
      [-260, 565, 22],
      [305, -245, 22],
      [325, -235, 22],
      [295, -260, 20],
      [225, 395, 24], [241, 411, 24], [256, 401, 24], [-475, 560, 24],
    ],
    1.1,
  )

  // White-tailed tropicbirds (Paille-en-queue) soaring over lagoons, cliffs & harbour
  const birdHomes: Array<[number, number, number]> = [
    [-675, 250, 42],
    [-685, 360, 46],
    [-660, 160, 38],
    [harbour.x - 15, harbour.z, 44],
    [harbour.x + 20, harbour.z - 40, 40],
    [-180, -430, 45],
    [lighthouse.x, lighthouse.z - 10, 42],
    [lighthouse.x - 35, lighthouse.z + 20, 38],
    [chapel.x, chapel.z - 15, 36],
    [-160, 845, 46],
    [120, 845, 48],
    [420, 790, 44],
    [280, -220, 50],
    [795, 60, 44],
    [-653, 215, 28], [-700, 230, 31], [256, 415, 47], [830, 90, 35],
  ]
  for (const [bx, bz, radius] of birdHomes) {
    const phase = rand() * Math.PI * 2
    const speed = 6.5 + rand() * 3
    const alt = 18 + rand() * 14
    const x = bx + Math.cos(phase) * radius
    const z = bz + Math.sin(phase * 2) * (radius * 0.55)
    list.push({
      kind: 'bird',
      seed: seed++,
      x,
      z,
      y: alt,
      yaw: 0,
      speed,
      home: point(bx, bz),
      radius,
      phase,
      stateTimer: alt,
      fleeing: 0,
    })
  }

  // Friendly island coastal dogs along beaches and waterfronts
  addGround(
    'dog',
    [
      [-655, 255, 18],
      [-655, 345, 18],
      [195, -868, 14],
      [285, -866, 14],
      [-173, 730, 16],
      [782, 115, 16],
      [-656, 201, 12], [-655, 287, 12], [793, 72, 14], [105, -871, 15],
    ],
    1.85,
  )

  return list
}

function overlapsVehicle(p: Point, car: Pose, spec: VehicleSpec, r: number) {
  const dx = p.x - car.x
  const dz = p.z - car.z
  const c = Math.cos(car.yaw)
  const s = Math.sin(car.yaw)
  return Math.abs(dx * c + dz * s) < spec.halfWidth + r && Math.abs(dx * s - dz * c) < spec.halfLength + r
}

function colorToPaintIndex(hex: number) {
  const map: Record<number, number> = {
    0xf2ece2: 4,
    0x245cc4: 3,
    0x334155: 3,
    0xd9381e: 0,
    0x00a89c: 1,
    0xeab308: 2,
    0x6d2e46: 6,
    0x94a3b8: 4,
  }
  return map[hex] ?? 0
}

export class Game {
  human: Pose = spawn()
  vehicles: WorldVehicle[] = makeVehicles()
  activeVehicle = 0
  traffic: TrafficCar[] = makeTraffic()
  pedestrians: Pedestrian[] = makePedestrians()
  animals: Animal[] = makeAnimals()
  interior: Place | undefined
  private outside = spawn()
  boostSeconds = 0
  private vx = 0
  private vz = 0

  driving = false
  speed = 0
  walking = 0
  steering = 0
  height = 0
  vertical = 0
  yaw = Math.PI + 0.06
  pitch = 0.145
  orbit = 0

  dayTime = 17.1
  hornTimer = 0
  cash = 0
  missionIndex = 0
  stepIndex = 0
  completedMissions = new Set<number>()
  justAdvanced = false

  started = false
  elapsed = 0
  best = 0
  message = ''
  messageLeft = 0
  private footHintCooldown = 0
  private nextPlateSeq = 17

  get car(): WorldVehicle {
    return this.vehicles[this.activeVehicle]!
  }

  set car(pose: Pose) {
    Object.assign(this.vehicles[this.activeVehicle]!, { x: pose.x, z: pose.z, yaw: pose.yaw })
  }

  get paint(): number {
    return this.car.paintIndex
  }

  set paint(index: number) {
    const n = paints.length
    this.car.paintIndex = ((Math.floor(index) % n) + n) % n
  }

  get vehicleKind(): VehicleKind {
    return this.car.kind
  }

  get vehicleSpec(): VehicleSpec {
    return VEHICLE_SPECS[this.car.kind]
  }

  get nearbyVehicle(): WorldVehicle | undefined {
    if (this.interior) return undefined
    let bestVeh: WorldVehicle | undefined
    let bestDist = 5.8
    for (const v of this.vehicles) {
      const d = distance(this.human, v)
      if (d < bestDist) {
        bestDist = d
        bestVeh = v
      }
    }
    return bestVeh
  }

  private nearestCommandeerTraffic(): TrafficCar | undefined {
    let bestCar: TrafficCar | undefined
    let bestDist = 4.6
    for (const t of this.traffic) {
      if (!t.stopped && t.yieldTimer <= 0) continue
      const d = distance(this.human, t)
      if (d < bestDist) {
        bestDist = d
        bestCar = t
      }
    }
    return bestCar
  }

  get focus(): Pose {
    return this.driving ? this.car : this.human
  }

  get isNight(): boolean {
    return this.dayTime < 6.1 || this.dayTime > 18.8
  }

  get nearCoast(): boolean {
    const p = this.interior ?? this.focus
    return shore(p.x, p.z) < 85
  }

  get inWater(): boolean {
    return !this.interior && isWater(this.focus)
  }

  get swimming(): boolean {
    return !this.driving && this.inWater
  }

  get allComplete(): boolean {
    return (
      this.completedMissions.size >= missions.length &&
      this.stepIndex >= (missions[this.missionIndex]?.steps.length ?? 0)
    )
  }

  get currentMission(): Mission | undefined {
    return this.allComplete ? undefined : missions[this.missionIndex]
  }

  get currentStep(): MissionStep | undefined {
    return this.currentMission?.steps[this.stepIndex]
  }

  get finished(): boolean {
    return !this.currentStep
  }

  get next(): number {
    return this.stepIndex
  }

  set next(value: number) {
    this.stepIndex = value
  }

  get entryVehicle(): WorldVehicle | TrafficCar | undefined {
    if (this.interior || this.driving || this.height !== 0) return undefined
    const parked = this.nearbyVehicle
    const traffic = this.nearestCommandeerTraffic()
    return traffic && (!parked || distance(this.human, traffic) < distance(this.human, parked)) ? traffic : parked
  }

  get canEnter(): boolean {
    return !this.interactionLabel && Boolean(this.entryVehicle)
  }

  private get action() {
    if (this.driving || this.height !== 0) return undefined
    const place = this.interior
    if (place) {
      if (distance(this.human, room.exit) <= room.radius) return { type: 'exit', place, label: 'Exit ' + place.name } as const
      if (distance(this.human, room.counter) > room.radius) return undefined
      const job = this.currentStep?.interaction === place
      const label = place.kind === 'plant' ? 'Read grid monitor' : job ? 'Collect order' : 'Buy juice • Rs 100 • 60s sprint boost'
      return { type: 'counter', place, label } as const
    }
    const person = strangers.find(s => distance(this.human, s) <= interactionRadius)
    if (person) return { type: 'talk', person, label: `Talk to ${person.name}` } as const
    const door = places.find(p => distance(this.human, p) <= interactionRadius && this.human.x < p.x + 2)
    if (door) return { type: 'enter', place: door, label: `Enter ${door.name}` } as const
    return undefined
  }

  get interactionLabel(): string | undefined {
    return this.action?.label
  }

  get target(): Point | undefined {
    const step = this.currentStep
    if (this.interior) return step?.interaction === this.interior ? room.counter : room.exit
    if (!step) return undefined
    if (step.mode === 'drive' && !this.driving) {
      return this.entryVehicle ?? this.vehicles.reduce((a, b) => distance(this.human, a) <= distance(this.human, b) ? a : b, this.car)
    }
    return step
  }

  notify(text: string) {
    this.message = text
    this.messageLeft = 2.8
  }

  cycleTime() {
    const nextPreset = TIME_PRESETS.find((p) => p.hour > this.dayTime + 0.25) ?? TIME_PRESETS[0]!
    this.dayTime = nextPreset.hour
    this.notify(`Time • ${nextPreset.label}`)
  }

  honk() {
    if (this.interior) return
    this.hornTimer = 0.35
    const origin = this.focus
    for (const ped of this.pedestrians) {
      if (distance(ped, origin) < 18) this.startlePedestrian(ped, origin)
    }
    for (const animal of this.animals) {
      const d = distance(animal, origin)
      if ((animal.kind === 'deer' || animal.kind === 'dog') && d < 28) {
        animal.fleeing = Math.max(animal.fleeing, 3.2)
      } else if (animal.kind === 'tortoise' && d < 10) {
        animal.fleeing = Math.max(animal.fleeing, 1.8)
      }
    }
    for (const t of this.traffic) {
      if (distance(t, origin) < 16) t.yieldTimer = Math.max(t.yieldTimer, 1.5)
    }
  }

  selectMission(index: number) {
    const idx = clamp(Math.floor(index), 0, missions.length - 1)
    this.missionIndex = idx
    this.stepIndex = 0
    this.elapsed = 0
    const mission = missions[idx]!
    this.started = this.driving || mission.steps[0]?.mode !== 'drive'
    this.notify(`${mission.title} • ${mission.region}`)
  }

  jump() {
    if (!this.driving && !this.interior && !this.swimming && this.height === 0) this.vertical = 5.2
  }

  recover() {
    this.interior = undefined
    this.vx = this.vz = 0
    this.activeVehicle = 0
    Object.assign(this.vehicles[0]!, parked())
    this.human = spawn()
    this.speed = this.height = this.vertical = this.walking = this.steering = 0
    this.yaw = Math.PI + 0.06
    this.pitch = 0.145
    this.orbit = 0
    this.driving = false
    this.notify('Recovered at Flic en Flac Promenade')
  }

  restart() {
    this.boostSeconds = 0
    this.vehicles = makeVehicles()
    this.recover()
    if (this.allComplete) {
      this.completedMissions.clear()
      this.missionIndex = 0
    } else {
      this.completedMissions.delete(this.missionIndex)
    }
    this.stepIndex = 0
    this.elapsed = 0
    this.started = false
    const title = missions[this.missionIndex]?.title ?? 'Mauritius'
    this.notify(`New run • ${title}`)
  }

  // Each traffic slot can leave one driver on the pavement, even after repeated takeovers.
  private leaveDriver(t: TrafficCar) {
    const sideX = Math.cos(t.yaw), sideZ = Math.sin(t.yaw)
    const at = (offset: number) => point(t.x + sideX * offset, t.z + sideZ * offset)
    const clear = (p: Point) => !blocked(p.x, p.z, .4) &&
      !this.vehicles.some(v => overlapsVehicle(p, v, VEHICLE_SPECS[v.kind], .44)) &&
      !this.traffic.some(v => v !== t && overlapsVehicle(p, v, VEHICLE_SPECS[v.kind], .44)) &&
      !strangers.some(s => distance(p, s) < .75)
    const side = [1, -1].find(s => clear(at(s * 2.1)) && clear(at(s * 6.7)))
    if (!side) return
    const start = at(side * 2.1), pavement = at(side * 6.7)
    const heading = t.yaw
    const direction = forward(heading)
    const pose = (n: number) => {
      const along = n < 10 ? n - 5 : 15 - n
      return { x: pavement.x + along * direction.x, z: pavement.z + along * direction.z,
        yaw: heading + (n < 10 ? 0 : Math.PI) }
    }
    const owner: Pedestrian = {
      ...start, yaw: t.yaw + side * Math.PI / 2, seed: 710 + this.traffic.indexOf(t),
      baseSpeed: 1.5, speed: 0, scared: 1.2, pause: 2, evadeX: side * sideX, evadeZ: side * sideZ,
      n: 5, length: 20, pose,
    }
    if (t.owner) Object.assign(t.owner, owner)
    else {
      this.pedestrians.push(owner)
      t.owner = owner
    }
  }

  interact() {
    const action = this.action
    if (action) {
      if (action.type === 'talk') {
        this.notify(`${action.person.name}: ${action.person.line}`)
        this.checkMissionProgress(action.person)
      } else if (action.type === 'counter') {
        if (this.currentStep?.interaction === action.place) this.checkMissionProgress(action.place)
        else if (action.place.kind === 'plant') this.notify(`Grid online • ${this.isNight ? 'Night' : 'Day'} supply`)
        else if (this.cash < 100) this.notify('Need Rs 100 for juice')
        else {
          this.cash -= 100
          this.boostSeconds += 60
          this.notify('Fresh juice • Faster sprint for 60 more seconds')
        }
      } else {
        const entering = action.type === 'enter'
        if (entering) this.outside = { ...this.human, yaw: -Math.PI / 2 }
        this.interior = entering ? action.place : undefined
        this.human = entering ? { x: 0, z: 3.05, yaw: 0 } : this.outside
        this.yaw = this.human.yaw
        this.vx = this.vz = this.walking = this.vertical = this.orbit = 0
        this.notify(entering ? `${action.place.name} • Walk to the back to interact` : 'Back outside')
      }
      return
    }
    if (this.interior) return
    if (!this.driving) {
      if (this.height !== 0) return
      const entry = this.entryVehicle
      if (!entry) {
        this.notify('Move closer to a vehicle')
        return
      }
      if ('id' in entry) this.activeVehicle = entry.id
      else {
        this.leaveDriver(entry)
        const { kind, x, z, yaw, color } = entry
        const id = Math.min(this.vehicles.length, 21)
        const plate = `${1000 + this.nextPlateSeq++ * 37} MR 26`
        this.vehicles[id] = { id, kind, x, z, yaw, paintIndex: colorToPaintIndex(color), plate }
        this.activeVehicle = id
        entry.n = (entry.n + entry.length * 0.43) % entry.length
        Object.assign(entry, entry.pose(entry.n))
        entry.yieldTimer = 0
        entry.stopped = false
      }
      this.driving = true
      this.yaw = this.car.yaw
      this.pitch = 0.22
      this.orbit = 0
      this.speed = 0
      this.steering = 0
      this.vx = this.vz = this.walking = this.height = this.vertical = 0

      const spec = this.vehicleSpec
      if (!('id' in entry)) {
        this.started = true
        this.notify(`Took ${spec.name} • ${this.car.plate}`)
      } else if (!this.started) {
        this.started = true
        const mission = this.currentMission
        this.notify(mission ? `${mission.title} • Driving ${spec.name}` : `Driving ${spec.name}`)
      } else {
        this.notify(`Driving ${spec.name}`)
      }
      return
    }

    if (Math.abs(this.speed) > 2.2) {
      this.notify('Brake to a stop before exiting')
      return
    }
    const { x, z, yaw } = this.car
    const doorOffset = this.vehicleSpec.halfWidth + 0.9
    for (const side of [-1, 1]) {
      const p = { x: x + doorOffset * side * Math.cos(yaw), z: z + doorOffset * side * Math.sin(yaw), yaw }
      if (
        blocked(p.x, p.z, 0.32, true) ||
        strangers.some(s => distance(s, p) < 0.65) ||
        this.pedestrians.some(s => distance(s, p) < 0.65) ||
        this.vehicles.some((v) => v !== this.car && overlapsVehicle(p, v, VEHICLE_SPECS[v.kind], 0.35)) ||
        this.traffic.some((t) => overlapsVehicle(p, t, VEHICLE_SPECS[t.kind], 0.4))
      ) {
        continue
      }
      this.human = p
      this.driving = false
      this.speed = this.steering = 0
      this.pitch = 0.145
      this.messageLeft = 0
      return
    }
    this.notify('Find space beside the doors')
  }

  look(dx: number, dy: number) {
    this.yaw += dx
    this.pitch = clamp(this.pitch + dy, -0.1, 0.82)
    this.orbit = 1.4
  }

  step(input: Input, dt: number) {
    this.justAdvanced = false
    this.messageLeft = Math.max(0, this.messageLeft - dt)
    this.orbit = Math.max(0, this.orbit - dt)
    this.hornTimer = Math.max(0, this.hornTimer - dt)
    this.footHintCooldown = Math.max(0, this.footHintCooldown - dt)
    this.dayTime = (this.dayTime + dt / 55) % 24

    if (this.started && !this.finished) this.elapsed += dt
    this.boostSeconds = Math.max(0, this.boostSeconds - dt)
    if (this.interior) {
      this.walk(input, dt)
      return
    }

    this.stepTraffic(dt)
    if (this.driving) this.drive(input, dt)
    else this.walk(input, dt)

    this.stepPedestrians(dt)
    this.stepAnimals(dt)
    this.checkMissionProgress()
  }

  private startlePedestrian(ped: Pedestrian, threat: Point) {
    let dx = ped.x - threat.x
    let dz = ped.z - threat.z
    const road = nearestRoad(ped)
    dx += (ped.x - road.x) * 0.45
    dz += (ped.z - road.z) * 0.45
    const len = Math.hypot(dx, dz) || 1
    ped.evadeX = dx / len
    ped.evadeZ = dz / len
    ped.scared = 2.8
    ped.pause = 0
  }

  private sidestep(ped: Pedestrian, actor: Pose) {
    if (ped.scared > 0) return
    const x = Math.cos(actor.yaw), z = Math.sin(actor.yaw)
    const side = (ped.x - actor.x) * x + (ped.z - actor.z) * z < 0 ? -1 : 1
    for (const sign of [side, -side]) {
      if (blocked(ped.x + sign * x * 2, ped.z + sign * z * 2, 0.35)) continue
      ped.evadeX = sign * x
      ped.evadeZ = sign * z
      ped.scared = 0.75
      ped.pause = 0
      break
    }
  }

  private stepTraffic(dt: number) {
    for (const t of this.traffic) {
      t.stopped = true
      if (t.yieldTimer > 0) {
        t.yieldTimer = Math.max(0, t.yieldTimer - dt)
        continue
      }
      const n = (t.n + t.pace * dt) % t.length
      const p = t.pose(n)
      const ahead = t.pose((n + 4.8) % t.length)
      if (!this.driving && distance(p, this.human) < 3.9) continue
      if (this.vehicles.some((v) => distance(ahead, v) < 5.2)) continue
      if (
        this.traffic.some(
          (other) => other !== t && distance(ahead, other) < 4.9 && distance(ahead, other) < distance(t, other),
        )
      ) {
        continue
      }
      const walker = this.pedestrians.find(ped => overlapsVehicle(ped, p, VEHICLE_SPECS[t.kind], 0.8))
      if (walker) {
        this.sidestep(walker, t)
        continue
      }
      if (this.animals.some((a) => a.y < 2 && distance(ahead, a) < 3.8)) continue
      t.stopped = false
      t.n = n
      Object.assign(t, p)
    }
  }

  private stepPedestrians(dt: number) {
    for (const ped of this.pedestrians) {
      if (!this.driving && distance(this.human, ped) < 0.85) this.sidestep(ped, this.human)
      if (this.driving) {
        const dCar = distance(ped, this.car)
        if ((Math.abs(this.speed) > 8 && dCar < 6.5) || (Math.abs(this.speed) > 1.8 && dCar < 3.1)) {
          this.sidestep(ped, this.car)
        }
      }

      if (ped.scared > 0) {
        ped.scared = Math.max(0, ped.scared - dt)
        ped.speed = 3.6
        const nx = ped.x + ped.evadeX * ped.speed * dt
        const nz = ped.z + ped.evadeZ * ped.speed * dt
        if (!blocked(nx, nz, 0.35) && shore(nx, nz) > 5.5) {
          ped.x = nx
          ped.z = nz
          ped.yaw = Math.atan2(ped.evadeX, -ped.evadeZ)
          continue
        }
        ped.speed = ped.scared = 0
        continue
      }

      if (ped.pause > 0) {
        ped.pause = Math.max(0, ped.pause - dt)
        ped.speed = 0
        continue
      }

      const nextN = (ped.n + ped.baseSpeed * dt) % ped.length
      const nextPose = ped.pose(nextN)

      // Yield before stepping near a street if a moving vehicle is approaching.
      if (nearestRoad(nextPose).dist < 6.2) {
        const carNear = this.driving && Math.abs(this.speed) > 1.5 && distance(nextPose, this.car) < 11
        const trafficNear = this.traffic.some((t) => t.yieldTimer <= 0 && distance(nextPose, t) < 11)
        if (carNear || trafficNear) {
          ped.speed = 0
          continue
        }
      }

      // Smoothly rejoin sidewalk loop if previously startled off-line.
      const drift = Math.hypot(ped.x - nextPose.x, ped.z - nextPose.z)
      if (drift > 0.6) {
        const stepDist = ped.baseSpeed * dt
        const ux = (nextPose.x - ped.x) / drift
        const uz = (nextPose.z - ped.z) / drift
        const rx = ped.x + ux * stepDist
        const rz = ped.z + uz * stepDist
        if (!blocked(rx, rz, 0.35) && shore(rx, rz) > 5.5) {
          ped.x = rx
          ped.z = rz
          ped.yaw = Math.atan2(ux, -uz)
          ped.speed = ped.baseSpeed
          continue
        }
      }

      if (!blocked(nextPose.x, nextPose.z, 0.35) && shore(nextPose.x, nextPose.z) > 5.5) {
        const prevYaw = ped.yaw
        ped.n = nextN
        ped.x = nextPose.x
        ped.z = nextPose.z
        ped.yaw = nextPose.yaw
        ped.speed = ped.baseSpeed
        if (Math.abs(deltaAngle(prevYaw, nextPose.yaw)) > 0.7 && (ped.seed + Math.floor(ped.n)) % 5 === 0) {
          ped.pause = 0.9
        }
      } else {
        ped.n = (ped.n + 3) % ped.length
        ped.speed = 0
      }
    }
  }

  private stepAnimals(dt: number) {
    const actor = this.focus
    for (const a of this.animals) {
      if (a.kind === 'bird') {
        const angularRate = a.speed / Math.max(18, a.radius)
        a.phase = (a.phase + angularRate * dt) % (Math.PI * 2)
        const nx = a.home.x + Math.cos(a.phase) * a.radius
        const nz = a.home.z + Math.sin(a.phase * 2) * (a.radius * 0.55)
        const vx = nx - a.x
        const vz = nz - a.z
        if (Math.hypot(vx, vz) > 0.001) a.yaw = Math.atan2(vx, -vz)
        a.x = nx
        a.z = nz
        a.y = clamp(a.stateTimer + Math.sin(a.phase * 3 + a.seed) * 3.2, 16, 34)
        continue
      }

      const dActor = distance(a, actor)
      if (a.kind === 'tortoise') {
        if (dActor < 4 || this.vehicles.some((v) => distance(a, v) < 4)) {
          a.fleeing = Math.max(a.fleeing, 1.2)
        }
        if (a.fleeing > 0) {
          a.fleeing = Math.max(0, a.fleeing - dt)
          a.speed = 0
          continue
        }
        a.stateTimer -= dt
        if (a.stateTimer <= 0) {
          a.phase += 0.8 + (a.seed % 5) * 0.35
          a.stateTimer = 3.5 + (a.seed % 4) * 1.4
        }
        this.moveGroundAnimal(a, 0.35, dt, 10, 6)
        continue
      }

      if (a.kind === 'deer') {
        const carThreat = this.driving && Math.abs(this.speed) > 1.2 && dActor < 16
        const sprintThreat = !this.driving && this.walking > 5 && dActor < 16
        if (carThreat || sprintThreat || dActor < 6.5) {
          a.fleeing = 3.2
          a.phase = Math.atan2(a.x - actor.x, -(a.z - actor.z))
        }
        if (a.fleeing > 0) {
          a.fleeing = Math.max(0, a.fleeing - dt)
          this.moveGroundAnimal(a, 6.8, dt, 20, 10, true)
          continue
        }
        a.stateTimer -= dt
        if (a.stateTimer <= 0) {
          const togglePause = Math.floor(a.phase * 10 + a.seed) % 3 === 0
          a.phase += 0.9 + (a.seed % 7) * 0.28
          a.stateTimer = togglePause ? -2.2 : 2.8 + (a.seed % 4) * 1.1
        }
        if (a.stateTimer < -0.25) {
          a.stateTimer += dt * 2
          a.speed = 0
          continue
        }
        this.moveGroundAnimal(a, 1.1, dt, 20, 10)
        continue
      }

      // Coastal dog
      if ((this.driving && Math.abs(this.speed) > 2 && dActor < 9) || dActor < 3.2) {
        a.fleeing = 1.8
        a.phase = Math.atan2(a.x - actor.x, -(a.z - actor.z))
      }
      if (a.fleeing > 0) {
        a.fleeing = Math.max(0, a.fleeing - dt)
        this.moveGroundAnimal(a, 4.2, dt, 8, 7.5, true)
        continue
      }
      a.stateTimer -= dt
      if (a.stateTimer <= 0) {
        a.phase += 1.05 + (a.seed % 5) * 0.3
        a.stateTimer = 2.4 + (a.seed % 4) * 0.9
      }
      this.moveGroundAnimal(a, 1.85, dt, 8, 7.5)
    }
  }

  private moveGroundAnimal(
    a: Animal,
    pace: number,
    dt: number,
    minShore: number,
    minRoad: number,
    ignoreRadius = false,
  ) {
    let desiredYaw = a.phase
    const homeDist = distance(a, a.home)
    if (homeDist > a.radius * (ignoreRadius ? 2.4 : 1)) {
      const toHome = Math.atan2(a.home.x - a.x, -(a.home.z - a.z))
      desiredYaw = ignoreRadius ? a.phase + deltaAngle(a.phase, toHome) * 0.35 : toHome
    }
    const offsets = [0, 0.6, -0.6, 1.25, -1.25, 2.2, -2.2]
    for (const off of offsets) {
      const yaw = desiredYaw + off
      const f = forward(yaw)
      const nx = a.x + f.x * pace * dt
      const nz = a.z + f.z * pace * dt
      if (blocked(nx, nz, 0.6) || shore(nx, nz) <= minShore || nearestRoad(point(nx, nz)).dist <= minRoad) {
        continue
      }
      a.x = nx
      a.z = nz
      a.yaw += deltaAngle(a.yaw, yaw) * (1 - Math.exp(-10 * dt))
      a.phase = yaw
      a.speed = pace
      return
    }
    a.speed = 0
  }

  private checkMissionProgress(interaction?: MissionStep['interaction']) {
    const mission = this.currentMission
    const step = this.currentStep
    if (!mission || !step || step.interaction !== interaction) return

    if (step.mode === 'foot' && this.driving) {
      if (
        distance(this.car, step) < step.radius + 7 &&
        Math.abs(this.speed) < 8 &&
        this.footHintCooldown <= 0 &&
        this.messageLeft <= 0
      ) {
        this.footHintCooldown = 7
        this.notify(`Park & walk on foot to ${step.name}`)
      }
      return
    }
    if (step.mode === 'drive' && !this.driving) return

    const actor = this.focus
    if (!interaction && distance(actor, step) >= step.radius) return

    if (!this.started) this.started = true
    this.cash += step.reward
    this.stepIndex++
    this.justAdvanced = true

    if (this.stepIndex < mission.steps.length) {
      this.notify(`${step.name}  ✓   +Rs ${step.reward.toLocaleString('en-US')}`)
      return
    }

    const finishTime = this.elapsed
    this.completedMissions.add(this.missionIndex)
    if (mission.timed) {
      this.cash += 5000
      this.best = this.best ? Math.min(finishTime, this.best) : finishTime
    }

    const nextIdx = missions.findIndex((_, idx) => !this.completedMissions.has(idx))
    if (nextIdx !== -1) {
      const nextMission = missions[nextIdx]!
      this.missionIndex = nextIdx
      this.stepIndex = 0
      this.elapsed = 0
      this.started = this.driving || nextMission.steps[0]?.mode !== 'drive'
      if (mission.timed) {
        this.notify(`${mission.title} ${formatTime(finishTime)} • Next: ${nextMission.title}`)
      } else {
        this.notify(`Contract complete! Next: ${nextMission.title}`)
      }
    } else if (mission.timed) {
      this.notify(`All Mauritius contracts complete • ${formatTime(finishTime)} • Free roam`)
    } else {
      this.notify('All Mauritius contracts complete • Free roam')
    }
  }

  private walk(input: Input, dt: number) {
    const { human: p, yaw } = this
    const f = forward(yaw)
    const magnitude = Math.hypot(input.steer, input.throttle)
    const sprint = this.boostSeconds > 0 ? 9.5 : 7.6
    const pace = this.swimming ? (input.sprint ? 3 : 2) : input.sprint ? sprint : 3.5
    const velocity = pace / Math.max(1, magnitude)
    const ax = (f.x * input.throttle - f.z * input.steer) * velocity - this.vx
    const az = (f.z * input.throttle + f.x * input.steer) * velocity - this.vz
    const blend = Math.min(1, (magnitude ? 26 : 32) * dt / (Math.hypot(ax, az) || 1))
    this.vx += ax * blend
    this.vz += az * blend

    const clear = (x: number, z: number) => this.interior
      ? Math.abs(x) <= room.halfWidth - room.margin && z >= -room.halfDepth + room.margin &&
        z <= room.halfDepth - room.margin
      : !blocked(x, z, 0.3, true) &&
      Math.abs(ground(x, z) - ground(p.x, p.z)) < 1.3 &&
      !this.vehicles.some((v) => overlapsVehicle({ x, z }, v, VEHICLE_SPECS[v.kind], 0.25)) &&
      !this.traffic.some((t) => overlapsVehicle({ x, z }, t, VEHICLE_SPECS[t.kind], 0.27)) &&
      !strangers.some(s => distance(s, { x, z }) < 0.62) &&
      !this.pedestrians.some((ped) => Math.hypot(x - ped.x, z - ped.z) < 0.62) &&
      !this.animals.some((a) => a.kind === 'tortoise' && Math.hypot(x - a.x, z - a.z) < 0.85)

    if (this.vx && clear(p.x + this.vx * dt, p.z)) p.x += this.vx * dt
    else this.vx = 0
    if (this.vz && clear(p.x, p.z + this.vz * dt)) p.z += this.vz * dt
    else this.vz = 0
    this.walking = Math.hypot(this.vx, this.vz)
    if (this.walking > 0.02) p.yaw += deltaAngle(p.yaw, Math.atan2(this.vx, -this.vz)) * (1 - Math.exp(-16 * dt))
    if (this.swimming) this.height = this.vertical = 0
    this.vertical -= 14 * dt
    this.height = Math.max(0, this.height + this.vertical * dt)
    if (!this.height) this.vertical = 0
  }

  private drive(input: Input, dt: number) {
    const car = this.car
    const spec = this.vehicleSpec
    const offroad = nearestRoad(car).dist > 7.2

    if (input.brake) this.speed = approach(this.speed, 0, 25 * dt)
    else if (input.throttle) {
      const braking = input.throttle * this.speed < 0
      const limit = input.throttle > 0 ? spec.topSpeed : spec.reverseSpeed
      this.speed = approach(this.speed, input.throttle * limit, dt * (braking ? 21 : spec.accel))
    } else {
      this.speed = approach(this.speed, 0, dt * 3.1)
    }

    if (this.inWater) this.speed = clamp(this.speed, -4, 7)
    else if (offroad && Math.abs(this.speed) > spec.offroadCap) {
      this.speed = approach(this.speed, Math.sign(this.speed) * spec.offroadCap, dt * 19)
    }

    this.steering = approach(this.steering, input.steer, 5.2 * dt)
    const yaw = car.yaw + this.steering * clamp(this.speed / 6, -1, 1) * dt * (spec.turnRate - Math.abs(this.speed) * 0.018)
    const f = forward(yaw)
    const x = car.x + f.x * this.speed * dt
    const z = car.z + f.z * this.speed * dt
    const stepDist = Math.hypot(x - car.x, z - car.z)
    const tooSteep = stepDist > 0.01 && Math.abs(ground(x, z) - ground(car.x, car.z)) > stepDist * 1.65 + 0.65
    const sampleSpan = spec.halfLength * 0.55
    const next = { x, z, yaw }
    const walker = this.pedestrians.find(ped => overlapsVehicle(ped, next, spec, 0.55))
    if (walker) this.sidestep(walker, next)

    const hit =
      walker || strangers.some(s => overlapsVehicle(s, next, spec, 0.55)) ||
      tooSteep ||
      [-sampleSpan, 0, sampleSpan].some((offset) => {
        const p = point(x + f.x * offset, z + f.z * offset)
        return (
          blocked(p.x, p.z, spec.halfWidth, true) ||
          this.vehicles.some((v) => v !== car && overlapsVehicle(p, v, VEHICLE_SPECS[v.kind], spec.halfWidth * 0.85)) ||
          this.traffic.some((t) => {
            if (!overlapsVehicle(p, t, VEHICLE_SPECS[t.kind], spec.halfWidth * 0.88)) return false
            t.yieldTimer = 1.5
            t.stopped = true
            return true
          })
        )
      })

    if (hit) {
      if (!walker && Math.abs(this.speed) >= 7) {
        this.notify(isWater(next) ? 'Reef limit • Reverse or recover' : 'Road blocked • Reverse or recover')
      }
      this.speed = 0
    } else {
      Object.assign(car, next)
      if (isWater(car)) this.speed = clamp(this.speed, -4, 7)
    }

    if (!this.orbit) this.yaw += deltaAngle(this.yaw, car.yaw) * (1 - Math.exp(-7 * dt))
  }
}
