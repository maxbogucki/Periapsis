'use strict'
const $ = (id) => document.getElementById(id)
const c = $('glass').getContext('2d')
let sky
try {
  sky = planet($('world'))
} catch (error) {
  $('desc').textContent =
    'Periapsis needs WebGL. Enable graphics acceleration in a desktop browser and reload.'
  for (const id of [
    'route',
    'weather',
    'survey',
    'science',
    'undock',
    'dispatch',
    'go',
    'guide',
    'practice',
    'training',
  ])
    $(id).hidden = true
  throw error
}
const { clamp, route, step, dt, start } = Flight
const keys = new Set(),
  mint = '#86fff0',
  coral = '#ff8755'
let s = start(),
  mode = 'menu',
  cam = false,
  muted = false,
  W,
  H,
  U,
  t = 0,
  carry = 0,
  last = 0,
  best = 0
let night = false,
  front = false,
  log = recorder(s)
let surveyLaunch = false,
  visual = false
function briefing() {
  if (mode !== 'menu') return
  if (front) {
    $('desc').textContent =
      (surveyLaunch ? 'Chase the survey rings. ' : '') +
      'Cross the squall through the break over ' +
      (night ? 'Pelago Bay' : 'Kestrel Atoll') +
      '. Keep rain exposure at or below 4 seconds for +180.'
    return
  }
  $('desc').textContent = surveyLaunch
    ? night
      ? 'Chase five rings in shifting winds. Press B at rings 2 and 4 to swing wide for Halo and Gale.'
      : 'Survey five rings on the way to Pelago. Press B at rings 2 and 4 to dive for Cinder and Foam.'
    : night
      ? 'Fly through the aurora. Compensate for shifting crosswinds and land on the lights of Pelago Bay.'
      : 'Undock from Meridian Station. Ride the atmosphere to the runway at Pelago Bay.'
}
const defaultTip = $('tip').textContent
function toggleSurvey() {
  surveyLaunch = !surveyLaunch
  briefing()
  $('survey').setAttribute('aria-pressed', String(surveyLaunch))
  $('survey').textContent = surveyLaunch ? 'G · Survey on  ✓' : 'G · Survey +1,300'
}
$('survey').onclick = toggleSurvey
let islandBest = 0
function readBest(key, cached = 0) {
  try {
    const value = Number(localStorage[key])
    if (Number.isSafeInteger(value)) return Math.max(cached, value)
  } catch {}
  return cached
}
function record() {
  islandBest = readBest(Flight.recordKey(night, front, true))
  best = readBest(Flight.recordKey(night, front, false))
  $('record').textContent = best ? 'BEST  ' + best + ' PTS' : 'FLT 07   /   CIVIL TRANSPORT'
}
function changeRoute(weather = false) {
  if (mode === 'flight') return
  $('rewind').hidden = true
  $('watch').hidden = true
  $('otherField').hidden = true
  $('retryGate').hidden = true
  $('result').hidden = true
  $('grid').hidden = $('retryDispatch').hidden = true
  $('practiceChart').hidden = true
  $('weatherChart').hidden = true
  if (weather) front = !front
  else night = !night
  s = start(night, front)
  mode = 'menu'
  practice = false
  $('weather').textContent = front ? 'Y · Squall on ✓' : 'Y · Squall off'
  $('weather').setAttribute('aria-pressed', String(front))
  $('route').textContent = front
    ? night
      ? '⇄   Aurora'
      : '⇄   Dawn'
    : night
      ? '⇄   Aurora  /  Crosswinds'
      : '⇄   Dawn  /  Calm winds'
  $('choices').hidden = false
  $('tag').textContent = night ? '02  /  Night descent' : '01  /  Orbital descent'
  briefing()
  $('title').textContent = 'PERIAPSIS'
  $('tip').textContent = defaultTip
  $('status').textContent = 'DOCKED  /  96 KM'
  $('go').textContent = 'Launch flight  ↗'
  $('practice').textContent = 'Landing drill'
  record()
}
$('route').onclick = () => changeRoute()
$('weather').onclick = () => changeRoute(true)
record()
function resize() {
  W = innerWidth
  H = innerHeight
  U = Math.min(W / 1.42, H)
  const ratio = Math.min(devicePixelRatio, 2, 2300 / W)
  c.canvas.width = W * ratio
  c.canvas.height = H * ratio
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  const resolution = Math.min(1, 1600 / W)
  $('world').width = W * resolution
  $('world').height = H * resolution
}
resize()
addEventListener('resize', resize)
let audio,
  mix,
  practice = false
function chime(notes) {
  if (!muted) mix?.notes(notes)
}
function toggleMute() {
  muted = !muted
  mix?.mute(muted)
}
function sound() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    mix = soundscape(audio)
    mix.mute(muted)
  }
  audio.resume()
}
function panel(type) {
  releaseDeck()
  mode = type
  $('grid').hidden = $('retryDispatch').hidden = true
  $('practiceChart').hidden = true
  $('weatherChart').hidden = true
  $('menu').hidden = type === 'flight'
  $('help').hidden = true
  if (type === 'flight') return
  mix?.stop()
  $('choices').hidden = type === 'paused' || practice
  const paused = type === 'paused',
    ok = s.score > 0
  const unranked = practice || log.assisted || !!s.relief || s.manual
  const total = Flight.total(s)
  const fieldName = s.island ? 'Kestrel Atoll' : 'Pelago Bay'
  // Another local session may have landed while this flight was in progress.
  const key = Flight.recordKey(s.night, s.front, s.island)
  if (!unranked) {
    if (s.island) islandBest = readBest(key, islandBest)
    else best = readBest(key, best)
  }
  const previous = s.island ? islandBest : best
  if (!unranked && ok && total > previous) {
    if (s.island) islandBest = total
    else best = total
    try {
      localStorage[key] = total
    } catch {}
  }
  $('record').textContent = unranked
    ? (practice ? 'DRILL' : 'REWIND') + ' / UNRANKED'
    : (s.island ? islandBest : best)
      ? (s.island ? 'KESTREL BEST  ' : 'BEST  ') + (s.island ? islandBest : best) + ' PTS'
      : (night ? 'AURORA' : 'DAWN') + ' / FLT 07'
  $('tag').textContent = paused
    ? 'Flight suspended'
    : ok
      ? !unranked && total > previous
        ? 'New record  /  ' + fieldName
        : fieldName + '  /  Touchdown'
      : fieldName + '  /  ' + s.outcome
  $('title').textContent = paused ? 'PAUSED' : ok ? total + ' PTS' : 'RETRY'
  $('desc').textContent = paused
    ? 'Esc resumes. R restarts this run. F starts a full flight.'
    : Flight.debrief(s)
  $('result').hidden = paused
  const delta = total - previous
  const comparison =
    previous && !unranked && ok ? '   ·   ' + (delta > 0 ? '+' : '') + delta + ' vs best' : ''
  $('result').textContent = ok
    ? 'Landing ' +
      s.score +
      '   ·   Survey +' +
      s.bonus +
      (s.island ? '   ·   Atoll +250' : '') +
      comparison
    : s.bonus
      ? 'Survey +' + s.bonus + ' lost   ·   Land to bank'
      : 'Peak heat ' + Math.round(s.peak) + '%   ·   Boost left ' + Math.round(s.fuel) + '%'
  if (s.front) {
    $('tag').textContent = 'Squall  /  ' + $('tag').textContent
    if (!paused) {
      $('result').textContent +=
        '   ·   Rain ' +
        (s.wetTime > 4 && s.wetTime < 4.05 ? '>4.0' : s.wetTime.toFixed(1)) +
        ' s' +
        (Flight.weatherBonus(s) ? '   ·   Clear +180' : '')
    }
  }
  $('rewind').hidden = !log.available(s)
  $('watch').hidden = paused
  $('otherField').hidden = paused || !decisionSample()
  $('otherField').textContent = 'Try ' + (s.island ? 'Pelago' : 'Kestrel') + ' · Unranked'
  const miss = log.missed()
  $('retryGate').hidden = !miss
  if (miss) {
    const from = s.survey[s.survey.indexOf(miss) - 1]?.name || 'Launch'
    $('retryGate').textContent = 'J · Rewind ' + from + ' → ' + miss.name + ' · Unranked'
    $('retryGate').title = 'Replaces the recording after ' + from + ' and keeps earlier points.'
  }
  $('tip').textContent = paused
    ? defaultTip
    : ok
      ? Flight.nextTry(s)
      : 'V   Replay   ·   T   Rewind unranked'
  $('status').textContent = Math.round(s.v) + ' m/s   /   sink ' + s.sink.toFixed(1) + ' m/s'
  $('go').textContent = paused ? 'Resume  ↗' : 'Fly again  ↗'
  $('practice').textContent = practice ? 'Full flight' : 'Landing drill'
  if (s.manual) {
    $('record').textContent = (log.assisted ? 'Rewind' : 'Undock') + ' / Unranked'
    $('status').textContent = 'Ports ' + s.port + '/3   ·   Precision ' + s.precision + '/300'
    if (!paused && s.rendezvous && !s.cleared) {
      $('tag').textContent = 'ARC-3 / Capture window closed'
      $('desc').textContent =
        s.closest <= Capsule.radius
          ? 'You reached the collar. Hold Space and tap WASD to match drift for 1.25 s.'
          : 'Steer the cross toward the capsule. Hold Space for fine adjustments.'
      $('result').textContent = 'Closest ' + s.closest.toFixed(2) + ' m  ·  T  Retry capture'
      $('tip').textContent = 'R  New departure   ·   V  Replay'
    } else if (!paused && !s.cleared) {
      const aim = Departure.lead(s)
      const move =
        Math.abs(aim.x) > Math.abs(aim.y)
          ? aim.x > 0
            ? 'D right'
            : 'A left'
          : aim.y > 0
            ? 'S down'
            : 'W up'
      $('tag').textContent = 'Meridian  /  Gate ' + (s.port + 1) + ' missed'
      $('desc').textContent =
        'Outside by ' +
        (s.miss - Departure.gates[s.port].r).toFixed(1) +
        ' m. Try ' +
        move +
        ' earlier. Space slows your approach.'
      $('result').textContent = 'T  Retry this gate   ·   R  New departure'
      $('tip').textContent = 'F   Instant flight   ·   V   Replay'
    } else if (!paused) {
      $('result').textContent +=
        '  ·  Exit ' + s.cleared.toFixed(1) + ' s  ·  ' + Math.floor(s.entryFuel) + '% fuel'
    }
  }
  if (s.research && !paused && s.cleared) {
    $('record').textContent = (log.assisted ? 'Rehearsal' : 'ARC-3') + ' / Unranked'
    $('tag').textContent =
      fieldName +
      '  /  ' +
      (!ok ? s.outcome : s.peak > Flight.sampleLimit ? 'Sample overheated' : 'Sample recovered')
    $('result').textContent =
      'Lock ' +
      (s.latched - s.rendezvous).toFixed(1) +
      ' s   ·   Peak ' +
      Math.ceil(s.peak) +
      ' / ' +
      Flight.sampleLimit +
      '%  ·  Landing ' +
      s.score
    if (ok)
      $('desc').textContent =
        s.peak > Flight.sampleLimit
          ? 'The shuttle landed safely. Brake earlier to preserve the sample.'
          : 'Aurora particles delivered to the surface lab. ' + Math.floor(s.fuel) + '% fuel remaining.'
  }
  if (s.relief) {
    if (paused) $('record').textContent = 'Relief / Unranked'
    else deliveryReport()
  }
  if (!paused && s.front && s.range <= 16000) trainer.weatherReport()
  else if (!paused && s.lesson != null) trainer.report()
}
function launch(
  retry = false,
  drill = practice,
  lesson = drill ? s.lesson : null,
  mission = drill ? null : s.relief,
  manual = !drill && !mission && s.manual,
  research = manual && s.research,
) {
  sound()
  if (mode !== 'paused' || retry) {
    practice = drill
    s = practice ? (lesson == null ? Flight.drill() : Flight.training(lesson)) : start(night, front)
    if (!practice && mission) s.relief = mission
    if (manual) Departure.begin(s)
    if (research) s.research = true
    s.tracking = !practice && !mission && surveyLaunch
    carry = 0
    log = recorder(s)
    mix?.reset(s)
    chime([330, 495, 660])
  }
  document.activeElement?.blur()
  panel('flight')
}
function rewind() {
  if (mode === 'menu' || !log.available(s)) return
  s = log.rewind(s)
  resumeBranch()
}
function resumeBranch() {
  carry = 0
  sound()
  mix?.reset(s)
  chime([660, 495, 330])
  document.activeElement?.blur()
  panel('flight')
}
function retryGate() {
  if (!['end', 'paused', 'flight'].includes(mode)) return
  const retry = log.retryGate()
  if (!retry) return
  s = retry
  resumeBranch()
}
// Every gate crossing forces an exact recorder sample. Only offer the
// comparison when the pilot actually survived to that decision point.
function decisionSample() {
  const crossing = s.survey[3]
  if (!crossing) return null
  const pose = log.pose(crossing.time)
  return Flight.canDivert(pose) ? pose : null
}
$('otherField').onclick = () => {
  if (mode !== 'end') return
  const point = decisionSample()
  if (!point) return
  const island = !s.island
  s = log.branch(point.time)
  if (s.island !== island) Flight.divert(s)
  resumeBranch()
}
$('retryGate').onclick = retryGate
$('rewind').onclick = rewind
$('practice').onclick = () =>
  launch(true, mode === 'end' && s.relief ? false : !practice, null, null, false)
$('retryDispatch').onclick = () => $('dispatch').click()
$('go').onclick = () => launch()
$('undock').onclick = () => launch(true, false, null, null, true, false)
$('science').onclick = () => launch(true, false, null, null, true, true)
$('dispatch').onclick = () => {
  $('conditions').textContent =
    (night ? 'Aurora' : 'Dawn') + (front ? '  /  Squall' : '  /  Clear') + '  ·  Unranked'
  $('manifest').showModal()
}
$('cancelDispatch').onclick = () => $('manifest').close()
for (const field of ['bay', 'isle'])
  $(field).onclick = () => {
    $('manifest').close()
    launch(true, false, null, field)
  }
$('guide').onclick = () => {
  $('menu').inert = true
  $('help').hidden = false
  $('help').scrollTop = 0
  $('back').focus()
}
$('back').onclick = () => {
  $('menu').inert = false
  $('help').hidden = true
  $('guide').focus()
}
const flightKeys = new Set([
  'KeyS',
  'KeyW',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
  'Space',
])
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.code
  if (mode === 'flight' && (flightKeys.has(k) || (k === 'KeyZ' && s.latched))) {
    e.preventDefault()
    pointerPilot = false
    keys.add(k)
    return
  }
  if (mode === 'replay') {
    if (!e.repeat) replay.key(e)
    return
  }
  if (e.repeat) return
  if (!$('help').hidden) {
    if (k === 'Escape') $('back').click()
    return
  }
  if ($('manifest').open) {
    if (k === 'Digit1' || k === 'Digit2') $(k === 'Digit1' ? 'bay' : 'isle').click()
    return
  }
  if (k === 'KeyU' && !$('school').open && (mode === 'menu' || mode === 'end')) return $('dispatch').click()
  if (trainer.key(k)) {
    if (k === 'Escape') e.preventDefault()
    return
  }
  if (k === 'KeyK' && (mode === 'menu' || mode === 'end')) return $('science').click()
  if (k === 'KeyO' && (mode === 'menu' || mode === 'end')) return $('undock').click()
  if (k === 'KeyV') {
    replay.begin()
    return
  }
  if (k === 'Escape') {
    if (mode === 'flight') panel('paused')
    else if (mode === 'paused') launch()
    return
  }
  if (k === 'KeyY' && (mode === 'menu' || (mode === 'end' && !practice))) return changeRoute(true)
  if (k === 'KeyN' && mode !== 'paused') {
    changeRoute()
    return
  }
  if (k === 'KeyP' || k === 'KeyF') {
    launch(true, k === 'KeyP', null, null, false)
    return
  }
  if (k === 'KeyJ') return retryGate()
  if (k === 'KeyT') {
    rewind()
    return
  }
  if (k === 'KeyR') {
    launch(true)
    return
  }
  if (
    k === 'Enter' &&
    mode !== 'flight' &&
    ![
      'science',
      'undock',
      'dispatch',
      'retryDispatch',
      'guide',
      'practice',
      'route',
      'rewind',
      'watch',
      'weather',
      'survey',
      'retryGate',
      'otherField',
      'reviewWeather',
      'training',
    ].includes(document.activeElement.id)
  ) {
    e.preventDefault()
    launch()
    return
  }
  if (k === 'KeyG' && (mode === 'menu' || (mode === 'end' && !practice))) toggleSurvey()
  if (mode === 'flight') {
    const action = {
      KeyI: 'divert',
      KeyG: 'survey',
      KeyB: 'fork',
      KeyH: 'guide',
      KeyC: 'view',
      KeyX: 'axis',
    }[k]
    if (action === 'view' || action === 'axis') pointerPilot = false
    if (action === 'axis' && cam) deck.press(-1, 'axis', 0, 0, W, H)
    else if (action) deckAction(action)
  } else if (k === 'KeyC') cam = !cam
  if (k === 'KeyM') toggleMute()
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  if (mode === 'replay') replay.pause()
  if (mode === 'flight') panel('paused')
})
function polygon(color, ...pts) {
  c.fillStyle = color
  c.beginPath()
  for (const [x, y] of pts) c.lineTo(x, y)
  c.closePath()
  c.fill()
}
function line(color, x, y, a, b, w = 1) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a, b)
  c.lineWidth = w
  c.strokeStyle = color
  c.stroke()
}
function label(str, x, y, size = 14, color = 'white', align = 'center') {
  c.fillStyle = color
  c.textAlign = align
  c.font = 'bold ' + size + 'px monospace'
  c.fillText(str, x, y)
}
function runway(horizon, roll) {
  if (s.h > 14000) return
  c.save()
  c.translate(W / 2, H / 2)
  c.rotate(roll)
  const sn = Math.sin(s.heading),
    cs = Math.cos(s.heading)
  function project(x, z, height = 0) {
    const dx = x - s.x,
      dz = z + s.range
    const depth = dx * sn + dz * cs
    return [
      (H * 0.94 * (dx * cs - dz * sn)) / depth,
      H * (horizon - 0.5 + (0.94 * (s.h + 3 - height)) / depth),
    ]
  }
  function rect(x, z, w, d, col) {
    // Clip each edge against the near plane before projection.
    const edge = (a) => Math.max(z, (2 - (a - s.x) * sn) / cs - s.range)
    if (Math.max(edge(x), edge(x + w)) >= z + d) return
    polygon(col, project(x, edge(x)), project(x + w, edge(x + w)), project(x + w, z + d), project(x, z + d))
  }
  c.globalAlpha *= clamp((14000 - s.h) / 5500, 0, 1)
  for (let i = 0; i < 15; i++) {
    const z = -1840 - i * 95
    rect(-6, z, 12, 22, '#ffae6b')
    if (i % 4 === 0) rect(-68, z, 136, 9, '#fff9cf')
  }
  rect(-240, -1940, 480, 3880, s.night ? '#172441' : '#506368')
  rect(-119, -1650, 238, 3300, '#273140')
  for (let j = -1600; j < 1600; j += 100) {
    rect(-3, j, 6, 53, '#f9f6dc')
    for (const i of [-1, 1]) {
      rect(i * 105, j, 2, 100, 'white')
      rect(i * 112, j, 5, 9, '#5effee')
      if (s.night && j + s.range > 120) {
        const [x, y] = project(i * 112, j)
        glow(c, x, y, clamp(15000 / (j + s.range), 1, 12), '#1fffff')
      }
      if (j % 500 === 0) rect(i * 65 - 9, j, 18, 70, 'white')
    }
  }
  // Threshold stripes mark the near edge. The four lamps on
  // the left read the same curved, trimmed path as the visual instruments.
  for (const i of [-1, 1]) {
    for (let n = 0; n < 7; n++) rect(i * (18 + n * 12) - 3, -1590, 6, 85, '#edf8ff')
    rect(i * 40 - 9, -50, 18, 100, coral)
  }
  if (s.range > 300 && s.range < 8500 && Math.abs(s.x) < 2000) {
    const error = (route(s.h) - s.range) / s.range
    for (let i = 0; i < 4; i++) {
      const px = -222 + i * 24
      if ((px - s.x) * sn + s.range * cs < 80) continue
      const [x, y] = project(px, 0)
      const lit = error > (i - 1.5) * 0.075
      const r = clamp(5500 / s.range, 1.5, 5)
      glow(c, x, y, 3 * r, lit ? '#fff5bb' : '#ff1a00')
      c.fillStyle = lit ? '#fffde2' : '#ff311b'
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
  }
  atoll(project, rect, sn, cs)
  if (s.h < 550) {
    // Three masts at the runway edge indicate the surface wind. Their
    // tapered fabric hangs slack in calm air and streams downwind in gusts.
    const wind = Flight.windAt(s, 0)
    for (const z of [1270, 180, -1320]) {
      const x = 189
      const depth = (x - s.x) * sn + (z + s.range) * cs
      if (depth < 55 || depth > 6100) continue
      const k = (H * 0.94) / depth
      const base = project(x, z),
        pole = project(x, z, 27)
      if (base[0] < -W * 0.62 || base[0] > W * 0.62) continue
      line('#253650', ...base, ...pole, Math.max(1, k * 1.4))
      line('#e6eeee', ...project(x, z, 12), ...pole, Math.max(1, k * 0.8))
      glow(c, ...pole, clamp(k * 5, 2, 10), '#ff5515')
      const extension = clamp(wind / 9, -1, 1)
      function cloth(j, side) {
        const u = j / 6,
          sag = (1 - Math.abs(extension)) * (14 * u - 2 * u * u)
        const ripple = Math.sin(s.time * 7 - 5 * u + z) * u * 1.2
        return project(
          x + extension * 25 * u + side * (1 - Math.abs(extension)) * (3 - u),
          z,
          24 - sag - 3 * u + ripple + side * Math.abs(extension) * (3 - 1.6 * u),
        )
      }
      for (let i = 0; i < 6; i++)
        polygon(i % 2 ? '#f4eddf' : '#ff642e', cloth(i, 1), cloth(i + 1, 1), cloth(i + 1, -1), cloth(i, -1))
    }
  }
  c.restore()
}
function cockpit(d) {
  canopy()
  paintDeck()
  instruments(d)
}
function hud(horizon, roll, boost, d) {
  const fs = clamp(U * 0.019, 11, 18),
    pad = W * 0.038,
    mid = W / 2
  mix?.alert(d?.warning || '')
  const field = Flight.site(s),
    forward = s.range - field.range,
    offset = s.x - field.x
  const beacon = s.island ? gold : mint
  const depth = Math.max(1, forward * Math.cos(s.heading) - offset * Math.sin(s.heading))
  const dx = ((-offset * Math.cos(s.heading) - forward * Math.sin(s.heading)) * H * 0.94) / depth
  const dy = H * (horizon - 0.5 + ((s.h + 3) * 0.94) / depth)
  const x = clamp(mid + dx * Math.cos(roll) - dy * Math.sin(roll), fs * 6, W - fs * 6)
  const y = clamp(H * 0.5 + dy * Math.cos(roll) + dx * Math.sin(roll), H * 0.22, H * 0.7)
  c.save()
  c.shadowColor = '#011127'
  c.shadowBlur = 5
  c.shadowOffsetY = 1
  c.fillStyle = '#031226ac'
  c.fillRect(0, 0, W, fs * 4.9)
  const metrics = [
    ['ALT / M', Math.round(s.h)],
    ['SPD M/S', Math.round(s.v)],
    ['SINK M/S', s.sink.toFixed(1)],
    ['HEAT', Math.round(s.heat) + '%'],
    ['BOOST', Math.ceil(s.fuel) + '%'],
  ]
  metrics.forEach(([name, value], i) => {
    const x = W * (0.1 + 0.2 * i),
      color = (i === 3 && s.heat > 75) || (i === 2 && s.h < 60 && s.sink > 6) ? coral : mint
    label(name, x, fs * 1.65, fs * 0.85, color)
    label(value, x, fs * 3.65, fs * 1.64)
    if (i === 3) line(color, x - W * 0.05, fs * 4.35, x - W * 0.05 + W * 0.001 * s.heat, fs * 4.35, 3)
  })
  c.translate(mid, H / 2)
  c.rotate(roll)
  for (const dir of [-1, 1]) {
    line('#ffffff94', dir * U * 0.07, 0, dir * U * 0.16, 0, 1.5)
    line('white', dir * U * 0.018, 0, dir * U * 0.048, 0, 2)
  }
  c.beginPath()
  c.arc(0, 0, 6, 0, 7)
  c.stroke()
  c.restore()
  c.save()
  c.shadowColor = '#031322'
  c.shadowBlur = 5
  if (!(s.tracking && Flight.nextGate(s)) && forward > 120) {
    const rad = 11
    for (const i of [-1, 1]) for (const j of [-1, 1]) line(beacon, x + rad * i, y, x, y + rad * j, 2)
    label(
      (s.relief === 'isle' && s.survey.length < 4 ? 'VIA ' + field.name : field.name) +
        '  ' +
        (Math.hypot(forward, offset) / 1000).toFixed(1) +
        ' KM',
      x,
      y - 20,
      fs,
      beacon,
    )
  }
  const sideFont = Flight.canDivert(s) ? Math.min(fs, W / 78) : fs
  if (s.relief) cargoInstrument(d, sideFont, pad)
  else if (s.lesson != null) trainer.instruments(fs, pad)
  else objective(d, sideFont, pad)
  if (visual) visualNav(fs, horizon, roll)
  else {
    if (!showWeather(s)) forecast(d, sideFont)
    flightBar(d, fs)
  }
  if (showWeather(s)) weatherScope(d, sideFont)
  divertPanel(d)
  if (s.h < 450 && !Flight.canDivert(s)) {
    const safeHeading = Math.abs(s.heading) <= 0.14
    const safeBank = Math.abs(s.bank) <= 0.23
    label(
      'HDG ' + (s.heading * 57.3).toFixed(1) + '°   ·   BANK ' + (s.bank * 57.3).toFixed(1) + '°',
      mid,
      Math.max(81, H * 0.198),
      fs,
      safeHeading && safeBank ? mint : coral,
    )
    if (s.h < 240)
      label(
        s.h <= 208 ? 'GEAR DOWN' : 'GEAR IN TRANSIT',
        mid,
        Math.max(95, H * 0.236),
        fs * 0.85,
        s.h <= 208 ? mint : gold,
      )
  }
  if (s.front || s.night || s.lesson != null)
    label(
      'WIND  ' + (s.wind < 0 ? '← ' : '→ ') + Math.abs(s.wind).toFixed(1) + ' M/S',
      mid,
      Math.max(66, H * 0.15),
      fs,
      mint,
    )
  if (W > 750) {
    label(
      practice
        ? s.lesson == null
          ? 'DRILL / FINAL'
          : Flight.courses[s.lesson].name.toUpperCase() + ' / PRACTICE'
        : s.h > 70000
          ? '01 / DEPARTURE'
          : s.h > 18000
            ? '02 / ENTRY'
            : s.h > 1300
              ? '03 / GLIDE'
              : '04 / FINAL',
      pad,
      Math.max(66, H * 0.15),
      fs,
      'white',
      'left',
    )
    label(
      (log.assisted ? 'UNRANKED   ' : '') +
        (muted ? 'MUTED   ' : '') +
        (visual ? 'H / VISUAL   ' : 'H / GUIDE   ') +
        (boost ? 'BOOST' : s.brake > 0.1 ? 'AIRBRAKE' : 'C / ' + (cam ? 'COCKPIT' : 'CHASE')),
      W - pad,
      Math.max(66, H * 0.15),
      fs,
      'white',
      'right',
    )
  }
  c.restore()
}
function render(boost) {
  if (s.manual && !s.cleared) {
    sky(s, 0, 0.54 - 0.17 * clamp((s.pz - 130) / 50, 0, 1))
    c.clearRect(0, 0, W, H)
    if (s.rendezvous) capsuleView()
    else departureView()
    return
  }
  const d = mode === 'flight' && !visual ? Flight.director(s) : null
  const menu = mode === 'menu',
    blend = menu ? 1 : Math.max(0, 1 - s.time / 5) ** 2
  const stress =
    cam && !menu && !lowMotion.matches
      ? s.rain * 0.68 + s.heat / 100 + s.brake * 0.45 + Number(s.thrust) * 0.75
      : 0
  const roll = stress * 0.002 * Math.sin(s.time * 24) - s.bank * 0.55 - 0.12 * blend,
    horizon =
      stress * 0.0022 * Math.sin(s.time * 33) +
      0.37 +
      0.09 * blend +
      0.11 * s.pitch +
      0.09 * Math.exp(-s.h / 500)
  sky(s, roll, horizon, t)
  c.clearRect(0, 0, W, H)
  c.save()
  c.globalAlpha = 1 - s.rain * 0.78
  coastline(horizon, roll)
  runway(horizon, roll)
  c.restore()
  if (s.front && s.rain > 0) rainGlass()
  if (!s.manual && s.time < 8)
    station(c, W * 0.78 + s.time * W * 0.103, H * 0.21 - s.time * H * 0.023, U * 0.055, t)
  const heat = clamp((s.heat - 20) / 60, 0, 1)
  if (heat > 0) {
    const g = c.createRadialGradient(W / 2, H * 0.49, 0, W / 2, H * 0.49, W * 0.6)
    g.addColorStop(0, 'transparent')
    g.addColorStop(1, 'rgba(255,63,7,' + heat + ')')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    for (let i = 0; i < 120; i++) {
      const a = i * 117.1,
        r = (i * 0.713 + t * 1.5) % 1
      const dx = Math.sin(a) * W * 0.67,
        dy = Math.cos(a) * H * 0.72
      line(
        'rgba(255,197,108,' + heat * r + ')',
        W / 2 + dx * r,
        H * 0.5 + dy * r,
        W / 2 + dx * r * 1.14,
        H * 0.5 + dy * r * 1.14,
        1.4,
      )
    }
  }

  if ((mode === 'flight' || mode === 'replay') && s.tracking && Flight.nextGate(s)) {
    const other = Flight.alternate(s)
    if (other) surveyRing(other, horizon, roll, null, true)
    surveyRing(Flight.nextGate(s), horizon, roll, d?.target)
  }
  if (mode !== 'end') plasma(heat)
  if (!cam && mode !== 'end' && s.h < 23) {
    // The shadow closes on the wheels as the shuttle flares.
    c.save()
    c.globalAlpha = clamp(1 - s.h / 23, 0, 1) * 0.59
    c.translate(W * 0.5 - U * 0.002 * s.h, H * 0.638 + U * (0.055 + 0.012 * s.h))
    c.scale(U * 0.034, U * 0.014)
    polygon(
      '#06101c',
      [0, -4.4],
      [1, -2],
      [4.8, 2.5],
      [1.4, 2.3],
      [0, 3.1],
      [-1.4, 2.3],
      [-4.8, 2.5],
      [-1, -2],
    )
    c.restore()
  }
  if (mode === 'end') {
    const x = W * 0.77,
      y = H * 0.68
    if (s.score) {
      c.fillStyle = '#07112bcc'
      c.beginPath()
      c.ellipse(x, y + U * 0.07, U * 0.185, U * 0.033, -0.04, 0, Math.PI * 2)
      c.fill()
    }
    shuttle(c, x, y, U * 0.043, s.score ? { ...s, pitch: 0, bank: 0.14, brake: 0.65 } : s, t, 0.7, false)
  } else if (cam && !menu) cockpit(d)
  else
    shuttle(
      c,
      W * (0.5 + 0.195 * blend),
      H * (0.638 + 0.022 * blend) + Math.sin(t * 1.45) * U * 0.005,
      U * (0.032 + 0.018 * blend),
      s,
      t,
      blend,
      boost,
    )
  if (mode === 'flight') {
    hud(horizon, roll, boost, d)
    if (s.latched && s.h > 9000) {
      capsuleStrip()
    } else if (s.cleared && s.time - s.cleared < 7) {
      const unit = clamp(U * 0.02, 11, 18)
      c.fillStyle = '#031225dc'
      c.fillRect(W / 2 - unit * 12, H * 0.73 - unit * 1.5, unit * 24, unit * 2)
      label(
        'CLEAR  /  ' + s.precision + ' OF 300  ·  ' + Math.floor(s.entryFuel) + '% FUEL',
        W / 2,
        H * 0.73,
        unit,
        mint,
      )
    }
    if (!cam) deckKey({ x: 0.025 * W, y: 0.861 * H, w: 0.16 * W, h: 0.079 * H }, 'C / COCKPIT')
  }
}
function frame(now) {
  if (mode !== 'flight' && mode !== 'replay' && now - last < (mode === 'menu' ? 33 : 180)) {
    requestAnimationFrame(frame)
    return
  }
  const elapsed = Math.min(0.1, (now - last) / 1000)
  last = now
  const input = deck.sample(keys)
  if (s.latched) input.cool = keys.has('KeyZ')
  if (mode === 'flight') {
    const choosing = Flight.canDivert(s)
    const passed = s.survey.length
    const beforeRain = s.wetTime,
      beforeRange = s.range
    if (cam) mix?.actuators(input.boost && s.fuel > 0, input.brake)
    const cells = s.relief && Relief.assess(s).intact
    const safeSample = s.latched && s.peak <= Flight.sampleLimit
    const port = s.port,
      wasLatched = s.latched,
      wasClear = s.cleared
    carry += elapsed * ((s.manual && !s.cleared) || s.h < 80 ? 1 : 2)
    while (carry >= dt && !s.outcome) {
      if (s.manual && !s.cleared) {
        if (s.rendezvous) Capsule.advance(s, input, dt)
        else {
          Departure.advance(s, input, dt)
          if (s.research && s.cleared) Capsule.begin(s)
        }
      } else step(s, input)
      log.save(s)
      carry -= dt
    }
    if (safeSample && s.peak > Flight.sampleLimit) chime([494, 370, 247])
    if (s.latched && !wasLatched) chime([660, 880, 1320])
    if (s.rendezvous && !wasClear && s.cleared) chime([440, 659])
    if (port !== s.port) chime(s.cleared ? [440, 659, 880] : [523, 784])
    if (cells && Relief.assess(s).intact < cells && !s.outcome) chime([415, 311])
    if (choosing && !Flight.canDivert(s) && !s.outcome) chime(s.island ? [523, 784, 1046] : [523, 659])
    if (s.front && !s.outcome) {
      if (beforeRain <= Flight.dryLimit && s.wetTime > Flight.dryLimit) chime([370, 247])
      else if (
        beforeRange > Flight.squall.near &&
        s.range <= Flight.squall.near &&
        s.wetTime <= Flight.dryLimit
      )
        chime([523, 659, 988])
    }
    const gate = s.survey.at(-1)
    if (passed !== s.survey.length && gate.tracked) {
      mix?.crossing(gate, s.survey.length - 1)
    }
    if (s.outcome) {
      mix?.landing(s.score > 0)
      panel('end')
    }
    if (!s.outcome) mix?.mix(s, input.boost && s.fuel > 0, cam)
  }
  if (mode === 'replay') replay.tick(elapsed)
  if (mode === 'flight' || mode === 'menu') t += elapsed
  render(input.boost && s.fuel > 0)
  requestAnimationFrame(frame)
}
