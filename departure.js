// Local coordinates in metres, positive Y down. All mutable departure state
// lives on the recorded pose so a takeover restores the same phase and inertia.
const Departure = (() => {
  const gates = [
    { z: 56, orbit: 8, phase: -2.6, rate: 0.28, r: 5.8 },
    { z: 116, orbit: 10, phase: 1.9, rate: -0.32, r: 5.1 },
    { z: 180, orbit: 9, phase: 4.6, rate: 0.39, r: 4.5 },
  ]
  function begin(s) {
    Object.assign(s, {
      manual: true,
      port: 0,
      px: 0,
      py: 0,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 8,
      drive: 8,
      precision: 0,
      miss: 0,
    })
  }
  function center(g, time) {
    const angle = g.phase + time * g.rate
    return { x: g.orbit * Math.cos(angle), y: g.orbit * Math.sin(angle), angle }
  }
  function lead(s) {
    const g = gates[s.port],
      distance = Math.max(0, g.z - s.pz)
    // Integrate the same damped drive response as the fixed-step model.
    // Bisect flight time assuming throttle held and lateral controls released.
    const driftAt = (time, tau) => (tau - 1 / 60) * (1 - (1 - 1 / (60 * tau)) ** (time * 60))
    let lo = 0,
      hi = distance / 3.5
    for (let i = 0; i < 15; i++) {
      const t = (lo + hi) / 2
      if (s.drive * t + (s.vz - s.drive) * driftAt(t, 0.42) < distance) lo = t
      else hi = t
    }
    const eta = (lo + hi) / 2
    const p = center(g, s.time + eta)
    // Coasting thrusters damp velocity with a 0.55 s time constant.
    const drift = driftAt(eta, 0.55)
    const x = p.x - s.px - s.vx * drift,
      y = p.y - s.py - s.vy * drift
    return { x, y, eta, error: Math.hypot(x, y) }
  }
  function advance(s, k, dt) {
    const g = gates[s.port]
    const dx = k.bank || k.yaw || 0,
      dy = k.pitch || 0
    const boost = k.boost && !k.brake && s.fuel > 0,
      brake = k.brake && s.fuel > 0
    s.stickX = dx
    s.stickY = dy
    s.thrust = !!boost
    s.time += dt
    s.vx += ((dx * 6.8 - s.vx) * dt) / 0.55
    s.vy += ((dy * 6.8 - s.vy) * dt) / 0.55
    s.drive = boost ? 14 : brake ? 3.5 : 8
    s.vz += ((s.drive - s.vz) * dt) / 0.42
    s.fuel = Math.max(0, s.fuel - dt * (0.42 * Math.hypot(dx, dy) + (boost ? 1.6 : brake ? 0.85 : 0)))
    s.px += s.vx * dt
    s.py += s.vy * dt
    s.pz += s.vz * dt
    if (s.pz < g.z) return
    const p = center(g, s.time)
    const x = s.px - p.x,
      y = s.py - p.y
    s.miss = Math.hypot(x, y)
    if (s.miss > g.r) {
      s.outcome = 'Corridor missed'
      return
    }
    s.precision += Math.round(100 * (1 - s.miss / g.r))
    s.port++
    if (s.port === gates.length) {
      s.cleared = s.time
      // Exit error carries into the downrange and lateral trim. A slow
      // departure also lets the station drift past the ideal release point.
      s.x += x * 440
      s.heading = s.vx * 0.002
      s.range += y * 420 + (s.time - 22.5) * 140
      s.entryFuel = s.fuel
    }
  }
  return { gates, begin, center, lead, advance }
})()
if (typeof module !== 'undefined') module.exports = Departure

// Perspective projection from the flight deck. Alternating faces, inset
// lamps and ribs give the pilot scale as the near plane crosses each hoop.
function departureView() {
  const { gates, center, lead } = Departure
  const mid = W / 2,
    cy = H * 0.48,
    f = H * 0.88
  const fs = clamp(U * 0.021, 11, 18)
  const next = gates[s.port],
    aim = lead(s)
  c.save()
  c.translate(mid, cy)
  const at = (x, y, z) => {
    const scale = f / Math.max(z - s.pz, 1)
    return [(x - s.px) * scale, (y - s.py) * scale]
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + s.time * 0.04
    const x = 22 * Math.cos(a),
      y = 22 * Math.sin(a)
    const start = Math.max(0, s.pz + 1)
    // Tapered guide rails with two sunlit facets.
    const edge = (r, z) => at(r * Math.cos(a), r * Math.sin(a), z)
    polygon('#16243c', edge(21.7, start), edge(23.2, start), edge(23.2, 200), edge(21.7, 200))
    polygon('#64768b', edge(22.8, start), edge(23.2, start), edge(23.2, 200), edge(22.8, 200))
    line('#243855', ...at(x, y, start), ...at(x, y, 200), 3)
    line('#9cb5d5', ...at(x, y, start), ...at(x, y, 200), 1)
    for (let z = 196; z > start; z -= 12) {
      const p = at(x, y, z)
      if (Math.abs(p[0]) < mid && Math.abs(p[1]) < H * 0.58)
        glow(c, ...p, clamp((f * 0.57) / (z - s.pz), 2, 10), '#66cfff')
    }
  }
  for (let i = 2; i >= s.port; i--) {
    const g = gates[i],
      p = center(g, s.time)
    const active = i === s.port,
      tint = active ? mint : '#ffae5e'
    const rim = (a, r) => at(r * Math.cos(a), r * Math.sin(a), g.z)
    // Outer bearing and rotating carriage carry each off-axis aperture.
    for (let j = 0; j < 48; j++) {
      const a = p.angle + (j * Math.PI) / 24,
        b = a + Math.PI / 24 - 0.003
      polygon(j % 6 ? '#4c6076' : '#ff803a', rim(a, 20.4), rim(b, 20.4), rim(b, 22.4), rim(a, 22.4))
      polygon('#152b42', rim(a, 20.9), rim(b, 20.9), rim(b, 21.9), rim(a, 21.9))
      line('#afc2d4', ...rim(a, 20.4), ...rim(b, 20.4), 2)
      if (j % 3 === 0) line(tint, ...rim(a + 0.025, 21.4), ...rim(b - 0.025, 21.4), 2)
    }
    for (const sign of [-1, 1]) {
      const a = p.angle + sign * 0.22
      const foot = rim(a, g.orbit + g.r + 0.35)
      const end = rim(a + sign * 0.32, 21)
      line('#152237', ...foot, ...end, 9)
      line('#cbced1', ...foot, ...end, 4)
      line('#95a7bd', ...foot, ...rim(a, 21), 3)
    }
    const point = (a, r, depth = 0) => at(p.x + r * Math.cos(a), p.y + r * Math.sin(a), g.z + depth)
    for (let j = 0; j < 32; j++) {
      const a = p.angle + (j * Math.PI) / 16,
        b = a + Math.PI / 16 - 0.005
      const r = g.r,
        outer = r + (j % 8 === 0 ? 1.65 : 1.14)
      polygon('#1a3049', point(a, r), point(a, r, 2), point(b, r, 2), point(b, r))
      polygon(
        j % 4 === 0 ? '#ff753c' : Math.sin(a) < 0 ? '#c4ced6' : '#7488a7',
        point(a, r),
        point(a, outer),
        point(b, outer),
        point(b, r),
      )
      polygon(
        '#182945',
        point(a + 0.023, r + 0.29),
        point(a + 0.023, r + 0.82),
        point(b - 0.023, r + 0.82),
        point(b - 0.023, r + 0.29),
      )
      line(tint, ...point(a, r), ...point(b, r), active ? 3 : 1)
      if (j % 2 === 0)
        line(
          tint,
          ...point(a + 0.04, r + 0.55),
          ...point(b - 0.04, r + 0.55),
          clamp((f * 0.16) / Math.max(1, g.z - s.pz), 1, 9),
        )
    }
  }
  // The centre cross is the ship. The diamond includes coast drift, so
  // centring it then releasing the keys is a valid intercept.
  const k = Math.min(
    H * 0.025,
    (H * 0.285) / Math.max(1, Math.abs(aim.y)),
    (W * 0.31) / Math.max(1, Math.abs(aim.x)),
  )
  const x = aim.x * k,
    y = aim.y * k,
    ok = aim.error <= next.r
  const tint = ok ? mint : gold
  if (!visual && mode !== 'end') {
    c.shadowColor = '#021329'
    c.shadowBlur = 5
    line('#ffdc9399', 0, 0, x, y, 1.5)
    c.setLineDash([4, 5])
    c.strokeStyle = tint
    c.lineWidth = 1.5
    c.beginPath()
    c.arc(x, y, next.r * k, 0, Math.PI * 2)
    c.stroke()
    c.setLineDash([])
    for (const sign of [-1, 1]) {
      line(tint, x - 10, y, x, y + sign * 10, 2)
      line(tint, x + 10, y, x, y + sign * 10, 2)
    }
  }
  for (const dir of [-1, 1]) {
    line('white', dir * 5, 0, dir * 20, 0, 2)
    line('white', 0, dir * 5, 0, dir * 15, 2)
  }
  c.restore()
  if (mode !== 'flight') return
  c.save()
  c.fillStyle = '#051125e8'
  c.fillRect(0, 0, W, fs * 5)
  c.fillRect(0, H - fs * 5, W, fs * 5)
  const pad = W * 0.04
  label(
    (s.research ? 'ARC-3  /  ' : 'MERIDIAN  /  ') + (s.port + 1) + ' OF 3',
    pad,
    fs * 2,
    fs,
    mint,
    'left',
  )
  label('FUEL  ' + Math.ceil(s.fuel) + '%', W - pad, fs * 2, fs, 'white', 'right')
  label(s.vz.toFixed(1) + ' M/S', W - pad, fs * 3.8, fs, mint, 'right')
  label(
    (s.drive > 8 ? 'BOOST' : s.drive < 8 ? 'BRAKE' : 'COAST') + '  ·  ' + Math.round(next.z - s.pz) + ' M',
    pad,
    fs * 3.8,
    fs,
    'white',
    'left',
  )
  label(aim.eta.toFixed(1) + ' S', mid, fs * 2, fs * 1.25, tint)
  label(
    visual ? 'VISUAL' : (ok ? 'CLEAR' : 'OFFSET') + '  ' + aim.error.toFixed(1) + ' / ' + next.r + ' M',
    mid,
    fs * 3.85,
    fs,
    tint,
  )
  label(
    visual
      ? 'ALIGN THE CROSS WITH THE MOVING RING'
      : ok
        ? 'HOLD SPEED  ·  RELEASE WASD'
        : 'FLY TOWARD THE DIAMOND',
    mid,
    H - fs * 3,
    fs * 1.05,
    tint,
  )
  label(
    'W A S D   SLIDE     /     SHIFT   THRUST     /     SPACE   BRAKE',
    mid,
    H - fs * 1.25,
    Math.min(fs * 0.93, W / 45),
    'white',
  )
  c.restore()
}
