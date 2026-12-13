const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')
const recorder = require('./recorder')

// Each decision lasts 0.4 simulation seconds. Never set a pose on approach.
function fly(s, until = () => false, force) {
  while (!s.outcome && !until(s) && s.time < 800) {
    const { warning, pitch, yaw } = F.director(s)
    const input = force || {
      pitch: warning.startsWith('FLARE') ? 1 : pitch,
      yaw,
      brake: warning.includes('SPACE'),
      boost: warning.includes('SHIFT'),
    }
    for (let i = 0; i < 24; i++) F.step(s, input)
  }
  return s
}
for (const night of [false, true]) {
  const name = night ? 'Aurora' : 'Dawn'
  for (const tracking of [false, true])
    test(
      name + (tracking ? ' survey' : ' direct') + ' early and late diversions bank only earned points',
      () => {
        const start = F.start(night)
        start.tracking = tracking
        assert.equal(F.divert(start), false)
        fly(start, F.canDivert)
        for (const range of [24500, 13200]) {
          const s = fly(structuredClone(start), (s) => s.range <= range)
          const original = structuredClone(s)
          const landing = F.predict(s)
          assert.ok(F.divert(s))
          assert.equal(F.nextGate(s), null)
          assert.deepEqual(s, { ...original, island: true })
          assert.equal(F.geometry(s).lateral, s.x + 1450)
          assert.equal(F.geometry(s).ahead, s.range - 3200)
          assert.equal(F.predict(s).short, landing.short - 3200)
          assert.equal(F.predict(s).lateral, landing.lateral + 1450)
          fly(s, (s) => s.range <= F.lockRange)
          assert.equal(F.divert(s), false)
          fly(s)
          assert.equal(s.outcome, 'Touchdown')
          assert.equal(s.survey.length, 4)
          assert.equal(s.bonus, tracking ? 700 : 0)
          assert.equal(F.total(s), s.score + s.bonus + 250)
          assert.ok(Math.abs(s.x + 1450) <= 65 && Math.abs(s.range - 3200) <= 900)
        }
        assert.ok(F.divert(start))
        assert.ok(F.divert(start))
        assert.equal(F.nextGate(start).name, 'Beacon')
        fly(start)
        assert.equal(start.outcome, 'Touchdown')
        assert.equal(F.total(start), start.score + (tracking ? 1000 : 0))
      },
    )
  test(name + ' deep dive leaves enough glide for Kestrel alone, then neither runway', () => {
    const dive = fly(F.start(night), (s) => s.range < 28000)
    fly(dive, (s) => s.range < 13950, { pitch: -1 })
    const original = structuredClone(dive)
    const pull = F.director(dive).pullRange
    assert.ok(pull > 1600 && pull < 4100, pull)
    const stay = fly(structuredClone(dive))
    assert.equal(stay.outcome, 'Short of the strip')
    assert.ok(F.divert(dive))
    assert.equal(fly(dive).outcome, 'Touchdown')
    fly(original, (s) => s.range < 13395, { pitch: -1 })
    assert.ok(F.director(original).pullRange > 4100)
    assert.ok(F.divert(original))
    assert.equal(fly(original).outcome, 'Short of the strip')
    assert.equal(F.total(original), 0)
  })
}
test('choice recorded on a single tick, branch restores its exact destination and survey', () => {
  const s = fly(F.start(), F.canDivert)
  const log = recorder(s)
  for (let i = 0; i < 3; i++) {
    assert.ok(F.divert(s))
    F.step(s)
    log.save(s)
  }
  const last = s.time
  assert.equal(log.pose(last).island, true)
  assert.equal(log.pose(last - 1.5 * F.dt).island, true)
  assert.equal(log.pose(last - 0.5 * F.dt).island, false)
  assert.deepEqual(
    log
      .events()
      .filter((e) => e.label === 'Kestrel')
      .map((e) => e.time),
    [last],
  )
  const back = log.branch(last - 0.5 * F.dt)
  assert.equal(back.island, false)
  assert.equal(log.assisted, true)
  assert.equal(F.nextGate(back).name, 'Beacon')
  assert.ok(!log.events().some((e) => e.label === 'Kestrel'))
})
test('trainer, free drill and locked route cannot divert', () => {
  for (const s of [F.drill(), ...F.lessons.map((_, i) => F.training(i)), F.start()]) {
    s.range = s.drill ? 18000 : 13000
    s.survey = Array(4).fill({})
    assert.equal(F.divert(s), false)
  }
})
test('Kestrel rejection reports field-relative distance and no bonus', () => {
  const approach = fly(F.start(), F.canDivert)
  F.divert(approach)
  for (const [x, z, outcome] of [
    [68, 0, 'Off the runway'],
    [0, 950, 'Short of the strip'],
    [0, -905, 'Overshot the strip'],
  ]) {
    const s = { ...approach, x: x - 1450, range: z + 3200, h: 0.001, v: 105, heading: 0, bank: 0 }
    F.step(s)
    assert.equal(s.outcome, outcome)
    assert.equal(F.total(s), 0)
    if (x) assert.match(F.debrief(s), /68 m right.*65 m/)
  }
})
test('failed island approach does not earn a green replay marker or a Beacon event', () => {
  const s = fly(F.start(), F.canDivert)
  const log = recorder(s)
  F.divert(s)
  while (!s.outcome) {
    F.step(s)
    log.save(s)
  }
  assert.equal(s.score, 0)
  assert.equal(s.survey.length, 4)
  assert.equal(
    log.events().some((e) => e.label === 'Beacon'),
    false,
  )
  assert.equal(log.events().find((e) => e.label === 'Kestrel').hit, false)
})
test('compare a completed Pelago survey from the fourth crossing without duplicating scores', () => {
  const s = F.start(true)
  s.tracking = true
  const log = recorder(s)
  while (!s.outcome) {
    const d = F.director(s)
    for (let i = 0; i < 24; i++) {
      F.step(s, {
        pitch: d.warning.startsWith('FLARE') ? 1 : d.pitch,
        yaw: d.yaw,
        boost: d.warning.includes('SHIFT'),
        brake: d.warning.includes('SPACE'),
      })
      log.save(s)
    }
  }
  assert.equal(s.bonus, 1000)
  const time = s.survey[3].time
  const point = log.pose(time)
  assert.ok(F.canDivert(point))
  const retry = log.branch(point.time)
  assert.ok(log.assisted)
  assert.equal(retry.bonus, 700)
  assert.ok(F.divert(retry))
  fly(retry)
  assert.equal(retry.outcome, 'Touchdown')
  assert.equal(retry.bonus, 700)
  assert.equal(log.pose(time).island, false)
  assert.equal(log.pose(time).survey.length, 4)
})
