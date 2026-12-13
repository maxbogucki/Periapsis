const { test } = require('node:test')
const assert = require('node:assert/strict')
const { start, step, route } = require('./flight.js')

function fly(pilot, night = false) {
  const s = start(night)
  while (!s.outcome && s.time < 900) {
    const input = pilot(s)
    // Decisions at 0.2 s simulated intervals, with digital keyboard inputs.
    for (let i = 0; i < 12; i++) step(s, input)
  }
  assert.ok(s.outcome)
  return s
}
const pilot = (s) => {
  const miss = s.range - route(s.h)
  const error = Math.atan2(-s.x, Math.max(s.range, 1400)) - s.heading
  return {
    pitch: s.h < 15 ? 1 : Math.abs(miss) > 760 ? Math.sign(miss) : 0,
    yaw: Math.abs(error) > 0.001 ? Math.sign(error) : 0,
  }
}

test('digital controls can fly a repeatable full descent', () => {
  const landed = fly(pilot)
  assert.equal(landed.outcome, 'Touchdown')
  assert.ok(landed.score > 600)
  assert.deepEqual(fly(pilot), landed)
  const snapshot = { ...landed }
  step(landed, { boost: true })
  assert.deepEqual(landed, snapshot)
})
for (const [reason, input] of [
  ['Short of the strip', {}],
  ['Heat shield lost', { pitch: -1 }],
  ['Overshot the strip', { pitch: 1 }],
  ['Off the runway', (s) => ({ ...pilot(s), yaw: 0 })],
]) {
  test(reason, () => assert.equal(fly(typeof input === 'function' ? input : () => input).outcome, reason))
}
test('rejects high sink, excess speed, bank and misalignment', () => {
  for (const change of [{ v: 150 }, { v: 200 }, { bank: 0.4 }, { heading: 0.2 }]) {
    const s = { ...start(), x: 0, h: 0.01, v: 110, range: 0, ...change }
    step(s)
    assert.equal(s.outcome, 'Hard landing')
  }
})
test('brake cools the entry and boost depletes', () => {
  const normal = start(),
    slow = start(),
    fast = start()
  for (let i = 0; i < 1800; i++) {
    step(normal)
    step(slow, { brake: true })
    step(fast, { boost: true })
  }
  assert.ok(slow.heat < normal.heat && normal.heat < fast.heat)
  assert.equal(fast.fuel, 0)
})
test('drill is reachable with yaw and a flare', () => {
  const s = require('./flight.js').drill()
  while (!s.outcome && s.time < 500) {
    const input = pilot(s)
    for (let i = 0; i < 12; i++) step(s, input)
  }
  assert.equal(s.outcome, 'Touchdown')
})

test('night approach rewards wind correction', () => {
  assert.equal(fly(pilot, true).outcome, 'Off the runway')
  const corrected = fly((s) => pilot({ ...s, heading: s.heading + Math.asin(s.wind / s.v) }), true)
  assert.equal(corrected.outcome, 'Touchdown')
})
test('deploying brakes at the entry warning can save a steep descent', () => {
  const s = start()
  while (s.heat < 76 && !s.outcome) step(s, { pitch: -1 })
  while (s.h > 8000 && !s.outcome) step(s, { brake: true })
  assert.ok(s.peak < 100)
  assert.equal(s.outcome, '')
})
