const { test } = require('node:test')
const assert = require('node:assert/strict')
const { flightControls, deckLayout } = require('./controls')
const F = require('./flight'),
  recorder = require('./recorder')
test('painted controls map to a single target at desktop and compact sizes', () => {
  for (const [w, h] of [
    [1440, 900],
    [864, 520],
    [768, 432],
    [1920, 1080],
  ]) {
    const deck = flightControls()
    for (const [name, b] of Object.entries(deckLayout(w, h)))
      assert.equal(deck.zone(b.x + b.w / 2, b.y + b.h / 2, w, h, true), name)
    assert.equal(deck.zone(w / 2, h / 2, w, h, false), null)
  }
})
test('stick has dead travel, bounded analog range and separate touch ownership', () => {
  const d = flightControls(),
    k = new Set()
  const push = (id, name) => d.press(id, name, 500, 300, 1000, 600)
  push(1, 'stick')
  assert.equal(push(2, 'stick'), false)
  assert.equal(push(2, 'axis'), false)
  d.move(1, 502, 303)
  assert.equal(d.sample(k).pitch, 0)
  d.move(1, 550, 600)
  push(2, 'boost')
  assert.ok(d.sample(k).yaw > 0 && d.sample(k).yaw < 0.5)
  assert.equal(d.sample(k).pitch, 1)
  assert.equal(d.sample(k).boost, true)
  k.add('KeyQ')
  assert.equal(d.sample(k).yaw, -1)
  k.add('KeyE')
  assert.equal(d.sample(k).yaw, 0)
  d.release(1)
  k.clear()
  assert.equal(d.sample(k).yaw, 0)
  assert.equal(d.sample(k).boost, true)
  push(1, 'axis')
  push(3, 'stick')
  d.move(3, 0, 300)
  assert.equal(d.sample(k).bank, -1)
  d.clear()
  assert.deepEqual(d.sample(k), { pitch: 0, yaw: 0, bank: 0, boost: false, brake: false })
})

test('recorded deck moves with the pilot, never the live pointer on replay', () => {
  const s = F.training(2),
    log = recorder(s)
  const k = { yaw: 0.31, pitch: 0.55, bank: -0.14, boost: true }
  F.step(s, k)
  log.save(s)
  const sample = s.time
  F.step(s)
  log.save(s)
  const past = log.pose(sample)
  assert.equal(past.thrust, true)
  assert.equal(past.rollInput, k.bank)
  assert.equal(past.stickX, k.yaw)
  assert.equal(past.stickY, k.pitch)
  assert.equal(s.thrust, false)
  const takeover = log.branch(sample)
  F.step(takeover)
  assert.equal(takeover.thrust, false)
  assert.equal(takeover.stickY, 0)
  assert.equal(log.assisted, true)
})

test('hand cues follow the physical stick and preserve safety warnings', () => {
  const { handCue } = require('./controls')
  assert.equal(handCue({ pitch: -1, yaw: 1 }), 'DRAG UP + RIGHT')
  assert.equal(handCue({ pitch: 1, yaw: -1 }), 'DRAG DOWN + LEFT')
  assert.equal(handCue({ pitch: 0, yaw: 0 }), '')
  assert.equal(handCue({ warning: 'FLARE  ·  HOLD S  +  Q LEFT' }), 'FLARE  ·  PULL DOWN  +  LEFT')
  assert.equal(handCue({ warning: 'LOW ENERGY  ·  TAP SHIFT' }), 'LOW ENERGY  ·  TAP BOOST')
})

function pointerFixture() {
  const vm = require('node:vm'),
    fs = require('node:fs')
  const handlers = {}
  const glass = { style: {}, addEventListener: (type, cb) => (handlers[type] = cb), setPointerCapture() {} }
  const ctx = vm.createContext({
    flightControls,
    $: () => glass,
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    mode: 'flight',
    cam: true,
    Flight: F,
    s: F.start(),
    U: 600,
    clamp: F.clamp,
    chime() {},
    W: 1000,
    H: 600,
  })
  vm.runInContext(fs.readFileSync(require.resolve('./guidance.js'), 'utf8'), ctx)
  vm.runInContext(fs.readFileSync(require.resolve('./deck.js'), 'utf8') + ';globalThis.panel=deck', ctx)
  return { ctx, handlers }
}
test('a double tap diverts once without steering, and a later tap returns to Pelago', () => {
  const { ctx, handlers } = pointerFixture()
  ctx.s.survey = Array(4).fill({})
  ctx.s.range = 16000
  const tap = (timeStamp) =>
    handlers.pointerdown({
      button: 0,
      pointerId: 5,
      clientX: 500,
      clientY: 128,
      timeStamp,
      preventDefault() {},
    })
  tap(500)
  tap(600)
  assert.equal(ctx.s.island, true)
  assert.equal(ctx.panel.owns('stick'), false)
  tap(1000)
  assert.equal(ctx.s.island, false)
  ctx.s.range = 13000
  tap(1500)
  assert.equal(ctx.s.island, false)
})
test('mouse stops dragging as soon as the primary button is released', () => {
  const { ctx, handlers } = pointerFixture()
  handlers.pointerdown({ button: 0, pointerId: 2, clientX: 450, clientY: 300, preventDefault() {} })
  handlers.pointermove({ buttons: 3, pointerType: 'mouse', pointerId: 2, clientX: 540, clientY: 330 })
  assert.ok(ctx.panel.owns('stick'))
  handlers.pointermove({ buttons: 2, pointerType: 'mouse', pointerId: 2, clientX: 540, clientY: 330 })
  assert.equal(ctx.panel.owns('stick'), false)
})

for (const night of [false, true]) {
  test(
    (night ? 'Aurora' : 'Dawn') + ' keyboard route retains all five survey gates through the deck',
    () => {
      const deck = flightControls(),
        s = F.start(night)
      s.tracking = true
      while (!s.outcome && s.time < 800) {
        const { pitch, yaw, warning } = F.director(s)
        const keys = new Set()
        if (warning.startsWith('FLARE') || pitch === 1) keys.add('KeyS')
        else if (pitch === -1) keys.add('KeyW')
        if (yaw) keys.add(yaw > 0 ? 'KeyE' : 'KeyQ')
        if (warning.includes('SPACE')) keys.add('Space')
        if (warning.includes('SHIFT')) keys.add('ShiftRight')
        const input = deck.sample(keys)
        for (let i = 0; i < 24; i++) F.step(s, input)
      }
      assert.equal(s.outcome, 'Touchdown')
      assert.equal(s.bonus, 1000)
      assert.equal(F.total(s), s.score + 1000)
    },
  )
}
