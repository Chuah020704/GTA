import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Game,
  VEHICLE_SPECS,
  stops,
  missions,
  formatTime,
  formatClock,
  deltaAngle,
} from '../src/game.ts'
import {
  point,
  roads,
  towns,
  district,
  landmarks,
  chapel,
  lighthouse,
  harbour,
  shore,
  route,
  ground,
  slope,
  nearestRoad,
  blocked,
  buildings,
  distance,
} from '../src/island.ts'
import { deadzone } from '../src/controls.ts'
import { room } from '../src/places.ts'

function advance(game, seconds, values = {}, dt = 1 / 60) {
  const input = { throttle: 0, steer: 0, sprint: false, brake: false, ...values }
  const steps = Math.max(1, Math.round(seconds / dt))
  for (let i = 0; i < steps; i++) game.step(input, dt)
}

function quietGame() {
  const g = new Game()
  g.traffic = []
  g.pedestrians = []
  g.animals = []
  return g
}

function assertStreetRoute(from, to) {
  const path = route(from, to)
  assert.deepEqual(path[0], from)
  assert.deepEqual(path.at(-1), to)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const b = path[i]
    const validSegment =
      distance(a, b) < 6 ||
      (a.road && a.road === b.road) ||
      roads.some((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) ||
      roads.some(
        (r) =>
          (a.road === r && (b === r.a || b === r.b)) ||
          (b.road === r && (a === r.a || a === r.b)),
      )
    assert.ok(validSegment, `Expected street segment between (${a.x},${a.z}) and (${b.x},${b.z})`)
    assert.ok(nearestRoad(b).dist < 6, `Waypoint (${b.x},${b.z}) drifted off street network`)
  }
}

test('Mauritian geography, towns, districts, landmarks, peaks and all 177 roads satisfy invariants', () => {
  const townNames = towns.map((t) => t.name)
  for (const expected of ['Flic en Flac', 'Port Louis', 'Grand Baie', 'Curepipe', 'Mahébourg', 'Belle Mare']) {
    assert.ok(townNames.includes(expected), `Missing town ${expected}`)
  }

  assert.equal(district(chapel), 'Cap Malheureux')
  assert.equal(district(point(240, -750)), 'Grand Baie')
  assert.equal(district(point(-755, 785)), 'Le Morne')
  assert.equal(district(point(240, 750)), 'Mahébourg')
  assert.equal(district(point(660, 60)), 'Belle Mare')
  assert.equal(district(harbour), 'Port Louis')
  assert.equal(district(point(-642, 280)), 'Flic en Flac')
  assert.equal(district(point(-160, 190)), 'Curepipe')
  assert.equal(district(point(251, 430)), 'Black River Gorges')

  assert.ok(shore(chapel.x, chapel.z) > 10)
  assert.ok(shore(lighthouse.x, lighthouse.z) > 10)
  assert.ok(shore(harbour.x, harbour.z) > 0)
  for (const name of ['Pieter Both Summit', 'Le Morne Brabant']) {
    assert.ok(landmarks.some((l) => l.name === name), `Missing landmark ${name}`)
  }
  for (const kind of ['chapel', 'lighthouse', 'harbour', 'peak']) {
    assert.ok(landmarks.some((l) => l.kind === kind), `Missing landmark kind ${kind}`)
  }

  assert.ok(ground(239, 10) > 60)
  assert.ok(ground(-755, 785) > 60)
  assert.ok(slope(239, 10) > 0)
  assert.ok(slope(155, 10) > 0.4)
  assert.ok(slope(-690, 785) > 0.4)

  assert.equal(roads.length, 177)
  for (const r of roads) {
    for (let i = 0; i <= 20; i++) {
      const x = r.a.x + ((r.b.x - r.a.x) * i) / 20
      const z = r.a.z + ((r.b.z - r.a.z) * i) / 20
      assert.ok(shore(x, z) > 18)
      assert.equal(ground(x, z), 0)
      assert.equal(slope(x, z), 0)
      assert.equal(blocked(x, z, 5), false)
    }
  }
  assert.ok(blocked(1024, 0, 0.4))
})

test('all stops and drive mission steps are street-routable; foot and any steps stand on safe land', () => {
  const startCar = new Game().car
  let cursor = point(startCar.x, startCar.z)
  for (const stop of stops) {
    assertStreetRoute(cursor, stop)
    cursor = stop
  }

  assert.equal(missions.length, 8)
  cursor = point(startCar.x, startCar.z)
  for (const mission of missions) {
    assert.ok(mission.steps.length > 0)
    for (const step of mission.steps) {
      const target = point(step.x, step.z)
      if (step.mode === 'drive') {
        assertStreetRoute(cursor, target)
        assert.ok(shore(step.x, step.z) > 18, `${step.name} should sit well inland of water`)
        assert.equal(blocked(step.x, step.z, 2), false, `${step.name} should be unblocked for vehicles`)
        cursor = target
      } else {
        assert.equal(blocked(step.x, step.z, 1.2), false, `${step.name} should be unblocked on foot`)
        assert.ok(shore(step.x, step.z) > 14, `${step.name} should be safe above shoreline`)
        const roadProj = nearestRoad(target)
        assertStreetRoute(cursor, point(roadProj.x, roadProj.z))
      }
    }
  }
})

test('walking physics: normalized diagonal movement, sprint speed, airborne lock, collisions and recover', () => {
  const g = quietGame()
  const start = { ...g.human }
  advance(g, 0.5, { steer: 1, throttle: -1 }, 1 / 90)
  // Accelerate at 26 m/s² before reaching normalized walking speed.
  assert.ok(Math.abs(distance(start, g.human) - 1.53) < 0.02)
  assert.ok(Math.abs(g.walking - 3.5) < 0.001)

  const mid = { ...g.human }
  advance(g, 0.5, { throttle: -1, sprint: true }, 1 / 90)
  assert.ok(distance(mid, g.human) > 3.1)
  assert.ok(Math.abs(g.walking - 7.6) < 0.001)
  advance(g, 0.1)
  assert.ok(g.walking > 0 && g.walking < 7.6)
  advance(g, 0.2)
  assert.equal(g.walking, 0)

  g.recover()
  g.traffic = []
  g.pedestrians = []
  g.animals = []
  assert.ok(g.canEnter)
  g.jump()
  advance(g, 0.22, {}, 1 / 90)
  assert.ok(g.height > 0.5)
  assert.equal(g.canEnter, false)
  g.interact()
  assert.equal(g.driving, false)
  advance(g, 0.75, {}, 1 / 90)
  assert.equal(g.height, 0)
  assert.ok(g.canEnter)

  const b = buildings[0]
  g.yaw = 0
  g.human = { x: b.x, z: b.z + b.d / 2 + 1, yaw: 0 }
  advance(g, 1.2, { throttle: 1, sprint: true }, 1 / 90)
  assert.ok(g.human.z >= b.z + b.d / 2 + 0.29)
  assert.ok(g.human.z < b.z + b.d / 2 + 0.5)

  const basePed = new Game().pedestrians[0]
  const blockerPed = { ...basePed, x: -642, z: 228.5, pause: 10, scared: 0 }
  g.pedestrians = [blockerPed]
  g.yaw = 0
  g.human = { x: -642, z: 230, yaw: 0 }
  for (let frame = 0; frame < 90; frame++) {
    advance(g, 1 / 90, { throttle: 1 }, 1 / 90)
    assert.ok(distance(g.human, blockerPed) >= 0.62)
  }
  assert.ok(Math.abs(blockerPed.x + 642) > 1)
  assert.ok(g.human.z < blockerPed.z)

  g.recover()
  assert.equal(g.driving, false)
  assert.ok(g.canEnter)
  assert.equal(blocked(g.human.x, g.human.z, 0.3), false)
  assert.equal(blocked(g.car.x, g.car.z, 2), false)
})

test('multi-vehicle fleet: 16 parked cars, coupe-to-SUV switch, off-road cap gap and commandeering traffic', () => {
  const g = quietGame()
  assert.equal(g.vehicles.length, 16)
  const expectedKinds = ['coupe', 'suv', 'sedan', 'pickup', 'van']
  for (const kind of expectedKinds) {
    assert.ok(kind in VEHICLE_SPECS)
    assert.ok(g.vehicles.some((v) => v.kind === kind), `Expected parked ${kind}`)
  }
  for (const v of g.vehicles) {
    assert.equal(blocked(v.x, v.z, 1.2), false, `Vehicle ${v.plate} blocked`)
    assert.ok(shore(v.x, v.z) >= 15, `Vehicle ${v.plate} too close to water`)
    assert.match(v.plate, /^[A-Za-z0-9]+ [A-Z]{2} \d{2}$/)
  }

  g.interact()
  assert.equal(g.driving, true)
  assert.equal(g.vehicleKind, 'coupe')
  assert.equal(g.vehicleSpec.name, 'Moka GT Coupe')

  advance(g, 1.2, { throttle: 1 }, 1 / 90)
  assert.ok(g.speed > 10)
  g.interact()
  assert.equal(g.driving, true)

  advance(g, 1.0, { brake: true }, 1 / 90)
  assert.equal(g.speed, 0)

  const yawBeforeReverse = g.car.yaw
  advance(g, 0.4, { throttle: -1, steer: 1 }, 1 / 90)
  assert.ok(g.speed < 0)
  assert.ok(g.car.yaw < yawBeforeReverse)

  advance(g, 0.5, { brake: true }, 1 / 90)
  g.interact()
  assert.equal(g.driving, false)

  const parkedSuv = g.vehicles[1]
  assert.equal(parkedSuv.kind, 'suv')
  for (let i = 0; i < 240 && distance(g.human, parkedSuv) > 3.2; i++) {
    g.yaw = Math.atan2(parkedSuv.x - g.human.x, -(parkedSuv.z - g.human.z))
    g.step({ throttle: 1, steer: 0, sprint: true, brake: false }, 1 / 60)
  }
  assert.equal(g.nearbyVehicle, parkedSuv)
  g.interact()
  assert.equal(g.driving, true)
  assert.equal(g.activeVehicle, 1)
  assert.equal(g.vehicleKind, 'suv')
  assert.equal(g.vehicleSpec.name, 'Chamarel 4x4 SUV')

  // Off-road top speed comparison on open flat meadow away from roads (nearestRoad > 7)
  g.activeVehicle = 0
  g.driving = true
  g.speed = 0
  g.car = { x: -450, z: 490, yaw: Math.PI }
  assert.ok(nearestRoad(g.car).dist > 7)
  advance(g, 4.0, { throttle: 1 }, 1 / 60)
  assert.ok(nearestRoad(g.car).dist > 7)
  const coupeOffroadSpeed = g.speed
  assert.ok(coupeOffroadSpeed > 12 && coupeOffroadSpeed <= 14.5, `Expected coupe offroad speed in (12, 14.5], got ${coupeOffroadSpeed}`)

  g.activeVehicle = 1
  g.driving = true
  g.speed = 0
  g.car = { x: -435, z: 490, yaw: Math.PI }
  assert.ok(nearestRoad(g.car).dist > 7)
  advance(g, 4.0, { throttle: 1 }, 1 / 60)
  assert.ok(nearestRoad(g.car).dist > 7)
  const suvOffroadSpeed = g.speed
  assert.ok(suvOffroadSpeed > 20, `Expected SUV offroad speed > 20, got ${suvOffroadSpeed}`)
  assert.ok(suvOffroadSpeed > coupeOffroadSpeed + 6)

  // Commandeering a nearby TrafficCar on foot
  const live = new Game()
  const trafficTarget = live.traffic.find((t) => live.vehicles.every((v) => distance(t, v) > 15))
  assert.ok(trafficTarget)
  const expectedKind = trafficTarget.kind
  const beforeCount = live.vehicles.length
  live.human = { x: trafficTarget.x + 1.8, z: trafficTarget.z, yaw: 0 }
  assert.equal(live.nearbyVehicle, undefined)
  assert.equal(live.canEnter, false)
  advance(live, 0.2)
  assert.equal(trafficTarget.stopped, true)
  assert.equal(live.canEnter, true)
  live.interact()
  assert.equal(live.driving, true)
  assert.equal(live.vehicles.length, beforeCount + 1)
  assert.equal(live.vehicleKind, expectedKind)
  assert.match(live.car.plate, /MR 26$/)
})

test('NPC pedestrians spawn on safe land, walk over time and briskly evade horn blasts', () => {
  const g = new Game()
  assert.equal(g.pedestrians.length, 54)
  for (const ped of g.pedestrians) {
    assert.ok(shore(ped.x, ped.z) > 6)
    assert.equal(blocked(ped.x, ped.z, 0.35), false)
  }

  const initialPositions = g.pedestrians.map((p) => ({ x: p.x, z: p.z }))
  advance(g, 0.8, {}, 1 / 30)
  let movedCount = 0
  for (let i = 0; i < g.pedestrians.length; i++) {
    const ped = g.pedestrians[i]
    assert.ok(shore(ped.x, ped.z) > 5.5)
    if (distance(initialPositions[i], ped) > 0.05) movedCount++
  }
  assert.ok(movedCount >= 25, `Expected pedestrians to walk, moved=${movedCount}`)

  const targetPed = g.pedestrians[0]
  g.driving = false
  g.human = { x: targetPed.x + 4, z: targetPed.z, yaw: 0 }
  const beforeEvade = { x: targetPed.x, z: targetPed.z }
  g.honk()
  assert.ok(g.hornTimer > 0)
  assert.ok(targetPed.scared > 0)
  advance(g, 0.35, {}, 1 / 30)
  assert.equal(targetPed.speed, 3.6)
  assert.ok(distance(beforeEvade, targetPed) > 0.4)
})

test('Mauritian wildlife: 4 species, high-soaring tropicbirds, land-safe fauna and startled Rusa deer', () => {
  const g = new Game()
  for (const kind of ['tortoise', 'deer', 'bird', 'dog']) {
    assert.ok(g.animals.some((a) => a.kind === kind), `Missing wildlife species ${kind}`)
  }

  const birds = g.animals.filter((a) => a.kind === 'bird')
  const groundAnimals = g.animals.filter((a) => a.kind !== 'bird')
  assert.ok(birds.length > 0)
  assert.ok(groundAnimals.length > 0)

  const birdStarts = birds.map((b) => ({ x: b.x, z: b.z }))
  for (const b of birds) assert.ok(b.y >= 16)
  for (const a of groundAnimals) {
    assert.equal(a.y, 0)
    assert.ok(shore(a.x, a.z) > 6)
    assert.equal(blocked(a.x, a.z, 0.6), false)
  }

  g.traffic = []
  g.pedestrians = []
  advance(g, 0.6, {}, 1 / 30)
  for (let i = 0; i < birds.length; i++) {
    assert.ok(birds[i].y >= 16)
    assert.ok(distance(birdStarts[i], birds[i]) > 1.0)
  }
  for (const a of groundAnimals) {
    assert.ok(shore(a.x, a.z) > 6)
    assert.equal(blocked(a.x, a.z, 0.6), false)
  }

  const deer = g.animals.find((a) => a.kind === 'deer')
  assert.ok(deer)
  deer.fleeing = 0
  g.driving = false
  g.human = { x: deer.x + 12, z: deer.z, yaw: 0 }
  const deerBefore = { x: deer.x, z: deer.z }
  g.honk()
  assert.ok(deer.fleeing > 0)
  advance(g, 0.5, {}, 1 / 30)
  assert.equal(deer.speed, 6.8)
  assert.ok(distance(deerBefore, deer) > 2.0)
  assert.ok(shore(deer.x, deer.z) > 6)
})

test('8-mission campaign enforces drive, foot and interaction modes, awards Rs cash and advances into Free Roam', () => {
  const g = quietGame()
  assert.equal(g.missionIndex, 0)
  assert.equal(g.currentMission?.title, 'West Coast Dispatch')
  assert.equal(g.cash, 0)

  // Drive step does not trigger on foot
  const firstStep = missions[0].steps[0]
  g.human = { x: firstStep.x, z: firstStep.z, yaw: 0 }
  advance(g, 0.1, {}, 1 / 30)
  assert.equal(g.stepIndex, 0)
  assert.equal(g.cash, 0)

  let expectedCash = 0
  for (let mIdx = 0; mIdx < missions.length; mIdx++) {
    const mission = missions[mIdx]
    assert.equal(g.missionIndex, mIdx)
    assert.equal(g.currentMission?.title, mission.title)

    for (let sIdx = 0; sIdx < mission.steps.length; sIdx++) {
      const step = mission.steps[sIdx]
      assert.equal(g.stepIndex, sIdx)

      if (step.mode === 'foot') {
        // Verify driving onto a foot checkpoint (e.g. Caudan Quay Briefing) is rejected
        g.driving = true
        g.speed = 0
        g.car = { x: step.x, z: step.z, yaw: 0 }
        advance(g, 0.05, {}, 1 / 30)
        assert.equal(g.stepIndex, sIdx, `${step.name} must require being on foot`)
        assert.equal(g.cash, expectedCash)

        g.driving = false
        g.human = { x: step.x, z: step.z, yaw: 0 }
        advance(g, 0.05, {}, 1 / 30)
        if (step.interaction) {
          assert.equal(g.cash, expectedCash)
          assert.ok(g.interactionLabel.includes(step.name))
          g.interact()
          if ('building' in step.interaction) {
            assert.equal(g.interior, step.interaction)
            assert.equal(g.target, room.counter)
            assert.equal(g.cash, expectedCash)
            g.human = { ...room.counter, yaw: 0 }
            g.interact()
            assert.equal(g.target, room.exit)
            g.human = { ...room.exit, yaw: 0 }
            g.interact()
            assert.equal(g.interior, undefined)
          }
        }
      } else if (step.mode === 'drive') {
        g.driving = true
        g.speed = 0
        g.car = { x: step.x, z: step.z, yaw: 0 }
        advance(g, 0.05, {}, 1 / 30)
      } else {
        // 'any' mode works either on foot or driving
        g.driving = false
        g.human = { x: step.x, z: step.z, yaw: 0 }
        advance(g, 0.05, {}, 1 / 30)
      }

      expectedCash += step.reward
      if (sIdx === mission.steps.length - 1 && mission.timed) expectedCash += 5000
      assert.equal(g.cash, expectedCash, `Unexpected cash after ${step.name}`)
    }

    if (mIdx === 0) {
      assert.equal(g.missionIndex, 1)
      assert.equal(g.currentMission?.title, 'Cap Malheureux Run')
    }
  }

  assert.equal(g.allComplete, true)
  assert.equal(g.finished, true)
  assert.equal(g.currentMission, undefined)
  assert.equal(g.target, undefined)
  assert.ok(g.best > 0)
})

test('selectMission(4) selects Tour de Maurice and autonomous steering completes the 8-gate island circuit', () => {
  const g = quietGame()
  g.interact()
  assert.equal(g.driving, true)

  g.selectMission(4)
  assert.equal(g.missionIndex, 4)
  assert.equal(g.currentMission?.title, 'Tour de Maurice')
  assert.equal(g.currentMission?.timed, true)
  assert.equal(g.currentMission?.steps.length, 8)

  const steps = missions[4].steps
  for (let i = 0; i < steps.length; i++) {
    const goal = steps[i]
    const path = route(g.car, goal).slice(1)
    for (let frame = 0; frame < 15000 && g.missionIndex === 4 && g.stepIndex === i; frame++) {
      while (path.length > 1 && distance(g.car, path[0]) < 4.5) path.shift()
      const waypoint = path[0]
      const desiredYaw = Math.atan2(waypoint.x - g.car.x, -(waypoint.z - g.car.z))
      const angle = deltaAngle(g.car.yaw, desiredYaw)

      let cornerAhead = Math.abs(angle) > 0.2 || distance(g.car, goal) < 34
      if (!cornerAhead && path.length > 1 && distance(g.car, waypoint) < 34) {
        const nextWp = path[1]
        const nextYaw = Math.atan2(nextWp.x - waypoint.x, -(nextWp.z - waypoint.z))
        if (Math.abs(deltaAngle(desiredYaw, nextYaw)) > 0.2) cornerAhead = true
      }

      const targetSpeed = Math.abs(angle) > 0.55 ? 7 : cornerAhead ? 9.5 : 24
      const brake = g.speed > targetSpeed + 1.5
      const throttle = brake ? 0 : g.speed < targetSpeed ? 0.75 : 0.15
      g.step({ steer: Math.min(1, Math.max(-1, angle * 3.4)), throttle, sprint: false, brake }, 1 / 60)
    }

    if (i < steps.length - 1) {
      assert.equal(g.stepIndex, i + 1, `Failed to reach gate ${i}: ${goal.name}`)
    } else {
      assert.ok(g.completedMissions.has(4), `Failed to complete final gate: ${goal.name}`)
    }
  }

  assert.ok(g.best > 0)
  assert.equal(g.cash, 8 * 2500 + 5000)
})

test('time of day progression, cycleTime presets, isNight, clock/lap formatting, deadzone and camera limits', () => {
  const g = quietGame()
  const initialDayTime = g.dayTime
  g.step({ throttle: 0, steer: 0, sprint: false, brake: false }, 55)
  assert.ok(Math.abs(g.dayTime - ((initialDayTime + 1) % 24)) < 1e-6)

  g.dayTime = 17.1
  assert.equal(g.isNight, false)

  g.cycleTime()
  assert.equal(g.dayTime, 17.6)
  assert.equal(g.isNight, false)
  assert.equal(formatClock(g.dayTime), '17:36')

  g.cycleTime()
  assert.equal(g.dayTime, 21.5)
  assert.equal(g.isNight, true)
  assert.equal(formatClock(g.dayTime), '21:30')

  g.cycleTime()
  assert.equal(g.dayTime, 8.5)
  assert.equal(g.isNight, false)
  assert.equal(formatClock(g.dayTime), '08:30')

  g.cycleTime()
  assert.equal(g.dayTime, 12.75)
  assert.equal(g.isNight, false)
  assert.equal(formatClock(g.dayTime), '12:45')

  g.dayTime = 5.5
  assert.equal(g.isNight, true)
  assert.equal(formatClock(24.5), '00:30')
  assert.equal(formatTime(0), '0:00')
  assert.equal(formatTime(75.9), '1:15')

  assert.equal(deadzone(0.12), 0)
  assert.ok(deadzone(-0.15) === 0)
  assert.equal(deadzone(-1), -1)
  assert.equal(deadzone(1), 1)
  assert.ok(Math.abs(deadzone(0.575) - 0.5) < 1e-9)

  g.look(1, 10)
  assert.equal(g.pitch, 0.82)
  g.look(-1, -10)
  assert.equal(g.pitch, -0.1)
})