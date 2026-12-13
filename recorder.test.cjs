const { test } = require('node:test')
const assert = require('node:assert/strict')
const recorder = require('./recorder')
const { start, step, drill } = require('./flight')

test('rewinding a loss restores live controls, heat, fuel and the correct survey history', () => {
  let s = start()
  s.tracking = true
  const log = recorder(s)
  while (!s.outcome && s.time < 200) {
    step(s, { boost: true })
    log.save(s)
  }
  assert.equal(s.outcome, 'Heat shield lost')
  assert.equal(log.assisted, false)
  const first = log.rewind(s)
  assert.ok(first.time > 0 && first.time < s.time - 29.9)
  assert.ok(first.fuel > 0 && first.heat < 100)
  assert.equal(first.outcome, '')
  assert.equal(first.survey.length, 0)
  assert.equal(log.assisted, true)
  first.survey.push({ points: 150 })
  const second = log.rewind(first)
  assert.equal(second.survey.length, 0)
  assert.equal(second.time, 0)
  assert.equal(log.available(second), false)
  assert.equal(recorder(start()).assisted, false)
})
test('a drill rewind stops at drill start and discards later inputs', () => {
  let s = drill()
  const log = recorder(s)
  for (let i = 0; i < 900; i++) {
    step(s, { yaw: 1 })
    log.save(s)
  }
  s = log.rewind(s)
  assert.deepEqual(s, drill())
  for (let i = 0; i < 2400; i++) {
    step(s, { yaw: -1 })
    log.save(s)
  }
  const restored = log.rewind(s)
  assert.ok(restored.heading < 0)
})
test('seeking does not change a record or interpolate outcomes, branching abandons future gates', () => {
  let s = start()
  const log = recorder(s)
  while (!s.outcome && s.time < 500) {
    step(s)
    log.save(s)
  }
  assert.deepEqual(log.pose(log.last), s)
  assert.equal(log.pose(log.last - 0.001).outcome, '')
  assert.equal(log.assisted, false)
  assert.ok(log.events().some((i) => i.heat))
  const event = s.survey[2]
  assert.equal(log.pose(event.time - 0.001).survey.length, 2)
  assert.equal(log.pose(event.time).survey.length, 3)
  assert.equal(log.pose(25.333).time, 25.333)
  const live = log.branch(event.time - 4)
  assert.equal(live.survey.length, 2)
  assert.equal(log.assisted, true)
  assert.equal(log.last, live.time)
  assert.deepEqual(log.pose(1e5), live)
  assert.deepEqual(log.pose(-1), start())
})
test('takeover at the end never restores a terminal outcome', () => {
  const s = drill(),
    log = recorder(s)
  while (!s.outcome && s.time < 600) {
    step(s)
    log.save(s)
  }
  assert.equal(log.branch(log.last).outcome, '')
})

test('branching around a detour restores the selected aperture and removes future credit', () => {
  const s = start(true)
  s.tracking = true
  s.survey.push({ name: 'Cirrus', points: 0, time: 0 })
  const log = recorder(s)
  s.detour = true
  const gate = require('./flight').nextGate(s)
  Object.assign(s, { x: gate.x, h: gate.h, range: gate.range + 140 })
  step(s)
  log.save(s)
  const selection = s.time
  step(s)
  log.save(s)
  assert.equal(s.bonus, 250)
  assert.equal(log.pose(selection).detour, true)
  assert.equal(log.pose(s.time).detour, false)
  assert.equal(log.events().at(-1).label, 'Halo')
  const live = log.branch(selection)
  assert.equal(live.bonus, 0)
  assert.equal(live.detour, true)
  assert.equal(log.events().length, 1)
})

test('retry a missed detour from the prior crossing, retaining only completed work', () => {
  const F = require('./flight')
  const s = start(),
    log = recorder(s)
  s.tracking = true
  for (const hit of [true, false, true]) {
    const g = F.nextGate(s)
    s.detour = !hit
    Object.assign(s, { x: g.x, h: g.h, range: g.range + 1 })
    step(s)
    log.save(s)
  }
  assert.equal(log.missed().name, 'Cinder')
  const retry = log.retryGate()
  assert.equal(retry.time, s.survey[0].time)
  assert.equal(retry.survey.length, 1)
  assert.equal(retry.bonus, 100)
  assert.equal(retry.chain, 1)
  assert.equal(retry.tracking, true)
  assert.equal(retry.detour, true)
  assert.equal(F.nextGate(retry).name, 'Cinder')
  assert.deepEqual(log.pose(log.last), retry)
  assert.equal(log.missed(), undefined)
  assert.equal(log.assisted, true)
  const previous = s.survey[0]
  const g = F.nextGate(retry)
  Object.assign(retry, { x: g.x + 10000, h: g.h, range: g.range + 1 })
  step(retry)
  log.save(retry)
  assert.equal(log.pose(previous.time).survey.length, 1)
  const again = log.retryGate()
  assert.equal(again.survey.length, 1)
  assert.equal(again.survey[0], previous)
  assert.equal(again.time, previous.time)
  assert.equal(F.nextGate(again).name, 'Cinder')
  assert.equal(again.bonus, 100)
  assert.equal(again.chain, 1)
})
test('skipped gates never activate retry and a first miss can return to launch', () => {
  const s = start(),
    log = recorder(s)
  while (!s.survey.length) {
    step(s)
    log.save(s)
  }
  assert.equal(log.retryGate(), null)
  assert.equal(log.assisted, false)
  const first = start(),
    other = recorder(first)
  first.tracking = true
  while (!first.survey.length) {
    step(first)
    other.save(first)
  }
  assert.equal(other.retryGate().time, 0)
  assert.equal(other.assisted, true)
})
