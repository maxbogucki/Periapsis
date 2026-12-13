const { test } = require('node:test')
const assert = require('node:assert/strict')
const F = require('./flight')
const recorder = require('./recorder')
function fly(id, interval) {
  const s = F.training(id)
  let reversals = 0,
    last = 0
  while (!s.outcome && s.time < 510) {
    const { pitch, yaw, warning: w } = F.director(s)
    const turn = w ? (w.includes('LEFT') ? -1 : w.includes('RIGHT') ? 1 : 0) : yaw
    if (turn * last < 0) reversals++
    if (turn) last = turn
    const k = {
      pitch: w.startsWith('FLARE') ? 1 : w ? 0 : pitch,
      yaw: turn,
      brake: w.includes('SPACE'),
      boost: w.includes('SHIFT'),
    }
    for (let i = 0; i < interval; i++) F.step(s, k)
  }
  return { s, reversals }
}
for (const [id, l] of F.lessons.entries()) {
  test(l.name + ' works at different tap intervals without conflicting directions', () => {
    for (const ticks of [12, 20, 30, 42]) {
      const { s, reversals } = fly(id, ticks)
      assert.equal(s.outcome, 'Touchdown')
      assert.ok(Math.abs(s.x) <= 35, 'precision offset exceeded at ' + ticks + ' ticks')
      assert.ok(reversals < 10, ticks + ' ticks caused ' + reversals + ' reversals')
      assert.equal(F.nextGate(s), null)
    }
  })
  test(l.name + ' repeats the wind profile and punishes hands-off flight', () => {
    const s = F.training(id),
      log = recorder(s)
    const projected = F.predict(s)
    while (!s.outcome) {
      F.step(s)
      log.save(s)
    }
    assert.equal(s.outcome, 'Off the runway')
    assert.ok(Math.abs(s.x - projected.lateral) < 3)
    const again = log.branch(log.first)
    assert.deepEqual(again, F.training(id))
    while (!again.outcome) F.step(again)
    assert.deepEqual(s, again)
  })
}

test('rewinding never replaces a complete practice trace or practice best', () => {
  const vm = require('node:vm'),
    fs = require('node:fs')
  const ui = {}
  const noop = () => {}
  const ctx = {
    clearRect: noop,
    fillRect: noop,
    setLineDash: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    arc: noop,
    fill: noop,
  }
  const env = vm.createContext({
    Flight: F,
    mint: 'mint',
    $: (id) => (ui[id] ??= { width: 900, height: 142, getContext: () => ctx }),
    s: F.training(1),
  })
  vm.runInContext(
    fs.readFileSync(require.resolve('./trainer.js'), 'utf8') + ';globalThis.show=trainer.report',
    env,
  )
  function end(x, score, assisted = false) {
    Object.assign(env.s, { x, score, outcome: score ? 'Touchdown' : 'Off the runway' })
    env.log = { first: 0, last: 10, pose: () => ({ x }), assisted }
    env.show()
  }
  end(32, 710)
  end(5, 900, true)
  end(22, 700)
  assert.match(ui.compare.textContent, /10 m closer/)
  end(140, 0)
  assert.match(ui.record.textContent, /710/)
})
