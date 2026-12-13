// Deliberately independent of the director. A visual flight can still
// read the observed wind, local radar return and weighted rain exposure.
function showWeather(s) {
  return s.front && s.range < 36000 && s.range > Flight.squall.near - 900
}
function weatherScope(d, f) {
  const x = W * 0.962,
    y = Math.max(H * 0.18, f * 7.7, 70),
    w = f * 16.5
  const a = x + f - w,
    mid = a + w * 0.5
  const gap = Flight.gapX(s),
    offset = s.x - gap
  const dist = s.range - Flight.squall.far
  const safe = s.wetTime <= Flight.dryLimit
  const tint = s.rain > 0.35 ? coral : mint
  const exiting = s.range <= Flight.squall.near
  const field = s.night ? 'BAY' : 'ISLE'
  const loc = (dx) => mid + clamp(dx / 2300, -1, 1) * w * 0.43
  c.save()
  c.fillStyle = '#031120e6'
  c.fillRect(a, y, w, f * 9.5)
  line(tint, x + f, y, x + f, y + f * 9.5, 2)
  label(
    exiting
      ? 'FRONT CLEAR'
      : dist > 0
        ? 'FRONT  /  ' + distance(dist)
        : 'EXIT  /  ' + distance(s.range - Flight.squall.near),
    mid,
    y + f * 1.5,
    f,
    tint,
  )
  const row = y + f * 2.22
  for (let i = -12; i <= 12; i++) {
    const strength = Flight.intensity(s, gap + i * 180, 8600)
    c.fillStyle = strength > 0.68 ? '#ea7138' : strength > 0.1 ? '#edb960' : '#46e3cd'
    c.fillRect(loc(i * 180) - w * 0.014, row, w * 0.026, f * 0.94)
  }
  const mark = loc(offset)
  polygon(
    'white',
    [mark, row + f * 1.08],
    [mark - f * 0.45, row + f * 1.79],
    [mark + f * 0.45, row + f * 1.79],
  )
  const bearing = exiting
    ? safe
      ? 'CLEAR +180'
      : 'NO BONUS'
    : Math.abs(offset) <= Flight.squall.clear
      ? dist > 0
        ? 'ALIGNED'
        : 'IN GAP'
      : distance(offset) + (offset > 0 ? ' LEFT' : ' RIGHT')
  label(field + '  /  ' + bearing, mid, y + f * 5.05, f * 0.89, 'white')
  const exposure = (seconds) => (seconds > Flight.dryLimit && seconds < 4.05 ? '>4.0' : seconds.toFixed(1))
  label('RAIN ' + exposure(s.wetTime) + ' / 4 S', mid, y + f * 6.36, f * 0.87, safe ? mint : coral)
  if (d) {
    const marginal = safe && !exiting && Math.abs(d.landing.wetTime - Flight.dryLimit) < 0.25
    const risk = d.landing.wetTime > Flight.dryLimit
    label(
      marginal ? 'COAST  /  CLOSE' : 'COAST  ' + exposure(d.landing.wetTime) + ' S',
      mid,
      y + f * 7.68,
      f * 0.85,
      marginal ? gold : risk ? coral : mint,
    )
  } else label('GUST  ' + Math.round(Math.abs(s.wind)) + ' M/S', mid, y + f * 7.68, f * 0.85, 'white')
  label(
    d ? 'FINAL  ' + Math.round(d.landing.speed) + ' M/S' : 'VISUAL  /  WX',
    mid,
    y + f * 8.98,
    f * 0.82,
    d && (d.landing.speed < 105 || d.landing.speed > 164) ? coral : '#bdd3e9',
  )
  c.restore()
}
function rainGlass() {
  c.save()
  c.fillStyle = s.night ? '#7997c8' : '#8eb2cd'
  c.globalAlpha = 0.29 * s.rain
  c.fillRect(0, 0, W, H)
  if (!lowMotion.matches) {
    c.globalAlpha = 0.54 * s.rain
    c.strokeStyle = s.night ? '#add8ff' : '#ecfaff'
    c.lineWidth = 0.88
    c.beginPath()
    const ox = W * 0.5 - (H * s.wind) / s.v,
      oy = H * 0.4
    for (let i = 0; i < 290; i++) {
      const a = i * 2.39996,
        phase = (i * 0.723 + s.time * (1.3 + 0.07 * (i % 8))) % 1
      const r = 0.08 + phase * phase,
        dx = W * 0.83 * Math.cos(a),
        dy = H * 0.82 * Math.sin(a)
      c.moveTo(ox + r * dx, oy + r * dy)
      c.lineTo(ox + r * 1.115 * dx, oy + r * 1.115 * dy)
    }
    c.stroke()
    // Beads slide away from the nose along the curved windshield.
    if (cam) {
      for (let i = 1; i < 95; i++) {
        const phase = (s.time * (0.4 + (i % 5) * 0.09) + i * 0.618) % 1
        const a = i * 2.4
        const r = 0.17 + ((i * 0.139) % 1) * 0.32 + phase * 0.21
        const x = W * (0.5 + Math.cos(a) * r),
          y = H * (0.45 + Math.sin(a) * r)
        const size = H * 0.0016 * (1 + (i % 4) * 0.36)
        c.globalAlpha = s.rain * Math.sin(phase * Math.PI) * 0.74
        c.fillStyle = '#112a4da8'
        c.beginPath()
        c.ellipse(x, y, size * (1 + phase * 1.7), size, a, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = '#d9f7ff'
        c.fillRect(x - size * 0.42, y - size * 0.75, size, size * 0.58)
      }
    }
  }
  c.restore()
}

// Distance to Pelago decreases monotonically, so traces line up across
// retries even when two pilots fly the front at different speeds.
function drawWeatherTrack(canvas, path, prior, state) {
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  const band = Flight.squall,
    gap = Flight.gapX(state)
  const span = Math.max(1000, ...path.concat(prior || []).map((p) => Math.abs(p.x - gap)))
  const x = (r) => 16 + ((w - 32) * (16000 - r)) / 17600
  const y = (offset) => h * 0.43 + (h * 0.39 * offset) / span
  const enter = x(band.far),
    exit = x(band.near)
  c.clearRect(0, 0, w, h)
  c.fillStyle = '#273952'
  c.fillRect(16, 0, w - 32, h * 0.86)
  const gradient = c.createLinearGradient(0, 0, 0, h * 0.86)
  for (let j = 0; j <= 40; j++) {
    const strength = Flight.intensity(state, gap + ((j / 20 - 1) * span * 0.43) / 0.39, 8600)
    gradient.addColorStop(j / 40, 'rgba(239,111,54,' + (0.12 + 0.55 * strength) + ')')
  }
  c.fillStyle = gradient
  c.fillRect(enter, 0, exit - enter, h * 0.86)
  c.fillStyle = '#156c67'
  c.fillRect(enter, y(-band.clear), exit - enter, y(band.clear) - y(-band.clear))
  c.strokeStyle = '#a9d4eb66'
  c.lineWidth = 2
  c.beginPath()
  for (const station of [enter, exit]) {
    c.moveTo(station, 0)
    c.lineTo(station, h * 0.86)
  }
  c.moveTo(16, y(0))
  c.lineTo(w - 16, y(0))
  c.stroke()
  const field = Flight.site(state)
  c.fillStyle = '#ffcf79'
  c.fillRect(
    x(field.range + field.length),
    y(field.x - gap) - 5,
    x(field.range - field.length) - x(field.range + field.length),
    10,
  )
  c.font = 'bold 19px monospace'
  c.fillStyle = '#bce4ee'
  for (const [r, name] of [
    [16000, '16 KM'],
    [band.far, 'ENTRY'],
    [band.near, 'EXIT'],
    [field.range, field.name],
  ]) {
    c.textAlign = r === 16000 ? 'left' : r === 0 ? 'right' : 'center'
    c.fillText(name, x(r), h - 2)
  }
  function draw(points, old) {
    c.lineWidth = old ? 4 : 6
    c.strokeStyle = old ? '#ffdc9e' : '#eaffff'
    c.setLineDash(old ? [10, 9] : [])
    c.beginPath()
    for (const p of points) c.lineTo(x(p.range), y(p.x - gap))
    c.stroke()
    c.setLineDash([])
  }
  if (prior) draw(prior, true)
  draw(path, false)
  const peak = path.reduce((a, b) => (b.rain > a.rain ? b : a))
  for (const p of [peak, path.at(-1)]) {
    if (p === peak && !peak.rain && p !== path.at(-1)) continue
    c.fillStyle = p === path.at(-1) ? '#93ffef' : '#ff642e'
    c.beginPath()
    c.arc(x(p.range), y(p.x - gap), 8, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = '#071322'
    c.lineWidth = 3
    c.stroke()
  }
}
