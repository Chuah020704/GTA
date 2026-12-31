import { buildings, coast, district, landmarks, roads, route, towns, type Point } from './island.ts'
import type { Game } from './game.ts'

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
  const scale = size / (full ? 2280 : 205)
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
  c.lineJoin = c.lineCap = 'round'

  const loop = [...coast, coast[0]!]

  // Mauritian barrier reef foam & turquoise coral lagoon halo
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

  // GPS route plotting
  const step = g.currentStep
  if (step) {
    if (step.mode === 'drive' && !g.driving) {
      const vehTarget = g.target ?? g.car
      const roadPath = route(vehTarget, step)
      line(roadPath, '#493a1d', full ? 12 : 13)
      line(roadPath, '#ffc44e', full ? 7 : 8)

      const walkPath = [g.human, vehTarget]
      c.save()
      c.setLineDash(full ? [10, 10] : [9, 9])
      line(walkPath, '#493a1d', full ? 10 : 11)
      line(walkPath, '#ffd56b', full ? 5.5 : 6.5)
      c.restore()
    } else {
      const path = route(g.focus, step)
      const isFoot = step.mode === 'foot' && !g.driving
      line(path, isFoot ? '#133b33' : '#493a1d', full ? 12 : 13)
      line(path, isFoot ? '#38e8b0' : '#ffc44e', full ? 7 : 8)
    }
  }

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
      const labelPos = { x: lm.x, z: lm.z + meta.dz }
      c.font = 'bold 16px Barlow, sans-serif'
      c.lineWidth = 6
      c.strokeStyle = '#10202b'
      c.fillStyle = '#c5e4da'
      c.strokeText(meta.label, x(labelPos), y(labelPos))
      c.fillText(meta.label, x(labelPos), y(labelPos))
    }

    for (const { name, xs, zs } of towns) {
      const p = { x: (xs[0]! + xs.at(-1)!) / 2, z: (zs[0]! + zs.at(-1)!) / 2 }
      c.font = 'bold 28px Barlow, sans-serif'
      c.lineWidth = 9
      c.strokeStyle = '#11212f'
      c.fillStyle = '#ffffff'
      c.strokeText(name, x(p), y(p))
      c.fillText(name, x(p), y(p))
    }
  }

  // Parked driveable vehicles as crisp diamonds
  for (let i = 0; i < g.vehicles.length; i++) {
    if (g.driving && i === g.activeVehicle) continue
    const v = g.vehicles[i]!
    const vx = x(v)
    const vy = y(v)
    if (!full && (vx < -18 || vx > size + 18 || vy < -18 || vy > size + 18)) continue
    const isActiveCar = i === g.activeVehicle
    const r = full ? (isActiveCar ? 8.5 : 6.2) : isActiveCar ? 9.5 : 7.2
    c.save()
    c.translate(vx, vy)
    c.rotate(Math.PI / 4)
    c.lineWidth = 3
    c.strokeStyle = '#122028'
    c.fillStyle = isActiveCar ? '#ffbc40' : '#67e1ba'
    c.strokeRect(-r, -r, r * 2, r * 2)
    c.fillRect(-r, -r, r * 2, r * 2)
    c.restore()
  }

  // Current mission steps
  const mission = g.currentMission
  if (mission) {
    const pulse = 1 + 0.13 * Math.sin(performance.now() * 0.006)
    for (let i = 0; i < mission.steps.length; i++) {
      if (!full && i !== g.stepIndex) continue
      const p = mission.steps[i]!
      const px = x(p)
      const py = y(p)
      const active = i === g.stepIndex
      const done = i < g.stepIndex
      const activeColor = p.mode === 'foot' ? '#38e8b0' : '#ffca50'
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
  c.save()
  c.translate(x(g.focus), y(g.focus))
  c.rotate(g.yaw)
  c.beginPath()
  c.moveTo(0, -30)
  c.lineTo(19, 20)
  c.lineTo(0, 12)
  c.lineTo(-19, 20)
  c.closePath()
  c.fillStyle = '#ffffff'
  c.lineWidth = 7
  c.strokeStyle = '#142025'
  c.stroke()
  c.fill()
  c.restore()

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

  if (!full) {
    const el = document.getElementById('district')
    if (el) el.textContent = district(g.focus)
  }
}