const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')

// Discrete taps at a human-scale interval, including while already in a bank.
// These tests use the cues and actions, not state edits, to correct mistakes.
function guided(night, tracking, mistake = () => null, ticks = 24) {
  const s = F.start(night)
  s.tracking = tracking
  const warnings = []
  while (!s.outcome && s.time < 960) {
    const { warning, pitch, yaw } = F.director(s)
    if (warning && warnings.at(-1)?.warning !== warning)
      warnings.push({ warning, h: s.h, heat: s.heat, v: s.v })
    const input = mistake(s) || {
      pitch: warning.startsWith('FLARE') ? 1 : pitch,
      yaw,
      brake: warning.includes('SPACE'),
      boost: warning.includes('SHIFT'),
    }
    for (let i = 0; i < ticks; i++) F.step(s, input)
  }
  return { s, warnings }
}
for (const night of [false, true]) {
  const route = night ? 'Aurora' : 'Dawn'
  test(route + ' direct approach preserves landing-only scoring', () => {
    const { s } = guided(night, false)
    assert.equal(s.outcome, 'Touchdown')
    assert.ok(s.score > 650)
    assert.equal(s.bonus, 0)
    assert.equal(F.total(s), s.score)
  })
  test(route + ' complete survey and change heading before the flare', () => {
    const { s } = guided(night, true)
    assert.equal(s.outcome, 'Touchdown')
    assert.deepEqual(
      s.survey.map((g) => g.points),
      [100, 150, 200, 250, 300],
    )
    assert.ok(Math.abs(s.range) < 220)
    assert.ok(F.total(s) > 1650)
    assert.equal(F.nextGate(s), null)
  })
  for (const [name, mistake, cue] of [
    ['overboost', (s) => (s.time < 18 ? { boost: true } : null), 'HEAT'],
    ['late airbrake', (s) => (s.h < 1750 && s.h > 1170 ? { brake: true } : null), 'LOW ENERGY'],
    ['fast final', (s) => (s.h < 860 && s.h > 670 ? { boost: true } : null), 'TOO FAST'],
    ['off-center bank', (s) => (s.h < 1400 && s.h > 1280 ? { bank: -1 } : null), null],
  ]) {
    test(route + ' recovers from ' + name, () => {
      const { s, warnings } = guided(night, false, mistake, 18)
      if (cue) {
        const alert = warnings.find((a) => a.warning.startsWith(cue))
        assert.ok(alert && alert.h > 240 && alert.heat < 80)
      }
      assert.equal(s.outcome, 'Touchdown')
      assert.ok(Math.abs(s.x) < 60)
    })
  }
}
test('gate log resets streak on a miss and never banks points on loss', () => {
  const s = F.start()
  s.tracking = true
  for (const miss of [0, 10000, 0]) {
    const g = F.nextGate(s)
    Object.assign(s, { h: g.h, x: g.x + miss, range: g.range + 1 })
    F.step(s)
  }
  assert.deepEqual(
    s.survey.map((e) => e.points),
    [100, 0, 100],
  )
  assert.equal(s.bonus, 200)
  assert.equal(F.total(s), 0)
  s.heat = 101
  F.step(s)
  assert.equal(s.outcome, 'Heat shield lost')
  assert.equal(F.total(s), 0)
})
test('forecast reads state without claiming gates, burning fuel, or advancing time', () => {
  const s = F.start(true)
  s.tracking = true
  for (let i = 0; i < 300; i++) F.step(s, { pitch: 1, bank: 1, boost: true })
  const before = structuredClone(s)
  const gate = F.nextGate(s)
  const predicted = F.predict(s, gate)
  assert.deepEqual(s, before)
  while (!s.survey.length && !s.outcome) F.step(s)
  assert.ok(Math.abs(s.survey[0].miss - Math.hypot(predicted.vertical, predicted.lateral)) < 120)
})
test('safe drill excludes surveys and low-speed warning never hides the flare', () => {
  const s = F.drill()
  assert.equal(F.nextGate(s), null)
  s.h = 12
  s.v = 90
  assert.match(F.director(s).warning, /FLARE/)
})
test('following the actual steering cues does not require rapid alternating corrections', () => {
  for (const night of [false, true])
    for (const survey of [false, true]) {
      const s = F.start(night)
      s.tracking = survey
      let previous = {},
        reversals = 0
      while (!s.outcome && s.time < 900) {
        const { pitch, yaw, warning } = F.director(s)
        const input = warning ? { pitch: warning.startsWith('FLARE') ? 1 : 0 } : { pitch, yaw }
        if (input.pitch * previous.pitch < 0 || input.yaw * previous.yaw < 0) reversals++
        previous = input
        for (let i = 0; i < 30; i++) F.step(s, input)
      }
      assert.equal(s.outcome, 'Touchdown')
      assert.equal(s.bonus, survey ? 1000 : 0)
      assert.ok(reversals < 10, 'rapidly reversed ' + reversals + ' times')
    }
})
test('flare cue still tells the pilot to level or correct heading', () => {
  const s = { ...F.drill(), h: 12, bank: 0.3, heading: -0.22 }
  assert.match(F.director(s).warning, /FLARE.*LEVEL/)
  s.bank = 0
  assert.match(F.director(s).warning, /FLARE.*E RIGHT/)
  s.heading = 0.2
  assert.match(F.director(s).warning, /FLARE.*Q/)
})
test('low energy and empty fuel never asks to release an inactive brake', () => {
  const s = { ...F.drill(), fuel: 0, v: 91, brake: 0 }
  assert.doesNotMatch(F.director(s).warning, /RELEASE BRAKE/)
  s.brake = 0.95
  assert.match(F.director(s).warning, /RELEASE BRAKE/)
})
test('the flight report explains the largest precision deduction', () => {
  const s = { ...F.start(), range: 0, x: 0, sink: 1, heading: 0.02, peak: 50 }
  assert.match(F.nextTry(s), /Peak heat −50/)
  assert.match(F.nextTry({ ...s, x: 84 }), /Centerline −200/)
  assert.match(F.nextTry({ ...s, range: -1280 }), /Target −200.*Shorten/)
  assert.match(F.nextTry({ ...s, sink: 4.5 }), /Sink rate −150/)
  assert.match(F.nextTry({ ...s, heading: 0.126 }), /Heading −90/)
})

for (const night of [false, true]) {
  for (const late of [false, true]) {
    test(
      (night ? 'Aurora' : 'Dawn') + (late ? ' late survey' : ' full survey') + ' with optional detours',
      () => {
        const { s } = guided(night, !late, (state) => {
          if (late && state.survey.length === 3) state.tracking = true
          state.detour = state.tracking && !!F.fork(state)
        })
        assert.equal(s.outcome, 'Touchdown')
        assert.deepEqual(
          s.survey.map((g) => g.points),
          late ? [0, 0, 0, 250, 150] : [100, 300, 200, 400, 300],
        )
        assert.equal(s.survey[3].name, night ? 'Gale' : 'Foam')
        assert.equal(F.total(s), s.score + (late ? 400 : 1300))
        assert.equal(s.detour, false)
      },
    )
  }
}
test('only the selected aperture counts, even when flying through the other one', () => {
  for (const night of [false, true]) {
    const s = F.start(night)
    s.tracking = true
    assert.equal(F.fork(s), null)
    s.survey.push({ name: 'Cirrus', points: 0 })
    const standard = F.nextGate(s)
    s.detour = true
    const extra = F.nextGate(s)
    assert.equal(standard.range, extra.range)
    assert.ok(extra.radius < standard.radius)
    Object.assign(s, { x: standard.x, h: standard.h, range: standard.range + 1 })
    F.step(s)
    F.step(s)
    assert.equal(s.survey.length, 2)
    assert.equal(s.survey[1].name, extra.name)
    assert.equal(s.bonus, 0)
    assert.equal(s.detour, false)
  }
})
test('a late switch can save the streak only if the alternate intercept fits', () => {
  for (const night of [false, true]) {
    const s = F.start(night)
    s.tracking = true
    s.survey.push({ name: 'Cirrus' })
    const alt = F.alternate(s)
    Object.assign(s, { range: alt.range + 20, h: alt.h, x: alt.x })
    assert.equal(F.director(s).rescue, true)
    s.detour = true
    assert.equal(F.director(s).rescue, false)
    assert.deepEqual(F.geometry(s), { gate: alt, ahead: 20, lateral: 0, short: 20 })
    s.x += 50000
    assert.equal(F.director(s).rescue, false)
  }
})
