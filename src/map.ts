import { buildings, coast, district, isWater, landmarks, offshoreLimit, roads, route, towns, type Point } from './island.ts'
import type { Game } from './game.ts'
import { places, room, strangers, type Place } from './places.ts'

const ink = '#10202b'
const foot = '#38e8b0'
const drive = '#ffc44e'
const water = '#74eaff'
const colors = { shop: '#ff9470', plant: '#ffe35c', stranger: '#d6a3ff' }

function player(c: CanvasRenderingContext2D, x: number, y: number, yaw: number, radius: number) {
  c.save()
  c.translate(x, y)
  c.rotate(yaw)
  c.scale(radius / 30, radius / 30)
  c.beginPath()
  c.moveTo(0, -30)
  c.lineTo(19, 20)
  c.lineTo(0, 12)
  c.lineTo(-19, 20)
  c.closePath()
  c.fillStyle = '#ffffff'
  c.lineWidth = 7
  c.strokeStyle = ink
  c.stroke()
  c.fill()
  c.restore()
}

function badge(c: CanvasRenderingContext2D, kind: keyof typeof colors, x: number, y: number, r: number) {
  c.save()
  c.translate(x, y)
  c.scale(r / 16, r / 16)
  c.fillStyle = colors[kind]
  c.strokeStyle = ink
  c.lineWidth = 3
  c.beginPath()
  c.arc(0, 0, 16, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = ink
  c.beginPath()
  if (kind === 'shop') {
    c.arc(0, -4, 5, Math.PI, 2 * Math.PI)
    c.stroke()
    c.fillRect(-9, -4, 18, 13)
  } else if (kind === 'plant') {
    c.moveTo(4, -12)
    c.lineTo(-9, 2)
    c.lineTo(-1, 2)
    c.lineTo(-4, 12)
    c.lineTo(9, -2)
    c.lineTo(1, -2)
    c.fill()
  } else {
    c.roundRect(-10, -8, 20, 14, 4)
    c.moveTo(-6, 5)
    c.lineTo(-6, 11)
    c.lineTo(2, 5)
    c.fill()
    c.fillStyle = colors.stranger
    for (const dx of [-5, 0, 5]) c.fillRect(dx - 1.5, -2.5, 3, 3)
  }
  c.restore()
}

function drawRoom(c: CanvasRenderingContext2D, g: Game, place: Place, size: number, full: boolean) {
  c.save()
  c.scale(size / 400, size / 400)
  c.fillStyle = ink
  c.fillRect(0, 0, 400, 400)
  const scale = Math.min(130 / room.halfWidth, 105 / room.halfDepth)
  const x = (p: Point) => 200 + p.x * scale
  const y = (p: Point) => 198 + p.z * scale
  const w = room.halfWidth * scale, h = room.halfDepth * scale
  c.fillStyle = '#213846'
  c.fillRect(200 - w, 198 - h, w * 2, h * 2)
  c.strokeStyle = '#93b5bd'
  c.lineWidth = 5
  c.strokeRect(200 - w, 198 - h, w * 2, h * 2)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = colors[place.kind]
  c.font = 'bold 21px Barlow, sans-serif'
  c.fillText(place.name, 200, 59, full ? 360 : 248)
  const target = g.target
  if (target) {
    c.beginPath()
    c.moveTo(x(g.human), y(g.human))
    c.lineTo(x(target), y(target))
    c.strokeStyle = foot
    c.setLineDash([6, 8])
    c.stroke()
    c.setLineDash([])
  }
  for (const p of [room.counter, room.exit]) {
    const counter = p === room.counter
    const color = counter ? colors[place.kind] : '#ffffff'
    c.beginPath()
    c.arc(x(p), y(p), room.radius * scale, 0, 2 * Math.PI)
    c.fillStyle = color + '26'
    c.fill()
    c.strokeStyle = p === target ? foot : color
    c.lineWidth = p === target ? 5 : 2
    c.stroke()
    c.fillStyle = color
    c.fillRect(x(p) - 34, counter ? y(p) - 27 : 198 + h - 4, 68, 8)
    c.font = 'bold 23px Barlow, sans-serif'
    c.fillText(counter ? 'Counter' : 'Exit', x(p) + (counter ? -81 : 76), y(p) - 6)
  }
  player(c, x(g.human), y(g.human), g.yaw, 17)
  c.restore()
}

const LANDMARK_LABELS: Record<string, { label: string; dz: number }> = {
  'Cap Malheureux Chapel': { label: 'CAP MALHEUREUX', dz: -26 },
  'Le Morne Brabant': { label: 'LE MORNE', dz: 28 },
  'Pieter Both Summit': { label: 'PIETER BOTH', dz: 26 },
  'Black River Reserve': { label: 'BLACK RIVER', dz: 24 },
}

const HIGHLAND_CONTOURS: Array<{ x: number; z: number; r: number }> = [
  { x: 239, z: 10, r: 155 },
  { x: 251, z: 430, r: 150 },
  { x: -339, z: -233, r: 98 },
  { x: 563, z: -396, r: 104 },
  { x: -755, z: 785, r: 118 },
]

export function drawMap(canvas: HTMLCanvasElement, g: Game, full = false): void {
  const c = canvas.getContext('2d')!
  const size = canvas.width
  c.lineJoin = c.lineCap = 'round'
  if (!full) {
    const el = document.getElementById('district')
    if (el) el.textContent = g.interior?.name ?? (g.inWater ? (g.driving ? 'Afloat' : 'Swimming') : district(g.focus))
  }
  if (g.interior) return drawRoom(c, g, g.interior, size, full)

  const scale = size / (full ? 2480 : g.driving || g.inWater ? 205 : 115)
  const center = full ? { x: 0, z: 0 } : g.focus
  const x = (p: Point) => size / 2 + (p.x - center.x) * scale
  const y = (p: Point) => size / 2 + (p.z - center.z) * scale

  const tracePath = (path: Point[]) => {
    c.beginPath()
    for (let i = 0; i < path.length; i++) {
      const p = path[i]!
      if (i === 0) c.moveTo(x(p), y(p))
      else c.lineTo(x(p), y(p))
    }
  }

  const line = (path: Point[], color: string, width: number) => {
    tracePath(path)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }

  // Deep Indian Ocean backdrop
  if (full) {
    const ocean = c.createRadialGradient(size * 0.5, size * 0.5, size * 0.12, size * 0.5, size * 0.5, size * 0.72)
    ocean.addColorStop(0, '#175a73')
    ocean.addColorStop(1, '#0d364a')
    c.fillStyle = ocean
  } else {
    c.fillStyle = '#144c63'
  }
  c.fillRect(0, 0, size, size)

  const loop = [...coast, coast[0]!]

  // Mauritian barrier reef foam & turquoise coral lagoon halo
  line(loop, water, scale * offshoreLimit * 2)
  line(loop, '#175a73', scale * offshoreLimit * 2 - 3)
  line(loop, 'rgba(150, 238, 236, 0.3)', scale * 158)
  line(loop, '#1b828e', scale * 132)
  line(loop, '#31abb0', scale * 58)

  // Lush volcanic island interior & highland relief contours
  tracePath(loop)
  c.fillStyle = '#234235'
  c.fill()

  c.save()
  tracePath(loop)
  c.clip()
  for (const h of HIGHLAND_CONTOURS) {
    c.beginPath()
    c.arc(x(h), y(h), h.r * scale, 0, Math.PI * 2)
    c.fillStyle = 'rgba(66, 108, 72, 0.34)'
    c.fill()
    c.beginPath()
    c.arc(x(h), y(h), h.r * 0.58 * scale, 0, Math.PI * 2)
    c.fillStyle = 'rgba(96, 134, 88, 0.28)'
    c.fill()
  }
  c.restore()

  // Coral sand shoreline & coastal edge
  tracePath(loop)
  c.strokeStyle = '#cbb889'
  c.lineWidth = scale * 8.5
  c.stroke()
  c.strokeStyle = '#5e6f57'
  c.lineWidth = Math.max(1.2, scale * 1.8)
  c.stroke()

  // Buildings
  c.fillStyle = '#17262d'
  for (const b of buildings) {
    c.fillRect(x(b) - (b.w * scale) / 2, y(b) - (b.d * scale) / 2, b.w * scale, b.d * scale)
  }

  // Street network (casing + asphalt)
  for (const r of roads) line([r.a, r.b], '#1b2932', scale * 13.5)
  for (const r of roads) line([r.a, r.b], '#8b989d', scale * 10.6)

  // Only road legs use the street graph. Dashes indicate a bearing, not a road.
  const step = g.currentStep
  const target = g.target
  const pickup = step?.mode === 'drive' && !g.driving ? target : undefined
  if (step && target) {
    const wet = g.inWater || isWater(target)
    if (step.mode === 'drive' && !wet) {
      const path = route(pickup ?? g.focus, step)
      line(path, '#493a1d', 12)
      line(path, drive, 7)
    }
    if (wet || pickup || step.mode !== 'drive') {
      const path = [g.focus, target]
      c.save()
      c.setLineDash([10, 9])
      line(path, ink, 10)
      line(path, wet ? water : foot, 6)
      c.restore()
    }
  }

  // Reserve screen space rather than shifting the underlying world coordinates.
  const occupied: Array<{ x: number; y: number; w: number; h: number }> = []
  const reserve = (px: number, py: number, w: number, h = w) => occupied.push({ x: px, y: py, w, h })
  const arrow = full ? 19 : 23
  reserve(x(g.focus), y(g.focus), arrow + 3)
  reserve(size / 2, 31, 24)
  if (!full) reserve(size / 2, size * 0.88, 145, 36)
  for (const [i, p] of (g.currentMission?.steps ?? []).entries()) {
    if (!p.interaction && (full || i === g.stepIndex)) reserve(x(p), y(p), i === g.stepIndex ? 20 : 12)
  }

  // Search outwards, favouring the side of the street the marker belongs to.
  const layout = (p: Point, w: number, h: number, side = 0) => {
    const ax = x(p), ay = y(p)
    const fits = (px: number, py: number) => {
      if (px < w || px > size - w || py < h || py > size - h) return false
      if (!full && Math.hypot(px - size / 2, py - size / 2) + Math.max(w, h) > size / 2) return false
      return !occupied.some(b => Math.abs(px - b.x) < w + b.w && Math.abs(py - b.y) < h + b.h)
    }
    for (let r = 0; r <= (full ? 144 : 72); r += 12) {
      for (let i = 0; i < (r ? 16 : 1); i++) {
        const angle = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 8
        const px = ax + (side || 1) * r * Math.cos(angle)
        const py = ay + r * Math.sin(angle)
        if (!fits(px + side * (w - h), py)) continue
        reserve(px + side * (w - h), py, w, h)
        return { px, py }
      }
    }
  }

  // Anchor doors first: a wide name tag can otherwise crowd out the plant below Dev.
  const pins = [...places, ...strangers].flatMap(p => {
    if (!full && Math.hypot(x(p) - size / 2, y(p) - size / 2) > size / 2) return []
    const active = step?.interaction === p
    const kind: keyof typeof colors = 'kind' in p ? p.kind : 'stranger'
    const r = full ? 15 : 20
    const name = kind === 'stranger' ? p.name : ''
    c.font = `bold ${full ? 20 : 24}px Barlow, sans-serif`
    const extra = name ? c.measureText(name).width + 12 : 0
    const side = x(p) < size / 2 ? -1 : 1
    const h = r + (active ? 9 : 4)
    const labeled = layout(p, h + extra / 2, h, side)
    const pos = labeled ?? layout(p, h, h)
    if (!pos) return []
    return [{ ...pos, p, kind, name: labeled ? name : '', side, r, active }]
  })

  const leader = (p: Point, px: number, py: number) => {
    if (px === x(p) && py === y(p)) return
    c.beginPath()
    c.moveTo(x(p), y(p))
    c.lineTo(px, py)
    c.strokeStyle = ink
    c.lineWidth = 5
    c.stroke()
    c.strokeStyle = '#f0f6ff'
    c.lineWidth = 2
    c.stroke()
  }
  for (const pin of pins) leader(pin.p, pin.px, pin.py)

  // Include a stopped traffic car if the game selected it for entry.
  const parked: Point[] = g.vehicles.filter((v, i) => v !== pickup && !(g.driving && i === g.activeVehicle))
  if (pickup) parked.unshift(pickup)
  const cars = parked.flatMap(v => {
    if (!full && Math.hypot(x(v) - size / 2, y(v) - size / 2) > size / 2) return []
    const selected = v === pickup
    const r = selected ? 10 : 7
    const pos = layout(v, r * 1.5 + 3, r * 1.5 + 3)
    if (!pos) return []
    leader(v, pos.px, pos.py)
    return [{ ...pos, selected, r }]
  })

  // Full Mauritius Island Atlas labels (key landmarks + 6 towns)
  if (full) {
    c.textAlign = 'center'
    c.textBaseline = 'middle'

    for (const lm of landmarks) {
      const meta = LANDMARK_LABELS[lm.name]
      if (!meta) continue
      const lx = x(lm)
      const ly = y(lm)
      if (lm.kind === 'peak') {
        c.beginPath()
        c.moveTo(lx, ly - 8)
        c.lineTo(lx + 7, ly + 5)
        c.lineTo(lx - 7, ly + 5)
        c.closePath()
        c.fillStyle = '#d7e8dc'
        c.strokeStyle = '#12222c'
        c.lineWidth = 3
        c.stroke()
        c.fill()
      } else {
        c.beginPath()
        c.arc(lx, ly, 4.5, 0, Math.PI * 2)
        c.fillStyle = '#9fe7d5'
        c.strokeStyle = '#12222c'
        c.lineWidth = 2.5
        c.stroke()
        c.fill()
      }
      c.font = 'bold 16px Barlow, sans-serif'
      reserve(lx, ly, 8)
      const label = layout({ x: lm.x, z: lm.z + meta.dz }, c.measureText(meta.label).width / 2 + 4, 11)
      if (!label) continue
      c.lineWidth = 6
      c.strokeStyle = '#10202b'
      c.fillStyle = '#c5e4da'
      c.strokeText(meta.label, label.px, label.py)
      c.fillText(meta.label, label.px, label.py)
    }

    for (const { name, xs, zs } of towns) {
      const p = { x: (xs[0]! + xs.at(-1)!) / 2, z: (zs[0]! + zs.at(-1)!) / 2 }
      c.font = 'bold 28px Barlow, sans-serif'
      const label = layout(p, c.measureText(name).width / 2 + 6, 20)
      if (!label) continue
      c.lineWidth = 9
      c.strokeStyle = '#11212f'
      c.fillStyle = '#ffffff'
      c.strokeText(name, label.px, label.py)
      c.fillText(name, label.px, label.py)
    }
  }

  // Parked driveable vehicles as crisp diamonds
  for (const { px, py, selected, r } of cars) {
    c.save()
    c.translate(px, py)
    c.rotate(Math.PI / 4)
    c.lineWidth = 3
    c.strokeStyle = '#122028'
    c.fillStyle = selected ? drive : '#7dd3fc'
    c.strokeRect(-r, -r, r * 2, r * 2)
    c.fillRect(-r, -r, r * 2, r * 2)
    c.restore()
  }

  for (const { px, py, kind, name, side, r, active } of pins) {
    if (active) {
      c.beginPath()
      c.arc(px, py, r + 5, 0, Math.PI * 2)
      c.strokeStyle = foot
      c.lineWidth = 5
      c.stroke()
    }
    badge(c, kind, px, py, r)
    if (!name) continue
    c.font = `bold ${full ? 20 : 24}px Barlow, sans-serif`
    c.textAlign = side < 0 ? 'right' : 'left'
    c.textBaseline = 'middle'
    c.lineWidth = 6
    c.strokeStyle = ink
    c.fillStyle = '#ffffff'
    const tx = px + side * (r + (active ? 12 : 6))
    c.strokeText(name, tx, py)
    c.fillText(name, tx, py)
  }

  // Current mission steps
  const mission = g.currentMission
  if (mission) {
    const pulse = 1 + 0.13 * Math.sin(performance.now() * 0.006)
    for (let i = 0; i < mission.steps.length; i++) {
      if (!full && i !== g.stepIndex) continue
      const p = mission.steps[i]!
      if (p.interaction) continue // One badge even for repeat visits to the same person.
      const px = x(p)
      const py = y(p)
      const active = i === g.stepIndex
      const done = i < g.stepIndex
      const activeColor = p.mode === 'foot' ? foot : drive
      const radius = active ? 15.5 * pulse : 10

      if (active) {
        c.beginPath()
        c.arc(px, py, radius + 6.5, 0, Math.PI * 2)
        c.fillStyle = p.mode === 'foot' ? 'rgba(56, 232, 176, 0.25)' : 'rgba(255, 202, 80, 0.25)'
        c.fill()
      }

      c.beginPath()
      c.arc(px, py, radius, 0, Math.PI * 2)
      c.fillStyle = active ? activeColor : done ? '#67e1ba' : '#182534'
      c.fill()
      c.strokeStyle = '#ffffff'
      c.lineWidth = 4
      c.stroke()
    }
  }

  // Player directional arrow
  player(c, x(g.focus), y(g.focus), g.yaw, arrow)

  // North compass badge
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = '#121e28'
  c.beginPath()
  c.arc(size / 2, 31, 23, 0, Math.PI * 2)
  c.fill()
  c.font = 'bold 26px Barlow, sans-serif'
  c.fillStyle = '#ffffff'
  c.fillText('N', size / 2, 31)
}