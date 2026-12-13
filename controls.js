// All geometry is in CSS pixels, shared between the painted deck and input.
// A pointer owns exactly one control until release, even outside its key.
function deckLayout(w, h) {
  const rect = (x, y, width, height) => ({ x: x * w, y: y * h, w: width * w, h: height * h })
  const zones = {
    brake: rect(0.221, 0.849, 0.059, 0.131),
    boost: rect(0.286, 0.849, 0.059, 0.131),
    stick: rect(0.653, 0.842, 0.126, 0.144),
    axis: rect(0.354, 0.917, 0.07, 0.066),
    guide: rect(0.428, 0.917, 0.07, 0.066),
    survey: rect(0.502, 0.917, 0.07, 0.066),
    fork: rect(0.576, 0.917, 0.07, 0.066),
    view: rect(0.02, 0.746, 0.102, 0.066),
    pause: rect(0.878, 0.746, 0.102, 0.066),
  }
  return zones
}
function flightControls() {
  const held = new Map()
  let bankMode = false
  function zone(x, y, w, h, inside) {
    if (!inside) return x >= w * 0.025 && x <= w * 0.185 && y >= h * 0.861 && y <= h * 0.94 ? 'view' : null
    for (const [name, r] of Object.entries(deckLayout(w, h)))
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return name
    if (y > h * 0.12 && y < h * 0.815) return 'stick'
    return null
  }
  function owns(name) {
    return [...held.values()].some((p) => p.name === name)
  }
  function press(id, name, x, y, w, h) {
    if (!name || held.has(id) || owns(name)) return false
    if (name === 'axis') {
      if (owns('stick')) return false
      bankMode = !bankMode
    }
    if (['stick', 'brake', 'boost'].includes(name)) {
      const pad = name === 'stick' && y >= h * 0.842
      held.set(id, {
        name,
        x,
        y,
        dx: 0,
        dy: 0,
        travel: pad ? Math.max(25, Math.min(h * 0.063, w * 0.055)) : Math.min(w, h) * 0.16,
      })
    }
    return true
  }
  function move(id, x, y) {
    const p = held.get(id)
    if (p?.name !== 'stick') return
    p.dx = x - p.x
    p.dy = y - p.y
  }
  function sample(keys) {
    const stick = [...held.values()].find((p) => p.name === 'stick')
    function analog(v) {
      if (!stick) return 0
      const value = Math.max(0, Math.min(1, (Math.abs(v) - 3) / stick.travel))
      return Math.sign(v) * value * (0.42 + 0.58 * value)
    }
    const axis = (pos, neg, amount) =>
      keys.has(pos) || keys.has(neg) ? Number(keys.has(pos)) - Number(keys.has(neg)) : amount
    const x = analog(stick?.dx),
      y = analog(stick?.dy)
    return {
      pitch: axis('KeyS', 'KeyW', y),
      bank: axis('KeyD', 'KeyA', bankMode ? x : 0),
      yaw: axis('KeyE', 'KeyQ', bankMode ? 0 : x),
      brake: keys.has('Space') || owns('brake'),
      boost: keys.has('ShiftLeft') || keys.has('ShiftRight') || owns('boost'),
    }
  }
  return {
    zone,
    press,
    move,
    sample,
    owns,
    release: (id) => held.delete(id),
    clear: () => held.clear(),
    get stick() {
      return [...held.values()].find((p) => p.name === 'stick')
    },
    get bankMode() {
      return bankMode
    },
  }
}

// Pointer captions describe the hand motion. The pitch axis is inverted
// like a flight stick, so a pull-up calls for a downward drag.
function handCue(d, bankMode) {
  if (d.warning)
    return d.warning
      .replace('HOLD S', 'PULL DOWN')
      .replace('SPACE TO BRAKE', 'HOLD BRAKE')
      .replace('TAP SHIFT', 'TAP BOOST')
      .replace('Q LEFT', 'LEFT')
      .replace('E RIGHT', 'RIGHT')
      .replace('ALIGN LEFT  ·  Q', 'DRAG LEFT')
      .replace('ALIGN RIGHT  ·  E', 'DRAG RIGHT')
  const vertical = d.pitch > 0 ? 'DOWN' : d.pitch < 0 ? 'UP' : ''
  const side = d.yaw > 0 ? 'RIGHT' : d.yaw < 0 ? 'LEFT' : ''
  if (!vertical && !side) return ''
  return (bankMode && side ? 'BANK ' : 'DRAG ') + [vertical, side].filter(Boolean).join(' + ')
}
if (typeof module !== 'undefined') module.exports = { flightControls, deckLayout, handCue }
