const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const Flight = require('./flight')

test('the visual cockpit and the raw nav bar reference the same selected ring', () => {
  const s = Flight.start()
  s.survey = [{}]
  s.tracking = true
  s.detour = true
  const g = Flight.nextGate(s)
  Object.assign(s, { range: g.range, h: g.h, x: g.x })
  const titles = [],
    lines = []
  const ctx = vm.createContext({
    Flight,
    s,
    W: 1100,
    H: 660,
    clamp: Flight.clamp,
    mint: 'mint',
    coral: 'coral',
    c: { save() {}, translate() {}, fillRect() {}, restore() {} },
    label: (t) => titles.push(t),
    line: (...a) => lines.push(a),
  })
  vm.runInContext(fs.readFileSync(require.resolve('./coast.js'), 'utf8'), ctx)
  ctx.instruments(null)
  assert.ok(titles.includes('CINDER'))
  assert.equal(Math.abs(lines.at(-1)[1]), 0)
  assert.equal(Flight.geometry(s).short, 0)
  s.tracking = false
  ctx.instruments(null)
  assert.ok(titles.includes('GLIDE PATH'))
  assert.equal(Flight.geometry(s).lateral, s.x)
})
