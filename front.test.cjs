const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')
const recorder = require('./recorder')
const fs = require('node:fs')
const vm = require('node:vm')

test('radar distinguishes alignment before entry from flying inside the break', () => {
  const s = { ...F.start(false, true), x: -1450, range: 21000 }
  const labels = []
  const ctx = vm.createContext({
    Flight: F,
    s,
    W: 1100,
    H: 660,
    clamp: F.clamp,
    line() {},
    polygon() {},
    distance: String,
    mint: 'mint',
    coral: 'coral',
    gold: 'gold',
    c: { save() {}, restore() {}, fillRect() {} },
    label: (t) => labels.push(t),
  })
  vm.runInContext(fs.readFileSync(require.resolve('./weather.js'), 'utf8'), ctx)
  ctx.weatherScope(null, 12)
  assert.ok(labels.some((t) => t.includes('ALIGNED')))
  assert.ok(!labels.some((t) => t.includes('COAST') || t.includes('IN GAP')))
  ctx.weatherScope({ landing: { wetTime: 4.08, speed: 119 } }, 12)
  assert.ok(labels.some((t) => t.includes('CLOSE')))
  s.range = 8900
  ctx.weatherScope(null, 12)
  assert.ok(labels.some((t) => t.includes('IN GAP')))
})

test('both breaks, field independence and smooth edge intensity', () => {
  for (const night of [false, true]) {
    const s = F.start(night, true)
    const gap = night ? 0 : -1450
    assert.equal(F.intensity(s, gap, 8900), 0)
    assert.equal(F.intensity(s, gap + 1450, 8900), 1)
    const mid = F.intensity(s, gap + 880, 8900)
    assert.ok(mid > 0 && mid < 1)
    s.island = true
    assert.equal(F.intensity(s, gap + 880, 8900), mid)
    for (const r of [5400, 11800]) assert.equal(F.intensity(s, gap + 1450, r), 0)
  }
})
test('no change to normal records, trainers or bonus cutoff', () => {
  const keys = []
  for (const front of [false, true])
    for (const island of [false, true])
      for (const night of [false, true]) keys.push(F.recordKey(night, front, island))
  assert.deepEqual(keys.slice(0, 4), ['periBest', 'periNight', 'periKestrelDay', 'periKestrelNight'])
  assert.equal(new Set(keys).size, 8)
  for (const s of [F.start(), F.start(true), F.drill(), ...F.lessons.map((_, i) => F.training(i))]) {
    assert.equal(s.front, false)
    assert.equal(F.intensity(s, 2200, 8000), 0)
    assert.equal(F.weatherBonus({ ...s, score: 680 }), 0)
  }
  const s = { ...F.start(true, true), score: 800, wetTime: 4 }
  assert.equal(F.total(s), 980)
  assert.equal(F.total({ ...s, wetTime: 4.0001 }), 800)
  assert.equal(F.total({ ...s, score: 0 }), 0)
})
test('wet replay branches on an exact tick and restores exposure, wind and sink', () => {
  const s = { ...F.start(false, true), h: 530, v: 142, range: 9500, x: 30 }
  const log = recorder(s)
  for (let i = 0; i < 280; i++) {
    F.step(s)
    log.save(s)
  }
  const time = log.last
  const before = log.pose(time)
  assert.ok(before.wetTime > 4)
  for (let i = 0; i < 30; i++) {
    F.step(s)
    log.save(s)
  }
  const live = log.branch(time + 0.04)
  assert.ok(log.assisted)
  assert.deepEqual(live, before)
  F.step(live)
  assert.deepEqual(log.pose(time), before)
})
test('coast exposure prediction is close to measured rain, without touching the live craft', () => {
  const s = { ...F.start(false, true), h: 820, v: 160, range: 14800, x: -150 }
  const original = structuredClone(s)
  const p = F.predict(s)
  assert.deepEqual(s, original)
  while (!s.outcome && s.range > 5000) F.step(s)
  assert.ok(s.wetTime > 12)
  assert.ok(Math.abs(s.wetTime - p.wetTime) < 0.2)
})
function fly(s, stop) {
  while (!s.outcome && s.range > stop && s.time < 840) {
    const { pitch, yaw, warning } = F.director(s)
    const k = {
      pitch: warning.startsWith('FLARE') ? 1 : pitch,
      yaw,
      boost: warning.includes('SHIFT'),
      brake: warning.includes('SPACE'),
    }
    for (let i = 0; i < 24; i++) F.step(s, k)
  }
}
for (const night of [false, true]) {
  test((night ? 'Aurora' : 'Dawn') + ' front allows survey, early diversion and late switch', () => {
    const base = F.start(night, true)
    base.tracking = true
    fly(base, 23900)
    for (const turn of [0, 23900, 13200]) {
      const s = structuredClone(base)
      if (turn) {
        fly(s, turn)
        assert.ok(F.divert(s))
      }
      fly(s, -3000)
      assert.equal(s.outcome, 'Touchdown')
      assert.equal(s.bonus, turn ? 700 : 1000)
      if (!turn) assert.equal(F.weatherBonus(s), night ? 180 : 0)
      if (turn === 23900) assert.equal(F.weatherBonus(s), night ? 0 : 180)
      assert.equal(F.total(s), s.score + s.bonus + (turn ? 250 : 0) + F.weatherBonus(s))
    }
  })
}
