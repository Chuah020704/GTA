import * as T from 'three'
import type { VehicleKind } from './actors.ts'

// Half dimensions, wheel centres and greenhouse stations (sill and roof, front to rear).
const shapes = {
  coupe:  { length: 2.23, track: .84, axle: 1.39, radius: .34, belt: .89, roof: 1.32, cab: [-1.13, 1.67, -.46, .68], spokes: 10 },
  sedan:  { length: 2.30, track: .84, axle: 1.40, radius: .34, belt: .94, roof: 1.48, cab: [-1.26, 1.44, -.65, .86], spokes: 7 },
  suv:    { length: 2.28, track: .89, axle: 1.43, radius: .41, belt: 1.13, roof: 1.86, cab: [-1.28, 2.08, -.89, 1.87], spokes: 5 },
  pickup: { length: 2.42, track: .90, axle: 1.52, radius: .39, belt: 1.12, roof: 1.78, cab: [-1.32, .38, -.87, .27], spokes: 6 },
  van:    { length: 2.45, track: .88, axle: 1.45, radius: .36, belt: 1.17, roof: 2.08, cab: [-2.19, 2.25, -1.67, 2.13], spokes: 8 },
}
type Point = [number, number, number]
const tau = Math.PI * 2
const ink = 0x151a21, alloy = 0xc3ced6, graphite = 0x404955
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Write directly into one indexed buffer per material, no draw groups.
class Batch {
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []

  patch(color: number, nu: number, nv: number, point: (u: number, v: number) => Point, flip = false) {
    const tint = new T.Color(color)
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = this.positions.length / 3
      this.positions.push(...point(i / nu, j / nv))
      this.colors.push(tint.r, tint.g, tint.b)
      if (!i || !j) continue
      const a = k - nu - 2, b = a + 1, d = k - 1
      if (flip) this.indices.push(a, d, b, b, d, k)
      else this.indices.push(a, b, d, b, k, d)
    }
  }

  add(g: T.BufferGeometry, color: number) {
    const p = g.getAttribute('position'), tint = new T.Color(color)
    const offset = this.positions.length / 3
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i))
      this.colors.push(tint.r, tint.g, tint.b)
    }
    for (let i = 0; i < (g.index?.count ?? p.count); i++) this.indices.push(offset + (g.index?.getX(i) ?? i))
  }

  line(color: number, radius: number, ...points: Point[]) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
    this.add(new T.TubeGeometry(path, points.length * 2, radius, 5), color)
  }

  finish(colored = false) {
    const g = new T.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    if (colored) g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.computeVertexNormals()
    return g
  }
}

function wheelGeometry(r: number, spokes: number) {
  const wheel = new Batch(), rim = r * (r > .37 ? .62 : .71)
  // Turn a grooved tire, bead, polished lip, recessed barrel and brake disc around X.
  function turn(color: number, profile: [number, number][]) {
    wheel.patch(color, 40, profile.length - 1, (u, v) => {
      const [x, radius] = profile[Math.round(v * (profile.length - 1))]
      return [x, radius * Math.cos(u * tau), radius * Math.sin(u * tau)]
    })
  }
  turn(0x1b1c20, [[-.106, 0], [-.112, r * .86], [-.1, r * .96], [-.076, r], [-.034, r],
    [-.028, r - .009], [-.022, r], [.022, r], [.028, r - .009], [.034, r], [.076, r],
    [.1, r * .96], [.116, r * .86], [.11, rim]])
  turn(alloy, [[.11, rim], [.119, rim - .008], [.115, rim - .019], [.084, rim - .024]])
  turn(graphite, [[.084, rim - .024], [.078, rim * .82], [.078, 0]])
  turn(0x89909a, [[.08, rim * .76], [.081, .03]])
  turn(alloy, [[.081, .065], [.118, .06], [.125, .045], [.125, 0]])
  for (let i = 0; i < spokes; i++) {
    const angle = tau * i / spokes
    const spoke = new T.BoxGeometry(.025, rim - .05, .032, 1, 4, 1)
    const p = spoke.getAttribute('position')
    for (let j = 0; j < p.count; j++) {
      const t = p.getY(j) / (rim - .05) + .5
      p.setXYZ(j, .103 + p.getX(j) - .012 * Math.sin(Math.PI * t), .04 + (rim - .05) * t,
        p.getZ(j) * (1.6 - t) + .039 * t * t)
    }
    wheel.add(spoke.rotateX(angle), alloy)
  }
  for (let i = 0; i < 5; i++) wheel.add(new T.CylinderGeometry(.009, .009, .012, 6)
    .rotateZ(Math.PI / 2).translate(.126, .036, 0).rotateX(i * tau / 5), ink)
  return wheel.finish(true)
}

function build(kind: VehicleKind, low: boolean, paint = 0xffffff) {
  const spec = shapes[kind]
  const { length: L, track, axle, radius: r, belt, roof, cab: [a, b, c, d] } = spec
  const shell = new Batch(), trim = low ? shell : new Batch(), glass = low ? shell : new Batch()
  const head = low ? shell : new Batch(), tail = low ? shell : new Batch()
  const truck = kind === 'pickup', sport = kind === 'coupe', tall = kind === 'van' || kind === 'suv'
  const width = track + .105, sill = r * .57, opening = r + .115
  const bulge = (z: number) => Math.exp(-(((Math.abs(z) - axle) / .53) ** 2))
  const shoulder = (z: number) => belt + .046 * bulge(z) - (z < 0 ? sport ? .18 : .105 : .045) * (z / L) ** 8
  const edge = (z: number, t: number) => width + .031 * bulge(z) - .086 * (z / L) ** 8
    - .05 * (1 - t) ** 3 - .067 * t ** 10 + .015 * Math.sin(8 * t)
  const bottom = (z: number) => {
    const dist = Math.abs(Math.abs(z) - axle)
    return dist > opening + .00001 ? sill : r + Math.sqrt(Math.max(0, opening ** 2 - dist ** 2))
  }
  const flank = (z: number, y: number) => edge(z, (y - sill) / (shoulder(z) - sill))
  // Cosine spacing resolves vertical arch tangents without filling the openings.
  const stations = [-L]
  for (const center of [-axle, axle]) {
    const prev = stations.at(-1)!, n = low ? 2 : 12
    for (let j = 1; j <= n; j++) stations.push(mix(prev, center - opening - .009, j / n))
    const count = low ? 6 : 32
    for (let j = 0; j <= count; j++) stations.push(center - opening * Math.cos(Math.PI * j / count))
    stations.push(center + opening + .009)
  }
  const last = stations.at(-1)!
  for (let i = 1; i <= (low ? 2 : 12); i++) stations.push(mix(last, L, i / (low ? 2 : 12)))
  const station = (v: number) => stations[Math.round(v * (stations.length - 1))]
  // Round off the bumper corners without shifting the centre number plate.
  const taper = (z: number, x: number) => z - Math.sign(z) * .135 * (z / L) ** 12 * (x / width) ** 4
  const deck = (z: number, x: number) => shoulder(z) + .038 * (1 - x * x)
  const bedStart = .48, bedEnd = L - .16
  for (const side of [-1, 1]) {
    shell.patch(paint, low ? 3 : 12, stations.length - 1, (u, v) => {
      const z = station(v), y = mix(bottom(z), shoulder(z), u)
      const x = side * flank(z, y)
      return [x, y, taper(z, x)]
    }, side < 0)
    trim.patch(ink, 1, stations.length - 1, (u, v) => {
      const z = station(v), y = bottom(z)
      const x = side * mix(.55, flank(z, y), u)
      return [x, y, taper(z, x)]
    }, side < 0)
    for (const center of [-axle, axle]) {
      if (low) {
        for (const [radius, depth, color] of [[r, .22, ink], [r * .65, .23, alloy]]) {
          trim.add(new T.CylinderGeometry(radius, radius, depth, 12).rotateZ(Math.PI / 2)
            .translate(side * track, r, center), color)
        }
      } else {
        trim.patch(tall || truck ? ink : graphite, 3, 36, (u, v) => {
          const angle = Math.PI * v, radius = opening + .034 * u
          const z = center - radius * Math.cos(angle), y = r + radius * Math.sin(angle)
          return [side * (flank(z, y) + .007 + .011 * Math.sin(Math.PI * u)), y, z]
        }, side < 0)
      }
    }
    // End caps share the side profile; swept twin light signatures sit in dark bezels.
    const z = side * L
    shell.patch(paint, low ? 4 : 20, low ? 3 : 12, (u, v) => {
      const t = u * 2 - 1
      const x = t * edge(z, v)
      return [x, mix(sill, deck(z, t), v), taper(z, x)]
    }, side < 0)
    for (const sign of [-1, 1]) {
      const vertical = side > 0 && (truck || tall)
      const lamp = (batch: Batch, color: number, offset: number, size: number, depth: number) => {
        batch.patch(color, low ? 2 : 14, low ? 1 : 4, (u, v) => {
          const t = (v - .5) * size * (.68 + .32 * Math.sin(Math.PI * u)) + offset
          const x = vertical ? .71 + t : .44 + .37 * u
          const y = vertical ? .53 + .3 * u : .69 + .049 * u * u + t
          return [sign * x, belt * y, taper(z, x) + side * (depth + .006 * Math.sin(Math.PI * u))]
        }, sign * side * (vertical ? -1 : 1) < 0)
      }
      const lens = side < 0 ? head : tail, tint = side < 0 ? 0xfff6da : 0xff3927
      if (!low) {
        lamp(trim, ink, 0, .178, .004)
        lamp(lens, tint, -.038, .029, .012)
        lamp(trim, 0xff9629, -.069, .014, .013)
      }
      lamp(lens, tint, .022, low ? .11 : .053, .014)
    }
  }
  trim.add(new T.BoxGeometry(1.13, .09, L * 1.91).translate(0, sill, 0), ink)
  function bonnet(start: number, end: number, min: number, max: number) {
    shell.patch(paint, low ? 6 : 36, low ? 4 : 14, (u, v) => {
      const z = mix(start, end, u), t = mix(min, max, v)
      const x = t * edge(z, 1)
      return [x, deck(z, t), taper(z, x)]
    })
  }
  bonnet(-L, truck ? bedStart : L, -1, 1)
  if (truck) {
    bonnet(bedEnd, L, -1, 1)
    for (const s of [-1, 1]) {
      bonnet(bedStart, bedEnd, s < 0 ? -1 : .8, s < 0 ? -.8 : 1)
      trim.patch(ink, 1, 16, (u, v) => {
        const z = mix(bedStart, bedEnd, v)
        return [s * .8 * edge(z, 1), mix(.71, deck(z, .8), u), z]
      }, s > 0)
    }
    for (const z of [bedStart, bedEnd]) trim.add(new T.BoxGeometry(1.56, .42, .04).translate(0, .92, z), ink)
    trim.add(new T.BoxGeometry(1.55, .06, bedEnd - bedStart).translate(0, .7, (bedEnd + bedStart) / 2), ink)
    if (!low) for (let i = -3; i <= 3; i++) trim.line(graphite, .019, [i * .17, .73, .5], [i * .17, .73, bedEnd])
  }

  // Bowed wraparound greenhouse with separate painted pillars and crowned roof.
  const curve = (x: number) => Math.sign(x) * Math.abs(x) ** (sport ? .48 : .31)
  const cabin = (u: number, v: number, inset = 0): Point => {
    const t = curve(Math.sin(tau * v)), f = curve(Math.cos(tau * v))
    const z = mix(mix(a, c, u), mix(b, d, u), .5 + t * .5)
    const w = width - .097 - (tall ? .072 : .147) * u + .023 * Math.sin(u * Math.PI)
    return [f * (w - inset), mix(belt - .05, roof - .081, u), z]
  }
  const n = low ? 16 : 80
  glass.patch(0x203848, low ? 2 : 9, n, cabin)
  shell.patch(paint, low ? 2 : 8, n, (u, v) => {
    const [x, y, z] = cabin(1, v)
    return [x * (1 - u), y + .081 * Math.sqrt(u), mix(z, (c + d) / 2, u)]
  })
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const corner = Math.atan2(end, side) / tau
      shell.patch(paint, low ? 1 : 9, low ? 1 : 6, (u, v) => cabin(u, corner + (v - .5) * (end > 0 ? .075 : .045), -.014))
    }
    if (low) continue
    for (const fraction of kind === 'van' ? [.26, .51, .76] : sport ? [.67] : [.49]) {
      const angle = Math.asin(Math.sign(2 * fraction - 1) * Math.abs(2 * fraction - 1) ** (1 / (sport ? .48 : .31)))
      const v = (side > 0 ? angle : Math.PI - angle) / tau
      trim.line(ink, .043, ...[.08, .4, .7, 1].map(u => cabin(u, v, -.006)))
    }
    const seam = (z: number, y: number): Point => [side * (flank(z, y) + .003), y, z]
    const doors = sport ? [-.85, .59] : truck ? [-.95, .28] : [-.88, .05, .89]
    for (const z of doors) {
      trim.line(ink, .006, ...[.12, .23, .42, .65, .83, .95, 1].map(t => seam(z, mix(sill, shoulder(z), t))))
      if (z !== doors[0]) trim.line(alloy, .018, seam(z - .24, belt - .13), seam(z - .08, belt - .13))
    }
    trim.line(ink, .026, seam(-.89, sill + .06), seam(0, sill + .06), seam(.89, sill + .06))
    const mirrorZ = a + .35
    trim.line(ink, .027, [side * (width - .14), belt, mirrorZ], [side * (width + .065), belt + .077, mirrorZ])
    shell.add(new T.SphereGeometry(1, 16, 8).scale(.134, .065, .084).translate(side * (width + .09), belt + .085, mirrorZ), paint)
    trim.add(new T.SphereGeometry(1, 12, 6).scale(.104, .046, .021).translate(side * (width + .09), belt + .085, mirrorZ + .069), alloy)
    if (tall) trim.line(graphite, .027, [side * .56, roof - .06, c + .18], [side * .56, roof + .035, c + .44],
      [side * .56, roof + .035, d - .44], [side * .56, roof - .06, d - .18])
    if (sport) trim.line(ink, .022, [0, .91, 2.04], [side * .56, .914, 2.04], [side * .83, .88, 2.02])
    trim.line(ink, .006, ...[0, .2, .4, .6, .8, 1].map((t): Point => {
      const z = mix(-L, a, t), f = .55 + .18 * t
      const x = side * edge(z, 1) * f
      return [x, deck(z, f) + .003, taper(z, x)]
    }))
  }
  trim.add(new T.BoxGeometry(.84, belt * .34, .024).translate(0, belt * .55, -L - .013), ink)
  if (!low) {
    for (let i = 0; i < 5; i++) trim.line(graphite, .009, [-.4, belt * (.43 + i * .06), -L - .025], [.4, belt * (.43 + i * .06), -L - .025])
    for (const s of [-1, 1]) {
      trim.line(ink, .044, ...[-.81,-.62,0,.62,.81].map((x):Point => [x, sill + .046 + .035*x*x, taper(s*L,x)]))
      trim.line(graphite, .01, ...[-.8,-.56,0,.56,.8].map((x):Point => [x, belt*.39, taper(s*L,x)+s*.005]))
      // Tailgate shut lines, reversing lamps and polished exhaust tips.
      const gate = tall || truck ? .57 : .42
      trim.line(ink, .006, [s*gate,belt*.4,taper(L,gate)], [s*gate,belt*.59,taper(L,gate)],
        [s*gate,belt*.83,taper(L,gate)], [s*.64,belt*.95,taper(L,.64)])
      trim.add(new T.BoxGeometry(.17,.025,.025).translate(s*.49,belt*.46,taper(L,.49)+.009),0xb6221d)
      if (sport || s < 0) {
        trim.add(new T.CylinderGeometry(.064,.064,.105,20,1,true).rotateX(Math.PI/2).translate(s*.64,sill+.052,L+.008),alloy)
        trim.add(new T.CircleGeometry(.06,20).translate(s*.64,sill+.052,L+.046),ink)
      }
    }
    trim.add(new T.BoxGeometry(.54,.21,.028).translate(0,belt*.51,L+.013),graphite)
    trim.add(new T.TorusGeometry(.045,.009,6,24).scale(1.4,.8,1).translate(0,belt*.782,L+.01),alloy)
    trim.add(new T.BoxGeometry(.16,.012,.018).translate(0,belt*.782,L+.014),alloy)
    if (tall) {
      trim.line(ink,.014,[-.04,belt+.062,b+.006],[.32,belt+.125,b-.007],[.55,belt+.17,b-.036])
      trim.add(new T.BoxGeometry(.39,.038,.03).translate(0,roof-.108,d+.021),0xc51f23)
    } else if (sport) {
      for (let i=-2;i<=2;i++) trim.add(new T.BoxGeometry(.024,.1,.155).translate(i*.15,sill,L-.018),ink)
    }
  }
  return { shell, glass, trim, head, tail, spec }
}

function detailed(kind: VehicleKind) {
  const { shell, glass, trim, head, tail, spec } = build(kind, false)
  return { spec, shell: shell.finish(), windows: glass.finish(), details: trim.finish(true),
    head: head.finish(), tail: tail.finish(), wheel: wheelGeometry(spec.radius, spec.spokes) }
}

const cache = new Map<VehicleKind, ReturnType<typeof detailed>>()
export function coachwork(kind: VehicleKind) {
  let model = cache.get(kind)
  if (!model) cache.set(kind, model = detailed(kind))
  return model
}

// The view already caches and clones one prototype per kind/color.
export function trafficGeometry(kind: VehicleKind, color: number) {
  return build(kind, true, color).shell.finish(true)
}