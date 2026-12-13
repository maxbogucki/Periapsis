// Islands beyond the floating spaceport. Keep their silhouettes clear of the approach.
function coastline(horizon, roll) {
  if (s.h > 12500) return
  c.save()
  c.translate(W / 2, H / 2)
  c.rotate(roll)
  c.globalAlpha *= clamp(1 - s.h / 12500, 0, 1)
  const sn = Math.sin(s.heading),
    cs = Math.cos(s.heading)
  const proj = (x, y, z) => {
    const a = x - s.x,
      b = z + s.range,
      k = (H * 0.94) / Math.max(3, a * sn + b * cs)
    return [(a * cs - b * sn) * k, H * (horizon - 0.5) + (s.h + 3 - y) * k]
  }
  for (let row = 3; row > 0; row--) {
    const z = 2700 + row * 3900
    const ridge = (i) => {
      const x = i * 240,
        d = i + row * 23
      const height =
        (100 + row * 255) *
        (1 +
          0.36 * Math.sin(d * 0.16) +
          0.19 * Math.sin(d * 0.47) +
          0.15 * Math.cos(d * 5) +
          0.12 * Math.sin(d * 31)) *
        Math.min(1, Math.abs(x / 6600))
      return [x, height, z + Math.sin(i * 0.24) * 1200]
    }
    for (let i = -130; i < 130; i++) {
      const a = ridge(i),
        b = ridge(i + 1)
      const base = proj(a[0], 0, a[2]),
        end = proj(b[0], 0, b[2])
      if (Math.abs(base[0]) > W * 1.2) continue
      const color = ['', '#284061', '#516889', '#8097b1'][row]
      polygon(color, base, proj(...a), proj(...b), end)
      polygon(b[1] > a[1] ? '#ffaa7233' : '#08275331', base, proj(...a), proj(...b))
    }
  }
  // The spaceport is linked to the twin breakwaters by two cable bridges.
  // Each span is fully projected so yaw and a bank reveal its depth.
  for (const side of [-1, 1]) {
    const at = (u, height, z = 0) => proj(side * (210 + u * 2060), height, 1210 + u * 2240 + z)
    polygon('#344158', at(0.15, 1, -240), at(1, 1, -480), at(1, 1, 1100), at(0.15, 1, 550))
    for (let i = 0; i < 32; i++) {
      const u = i / 32,
        v = (i + 1) / 32
      const arc = (j) => 40 + 135 * Math.pow(Math.abs(((j * 2) % 1) - 0.5) * 2, 2)
      if (i % 8 === 0) {
        const [x, y] = at(u, 0)
        line('#243449', x, y, ...at(u, 35), 2)
      }
      const part = i % 16
      if (part === 0 || part === 15) {
        const q = part === 0 ? u : v
        line('#344759', ...at(q, 0), ...at(q, 193), 3)
        glow(c, ...at(q, 192), s.night ? 4 : 2, '#ff6336')
      }
      line('#8da4ad', ...at(u, arc(u)), ...at(v, arc(v)), 1.3)
      line('#b1bbbd8c', ...at(u, arc(u)), ...at(u, 28))
      line('#31495d', ...at(u, 27), ...at(v, 27), 3)
      line(s.night ? '#ffc57a' : '#e9ad78', ...at(u, 30), ...at(v, 30))
    }
  }
  // District windows depend on delivered power. Navigation lights stay on.
  const supply = s.relief ? (s.island ? 0 : Relief.assess(s).delivered) : 12
  for (const side of [1, -1]) {
    for (let i = 40; i >= 0; i--) {
      const x = side * (650 + Math.sin(i * 41) * 170 + i * 40),
        z = 1450 + i * 72
      const height = 45 + Math.sin(i * 38) ** 4 * (side === 1 ? 520 : 245)
      if ((x - s.x) * sn + (z + s.range) * cs < 90) continue
      const top = proj(x, height, z),
        base = proj(x, 0, z)
      if (Math.abs(base[0]) > W || top[1] > base[1]) continue
      const w = ((base[1] - top[1]) * 75) / height
      const lit = (i * 7 + (side === 1 ? 0 : 5)) % 12 < supply
      if (lit && s.night) {
        const reflection = c.createLinearGradient(0, base[1], 0, base[1] + (base[1] - top[1]) * 0.8)
        reflection.addColorStop(0, '#eda9744d')
        reflection.addColorStop(1, '#e5987900')
        c.fillStyle = reflection
        c.fillRect(base[0], base[1], w * 0.5, (base[1] - top[1]) * 0.8)
      }
      c.fillStyle = '#193351'
      c.fillRect(top[0], top[1], w, base[1] - top[1])
      c.fillStyle = side === 1 ? '#917472' : '#416082'
      c.fillRect(top[0], top[1], w * 0.28, base[1] - top[1])
      for (let j = 16; j < height; j += 32)
        line(
          lit ? '#ffcfa5ab' : '#0f273f',
          top[0] + w * 0.45,
          top[1] + (j * w) / 75,
          top[0] + w * 0.85,
          top[1] + (j * w) / 75,
        )
      if (height > 320) glow(c, ...top, 3, '#ff4800')
    }
  }
  // Wind farm on the outer reef. Each rotor has a fixed phase and hub.
  for (let i = 0; i < 28; i++) {
    const sign = i % 2 === 0 ? 1 : -1
    const wx =
      sign * (1590 + (sign < 0 && (!s.drill || s.front) ? 1500 : 0) + 290 * Math.cos(3 * i) + i * 30)
    const wz = -3600 - i * 495
    const depth = (wx - s.x) * sn + (wz + s.range) * cs
    if (depth < 250 || depth > 33000) continue
    const [cx, cy] = proj(wx, 157, wz),
      [bx, by] = proj(wx, 0, wz)
    const k = (H * 0.94) / depth
    if (Math.abs(cx) > W * 0.72 || cy > H * 0.65) continue
    const tint = s.night ? '#829aaf' : '#e8eced'
    line('#243a4e', bx, by, bx, by + 90 * k, Math.max(1, 9 * k))
    polygon(tint, [cx - 2 * k, cy], [cx + 2 * k, cy], [bx + 5 * k, by], [bx - 5 * k, by])
    line('#ef8d4a', bx, by, bx, by - 24 * k, Math.max(1, k * 10))
    for (let j = 0; j < 3; j++) {
      const angle = t * 0.72 + i * 1.7 + (j * Math.PI * 2) / 3
      const blade = (r, offset) => [
        cx + k * (Math.cos(angle) * r - Math.sin(angle) * offset),
        cy + k * (Math.sin(angle) * r + Math.cos(angle) * offset),
      ]
      polygon(tint, [cx, cy], blade(29, -5), blade(84, 0), blade(18, 3))
      line(tint, cx, cy, ...blade(84, 0), 0.8)
    }
    if (s.night || Math.sin(4 * t + i) > 0) glow(c, cx, cy, clamp(38 * k, 2, 6), '#ff640e')
  }
  c.restore()
}
function plasma(heat) {
  if (cam || heat <= 0) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.translate(W / 2, H * 0.638 + U * 0.005 * Math.sin(t * 1.45))
  c.rotate(s.bank * 0.64)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 34; i++) {
      const u = i / 34,
        x = side * U * (0.03 + 0.144 * u),
        y = U * (0.02 * u - 0.028 * (1 - u))
      const length = U * heat * (0.16 + 0.09 * Math.sin(i * 23 + t * 41) + 0.075 * Math.sin(i * 4 - t * 33))
      const g = c.createLinearGradient(x, y, x + side * length * 0.66, y + length)
      g.addColorStop(0, '#ff6225')
      g.addColorStop(0.24, '#ff330b60')
      g.addColorStop(1, '#ff360000')
      c.globalAlpha = heat * 0.77
      polygon(g, [x, y], [x + side * U * 0.012, y], [x + side * length * (u + 0.24), y + length])
    }
  }
  c.restore()
}
function instruments(d) {
  const w = Math.min(W * 0.19, H * 0.365),
    h = H * 0.133,
    fs = clamp(h * 0.17, 9, 14)
  for (const side of [-1, 1]) {
    c.save()
    c.translate(W / 2 + side * W * 0.388, H * 0.912)
    c.fillStyle = '#27384a'
    c.fillRect(-w * 0.52, -h * 0.55, w * 1.04, h * 1.1)
    c.fillStyle = '#08101d'
    c.fillRect(-w * 0.5, -h * 0.5, w, h)
    if (side > 0) {
      const target = d?.target ?? Flight.geometry(s)
      const gate = d ? d.gate : target.gate
      const miss = target.short
      label(gate ? gate.name.toUpperCase() : 'GLIDE PATH', 0, -h * 0.22, fs, mint)
      line('#577685', -w * 0.43, h * 0.26, w * 0.43, 0, 2)
      line('#577685', 0, -h * 0.08, 0, h * 0.34)
      const x =
          clamp(
            -target.lateral / Math.max(300, (s.range - (gate?.range ?? Flight.site(s).range)) * 0.032),
            -0.4,
            0.4,
          ) * w,
        y = h * (0.13 + clamp(miss / 6000, -0.22, 0.22))
      line(coral, x - 8, y, x + 8, y, 3)
      line(coral, x, y - 6, x, y + 6, 2)
    } else {
      for (const [i, name, value] of [
        [0, 'FUEL', s.fuel],
        [1, 'BRK', s.brake * 100],
        [2, 'TMP', s.heat],
      ]) {
        const y = h * (i - 1) * 0.275
        label(name, -w * 0.35, y + fs * 0.35, fs)
        line('#27384a', -w * 0.2, y, w * 0.42, y, 5)
        line(i === 2 ? coral : mint, -w * 0.2, y, w * (-0.2 + (0.62 * value) / 100), y, 5)
      }
    }
    c.restore()
  }
}

// Coral shelf in front of the bay. Ground bands use the same clipped
// projection as the main strip. Raised details drop out behind the camera.
function atoll(project, rect, sn, cs) {
  const field = Flight.kestrel
  if ((s.drill && !s.front) || s.range < field.range - 2300) return
  const night = s.night
  const paint = (x, z, w, d, col) => rect(field.x + x, z - field.range, w, d, col)
  const pt = (x, z, h = 0) => project(field.x + x, z - field.range, h)
  const depth = (x, z) => (field.x + x - s.x) * sn + (s.range + z - field.range) * cs
  // Intersect each contour with the camera near plane. Clipping in
  // world space keeps the lagoon continuous as it passes under the nose.
  for (const [margin, day, dark] of [
    [210, '#28c8c680', '#08688475'],
    [132, '#6bf3e5aa', '#2199a366'],
    [78, '#cbfff4', '#68bfd2'],
    [63, '#59c8b7', '#124c64'],
    [12, '#eed598', '#434766'],
    [-38, '#277969', '#10344a'],
  ]) {
    const rim = []
    let prev
    for (let i = 0; i <= 96; i++) {
      const a = (i * Math.PI) / 48
      const x = Math.cos(a) * (460 + margin + 63 * Math.sin(5 * a) + 39 * Math.cos(9 * a))
      const z = Math.sin(a) * (1420 + margin)
      const d = depth(x, z)
      if (prev && prev.d > 3 !== d > 3) {
        const t = (3 - prev.d) / (d - prev.d)
        rim.push(pt(prev.x + t * (x - prev.x), prev.z + t * (z - prev.z)))
      }
      if (d > 3) rim.push(pt(x, z))
      prev = { x, z, d }
    }
    if (rim.length >= 3) polygon(night ? dark : day, ...rim)
  }
  paint(-91, -941, 182, 1882, night ? '#162239' : '#59616a')
  paint(-70, -908, 140, 1816, '#212c3f')
  for (const side of [-1, 1]) {
    paint(side * 65 - 1, -900, 2, 1800, '#ffdf94')
    for (let i = 0; i < 5; i++) paint(side * (12 + 10 * i) - 3, -884, 6, 55, '#fff3ce')
    paint(side * 30 - 6, -42, 12, 84, '#ffb845')
    for (let z = 900; z >= -900; z -= 60) {
      const x = side * 74,
        d = depth(x, z)
      if (d < 20) continue
      const p = pt(x, z, 2)
      const size = clamp((H * 5) / d, 1, 7)
      if (night) glow(c, ...p, size * 3, '#ff8900')
      c.fillStyle = z === 900 ? '#ff4433' : '#ffd277'
      c.fillRect(p[0] - size, p[1] - size, 2 * size, 2 * size)
    }
  }
  for (let z = -800; z < 880; z += 80) paint(-2, z, 4, 38, '#fff7d8')
  for (let z = -980; z >= -1600; z -= 90) paint(-32, z, 64, 8, '#ffc065')
  const power = s.relief ? (s.island ? Relief.assess(s).delivered : 0) : null
  // Coastal weather station. Keep buildings off the instrument approach.
  for (let i = 0; i < 7; i++) {
    const z = 490 - i * 156,
      x = 215 + 26 * Math.sin(i * 1.9),
      d = depth(x, z)
    if (d < 95 || d > 7600) continue
    const roof = i % 3 === 0 ? 31 : 17
    const face = (a, b) => pt(x + a, z, b)
    polygon(night ? '#16203b' : '#537986', face(-38, 0), face(38, 0), face(38, roof), face(-38, roof))
    polygon(
      night ? '#7188af' : '#ede6cb',
      face(-38, roof),
      face(38, roof),
      pt(x + 38, z + 60, roof),
      pt(x - 38, z + 60, roof),
    )
    for (let j = -30; j <= 30; j += 12) {
      line(
        (power === null ? night : (i * 6 + (j + 30) / 12) % 12 < power) ? '#ffe1a2' : '#16364b',
        ...face(j, roof - 7),
        ...face(j + 7, roof - 7),
        Math.max(1, (4 * H) / d),
      )
    }
    if (i % 3 === 0) {
      const cap = face(0, roof + 4)
      c.beginPath()
      c.arc(...cap, (18 * H) / d, Math.PI, 2 * Math.PI)
      c.fillStyle = night ? '#9fc8ea' : '#fff5dd'
      c.fill()
      glow(c, ...face(0, roof + 24), clamp((8 * H) / d, 1, 5), '#ff5f26')
    }
  }
  // Wind-bent palms and their shadows along the sheltered beach.
  for (let i = 0; i < 38; i++) {
    const z = 960 - 51 * i,
      x = -227 + 52 * Math.sin(i * 3.8),
      d = depth(x, z)
    if (d < 64 || d > 5300) continue
    const height = 19 + 7 * Math.sin(i * 1.4),
      k = H / d
    const base = pt(x, z),
      crown = pt(x + 5, z, height)
    line('#02233766', ...base, ...pt(x - 27, z - 33), Math.max(1, 7 * k))
    line(night ? '#151f32' : '#65483a', ...base, ...crown, Math.max(0.6, 2 * k))
    for (let j = 0; j < 6; j++) {
      const angle = j * 1.047 + i + 0.08 * Math.sin(s.time * 2 + i)
      const dx = 15 * Math.cos(angle),
        lift = 8 * Math.sin(angle)
      polygon(
        night ? '#0a1c2c' : j % 2 ? '#164f42' : '#48995a',
        crown,
        pt(x + 5 + dx * 0.55, z, height + lift + 5),
        pt(x + 5 + dx, z, height + lift - 4),
      )
    }
  }
  // Paired striped light towers with rotating amber lanterns.
  for (const side of [-1, 1])
    for (const z of [730, -650]) {
      const x = side * 185,
        d = depth(x, z)
      if (d < 60) continue
      for (let i = 0; i < 6; i++) {
        const h = i * 12,
          w = 14 - i
        polygon(
          i % 2 ? '#ec6941' : '#ffedcc',
          pt(x - w, z, h),
          pt(x + w, z, h),
          pt(x + w - 1, z, h + 12),
          pt(x - w + 1, z, h + 12),
        )
      }
      const cap = pt(x, z, 75),
        k = H / d
      line('#20283b', ...pt(x - 16, z, 72), ...pt(x + 16, z, 72), Math.max(1, 5 * k))
      glow(c, ...cap, clamp(k * 26, 2, 20) * (1 + 0.6 * Math.sin(s.time * 4 + side)), '#ffab34')
      c.fillStyle = '#ffffcd'
      c.fillRect(cap[0] - 6 * k, cap[1] - 8 * k, 12 * k, 9 * k)
    }
}
