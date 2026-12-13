// All distances in the HUD refer to the predicted intercept, not the current
// coordinates. Navigation is advisory; it never moves a control.
const gold = '#ffcc72'
function distance(n) {
  n = Math.abs(n)
  return n >= 1000 ? (n / 1000).toFixed(1) + ' KM' : Math.round(n) + ' M'
}
function surveyRing(gate, horizon, roll, prediction, inactive = false) {
  const rx = gate.x - s.x,
    rz = s.range - gate.range
  const sn = Math.sin(s.heading),
    cs = Math.cos(s.heading)
  const depth = rx * sn + rz * cs
  if (depth <= gate.radius * 0.72) return
  const color = inactive ? '#f3fcff' : gate.extra ? '#e7abff' : gold
  const rangeScale = (H * 0.94) / depth
  const centerX = (rx * cs - rz * sn) * rangeScale
  const centerY = H * (horizon - 0.5) + (s.h - gate.h) * rangeScale
  const radius = Math.max(U * 0.018, gate.radius * rangeScale)
  c.save()
  c.translate(W / 2, H / 2)
  c.rotate(roll)
  c.translate(centerX, centerY)
  c.globalAlpha = clamp((depth / gate.radius - 0.72) * 1.25, 0, 1)
  if (inactive) {
    c.globalAlpha *= 0.72
    c.setLineDash([4, 5])
    c.lineWidth = 1.7
    c.strokeStyle = color
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.stroke()
    c.restore()
    return
  }
  c.shadowColor = gate.extra ? '#a63dff' : '#f97818'
  c.shadowBlur = 10
  // Receding rails terminate beyond the scoring plane. Their parallax
  // separates an oblique crossing from a straight approach.
  if (radius > 24) {
    const length = gate.radius * 0.72
    const farScale = (H * 0.94) / (depth + length * cs)
    const farX = (rx * cs - (rz + length) * sn) * farScale - centerX
    const farY = (s.h - gate.h) * (farScale - rangeScale)
    const farR = gate.radius * farScale
    c.save()
    c.globalAlpha *= clamp((radius - 24) / 48, 0, 1)
    c.shadowBlur = 0
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        x = Math.cos(a),
        y = Math.sin(a)
      const startX = x * radius,
        startY = y * radius
      const endX = farX + x * farR,
        endY = farY + y * farR
      line(color + '70', startX, startY, endX, endY, 1.4)
      if (i % 3 === 0) {
        const phase = (s.time * 0.85) % 1
        const u = endX + (startX - endX) * phase,
          v = endY + (startY - endY) * phase
        glow(c, u, v, clamp(radius / 8, 4, 16), color)
      }
    }
    c.restore()
  }
  c.strokeStyle = color
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    c.lineWidth = clamp(radius * 0.04, 2, 6)
    c.beginPath()
    c.arc(0, 0, radius, a + 0.04, a + Math.PI / 6 - 0.04)
    c.stroke()
    if (i % 3 === 0) {
      c.save()
      c.rotate(a)
      polygon('#fff8d8', [radius - 6, 0], [radius + 8, -5], [radius + 8, 5])
      c.restore()
    }
  }
  if (prediction && radius > 20) {
    const error = Math.hypot(prediction.lateral, prediction.vertical)
    const scale = radius / Math.max(gate.radius, error / 1.19)
    const x = prediction.lateral * scale,
      y = -prediction.vertical * scale
    const tint = error < gate.radius ? mint : coral
    c.shadowColor = '#061028'
    line('#ffffff94', 0, 0, x, y, 1.2)
    c.beginPath()
    c.arc(x, y, 5, 0, Math.PI * 2)
    c.fillStyle = tint
    c.fill()
    c.lineWidth = 1.5
    c.strokeStyle = '#122e3f'
    c.stroke()
    c.strokeStyle = color
  }
  if (radius > 30) {
    c.lineWidth = 1
    c.beginPath()
    c.arc(0, 0, radius * 0.86, 0, Math.PI * 2)
    c.stroke()
  }
  c.restore()
}
function objective(d, fs, pad) {
  const gate = Flight.nextGate(s)
  const branch = s.tracking && Flight.fork(s)
  const prev = s.survey.at(-1)
  const flash = prev?.tracked && s.time - prev.time < 4
  const x = pad,
    y = Math.max(H * 0.18, fs * 7.7, 70)
  let title,
    detail,
    tint = gold
  if (flash) {
    title = prev.name.toUpperCase() + (prev.points ? '  +' + prev.points : '  /  MISSED')
    detail = prev.points ? 'LAND TO BANK  +' + s.bonus : 'J RETRY UNRANKED  ·  ' + distance(prev.miss)
    tint = prev.points ? mint : coral
  } else if (gate) {
    if (gate.extra) tint = '#e7abff'
    title = s.tracking ? 'G  /  EXIT SURVEY' : 'G  /  TRACK SURVEY'
    detail =
      gate.name.toUpperCase() +
      '   +' +
      (100 + s.chain * 50 + (gate.extra || 0)) +
      '   ·   ' +
      distance(s.range - gate.range)
  } else if (s.island) {
    title = 'KESTREL   /   +250'
    detail = '±65 M   ·   ±900 M   ·   ' + (Flight.canDivert(s) ? 'OPEN' : 'LOCKED')
  } else if (s.bonus > 0) {
    title = 'SURVEY  +' + s.bonus
    detail = 'LAND TO BANK'
  } else if (log.assisted) {
    title = 'REWIND'
    detail = 'UNRANKED'
  } else return
  c.fillStyle = '#031120b8'
  const countdown =
    gate && s.tracking && !flash ? (s.range - gate.range) / (s.v * Math.cos(s.heading)) : Infinity
  const imminent = countdown < 10
  const height = fs * (4.65 + (branch ? 1.75 : 0) + (imminent ? 1.75 : 0))
  c.fillRect(x - fs, y, fs * 20.5, height)
  line(tint, x - fs, y, x - fs, y + height, 2)
  if (branch) {
    const option = d?.rescue
      ? 'B  /  SAVE STREAK'
      : s.detour
        ? 'B  /  BACK TO STANDARD'
        : s.night
          ? 'B  /  WIDE TURN  +150'
          : 'B  /  LOW PASS  +150'
    label(option, x, y + fs * 5.35, fs * 0.92, d?.rescue ? mint : '#efc7ff', 'left')
  }
  if (imminent) {
    const seconds = Math.ceil(countdown)
    const miss = d && Math.hypot(d.target.lateral, d.target.vertical) > gate.radius
    const status = !d ? 'CROSSING' : miss ? 'OUTSIDE' : 'INSIDE'
    label(
      status + '  /  ' + seconds + ' S',
      x,
      y + height - fs * 1.05,
      fs,
      !d ? 'white' : miss ? coral : mint,
      'left',
    )
    line(tint, x - fs, y + height, x - fs + (fs * 20.5 * countdown) / 10, y + height, 2)
  }
  label(title, x, y + fs * 1.8, fs, tint, 'left')
  label(detail, x, y + fs * 3.55, fs * 0.87, 'white', 'left')
}
function flightBar(d, fs) {
  const { target, gate, warning, yaw, pitch } = d
  const color = warning ? coral : gate ? gold : mint
  const mid = W / 2,
    bottom = H * (cam ? 0.75 : 0.909)
  const width = Math.min(W * 0.96, fs * 42)
  c.fillStyle = '#031226dc'
  c.fillRect(mid - width / 2, bottom - fs * 2.48, width, fs * 5.5)
  const correction = pitch > 0 ? 'S  PULL UP' : pitch < 0 ? 'W  NOSE DOWN' : ''
  const direction = yaw > 0 ? 'E  RIGHT' : yaw < 0 ? 'Q  LEFT' : ''
  const inside = gate
    ? Math.hypot(target.lateral, target.vertical) <= gate.radius
    : Math.abs(target.lateral) <= Flight.site(s).width && Math.abs(target.short) <= Flight.site(s).length
  const steady = inside ? 'ON COURSE' : 'COAST'
  const instruction =
    cam && pointerPilot
      ? handCue(d, deck.bankMode)
      : warning || [correction, direction].filter(Boolean).join('    ·    ')
  const cue = instruction || steady + '  ·  ' + (gate ? gate.name.toUpperCase() : Flight.site(s).name)
  label(cue, mid, bottom - fs * 0.5, fs * 1.12, color)
  const vertical = gate ? target.vertical : -target.short
  const drift = target.lateral
  const along = gate ? (vertical > 0 ? 'HIGH' : 'LOW') : vertical > 0 ? 'LONG' : 'SHORT'
  const result =
    distance(vertical) + ' ' + along + '   /   ' + distance(drift) + (drift > 0 ? ' RIGHT' : ' LEFT')
  label(result, mid, bottom + fs * 1.22, fs, 'white')
  // Signed lateral error relative to the current gate or strip width.
  const span = gate ? gate.radius : Flight.site(s).width
  const y = bottom + fs * 2.38,
    unit = width * 0.09
  line('#597282', mid - width * 0.43, y, mid + width * 0.43, y, 2)
  line(mint, mid - unit, y, mid + unit, y, 3)
  const marker = mid + unit * clamp(drift / span, -4.75, 4.75)
  line(Math.abs(drift) > span ? coral : 'white', marker, y - 4, marker, y + 4, 4)
}
function forecast(d, fs) {
  const x = W * 0.962,
    y = Math.max(H * 0.18, fs * 7.7, 70),
    p = d.landing
  const danger = p.peak > 90 || p.speed < 105 || p.speed > 164
  const tint = danger ? coral : mint
  const heat = s.h > 9000
  const value = heat ? Math.min(100, Math.round(p.peak)) + '%' : Math.round(p.speed) + ' M/S'
  c.fillStyle = '#031120b8'
  c.fillRect(x - fs * 15.5, y, fs * 16.5, fs * 4.65)
  line(tint, x + fs, y, x + fs, y + fs * 4.65, 2)
  label(
    heat ? 'PEAK FORECAST' : p.speed < 105 && s.fuel <= 0 ? 'NO BOOST LEFT' : 'FINAL SPEED',
    x,
    y + fs * 1.72,
    fs * 0.9,
    'white',
    'right',
  )
  label(value, x, y + fs * 3.66, fs * 1.36, tint, 'right')
}

// Raw instruments only. Glide is the current height expressed as trimmed
// range above/below the target path. It excludes wind, pitch and future flare.
function visualNav(fs, horizon, roll) {
  const { ahead, lateral, short } = Flight.geometry(s)
  const across = -lateral
  const glide = -short
  const vx = s.v * Math.sin(s.heading) + s.wind
  const vz = s.v * Math.cos(s.heading)
  const degrees = (a) => ((a * 180) / Math.PI).toFixed(1) + '°'
  const signed = (n) => (n > 0 ? '+' : '') + Math.round(n)
  const mid = W / 2,
    y = H * (cam ? 0.745 : 0.91)
  const width = Math.min(W * 0.95, fs * 44)
  c.fillStyle = '#031226df'
  c.fillRect(mid - width / 2, y - fs * 2.2, width, fs * 4.4)
  label(
    'TRACK ' +
      degrees(Math.atan2(vx, vz)) +
      '    /    BRG ' +
      (ahead > 0 ? degrees(Math.atan2(across, ahead)) : 'PAST'),
    mid,
    y - fs * 0.45,
    fs * 1.04,
    mint,
  )
  label(
    'GLIDE ' + signed(glide) + ' M    /    OFFSET ' + signed(-across) + ' M',
    mid,
    y + fs * 1.25,
    fs,
    'white',
  )
  // Ground-velocity vector in the same camera basis as the world rings.
  const scale = (H * 0.94) / (s.v + s.wind * Math.sin(s.heading))
  c.save()
  c.translate(mid, H / 2)
  c.rotate(roll)
  c.translate(s.wind * Math.cos(s.heading) * scale, H * (horizon - 0.5) + s.sink * scale)
  c.strokeStyle = mint
  c.lineWidth = 2
  c.beginPath()
  c.arc(0, 0, 8, 0, 2 * Math.PI)
  c.stroke()
  for (const side of [-1, 1]) line(mint, side * 8, 0, side * 20, 0, 2)
  line(mint, 0, -8, 0, -14, 2)
  c.restore()
}

// The switch is also a pointer target in both cameras.
function divertBox() {
  const unit = Math.min(clamp(U * 0.019, 11, 18), W / 70)
  return { x: W / 2 - 13 * unit, y: Math.max(H * 0.17, 70), w: 26 * unit, h: 5.6 * unit, unit }
}
function divertPanel(d) {
  if (!Flight.canDivert(s)) return
  const { x, y, w, h, unit: f } = divertBox()
  const remaining = s.range - Flight.lockRange
  const tight = d?.pullRange > 0
  const bothShort = d?.pullRange > Flight.kestrel.range + Flight.kestrel.length
  const tint = tight ? coral : s.island ? mint : gold
  const km = (n) => (n / 1000).toFixed(1) + ' KM'
  const short = d ? d.landing.short + Flight.site(s).range : s.range - route(s.h)
  const other = short - Flight.kestrel.range
  c.fillStyle = '#061323ed'
  c.fillRect(x, y, w, h)
  const mid = W / 2
  label('I   /   ' + (s.island ? 'RETURN TO PELAGO' : 'DIVERT TO KESTREL'), mid, y + 1.44 * f, f, tint)
  label(
    bothShort
      ? 'FULL PULL   /   BOTH SHORT'
      : tight
        ? 'FULL PULL   /   BAY ' + km(d.pullRange) + ' SHORT'
        : s.relief
          ? s.island
            ? 'BAY  ·  428 S  ·  SINK ≤3.2'
            : 'ISLE  ·  395 S  ·  SINK ≤2.5'
          : s.island
            ? 'PELAGO   ·   WIDE STRIP   ·   BEACON'
            : '3.2 KM NEARER   ·   NARROW   ·   +250',
    mid,
    y + 2.98 * f,
    0.86 * f,
    tight ? coral : 'white',
  )
  const error = s.island ? short : other
  label(
    (d ? 'COAST ' : 'TRIM ') +
      km(Math.abs(error)) +
      (error > 0 ? ' SHORT' : ' LONG') +
      '   /   LOCK IN ' +
      km(remaining),
    mid,
    y + 4.65 * f,
    0.77 * f,
    remaining < 1800 ? coral : mint,
  )
  line(tint, x, y + h, x + w * clamp(remaining / (route(1300) + 2350 - Flight.lockRange), 0, 1), y + h, 3)
}
