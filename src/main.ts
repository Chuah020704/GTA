import './style.css'
import {
  createElement,
  Flag,
  Sun,
  Moon,
  Pause,
  VolumeX,
  Volume2,
  Play,
  RotateCcw,
  ChevronDown,
  Map,
  Mouse,
} from 'lucide'
import { Game, VEHICLE_SPECS, formatClock, formatTime, missions, paints } from './game.ts'
import { distance } from './island.ts'
import { createView } from './view.ts'
import { controls, type Action } from './controls.ts'
import { drawMap } from './map.ts'
import { Sound } from './sound.ts'

const icons = { Flag, Sun, Pause, VolumeX, Play, RotateCcw, ChevronDown, Map }
document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
  el.replaceWith(createElement(icons[el.dataset.icon as keyof typeof icons]))
})

const $ = (id: string) => document.getElementById(id)!
const text = (id: string, value: string) => {
  const el = $(id)
  if (el.textContent !== value) el.textContent = value
}

const world = $('world') as HTMLCanvasElement
const game = new Game()
const sound = new Sound()
const storage = 'mauritius:save'

try {
  const raw = localStorage.getItem(storage)
  if (raw) {
    const saved = JSON.parse(raw) as { best?: unknown; cash?: unknown }
    if (typeof saved.best === 'number' && Number.isFinite(saved.best) && saved.best > 0) game.best = saved.best
    if (typeof saved.cash === 'number' && Number.isFinite(saved.cash) && saved.cash >= 0) game.cash = saved.cash
  }
} catch {
  /* Storage is optional in private browsing. */
}

function saveProgress() {
  try {
    localStorage.setItem(storage, JSON.stringify({ best: game.best, cash: game.cash }))
  } catch {
    /* Session only. */
  }
}

let screen: 'game' | 'menu' | 'atlas' = 'game'
let lastHint = ''
let lastMap = -1
let lastNight: boolean | null = null

function renderContracts() {
  const root = $('contracts')
  root.replaceChildren(
    ...missions.map((m, i) => {
      const done = game.completedMissions.has(i)
      const active = !game.allComplete && game.missionIndex === i
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = `contract${active ? ' active' : ''}${done ? ' done' : ''}`
      btn.setAttribute('aria-current', active ? 'true' : 'false')

      const head = document.createElement('div')
      head.className = 'contract-head'
      const title = document.createElement('strong')
      title.textContent = m.title
      const badge = document.createElement('span')
      badge.className = 'contract-badge'
      badge.textContent = done ? '✓ Completed' : active ? 'Active' : m.timed ? 'Timed' : `${m.steps.length} stops`
      head.append(title, badge)

      const meta = document.createElement('div')
      meta.className = 'contract-meta'
      meta.textContent = `${done ? '✓ ' : ''}${m.region}  ·  ${m.steps.length} waypoints`

      btn.append(head, meta)
      btn.onclick = () => {
        game.selectMission(i)
        show('game')
      }
      return btn
    }),
  )
}

function show(next: typeof screen) {
  screen = next
  input.clear()
  lastMap = -1
  $('hud').hidden = next !== 'game'
  $('overlay').hidden = next === 'game'
  $('menu').hidden = next !== 'menu'
  $('atlas').hidden = next !== 'atlas'
  sound.update(false, 0)
  if (next === 'atlas') {
    text('atlas-title', game.interior?.name ?? 'Republic of Mauritius / Island Atlas')
    $('legend').hidden = Boolean(game.interior)
    drawMap($('map') as HTMLCanvasElement, game, true)
  }
  if (next === 'menu') {
    $('swatch').style.background = paints[game.paint] ?? paints[0]!
    text(
      'record',
      `Contracts ${game.completedMissions.size} / ${missions.length}  ·  Rs ${game.cash.toLocaleString('en-US')}  ·  Time ${formatTime(game.elapsed)}  ·  Best ${game.best ? formatTime(game.best) : '—'}`,
    )
    renderContracts()
  }
}

function action(key: Action) {
  if (key === 'map') return show(screen === 'atlas' ? 'game' : 'atlas')
  if (key === 'pause') return show(screen === 'game' ? 'menu' : 'game')
  if (key === 'recover' || key === 'restart') {
    if (key === 'recover') game.recover()
    else game.restart()
    return show('game')
  }
  if (key === 'paint') {
    game.paint = (game.paint + 1) % paints.length
    $('swatch').style.background = paints[game.paint] ?? paints[0]!
    return
  }
  if (key === 'sound') {
    sound.toggle()
    $('sound').replaceChildren(createElement(sound.enabled ? Volume2 : VolumeX))
    $('sound').setAttribute('aria-label', sound.enabled ? 'Mute sound' : 'Enable sound')
    return
  }
  if (screen !== 'game') return
  if (key === 'enter') {
    const before = game.cash
    game.interact()
    lastMap = -1
    // Counter purchases and handoffs happen between simulation frames.
    if (game.cash !== before) {
      if (game.cash > before) sound.chime(true)
      saveProgress()
    }
  }
  if (key === 'jump') game.jump()
  if (key === 'horn') {
    game.honk()
    sound.horn(game.vehicleKind)
  }
  if (key === 'time') game.cycleTime()
}

const input = controls(game, action, () => screen === 'game')
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.onfullscreenchange = () => text('fullscreen', document.fullscreenElement ? 'Windowed' : 'Full screen')
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'game' && $('loading').hidden) show('menu')
})
world.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  show('menu')
  $('loading').hidden = false
  $('overlay').hidden = true
  text('status', 'Graphics connection lost. Reload to resume play.')
})

function hints() {
  const pad = input.mode === 'pad'
  const d = game.driving
  const id = input.mode + String(d) + String(game.inWater) + String(!!game.interior)
  if (id === lastHint) return
  lastHint = id
  const list = d
    ? [
        [pad ? 'RT LT' : 'W S', 'Drive'],
        [pad ? 'LS' : 'A D', 'Steer'],
        [pad ? 'A' : 'Space', 'Brake'],
        [pad ? 'X' : 'H', 'Horn'],
        [pad ? 'Y' : 'E', 'Exit'],
      ]
    : [
        [pad ? 'LS' : 'W A S D', game.swimming ? 'Swim' : 'Move'],
        [pad ? 'RB' : 'Shift', game.swimming ? 'Fast swim' : 'Sprint'],
        [pad ? 'Y' : 'E', 'Interact'],
        ...(!game.swimming && !game.interior ? [[pad ? 'A' : 'Space', 'Jump']] : []),
        [pad ? 'D-Down' : 'T', 'Time'],
        [pad ? 'RS' : '', 'Look'],
      ]
  $('hints').replaceChildren(
    ...list.map(([key, name]) => {
      const span = document.createElement('span')
      const kbd = document.createElement('kbd')
      kbd.textContent = key ?? ''
      span.append(key ? kbd : createElement(Mouse), name ?? '')
      return span
    }),
  )
  $('enter').querySelector('kbd')!.textContent = pad ? 'Y' : 'E'
  $('radar').querySelector('kbd')!.textContent = pad ? 'View' : 'M'
  text('door', d ? 'Exit' : 'Enter')
  text('gas', d ? 'Gas' : game.swimming ? 'Fast' : 'Run')
  $('brake').hidden = game.swimming || !!game.interior
  text('brake', d ? 'Brake' : 'Jump')
  document.body.dataset.vehicle = d ? 'car' : 'foot'
}

const meters = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${Math.round(n)} m`)

function hud(pin: { left: number; top: number } | null, now: number) {
  hints()
  const { driving, car, currentMission, currentStep, target } = game
  const interaction = game.interactionLabel
  const entry = game.entryVehicle
  const vehiclePrompt = entry ? `${'id' in entry ? 'Enter' : 'Take'} ${VEHICLE_SPECS[entry.kind].name}` : undefined
  const prompt = interaction ?? vehiclePrompt

  text('mission-name', currentMission ? currentMission.title : 'Mauritius Free Roam')
  text(
    'count',
    currentMission
      ? `${String(game.stepIndex + 1).padStart(2, '0')} / ${String(currentMission.steps.length).padStart(2, '0')}`
      : 'COMPLETE',
  )

  let goalText: string
  if (game.interior) {
    goalText = game.interior.name
  } else if (!currentStep) {
    goalText = 'Explore Mauritius freely'
  } else if (currentStep.mode === 'drive' && !driving) {
    goalText = vehiclePrompt ?? 'Return to your vehicle'
  } else if (currentStep.mode === 'foot' && driving && distance(car, currentStep) < 28) {
    goalText = `Park & exit on foot: ${currentStep.name}`
  } else {
    goalText = currentStep.name
  }
  text('goal', goalText)
  const insideHint = game.interior?.kind === 'plant' ? 'Grid monitor at the back • Exit by the door' : 'Counter at the back • Exit by the door'
  const detail = game.interior && currentStep?.interaction !== game.interior ? insideHint : currentStep?.detail
  text('subgoal', detail ?? 'Switch contracts anytime in Pause menu')
  $('boost').hidden = game.boostSeconds <= 0
  if (game.boostSeconds > 0) text('boost', `Sprint boost · ${Math.ceil(game.boostSeconds)}s`)

  const distText = target ? meters(distance(game.focus, target)) : ''
  text('meters', distText)
  text('cash', `Rs ${game.cash.toLocaleString('en-US')}`)
  text('time', formatClock(game.dayTime))
  if (lastNight !== game.isNight) {
    lastNight = game.isNight
    $('clock').querySelector('svg')?.replaceWith(createElement(game.isNight ? Moon : Sun))
  }

  $('dash').hidden = !driving
  if (driving) {
    text('veh-name', game.vehicleSpec.name)
    text('veh-plate', car.plate)
    text('speed', `${Math.round(Math.abs(game.speed) * 3.6)}`)
    text('gear', game.inWater ? 'AFLOAT' : game.speed < -0.01 ? 'R' : 'D')
    text('timer', formatTime(game.elapsed))
  }

  $('notice').hidden = game.messageLeft === 0
  text('notice', game.message)
  $('door').hidden = !driving && !prompt
  text('door', driving ? 'Exit' : prompt?.split(' ')[0] ?? 'Enter')
  if (prompt) text('enter-label', prompt)
  const enter = Boolean(prompt && (interaction || input.mode !== 'touch'))
  $('enter').hidden = !enter
  const guided = Boolean(target && pin && pin.left > 6 && pin.left < 94 && pin.top > 15 && pin.top < 86)
  $('pin').hidden = !!prompt || !guided
  $('guidance').hidden = $('pin').hidden && !enter
  if (!$('guidance').hidden) {
    const followPin = !interaction && guided && pin && (!enter || (pin.left > 23 && pin.left < 77 && pin.top > 32))
    $('guidance').style.left = `${followPin ? pin.left : 50}%`
    $('guidance').style.top = `${interaction ? 65 : followPin ? pin.top : 79}%`
    if (!$('pin').hidden) {
      const marker = $('pin').querySelector('span')!
      if (marker.textContent !== distText) marker.textContent = distText
    }
  }
  if (lastMap < 0 || now - lastMap > 0.09) {
    drawMap($('mini') as HTMLCanvasElement, game)
    lastMap = now
  }
}

async function start() {
  const render = await createView(world)
  let previous = performance.now()
  let now = 0
  function animate(stamp: number) {
    const dt = Math.min(0.12, Math.max(0, (stamp - previous) / 1000))
    previous = stamp
    const data = input.read(dt)
    if (screen === 'game') {
      now += dt
      const prevCash = game.cash
      const prevMission = game.missionIndex
      // Bound displacement even at low refresh rates so vehicles cannot tunnel through curbs.
      const count = Math.ceil(dt * 90)
      for (let i = 0; i < count; i++) game.step(data, dt / count)
      if (prevCash !== game.cash || prevMission !== game.missionIndex) {
        sound.chime(prevMission !== game.missionIndex || game.finished)
        saveProgress()
      }
      sound.update(game.driving, game.speed, game.vehicleKind, game.nearCoast)
      hud(render(game, dt, data.brake), now)
    }
    requestAnimationFrame(animate)
  }
  animate(previous)
  $('loading').hidden = true
  $('hud').hidden = false
}

start().catch((err) => {
  console.error(err)
  text('status', 'The island could not load. Check the connection and enable WebGL 2 hardware acceleration, then reload.')
})