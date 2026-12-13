// Training history is local to the current page. Keep a compact trace per
// exercise, never the live recorder or a reference to its simulation states.
const trainer = (() => {
  const history = new Map()
  const chooser = $('school')
  const chart = $('trace')
  const variants = Flight.courses
  const routeName = (l) => (l.night ? 'Aurora' : 'Dawn')
  const meters = (x) => Math.round(x) + ' m'
  const offset = (x) =>
    Math.abs(x) < 0.5 ? 'Centered' : meters(Math.abs(x)) + (x < 0 ? ' left' : ' right')
  function open() {
    if (mode === 'flight' || mode === 'replay') return
    $('courses').replaceChildren()
    variants.forEach((l, id) => {
      const button = document.createElement('button')
      const title = document.createElement('strong')
      title.textContent = id + 1 + '    ' + l.name
      const info = document.createElement('span')
      info.textContent = l.brief
      const stats = document.createElement('small')
      const prev = history.get(id)
      stats.textContent =
        routeName(l) +
        '  /  ' +
        (prev?.best ? 'Best ' + prev.best : (l.h || 280) + ' m') +
        (prev?.clean ? '  ✓' : '')
      button.append(stats, title, info)
      button.onclick = () => begin(id)
      $('courses').append(button)
    })
    chooser.showModal()
  }
  function begin(id) {
    chooser.close()
    launch(true, true, id)
  }
  $('training').onclick = open
  $('leaveSchool').onclick = () => chooser.close()
  function key(k) {
    if (chooser.open) {
      if (k === 'Escape') chooser.close()
      if (/^Digit[1-6]$/.test(k)) begin(Number(k.at(-1)) - 1)
      return true
    }
    if ((mode === 'menu' || mode === 'end') && /^Digit[56]$/.test(k)) {
      begin(Number(k.at(-1)) - 1)
      return true
    }
    if (k === 'KeyL' && mode !== 'flight') {
      open()
      return true
    }
    return false
  }

  function trace(path, prev) {
    const ctx = chart.getContext('2d')
    const w = chart.width,
      h = chart.height
    ctx.clearRect(0, 0, w, h)
    const middle = h / 2
    const extent = Math.max(300, ...path.map(Math.abs), ...(prev || []).map(Math.abs))
    const y = (x) => middle + (x * (middle - 10)) / extent
    ctx.fillStyle = '#71e8de22'
    ctx.fillRect(0, y(-105), w, y(105) - y(-105))
    ctx.strokeStyle = '#8baab8'
    ctx.setLineDash([10, 8])
    ctx.beginPath()
    ctx.moveTo(0, middle)
    ctx.lineTo(w, middle)
    ctx.stroke()
    ctx.setLineDash([])
    function draw(points, color, width) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      points.forEach((p, i) => ctx.lineTo(10 + ((w - 20) * i) / (points.length - 1), y(p)))
      ctx.stroke()
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(w - 10, y(points.at(-1)), 7, 0, Math.PI * 2)
      ctx.fill()
    }
    if (prev) draw(prev, '#ffbd70', 3)
    draw(path, mint, 5)
  }
  function report() {
    const id = s.lesson,
      l = variants[id],
      prev = history.get(id)
    const path = Array.from(
      { length: 81 },
      (_, i) => log.pose(log.first + ((log.last - log.first) * i) / 80).x,
    )
    const landed = s.outcome === 'Touchdown'
    const clean = landed && Math.abs(s.x) <= 35 && Math.abs(s.range) <= 350 && s.sink <= 3
    const best = Math.max(prev?.best || 0, log.assisted || !landed ? 0 : s.score)
    const delta = prev ? Math.round(Math.abs(prev.offset) - Math.abs(s.x)) : 0
    $('tag').textContent =
      routeName(l) + '  /  ' + l.name + '  /  ' + (clean ? 'Precision landing' : s.outcome)
    $('record').textContent = log.assisted
      ? 'Rewind  /  Unranked'
      : 'Practice  /  ' + (best ? 'Best ' + best : 'Unranked')
    $('desc').textContent = landed
      ? offset(s.x) +
        ' · ' +
        meters(Math.abs(s.range)) +
        (s.range > 0 ? ' short' : ' long') +
        ' · ' +
        s.sink.toFixed(1) +
        ' m/s down'
      : Flight.debrief(s)
    $('result').textContent = !landed
      ? 'R · Repeat the same wind'
      : clean
        ? 'Precision targets met'
        : Math.abs(s.x) > 35
          ? 'Aim within 35 m of center · Tap ' + (s.x > 0 ? 'Q' : 'E') + ' earlier'
          : Math.abs(s.range) > 350
            ? 'Aim within 350 m · ' + (s.range > 0 ? 'Stretch with S' : 'Shorten with W')
            : 'Target 3 m/s sink · Flare at 15 m'
    $('practiceChart').hidden = false
    $('compare').textContent = prev
      ? 'vs prior  /  ' +
        (delta === 0 ? 'same offset' : Math.abs(delta) + ' m ' + (delta > 0 ? 'closer' : 'wider'))
      : 'Left ↑  /  Right ↓'
    trace(path, prev?.path)
    if (!log.assisted) history.set(id, { path, offset: s.x, best, clean: clean || !!prev?.clean })
    $('tip').textContent = 'L  Lessons   ·   R  Retry   ·   F  Full flight'
  }
  function weatherReport() {
    const course = variants[s.lesson]
    const prev = history.get(s.lesson)
    const path = log.weatherTrack()
    if (!path.length) return
    const gap = Flight.gapX(s)
    const peak = path.reduce((a, b) => (b.rain > a.rain ? b : a))
    const entry = path.find((p) => p.range <= Flight.squall.far)
    const focus = entry || path[0]
    const landed = s.outcome === 'Touchdown'
    const clean = landed && s.wetTime <= Flight.dryLimit
    $('weatherChart').hidden = false
    $('reviewWeather').onclick = () => replay.review(Math.max(log.first, focus.time - 28))
    // Inspect the closest recorded pose at a chosen distance. A takeover
    // still goes through the normal assisted recorder branch.
    const canvas = $('weatherTrace')
    canvas.onclick = (e) => {
      const box = canvas.getBoundingClientRect()
      const pixel = ((e.clientX - box.left) * canvas.width) / box.width
      const range = 16000 - ((pixel - 16) * 17600) / (canvas.width - 32)
      const sample = path.reduce((a, b) => (Math.abs(b.range - range) < Math.abs(a.range - range) ? b : a))
      replay.review(sample.time)
    }
    $('reviewWeather').textContent = entry ? 'Review entry ↗' : 'Review start ↗'
    $('trackTitle').textContent = (s.night ? 'Bay' : 'Isle') + ' gap  ·  Left ↑  Right ↓'
    $('trackKey').textContent =
      (peak.rain > 0
        ? 'Orange dot · Peak rain'
        : s.range <= Flight.squall.near
          ? 'Dry crossing'
          : 'No rain yet') + '   /   Select track to review · T to take over'
    $('weatherDelta').textContent = prev
      ? 'Prior ' + prev.exposure.toFixed(1) + ' s  ·  dashed'
      : 'Mint band  ·  ±400 m'
    drawWeatherTrack(canvas, path, prev?.path, s)
    if (!course) return
    const best = Math.max(prev?.best || 0, !log.assisted && landed ? Flight.total(s) : 0)
    $('tag').textContent =
      routeName(course) + '  /  ' + course.name + '  /  ' + (clean ? 'Clear crossing' : s.outcome)
    $('record').textContent = log.assisted
      ? 'Rewind  /  Unranked'
      : 'Practice  /  ' + (best ? 'Best ' + best : 'Unranked')
    const miss = peak.x - gap
    const advice = (miss > 0 ? 'Q left' : 'E right') + ' before entry.'
    $('desc').textContent = !landed
      ? Flight.debrief(s)
      : clean
        ? offset(s.x - Flight.site(s).x) + ' · ' + s.sink.toFixed(1) + ' m/s down'
        : 'Peak rain ' + offset(miss) + ' of the gap center. Try ' + advice
    $('result').textContent =
      'Rain ' +
      (s.wetTime > 4 && s.wetTime < 4.05 ? '>4.0' : s.wetTime.toFixed(1)) +
      ' / 4 s   ·   ' +
      (clean ? 'Clear +180' : landed ? 'Stay in the gap for +180' : 'Land to qualify')
    $('tip').textContent = 'R  Retry   ·   5  Dawn   ·   6  Aurora   ·   F  Full flight'
    if (!log.assisted)
      history.set(s.lesson, { path, exposure: s.wetTime, best, clean: clean || !!prev?.clean })
  }
  function instruments(fs, pad) {
    if (s.front) {
      const y = Math.max(H * 0.18, fs * 7.7, 70)
      c.fillStyle = '#031120cb'
      c.fillRect(pad - fs, y, fs * 16, fs * 4.8)
      label(Flight.site(s).name + '  /  DRILL', pad, y + fs * 1.8, fs, mint, 'left')
      label(
        s.wetTime > Flight.dryLimit
          ? 'FINISH THE LANDING'
          : s.range <= Flight.squall.near
            ? 'LAND FOR +180'
            : 'RAIN LIMIT  4 S',
        pad,
        y + fs * 3.6,
        fs * 0.9,
        'white',
        'left',
      )
      return
    }
    const y = Math.max(H * 0.18, fs * 7.7)
    const profile = s.lesson >= 2 && W > 710 && H > 440
    const height = fs * (profile ? 11.8 : 5.8)
    c.fillStyle = '#031120ca'
    c.fillRect(pad - fs, y, fs * 18, height)
    line(mint, pad - fs, y, pad - fs, y + height, 2)
    label('RUNWAY WIND', pad, y + fs * 1.6, fs * 0.9, mint, 'left')
    const value = Flight.windAt(s, 0)
    label(
      (value < 0 ? '← ' : value > 0 ? '→ ' : '') + Math.abs(value).toFixed(1) + ' M/S',
      pad,
      y + fs * 3.25,
      fs * 1.15,
      'white',
      'left',
    )
    label(
      offset(s.x).toUpperCase(),
      pad,
      y + fs * 4.95,
      fs * 0.9,
      Math.abs(s.x) <= 35 ? mint : gold,
      'left',
    )
    if (!profile) return
    // Each row is one layer on the descent. Left/right of the spine is
    // wind direction. The horizontal cursor moves with actual altitude.
    const x = pad + fs * 5.5,
      top = y + fs * 6.1,
      span = fs * 4.9
    for (let i = 0; i <= 28; i++) {
      const altitude = 280 - i * 10,
        wind = Flight.windAt(s, altitude)
      const row = top + (span * i) / 28
      line(
        altitude > s.h ? '#546577' : wind > 0 ? mint : gold,
        x,
        row,
        x + wind * fs * 0.34,
        row,
        fs * 0.13,
      )
    }
    line('#a9c8d5', x, top, x, top + span, 1)
    const cursor = top + span * (1 - s.h / 280)
    line('white', pad, cursor, x + fs * 5.3, cursor, 1.6)
    label('280 M', pad + fs * 16, top + fs * 0.4, fs * 0.78, 'white', 'right')
    label('0 M', pad + fs * 16, top + span, fs * 0.78, 'white', 'right')
    const layer = s.lesson === 2 ? 130 : 95
    label(
      s.lesson === 2 ? 'GUST' : 'FLIP',
      pad + fs * 16,
      top + span * (1 - layer / 280),
      fs * 0.78,
      gold,
      'right',
    )
  }
  return { key, report, weatherReport, instruments }
})()
