const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')
const recorder = require('./recorder')
const vm = require('node:vm')
const fs = require('node:fs')

function fly(s, log, ticks = 12, mistake = 0) {
  while (!s.outcome && s.time < 560) {
    const { pitch, yaw, warning } = F.director(s)
    const controls = {
      pitch: warning.startsWith('FLARE') ? 1 : pitch,
      yaw: s.time < 320 + mistake ? (s.night ? -1 : 1) : yaw,
      boost: warning.includes('SHIFT'),
      brake: warning.includes('SPACE'),
    }
    for (let j = 0; j < ticks && !s.outcome; j++) {
      F.step(s, controls)
      log.save(s)
    }
  }
  assert.equal(s.outcome, 'Touchdown')
}
for (const id of [4, 5]) {
  const name = F.courses[id].name
  test(name + ' uses the full weather field but excludes gates and diversions', () => {
    const s = F.training(id)
    assert.equal(s.front, true)
    assert.equal(s.drill, true)
    assert.equal(s.night, id === 5)
    assert.equal(s.island, id === 4)
    assert.equal(F.site(s).x, F.gapX(s))
    assert.equal(F.nextGate(s), null)
    assert.equal(F.divert(s), false)
    assert.equal(F.windAt(s, s.h), s.wind)
    for (const interval of [12, 24, 36]) {
      const attempt = F.training(id)
      assert.deepEqual(attempt, s)
      fly(attempt, recorder(attempt), interval)
      assert.equal(F.weatherBonus(attempt), 180)
    }
  })
  test(name + ' replays a wet run, restores its setup and recovers without modifying the old trace', () => {
    const s = F.training(id),
      log = recorder(s)
    fly(s, log, 12, 12)
    assert.ok(s.wetTime > 4)
    const path = log.weatherTrack()
    assert.equal(path[0].range, 16000)
    assert.equal(path.at(-1).range, s.range)
    for (let i = 1; i < path.length; i++) assert.ok(path[i].range < path[i - 1].range)
    const copy = structuredClone(path)
    const entry = path.find((p) => p.range <= F.squall.far)
    const replay = log.branch(entry.time - 28)
    assert.ok(log.assisted)
    fly(replay, log)
    assert.equal(F.weatherBonus(replay), 180)
    assert.deepEqual(path, copy)
    assert.notDeepEqual(log.weatherTrack(), copy)
  })
}
test('an early full-flight loss has no weather path and no chart to open', () => {
  const s = F.start(false, true)
  const log = recorder(s)
  while (!s.outcome) {
    F.step(s, { boost: true })
    log.save(s)
  }
  assert.deepEqual(log.weatherTrack(), [])
  const env = vm.createContext({ s, log, Flight: F, $: () => ({}) })
  vm.runInContext(
    fs.readFileSync(require.resolve('./trainer.js'), 'utf8') + ';trainer.weatherReport()',
    env,
  )
})
