const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')
const R = require('./relief')
const recorder = require('./recorder')
function fly(s, boost, log, until = () => false) {
  while (!s.outcome && !until(s) && s.time < 600) {
    const d = F.director(s)
    const keys = {
      pitch: d.warning.startsWith('FLARE') ? 1 : d.pitch,
      yaw: d.yaw,
      brake: d.warning.includes('SPACE'),
      boost: s.time < boost || d.warning.includes('SHIFT'),
    }
    for (let i = 0; i < 24 && !s.outcome; i++) {
      F.step(s, keys)
      log?.save(s)
    }
  }
  return R.assess(s)
}
for (const relief of ['bay', 'isle']) {
  const start = () => ({ ...F.start(relief === 'isle'), relief })
  test(relief + ' can power the entire grid with a short departure boost', () => {
    const s = start(),
      log = recorder(s)
    const report = fly(s, 1.9, log)
    assert.equal(s.island, relief === 'isle')
    assert.equal(report.delivered, 12, JSON.stringify(report))
    const crossing = s.survey[3].time
    assert.equal(log.pose(crossing - 1).island, false)
    const branch = log.branch(crossing)
    assert.ok(log.assisted)
    assert.ok(F.divert(branch))
    const other = fly(branch, 0, log)
    assert.notEqual(other.field, report.field)
    assert.ok(other.delivered > 0)
    assert.equal(R.assess(s).delivered, 12)
  })
  test(relief + ' loses cells from delay and excessive heat separately', () => {
    const late = fly(start(), 0)
    assert.ok(late.late > 0 && late.heat === 0 && late.delivered > 0)
    const fast = fly(start(), 5)
    assert.ok(fast.heat > 0 && fast.late === 0 && fast.delivered > 0)
  })
}
test('rack survives exact limits, breaks on a safe but firm landing, never pays out on failure', () => {
  const s = { ...F.start(), relief: 'bay', score: 500, time: 428, peak: 74, sink: 3.2 }
  assert.equal(R.assess(s).delivered, 12)
  assert.equal(R.assess({ ...s, peak: 78, time: 432 }).delivered, 10)
  assert.equal(R.assess({ ...s, sink: 3.21 }).delivered, 0)
  assert.equal(R.assess({ ...s, score: 0 }).delivered, 0)
  assert.equal(R.assess({ ...s, peak: 100, time: 900 }).intact, 0)
})
test('a deadline tick with accumulated floating point error is still on time', () => {
  const s = { ...F.start(), relief: 'bay', score: 1, time: 428 + 1e-10 }
  assert.equal(R.assess(s).late, 0)
  s.time += F.dt
  assert.equal(R.assess(s).late, 1)
})
test('early I cannot cancel the reservation, including across a pre-fork rewind', () => {
  const s = { ...F.start(), relief: 'isle' }
  const log = recorder(s)
  fly(s, 2, log, (s) => s.survey.length === 3)
  assert.equal(F.divert(s), false)
  const pre = s.time
  fly(s, 2, log, F.canDivert)
  assert.ok(s.range > 24000 && s.island)
  assert.ok(F.divert(s))
  const retry = log.branch(pre)
  assert.equal(retry.island, false)
  assert.equal(retry.relief, 'isle')
  fly(retry, 2, log, F.canDivert)
  assert.equal(retry.island, true)
  assert.equal(R.assess(retry).field, R.isle)
})
