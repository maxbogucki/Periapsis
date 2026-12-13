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
      log.save(s)
    }
  }
}
for (const [label, throttle] of [
  ['coast', {}],
  ['boost', { boost: true }],
  ['brake', { brake: true }],
]) {
  test(label + ' clears all three gates, transfers fuel and flies to touchdown', () => {
    const s = F.start()
    D.begin(s)
    const log = recorder(s)
    pilot(s, log, 3, throttle)
    assert.equal(s.port, 3)
    assert.equal(s.fuel, s.entryFuel)
    assert.ok(s.entryFuel < 100 && s.entryFuel > 30)
    assert.ok(s.precision > 200)
    assert.notEqual(s.x, F.start().x)
    if (throttle.brake) assert.ok(s.cleared > 45)
    if (throttle.boost) assert.ok(s.cleared < 15)
    assert.equal(log.pose(s.time - 0.2).port, 2)
    assert.equal(log.events().length, 3)
    while (!s.outcome && s.time < 700) {
      const d = F.director(s)
      const input = {
        pitch: d.warning.startsWith('FLARE') ? 1 : d.pitch,
        yaw: d.yaw,
        brake: d.warning.includes('SPACE'),
        boost: d.warning.includes('SHIFT'),
      }
      for (let i = 0; i < 24; i++) F.step(s, input)
    }
    assert.equal(s.outcome, 'Touchdown')
  })
}
for (let index = 0; index < 3; index++)
  test('gate ' + (index + 1) + ' miss, replay and recovery', () => {
    const s = F.start(true)
    D.begin(s)
    const log = recorder(s)
    pilot(s, log, index)
    const entry = structuredClone(s)
    for (let i = 0; i < 600 && !s.outcome; i++) {
      D.advance(s, { bank: 1 }, F.dt)
      log.save(s)
    }
    assert.equal(s.outcome, 'Corridor missed')
    const display = log.pose(s.time - 0.24)
    assert.ok(Number.isFinite(display.pz))
    const again = log.rewind(s)
    assert.deepEqual(again, entry)
    assert.ok(log.assisted)
    pilot(again, log)
    assert.equal(again.port, 3)
    assert.equal(s.outcome, 'Corridor missed')
    assert.deepEqual(
      log.events().map((e) => e.label),
      ['Port 1', 'Port 2', 'Port 3'],
    )
  })
test('lead predicts a changing forward speed while the brake or boost stays down', () => {
  for (const k of [{ brake: true }, { boost: true }]) {
    const s = F.start()
    D.begin(s)
    D.advance(s, k, F.dt)
    const expected = s.time + D.lead(s).eta
    while (!s.outcome && !s.port) D.advance(s, k, F.dt)
    assert.ok(Math.abs(expected - s.time) < 0.04, expected + ' vs ' + s.time)
  }
})
