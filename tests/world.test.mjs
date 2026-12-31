import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.ts'
import { blocked, buildings, distance, district, isWater, offshoreLimit, shore } from '../src/island.ts'
import { places, room, strangers } from '../src/places.ts'

function game() {
  const g = new Game()
  g.traffic = []
  g.pedestrians = []
  g.animals = []
  return g
}

function run(g, seconds, throttle = 0, sprint = false) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.step({ throttle, steer: 0, sprint, brake: false }, 1 / 60)
  }
}

const beach = { x: -671, z: 250, yaw: -Math.PI / 2 }

test('swimming starts and ends at the shoreline and stops at the reef', () => {
  const g = game()
  g.human = { ...beach }
  g.yaw = beach.yaw
  assert.equal(g.swimming, false)
  run(g, 2, 1, true)
  assert.ok(g.swimming && g.inWater)
  assert.equal(g.walking, 3)
  g.jump()
  assert.equal(g.vertical, 0)
  run(g, 3, -1, true)
  assert.equal(g.inWater, false)
  run(g, 55, 1, true)
  assert.ok(Math.abs(shore(g.human.x, g.human.z) + offshoreLimit) < 1)
  g.recover()
  assert.ok(!g.inWater && g.canEnter)
})

test('floating vehicle can be left, boarded and reversed from the reef onto land', () => {
  const g = game()
  g.interact()
  g.car = beach
  run(g, 2, 1)
  assert.ok(g.inWater && !g.swimming)
  assert.equal(g.speed, 7)
  g.interact()
  assert.ok(g.driving)
  run(g, 25, 1)
  const s = shore(g.car.x, g.car.z)
  assert.ok(s >= -offshoreLimit && s < -offshoreLimit + 3)
  assert.equal(g.speed, 0)
  g.interact()
  assert.ok(g.swimming && g.canEnter && isWater(g.car))
  assert.equal(g.target, g.car)
  g.interact()
  assert.ok(g.driving)
  run(g, 2, -1)
  assert.equal(g.speed, -4)
  run(g, 35, -1)
  assert.ok(!g.inWater && g.car.x > -676)
  run(g, 4, 1)
  assert.ok(g.inWater)
  g.recover()
  assert.ok(!g.driving && !g.inWater && !isWater(g.car))
})

test('approaching traffic stops in boarding range; a moving car cannot be taken', () => {
  const g = game()
  const t = new Game().traffic[0]
  g.traffic = [t]
  g.human = t.pose(t.n + 10)
  run(g, 1.5)
  assert.ok(t.stopped && g.canEnter)
  assert.ok(distance(t, g.human) > 3)
  assert.equal(g.target, t)
  const before = { ...t }
  g.interact()
  assert.ok(g.driving && distance(before, g.car) === 0)
  assert.ok(distance(t, g.car) > 10)
  assert.match(g.message, /Took /)
  assert.equal(g.pedestrians.length, 1)
  const driver = g.pedestrians[0]
  assert.ok(distance(driver, g.car) < 3)
  run(g, 1.5)
  assert.ok(distance(driver, g.car) > 5)
  assert.equal(blocked(driver.x, driver.z, .35), false)
})

test('player and traffic stop for a walker who moves sideways rather than being pushed', () => {
  for (const driving of [true, false]) {
    const g = game()
    const live = new Game()
    const t = live.traffic[0]
    if (driving) {
      g.interact()
      g.car = t
      g.speed = 10
    } else g.traffic = [t]
    const walker = { ...live.pedestrians[0], ...t.pose(t.n + 2.85), pause: 3 }
    g.pedestrians = [walker]
    const start = { ...walker }
    run(g, 1 / 60, 1)
    assert.ok(driving ? g.speed === 0 : t.stopped)
    assert.ok(distance(start, walker) <= 0.061)
    run(g, 0.5)
    assert.ok(Math.abs(walker.z - start.z) > 1.6)
    assert.equal(walker.x, start.x)
  }
})

test('shops and plants use clear existing facades; talk and door actions take priority', () => {
  const g = game()
  assert.equal(g.interactionLabel, undefined)
  assert.ok(g.canEnter)
  assert.ok(new Game().animals.length >= 50)
  for (const kind of ['plant', 'shop']) {
    const destinations = places.filter(p => p.kind === kind)
    assert.ok(new Set(destinations.map(district)).size >= 3)
    assert.ok(destinations.some(p => distance(g.human, p) < 35))
  }
  assert.ok(strangers.some(p => distance(g.human, p) < 20))
  for (const p of [...places, ...strangers]) {
    assert.equal(blocked(p.x, p.z, 1.2), false)
    g.human = { x: p.x - 1, z: p.z, yaw: 0 }
    g.car = { x: p.x - 4, z: p.z, yaw: 0 }
    assert.ok(g.nearbyVehicle && !g.canEnter && g.interactionLabel.includes(p.name))
    g.interact()
    assert.equal(g.driving, false)
    if (!p.building) {
      assert.ok(g.message.includes(p.name))
      continue
    }
    assert.ok(buildings.includes(p.building))
    assert.equal(p.x + 2, p.building.x - p.building.w / 2)
    assert.equal(g.interior, p)
    assert.equal(g.target, room.exit)
    g.interact()
    assert.equal(g.interior, undefined)
    assert.equal(g.human.x, p.x - 1)
    assert.equal(g.human.z, p.z)
  }
})

test('local room bounds, affordable juice, sprint boost expiry and indoor recovery', () => {
  const g = game()
  g.human = { x: places[0].x, z: places[0].z, yaw: 0 }
  g.interact()
  assert.equal(g.interior, places[0])
  run(g, 2, 1)
  run(g, 0.3)
  assert.match(g.interactionLabel, /juice/)
  g.interact()
  assert.equal(g.cash, 0)
  assert.equal(g.boostSeconds, 0)
  g.cash = 100
  g.interact()
  assert.equal(g.cash, 0)
  assert.equal(g.boostSeconds, 60)
  run(g, 1, 1)
  assert.ok(Math.abs(g.human.z + room.halfDepth - room.margin) < 0.07)
  g.yaw = Math.PI / 2
  run(g, 2, 1)
  assert.ok(Math.abs(g.human.x - room.halfWidth + room.margin) < 0.07)
  g.recover()
  assert.equal(g.interior, undefined)
  assert.equal(g.walking, 0)
  run(g, 0.5, 1, true)
  assert.ok(g.walking > 7.6)
  run(g, 61)
  assert.equal(g.boostSeconds, 0)
})