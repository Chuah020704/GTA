import test from 'node:test'
import assert from 'node:assert/strict'
import { Suspension } from '../src/suspension.ts'
import { coachwork, trafficGeometry } from '../src/coachwork.ts'

const flat = () => 0
const rig = () => new Suspension(.84, 1.4, .34)

test('terrain probes rotate with Three yaw, ignore water and reset on teleport', () => {
  const s = rig()
  const slope = x => .1 * x
  s.step(20, 0, 0, slope, 0, 0, false, 0)
  assert.ok(Math.abs(s.roll - .1) < 1e-8)
  s.step(20, 0, -Math.PI / 2, slope, 0, 0, false, 0)
  assert.ok(Math.abs(s.pitch - .1) < 1e-8)
  s.step(0, 0, 0, x => x < 0 ? null : 5, 0, 0, false, .016)
  assert.ok(s.corners.every(w => w.height === 0))
  assert.equal(s.pitch, 0)
})

test('single-wheel bump precedes sprung response and settles', () => {
  const s = rig()
  const bump = (x, z) => x > 0 && z < 0 ? .09 : 0
  s.step(0, 0, 0, flat, 0, 0, false, 0)
  s.step(0, 0, 0, bump, 0, 0, false, 1 / 60)
  assert.deepEqual(s.corners.map(w => w.height), [0, .09, 0, 0])
  assert.ok(s.lift > 0 && s.lift < .01 && s.pitch > 0 && s.roll > 0)
  for (let i = 0; i < 180; i++) s.step(0, 0, 0, flat, 0, 0, false, 1 / 60)
  assert.ok(Math.abs(s.lift) + Math.abs(s.pitch) + Math.abs(s.roll) < 1e-6)
})

test('acceleration, steering and braking transfer load consistently across frame rates', () => {
  for (const fps of [30, 60, 120]) {
    const s = rig()
    for (let i = 0; i <= fps; i++) s.step(0, 0, 0, flat, 8 * i / fps, .6, false, 1 / fps)
    assert.ok(s.pitch > .01 && s.roll > .01)
    for (let i = 1; i <= fps; i++) s.step(0, 0, 0, flat, 8 - 6 * i / fps, 0, true, 1 / fps)
    assert.ok(s.pitch < -.01 && Math.abs(s.roll) < .001)
    s.step(0, 0, 0, flat, 0, 0, false, 0)
    assert.equal(s.pitch, 0)
  }
})

test('indexed mobile budgets, including four wheels, two plates and contact plane', t => {
  for (const kind of ['coupe', 'sedan', 'suv', 'pickup', 'van']) {
    const model = coachwork(kind)
    assert.equal(model, coachwork(kind))
    const traffic = trafficGeometry(kind, 0x336699)
    let triangles = 6
    for (const key of ['shell', 'windows', 'details', 'head', 'tail', 'wheel']) {
      const g = model[key]
      assert.equal(g.groups.length, 0)
      assert.ok(g.attributes.position.array.every(Number.isFinite))
      assert.ok(g.attributes.normal.array.every(Number.isFinite))
      assert.ok(g.index.array.every(i => i < g.attributes.position.count))
      triangles += g.index.count / 3 * (key === 'wheel' ? 4 : 1)
    }
    t.diagnostic(`${kind}: ${triangles} detailed, ${traffic.index.count / 3} traffic`)
    assert.ok(triangles < 30000)
    assert.equal(traffic.groups.length, 0)
    assert.ok(traffic.index.count / 3 < 1500)
  }
})