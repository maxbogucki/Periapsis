// Small painter's renderer. +Y is up, +Z is forward.
function model(ctx, cx, cy, scale, yaw, pitch, roll) {
  const faces = [],
    { cos, sin } = Math
  function point([x, y, z]) {
    ;[x, y] = [x * cos(roll) + y * sin(roll), y * cos(roll) - x * sin(roll)]
    ;[x, z] = [x * cos(yaw) + z * sin(yaw), z * cos(yaw) - x * sin(yaw)]
    ;[y, z] = [y * cos(pitch) + z * sin(pitch), z * cos(pitch) - y * sin(pitch)]
    const k = (scale * 22) / (22 + z)
    return [cx + x * k, cy - y * k, z, x, y]
  }
  function face(color, vertices, offset = 0) {
    const pts = vertices.map(point)
    const [a, b, c] = pts
    const v = b.map((x, i) => x - a[i]),
      w = c.map((x, i) => x - a[i])
    const nx = v[4] * w[2] - v[2] * w[4],
      ny = v[2] * w[3] - v[3] * w[2],
      nz = v[3] * w[4] - v[4] * w[3]
    const light = ((0.65 * ny - 0.52 * nx + 0.33 * nz) * Math.sign(-nz)) / (Math.hypot(nx, ny, nz) || 1)
    const shade = (ch) =>
      Math.min(
        255,
        Math.round(
          ((color >> ch) & 255) * (0.42 + 0.75 * Math.max(0, light)) + (ch === 0 ? 21 : ch === 8 ? 10 : 2),
        ),
      )
    faces.push([
      pts.reduce((s, p) => s + p[2], 0) / pts.length + offset,
      pts,
      typeof color === 'string' ? color : 'rgb(' + [16, 8, 0].map(shade) + ')',
    ])
  }
  function box(x, y, z, w, h, d, color, angle = 0) {
    const pts = Array.from({ length: 8 }, (_, i) => {
      const a = (i & 1 ? 0.5 : -0.5) * w,
        b = (i & 2 ? 0.5 : -0.5) * h
      return [
        x + a * cos(angle) - b * sin(angle),
        y + b * cos(angle) + a * sin(angle),
        z + (i & 4 ? 0.5 : -0.5) * d,
      ]
    })
    for (const side of ['0132', '4576', '0154', '2376', '0264', '1375'])
      face(
        color,
        [...side].map((i) => pts[i]),
      )
  }
  function draw() {
    faces.sort((a, b) => b[0] - a[0])
    for (const [, pts, color] of faces) {
      ctx.fillStyle = ctx.strokeStyle = color
      ctx.lineWidth = 0.65
      ctx.beginPath()
      for (const p of pts) ctx.lineTo(p[0], p[1])
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  }
  return { point, box, face, draw }
}
function glow(c, x, y, r, tint) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, 'white')
  g.addColorStop(0.18, tint)
  g.addColorStop(1, 'transparent')
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.restore()
}
function station(c, x, y, size, t) {
  const m = model(c, x, y, size, -0.67, 0.25, -0.31),
    metal = 0xe6e4dc,
    dark = 0x3e5368
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24 + t * 0.042,
      co = Math.cos(a),
      si = Math.sin(a)
    m.box(4 * co, 4 * si, 0, 0.56, 0.49, 0.96, i % 6 ? metal : 0xff7527, a)
    m.box(4 * co, 4 * si, -0.51, 0.27, 0.46, 0.06, dark, a)
    if (i % 2 === 0) m.box(4 * co, 4 * si, -0.56, 0.055, 0.24, 0.03, '#afffff', a)
    m.box(3.46 * co, 3.46 * si, 0, 0.09, 0.48, 0.11, metal, a)
    if (i % 8 === 0) m.box(2 * co, 2 * si, 0, 3.5, 0.21, 0.34, metal, a)
  }
  for (let j = -5; j < 7; j++) m.box(0, 0, j * 0.77, 1.1, 1.1, 0.72, j % 3 ? metal : dark)
  for (const sign of [-1, 1]) {
    m.box(sign * 3, 0, 3.6, 6, 0.26, 0.3, metal)
    for (let i = 0; i < 5; i++)
      for (let j = -4; j <= 4; j++)
        m.box(sign * (1.8 + i * 0.83), j * 0.53, 3.6, 0.76, 0.49, 0.07, j === 0 ? metal : 0x34458e)
  }
  m.box(0, 0, -4.4, 0.72, 0.72, 0.42, 0xff6720)
  m.draw()
  const p = m.point([0, 0, -4.65])
  glow(c, p[0], p[1], size * 0.44, '#ff4511')
}
function shuttle(c, x, y, size, s, t, menu, boost) {
  const m = model(
    c,
    x,
    y,
    size,
    -0.52 * menu + s.heading * 0.2,
    0.37 + s.pitch * 0.19,
    -0.14 * menu + s.bank * 0.64,
  )
  const white = 0xeae8df,
    orange = 0xff6015,
    black = 0x182438,
    steel = 0x778b9f
  for (const sign of [-1, 1]) {
    const gear = Math.min(1, Math.max(0, (240 - s.h) / 32))
    if (gear > 0) {
      const leg = sign * 1.44
      m.box(leg, -0.52 * gear, -1.56, 0.11, 1.04 * gear, 0.16, steel)
      m.box(leg, -1.03 * gear, -1.56, 0.41, 0.46 * gear, 0.69, black)
      m.box(leg, -1.03 * gear, -1.92, 0.13, 0.28 * gear, 0.08, steel)
      m.box(sign * 0.1, -0.55 * gear, 2.05, 0.085, 1.13 * gear, 0.12, steel)
      m.box(sign * 0.1, -1.12 * gear, 2.05, 0.17, 0.32 * gear, 0.44, black)
    }
    const wing = (color, ...pts) =>
      m.face(
        color,
        pts.map(([x, y, z]) => [x * sign, y, z]),
      )
    wing(white, [0.6, 0, 3], [4.95, 0.14, -2.16], [4.7, 0.11, -2.84], [0.7, 0, -2.6])
    wing(steel, [0.9, 0.02, 1], [3, 0.14, -1.85], [1, 0.1, -2.65])
    wing(orange, [3.6, 0.16, -0.62], [4.13, 0.18, -1.23], [3.77, 0.18, -2.78], [3.21, 0.16, -2.73])
    wing(
      black,
      [1.6, 0.12, -2.22],
      [4.7, 0.2, -2.38],
      [4.6, 0.2 + s.brake * 0.7, -2.9],
      [1.65, 0.12 + s.brake * 0.7, -2.76],
    )
    wing(white, [1.36, 0.16, -0.9], [2.06, 1.86, -2.45], [2.1, 1.81, -2.93], [1.47, 0.15, -2.65])
    wing(orange, [1.94, 1.52, -2.15], [2.06, 1.86, -2.45], [2.1, 1.81, -2.93], [1.98, 1.47, -2.87])
    // Split elevons respond to pitch and differential bank.
    const deflect = 0.18 * s.pitch + 0.23 * s.bank * sign
    wing(
      steel,
      [2.35, 0.2, -2.49],
      [3.32, 0.24, -2.54],
      [3.29, 0.24 + deflect + s.brake * 0.7, -2.9],
      [2.34, 0.2 + deflect + s.brake * 0.7, -2.86],
    )
    m.box(sign * 1.14, 0.15, -1.1, 0.86, 0.79, 3.45, white)
    m.box(sign * 1.14, 0.56, -1.46, 0.5, 0.06, 1.38, steel)
    m.box(sign * 1.14, 0.18, -2.93, 0.94, 0.83, 0.45, black)
    m.box(sign * 1.14, 0.18, -3.18, 0.77, 0.61, 0.08, steel)
    m.box(sign * 1.14, 0.18, -3.24, 0.63, 0.45, 0.06, '#52cfff')
  }
  const sections = [
    [-3, 0.74, 0.42],
    [-2.4, 0.99, 0.76],
    [-0.8, 1, 1],
    [0.35, 0.89, 1.08],
    [1.7, 0.77, 0.98],
    [2.6, 0.6, 0.56],
    [4, 0.38, 0.29],
    [4.7, 0.06, 0.08],
  ]
  const rings = sections.map(([z, w, h]) =>
    Array.from({ length: 12 }, (_, i) => [
      w * Math.cos((i * Math.PI) / 6),
      0.14 + h * Math.sin((i * Math.PI) / 6),
      z,
    ]),
  )
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < 12; i++) {
      const k = (i + 1) % 12
      m.face(
        i >= 6
          ? black
          : j === 5 && i >= 1 && i <= 4
            ? 0x164260
            : j === 2 || i === 0 || i === 5
              ? orange
              : white,
        [rings[j - 1][i], rings[j][i], rings[j][k], rings[j - 1][k]],
      )
    }
  m.face(black, rings[0])
  m.box(0, 0.1, -3.1, 1, 0.22, 0.08, '#8cfaff')
  m.draw()
  for (const sign of [-1, 1]) {
    const [x, y] = m.point([sign * 1.14, 0.18, -3.36])
    if (boost) {
      const plume = size * (3.1 + 0.28 * Math.sin(t * 44))
      const end = m.point([sign * 1.14, 0.18, -3.36 - plume / size])
      const jet = c.createLinearGradient(x, y, end[0], end[1])
      jet.addColorStop(0, '#d5ffff')
      jet.addColorStop(0.24, '#3dbeffe5')
      jet.addColorStop(1, '#337eff00')
      polygon(jet, [x - size * 0.34, y], [x + size * 0.34, y], end)
    }
    glow(c, x, y, size * (boost ? 2.3 : 1.04 + 0.08 * Math.sin(t * 31)), '#1689ff')
    const tip = m.point([sign * 4.83, 0.15, -2.4])
    glow(c, tip[0], tip[1], size * 0.29, sign > 0 ? '#18ffc9' : '#ff401e')
  }
}
