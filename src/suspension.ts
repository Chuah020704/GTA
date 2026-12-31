type Sample = (x: number, z: number) => number | null
const limit = (v: number, max: number) => Math.max(-max, Math.min(max, v))

// Distances in metres, positive pitch raises the nose (-Z). Spring positions
// are displacements from static sag; gravity is balanced by preload at rest.
export class Suspension {
  readonly corners: { x: number; z: number; road: number; height: number; velocity: number }[] = []
  lift = 0
  pitch = 0
  roll = 0
  private vertical = 0
  private pitchRate = 0
  private rollRate = 0
  private speed = 0
  private lastX = Infinity
  private lastZ = Infinity
  private travel: number

  constructor(track: number, axle: number, radius: number) {
    this.travel = radius * .32
    for (const z of [-axle, axle]) for (const x of [-track, track]) {
      this.corners.push({ x, z, road: 0, height: 0, velocity: 0 })
    }
  }

  step(x: number, z: number, yaw: number, sample: Sample, speed: number, turn: number, brake: boolean, dt: number) {
    const reset = dt <= 0 || dt > .25 || Math.hypot(x - this.lastX, z - this.lastZ) > 10
    this.lastX = x
    this.lastZ = z
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const center = sample(x, z)
    const { x: halfTrack, z: halfBase } = this.corners[3]
    let mean = 0, front = 0, right = 0
    for (const w of this.corners) {
      const y = sample(x + c * w.x + s * w.z, z - s * w.x + c * w.z)
      // Keep the view's center road clearance; never pull a corner to the seabed.
      w.road = center === null || y === null ? 0 : limit(y - center, .55)
      mean += w.road / 4
      front -= w.road * w.z / (4 * halfBase ** 2)
      right += w.road * w.x / (4 * halfTrack ** 2)
      if (reset) {
        w.height = w.road
        w.velocity = 0
      }
    }
    const acceleration = reset ? 0 : limit((speed - this.speed) / dt, 12)
    this.speed = speed
    if (reset) {
      this.lift = mean
      this.pitch = limit(front, .32)
      this.roll = limit(right, .28)
      this.vertical = this.rollRate = this.pitchRate = 0
    }

    const longitudinal = acceleration - (brake ? limit(speed, 3) : 0)
    const lateral = limit(speed * speed * Math.tan(turn * .42) / (2 * halfBase), 10)
    const steps = reset ? 1 : Math.ceil(dt * 120)
    const h = reset ? 0 : dt / steps
    for (let i = 0; i < steps; i++) {
      let force = 0, pitchMoment = longitudinal * .52, rollMoment = lateral * .52
      for (const w of this.corners) {
        const mount = this.lift - w.z * this.pitch + w.x * this.roll
        const rate = this.vertical - w.z * this.pitchRate + w.x * this.rollRate
        // Unilateral road contact: rise over bumps immediately, rebound into dips.
        w.velocity += (360 * (mount - w.height) + 24 * (rate - w.velocity) - 40) * h
        w.height += w.velocity * h
        const stop = mount + this.travel
        const floor = Math.max(w.road, mount - this.travel)
        if (w.height <= floor || w.height >= stop) {
          w.height = Math.min(stop, floor > w.height ? floor : w.height)
          w.velocity = 0
        }
        // Mass-normalized spring and viscous damper at each rigid-body mount.
        const load = (115 * (w.height - mount) + 15 * (w.velocity - rate)) / 4
        force += load
        pitchMoment -= load * w.z
        rollMoment += load * w.x
      }
      this.vertical += force * h
      this.pitchRate += pitchMoment / (halfBase ** 2) * h
      this.rollRate += rollMoment / (halfTrack ** 2) * h
      this.lift = limit(this.lift + this.vertical * h, .55)
      this.pitch = limit(this.pitch + this.pitchRate * h, .32)
      this.roll = limit(this.roll + this.rollRate * h, .28)
    }
  }
}