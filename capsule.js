// ARC-3 remains on the research boom until the collar holds a stable match.
// Position and velocity are relative to the shuttle at corridor exit.
const Capsule = (() => {
  const duration = 20,
    hold = 1.25,
    radius = 1.65,
    maxDrift = 1.35
  function begin(s) {
    s.rendezvous = s.time
    s.px = s.py = s.vx = s.vy = s.vz = 0
    s.drive = 8
    s.match = 0
    s.closest = Infinity
    s.cleared = 0
  }
  function read(s) {
    const age = (s.latched || s.time) - s.rendezvous
    const a = age * 0.68
    const x = 6 + 2.9 * Math.sin(a) - s.px,
      y = -3 + 2.2 * Math.cos(a) - s.py
    const vx = 1.972 * Math.cos(a) - s.vx,
      vy = -1.496 * Math.sin(a) - s.vy
    const drift = Math.hypot(vx, vy),
      distance = Math.hypot(x, y)
    return { x, y, vx, vy, drift, distance, age, ready: distance <= radius && drift <= maxDrift }
  }
  function advance(s, k, dt) {
    s.time += dt
    if (s.latched) {
      if (s.time - s.latched >= 2) {
        s.cleared = s.time
        s.entryFuel = s.fuel
      }
      return
    }
    const x = k.bank || k.yaw || 0,
      y = k.pitch || 0
    const boost = k.boost && !k.brake && s.fuel > 0
    s.drive = k.brake ? 3.5 : boost ? 14 : 8
    s.thrust = !!boost
    s.stickX = x
    s.stickY = y
    const speed = k.brake ? 1.65 : boost ? 7 : 3.8
    const response = dt / (k.brake ? 0.18 : 0.52)
    s.vx += (speed * x - s.vx) * response
    s.vy += (speed * y - s.vy) * response
    s.px += s.vx * dt
    s.py += s.vy * dt
    s.fuel = Math.max(
      0,
      s.fuel - dt * (0.14 + Math.hypot(x, y) * (boost ? 2.1 : 0.62) + (k.brake ? 0.32 : 0)),
    )
    const m = read(s)
    s.closest = Math.min(s.closest, m.distance)
    s.match = m.ready ? s.match + dt : 0
    if (s.match >= hold - 1e-8) {
      s.latched = s.time
      s.stickX = s.stickY = 0
      s.thrust = false
      s.drive = 8
    } else if (m.age >= duration - 1e-8) s.outcome = 'Capture window closed'
  }
  return { begin, read, advance, duration, hold, radius, maxDrift }
})()
if (typeof module !== 'undefined') module.exports = Capsule

// A faceted return canister with a gold foil belt, capture lugs and solar vanes.
function arcModel(x, y, size, age, reel) {
  const m = model(
    c,
    x,
    y,
    size,
    0.27 * Math.sin(age * 0.68),
    -0.26 + 0.17 * reel,
    0.14 * Math.sin(age * 0.74),
  )
  const vertex = (i, r, z) => [Math.cos((i * Math.PI) / 8) * r, Math.sin((i * Math.PI) / 8) * r, z]
  const belt = (back, front, r1, r2, tint) => {
    for (let i = 0; i < 16; i++)
      m.face(i % 4 === 0 ? 0x56657a : tint, [
        vertex(i, r1, back),
        vertex(i + 1, r1, back),
        vertex(i + 1, r2, front),
        vertex(i, r2, front),
      ])
  }
  belt(1.1, 0.55, 0.9, 1.32, 0xd6e0eb)
  belt(0.55, -0.45, 1.32, 1.32, 0xf4a640)
  belt(-0.45, -1.15, 1.32, 0.97, 0xdde9f1)
  belt(-1.15, -1.32, 0.97, 0.94, 0xff7137)
  m.face(
    0x30445b,
    Array.from({ length: 16 }, (_, i) => vertex(i, 0.94, -1.32)),
  )
  belt(-1.33, -1.58, 0.65, 0.54, 0xe7eff2)
  m.face(
    '#062039',
    Array.from({ length: 16 }, (_, i) => vertex(i, 0.54, -1.58)),
  )
  for (const side of [-1, 1]) {
    m.box(1.75 * side, 0, 0, 1.1, 0.18, 0.25, 0xced8e4)
    m.box(2.53 * side, 0, 0, 1.42, 1.65, 0.11, 0x92b0ce)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 4; k++)
        m.box(
          side * (2.08 + j * 0.45),
          -0.59 + k * 0.395,
          -0.095,
          0.4,
          0.35,
          0.09,
          k % 2 ? 0x435bbf : 0x304c98,
        )
    m.box(0, 1.38 * side, 0, 0.32, 0.54, 0.28, 0xdce6eb)
    const p = m.point([0, side * 1.65, 0])
    glow(c, p[0], p[1], size * 0.52, '#ff6529')
  }
  m.draw()
  const p = m.point([0, 0, -1.65])
  glow(c, p[0], p[1], size * 0.44, s.latched ? mint : '#ce7aff')
}
function capsuleView() {
  const m = Capsule.read(s),
    mid = W / 2,
    cy = H * 0.48,
    f = clamp(U * 0.021, 11, 18)
  const reel = s.latched ? clamp((s.time - s.latched) / 2, 0, 1) : 0
  const scale = Math.min(
    U * 0.044,
    (W * 0.385) / Math.max(1, Math.abs(m.x)),
    (H * 0.254) / Math.max(1, Math.abs(m.y)),
  )
  const x = mid + scale * m.x * (1 - reel),
    y = cy + scale * m.y * (1 - reel) + H * 0.42 * reel ** 3
  const tint = s.latched || m.ready ? mint : gold
  c.save()
  if (!s.latched) {
    const anchor = x - U * 0.12 * Math.sin(m.age * 0.68)
    line('#142b40', anchor, 0, x, y, 4)
    line('#c1dcf5', anchor, 0, x, y, 1.6)
    for (let i = 1; i < 10; i++) glow(c, anchor + ((x - anchor) * i) / 10, (y * i) / 10, 4, '#77cfff')
  } else {
    for (const side of [-1, 1]) {
      line('#203043', mid + side * U * 0.32, H, x, y, 7)
      line('#f4bf72', mid + side * U * 0.32, H, x, y, 2)
    }
  }
  arcModel(x, y, U * (0.041 + 0.05 * reel * reel), m.age, reel)
  c.shadowColor = '#020c24'
  c.shadowBlur = 6
  if (!s.latched) {
    const ring = scale * Capsule.radius
    c.strokeStyle = tint
    c.lineWidth = 2
    c.setLineDash([6, 5])
    c.beginPath()
    c.arc(x, y, ring, 0, 7)
    c.stroke()
    c.setLineDash([])
    if (!visual) {
      const dx = x + scale * m.vx * 0.5,
        dy = y + scale * m.vy * 0.5
      line('#ebdaff', x, y, dx, dy, 2)
      for (const dir of [-1, 1]) {
        line('#ebdaff', dx - 8, dy, dx, dy + dir * 8, 2)
        line('#ebdaff', dx + 8, dy, dx, dy + dir * 8, 2)
      }
    }
    for (const dir of [-1, 1]) {
      line('white', mid + dir * 6, cy, mid + dir * 22, cy, 2)
      line('white', mid, cy + dir * 6, mid, cy + dir * 22, 2)
    }
  }
  c.restore()
  if (mode !== 'flight') return
  c.fillStyle = '#031128ee'
  c.fillRect(0, 0, W, 5.4 * f)
  c.fillRect(0, H - 5.8 * f, W, 5.8 * f)
  const margin = W * 0.045
  label('ARC-3 / RESEARCH', margin, 2 * f, f, '#ebc4ff', 'left')
  label('FUEL ' + Math.floor(s.fuel) + '%', W - margin, 2 * f, f, mint, 'right')
  label(
    s.latched ? 'REELING IN' : Math.max(0, Capsule.duration - m.age).toFixed(1) + ' S',
    mid,
    2 * f,
    f * 1.18,
    tint,
  )
  label(
    'RANGE ' + m.distance.toFixed(2) + ' / 1.65 M',
    margin,
    4 * f,
    f,
    m.distance <= Capsule.radius ? mint : gold,
    'left',
  )
  label(
    'DRIFT ' + m.drift.toFixed(2) + ' / 1.35 M/S',
    W - margin,
    4 * f,
    f,
    m.drift <= Capsule.maxDrift ? mint : gold,
    'right',
  )
  const progress = clamp(s.match / Capsule.hold, 0, 1)
  line('#395775', W * 0.32, H - f * 5, W * 0.68, H - f * 5, 4)
  line(mint, W * 0.32, H - f * 5, W * (0.32 + 0.36 * progress), H - f * 5, 4)
  label(
    s.latched
      ? 'LATCHED   /   KEEP PEAK HEAT ≤ ' + Flight.sampleLimit + '%'
      : m.ready
        ? 'MATCHED   /   HOLD FOR ' + (Capsule.hold - s.match).toFixed(1) + ' S'
        : m.distance > Capsule.radius
          ? 'CENTER THE CAPSULE ON THE CROSS'
          : 'TOO FAST   /   HOLD SPACE TO DAMP DRIFT',
    mid,
    H - 3 * f,
    f,
    tint,
  )
  label(
    'W A S D   SLIDE     /     SPACE   FINE CONTROL     /     SHIFT   BOOST',
    mid,
    H - f * 1.28,
    Math.min(f * 0.91, W / 47),
    'white',
  )
}
function capsuleStrip() {
  const unit = clamp(U * 0.02, 11, 18)
  c.fillStyle = '#071528ed'
  c.fillRect(W / 2 - unit * 16, H * 0.73 - unit * 1.5, unit * 32, unit * 2)
  const lost = s.peak > Flight.sampleLimit
  const detail = lost
    ? 'SAMPLE LOST'
    : 'PEAK ' +
      Math.ceil(s.peak) +
      '/' +
      Flight.sampleLimit +
      '%  ·  ' +
      (s.cooling ? 'COOLING −3%/S' : s.fuel ? 'Z COOL −3%/S' : 'NO COOLANT')
  label('ARC-3  /  ' + detail, W / 2, H * 0.73, unit, lost ? coral : s.cooling ? mint : '#e9bdff')
}
