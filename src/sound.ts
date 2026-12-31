// Local Web Audio synthesis, started only from a player gesture.

interface EngineProfile {
  readonly base: number
  readonly pitchScale: number
  readonly minCutoff: number
  readonly cutoffScale: number
  readonly q: number
  readonly detune: number
  readonly subMix: number
}

const COUPE_PROFILE: EngineProfile = {
  base: 46,
  pitchScale: 3.2,
  minCutoff: 225,
  cutoffScale: 26,
  q: 1.65,
  detune: 8,
  subMix: 0.46,
}

const OFFROAD_PROFILE: EngineProfile = {
  base: 33,
  pitchScale: 2.45,
  minCutoff: 190,
  cutoffScale: 20,
  q: 1.35,
  detune: 10,
  subMix: 0.66,
}

const VAN_PROFILE: EngineProfile = {
  base: 30,
  pitchScale: 2.1,
  minCutoff: 180,
  cutoffScale: 16.5,
  q: 1.15,
  detune: 12,
  subMix: 0.7,
}

const SEDAN_PROFILE: EngineProfile = {
  base: 39,
  pitchScale: 2.75,
  minCutoff: 200,
  cutoffScale: 22,
  q: 1.05,
  detune: 7,
  subMix: 0.54,
}

function getEngineProfile(kind?: string): EngineProfile {
  switch (kind) {
    case 'coupe':
      return COUPE_PROFILE
    case 'suv':
    case 'pickup':
      return OFFROAD_PROFILE
    case 'van':
      return VAN_PROFILE
    default:
      return SEDAN_PROFILE
  }
}

function createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = sampleRate * 4
  const fade = 2048
  const warmup = 512
  const raw = new Float32Array(length + fade)
  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  for (let i = -warmup; i < raw.length; i++) {
    const white = Math.random() * 2 - 1
    b0 = 0.99886 * b0 + white * 0.0555179
    b1 = 0.99332 * b1 + white * 0.0750759
    b2 = 0.969 * b2 + white * 0.153852
    b3 = 0.8665 * b3 + white * 0.3104856
    b4 = 0.55 * b4 + white * 0.5329522
    b5 = -0.7616 * b5 - white * 0.016898
    const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
    b6 = white * 0.115926
    if (i >= 0) raw[i] = sample
  }
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const out = buffer.getChannelData(0)
  out.set(raw.subarray(0, length))
  // Crossfade tail continuation into buffer start for a seamless loop boundary
  for (let i = 0; i < fade; i++) {
    const alpha = i / fade
    out[i] = (raw[i] ?? 0) * alpha + (raw[length + i] ?? 0) * (1 - alpha)
  }
  return buffer
}

export class Sound {
  ctx?: AudioContext
  enabled = false

  private engine?: OscillatorNode
  private subEngine?: OscillatorNode
  private subGain?: GainNode
  private engineFilter?: BiquadFilterNode
  private volume?: GainNode
  private surfFilter?: BiquadFilterNode
  private ambientVolume?: GainNode
  private hornUntil = 0

  toggle(): void {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext())

      // Dual-oscillator vehicle engine synthesis chain
      const leadGain = c.createGain()
      leadGain.gain.value = 0.62
      this.subGain = c.createGain()
      this.subGain.gain.value = SEDAN_PROFILE.subMix

      this.engineFilter = c.createBiquadFilter()
      this.engineFilter.type = 'lowpass'
      this.engineFilter.frequency.value = SEDAN_PROFILE.minCutoff
      this.engineFilter.Q.value = SEDAN_PROFILE.q

      this.volume = c.createGain()
      this.volume.gain.value = 0

      this.engine = c.createOscillator()
      this.engine.type = 'sawtooth'
      this.engine.frequency.value = SEDAN_PROFILE.base
      this.engine.detune.value = SEDAN_PROFILE.detune

      this.subEngine = c.createOscillator()
      this.subEngine.type = 'triangle'
      this.subEngine.frequency.value = SEDAN_PROFILE.base
      this.subEngine.detune.value = -SEDAN_PROFILE.detune

      this.engine.connect(leadGain).connect(this.engineFilter)
      this.subEngine.connect(this.subGain).connect(this.engineFilter)
      this.engineFilter.connect(this.volume).connect(c.destination)
      this.engine.start()
      this.subEngine.start()

      // Tropical Indian Ocean surf & breeze synthesis chain
      const noise = c.createBufferSource()
      noise.buffer = createPinkNoiseBuffer(c)
      noise.loop = true

      this.surfFilter = c.createBiquadFilter()
      this.surfFilter.type = 'lowpass'
      this.surfFilter.frequency.value = 420
      this.surfFilter.Q.value = 0.7

      const surfWaveGain = c.createGain()
      surfWaveGain.gain.value = 0.72

      this.ambientVolume = c.createGain()
      this.ambientVolume.gain.value = 0

      const surfLfo = c.createOscillator()
      surfLfo.type = 'sine'
      surfLfo.frequency.value = 0.14

      const lfoFilterDepth = c.createGain()
      lfoFilterDepth.gain.value = 145
      const lfoAmpDepth = c.createGain()
      lfoAmpDepth.gain.value = 0.28

      surfLfo.connect(lfoFilterDepth).connect(this.surfFilter.frequency)
      surfLfo.connect(lfoAmpDepth).connect(surfWaveGain.gain)

      noise.connect(this.surfFilter).connect(surfWaveGain).connect(this.ambientVolume).connect(c.destination)
      surfLfo.start()
      noise.start()
    }

    this.enabled = !this.enabled
    if (this.enabled) {
      void this.ctx.resume()
      this.chime()
    } else {
      const t = this.ctx.currentTime
      this.volume?.gain.cancelScheduledValues(t)
      this.volume?.gain.setTargetAtTime(0, t, 0.015)
      this.ambientVolume?.gain.cancelScheduledValues(t)
      this.ambientVolume?.gain.setTargetAtTime(0, t, 0.015)
    }
  }

  update(driving: boolean, speed: number, kind?: string, coastal?: boolean): void {
    const c = this.ctx
    if (
      !c ||
      !this.engine ||
      !this.subEngine ||
      !this.subGain ||
      !this.engineFilter ||
      !this.volume ||
      !this.surfFilter ||
      !this.ambientVolume
    ) {
      return
    }

    const t = c.currentTime
    const spd = Math.abs(speed)
    const profile = getEngineProfile(kind)
    const pitch = profile.base + spd * profile.pitchScale
    const cutoff = Math.min(950, Math.max(180, profile.minCutoff + spd * profile.cutoffScale))

    this.engine.frequency.setTargetAtTime(pitch, t, 0.085)
    this.subEngine.frequency.setTargetAtTime(pitch, t, 0.095)
    this.engine.detune.setTargetAtTime(profile.detune, t, 0.1)
    this.subEngine.detune.setTargetAtTime(-profile.detune, t, 0.1)
    this.subGain.gain.setTargetAtTime(profile.subMix, t, 0.08)
    this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.08)
    this.engineFilter.Q.setTargetAtTime(profile.q, t, 0.1)

    const engineGain = this.enabled && driving ? Math.min(0.072, 0.026 + spd * 0.0022) : 0
    this.volume.gain.setTargetAtTime(engineGain, t, 0.055)

    if (!this.enabled || coastal === undefined) {
      this.ambientVolume.gain.setTargetAtTime(0, t, 0.06)
    } else {
      const baseAmbient = coastal ? 0.032 : 0.014
      const duck = driving ? Math.max(0.35, 0.72 - Math.min(0.37, spd * 0.014)) : 1
      this.surfFilter.frequency.setTargetAtTime(coastal ? 510 : 340, t, 0.3)
      this.ambientVolume.gain.setTargetAtTime(baseAmbient * duck, t, 0.18)
    }
  }

  horn(kind?: string): void {
    const c = this.ctx
    if (!c || !this.enabled) return

    const now = c.currentTime
    if (now < this.hornUntil) return
    this.hornUntil = now + 0.26

    const heavy = kind === 'suv' || kind === 'pickup' || kind === 'van'
    const tones = heavy ? [311, 392] : [440, 554]

    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = heavy ? 1050 : 1450
    filter.Q.value = 1.6

    const gain = c.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.052, now + 0.012)
    gain.gain.setValueAtTime(0.048, now + 0.21)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28)

    filter.connect(gain).connect(c.destination)

    for (const freq of tones) {
      const osc = c.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = freq
      osc.connect(filter)
      osc.start(now)
      osc.stop(now + 0.29)
    }
  }

  chime(major = false): void {
    const c = this.ctx
    if (!c || !this.enabled) return

    if (major) {
      const notes = [523.25, 659.25, 783.99, 1174.66]
      for (const [i, note] of notes.entries()) {
        const t = c.currentTime + i * 0.085
        const duration = i === notes.length - 1 ? 0.65 : 0.48
        const gain = c.createGain()
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.linearRampToValueAtTime(0.05, t + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
        gain.connect(c.destination)

        const main = c.createOscillator()
        main.type = 'triangle'
        main.frequency.value = note
        main.connect(gain)
        main.start(t)
        main.stop(t + duration + 0.02)

        const shimmer = c.createOscillator()
        shimmer.type = 'sine'
        shimmer.frequency.value = note
        shimmer.detune.value = 6
        shimmer.connect(gain)
        shimmer.start(t)
        shimmer.stop(t + duration + 0.02)
      }
      return
    }

    const notes = [523.25, 783.99, 1046.5]
    for (const [i, note] of notes.entries()) {
      const t = c.currentTime + i * 0.07
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = 'triangle'
      osc.frequency.value = note
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.048, t + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
      osc.connect(gain).connect(c.destination)
      osc.start(t)
      osc.stop(t + 0.27)
    }
  }
}