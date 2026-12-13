const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')
const D = require('./departure')
const recorder = require('./recorder')
function pilot(s, log, until = 3, throttle = {}, ticks = 12) {
  while (s.port < until && !s.outcome && s.time < 60) {
    const aim = D.lead(s)
    const axis = (x) => (Math.abs(x) > 0.85 ? Math.sign(x) : 0)
    const input = { ...throttle, bank: axis(aim.x), pitch: axis(aim.y) }
    for (let j = 0; j < ticks && !s.outcome && s.port < until; j++) {
      D.advance(s, input, F.dt)
      if (s.cleared) C.begin(s)
      log.save(s)
    }
  }
}
const C = require('./capsule')
function launch(night = false) {
  const s = { ...F.start(night), research: true }
  D.begin(s)
  const log = recorder(s)
  pilot(s, log)
  return { s, log }
}
function capture(s, log, ticks) {
  while (!s.cleared && !s.outcome) {
    const a = C.read(s)
    const axis = (x) => (Math.abs(x) < 0.6 ? 0 : Math.sign(x))
    const k = { bank: axis(a.x + 0.42 * a.vx), pitch: axis(a.y + 0.42 * a.vy), brake: a.distance < 3 }
    for (let i = 0; i < ticks && !s.cleared && !s.outcome; i++) {
      C.advance(s, k, F.dt)
      log.save(s)
    }
  }
}
for (const ticks of [6, 12, 18, 24, 30]) {
  test('ARC-3 drift capture and return at ' + ticks + ' ticks per command', () => {
    const { s, log } = launch(ticks % 12 === 0)
    capture(s, log, ticks)
    assert.ok(s.cleared > s.latched && s.latched > s.rendezvous)
    assert.ok(s.fuel === s.entryFuel && s.fuel < 97)
    assert.ok(!log.pose(s.latched - 0.01).latched)
    assert.equal(log.pose(s.latched).latched, s.latched)
    const before = structuredClone(s)
    const p = F.predict(s)
    assert.deepEqual(s, before)
    assert.ok(p.peak > F.predict({ ...s, latched: 0 }).peak + 8)
    while (!s.outcome && s.time < 750) {
      const d = F.director(s)
      const k = {
        pitch: d.warning.startsWith('FLARE') ? 1 : d.pitch,
        yaw: d.yaw,
        brake: d.warning.includes('SPACE'),
        boost: d.warning.includes('SHIFT'),
      }
      for (let i = 0; i < 24; i++) F.step(s, k)
    }
    assert.equal(s.outcome, 'Touchdown')
    assert.ok(s.peak <= F.sampleLimit)
  })
}
test('a centred stationary shuttle cannot capture the moving pod', () => {
  const { s } = launch()
  for (let frame = 0; frame < 1200; frame++) {
    const m = C.read(s)
    s.px += m.x
    s.py += m.y
    assert.ok(!C.read(s).ready)
    C.advance(s, {}, F.dt)
  }
  assert.equal(s.outcome, 'Capture window closed')
})
test('timeout, exact retry and takeover retain only the active capture', () => {
  const { s, log } = launch()
  const first = structuredClone(s)
  while (!s.outcome) {
    C.advance(s, {}, F.dt)
    log.save(s)
  }
  assert.equal(s.outcome, 'Capture window closed')
  const retry = log.rewind(s)
  assert.deepEqual(retry, first)
  capture(retry, log, 12)
  const branch = log.branch(retry.latched - 1)
  assert.ok(!branch.latched && log.assisted)
  capture(branch, log, 12)
  assert.ok(branch.cleared)
  assert.equal(log.events().filter((e) => e.label === 'ARC-3').length, 1)
})
test('coolant protects the sample at a fuel cost while an uncooled glide overheats', () => {
  const { s, log } = launch()
  capture(s, log, 12)
  const hot = structuredClone(s)
  while (s.h > 9000 && !s.outcome) {
    F.step(s, { cool: s.heat > 54 })
    F.step(hot)
  }
  assert.ok(hot.peak > F.sampleLimit)
  assert.ok(s.peak <= F.sampleLimit)
  assert.ok(s.fuel < hot.fuel)
  assert.equal(s.v, hot.v)
  const empty = { ...hot, fuel: 0.01, heat: 25 }
  F.step(empty, { cool: true })
  assert.equal(empty.fuel, 0)
  F.step(empty, { cool: true })
  assert.equal(empty.cooling, false)
})
test('a late latch survives the deadline and cannot be reset during reel-in', () => {
  const { s, log } = launch()
  for (let i = 0; i < 15.5 * 60; i++) {
    C.advance(s, {}, F.dt)
    log.save(s)
  }
  capture(s, log, 12)
  assert.ok(s.latched - s.rendezvous > 18 && s.cleared - s.rendezvous > 20)
  const again = log.branch(s.latched)
  const fuel = again.fuel
  for (let i = 0; i < 125 && !again.cleared; i++)
    C.advance(again, { bank: 1, pitch: -1, boost: true }, F.dt)
  assert.equal(again.latched, s.latched)
  assert.equal(again.fuel, fuel)
  assert.equal(again.outcome, '')
  assert.equal(again.cleared, s.cleared)
})
