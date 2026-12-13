// Cargo is derived from the recorded flight, including after a takeover.
// No separate mutable inventory or wall clock.
const Relief = (() => {
  const bay = { name: 'Pelago', deadline: 428, limit: 3.2, unit: 4, impact: 'shelters powered' }
  const isle = { name: 'Kestrel', deadline: 395, limit: 2.5, unit: 6, impact: 'island homes powered' }
  const heatLimit = 74
  const target = (s) => ((s.survey.length < 4 ? s.relief === 'isle' : s.island) ? isle : bay)
  function assess(s) {
    const field = target(s)
    const heat = Math.min(12, Math.ceil(Math.max(0, s.peak - heatLimit) / 4))
    // Deadlines and grace intervals are whole seconds. Quantize to the simulation tick.
    const elapsed = Math.round(s.time * 60) / 60
    const late = Math.min(12 - heat, Math.ceil(Math.max(0, elapsed - field.deadline) / 4))
    const shock = !!s.score && s.sink > field.limit
    const intact = 12 - heat - late
    const delivered = s.score && !shock ? intact : 0
    return { field, elapsed, heat, late, shock, intact, delivered }
  }
  return { assess, heatLimit, bay, isle }
})()
if (typeof module !== 'undefined') module.exports = Relief

function cargoInstrument(d, fs, pad) {
  const { field, elapsed, intact, heat, late } = Relief.assess(s)
  const remaining = field.deadline - elapsed
  const f = Math.min(fs, W / 81)
  const y = Math.max(H * 0.18, fs * 7.7, 70)
  const width = f * 19
  const predicted = Math.max(s.peak, d?.landing.peak || 0)
  const final = s.h < 160
  const risky = final ? s.sink > field.limit : predicted > Relief.heatLimit
  c.fillStyle = '#031120dc'
  c.fillRect(pad - f, y, width + f, 7 * f)
  label(
    field.name.toUpperCase() +
      '  /  ' +
      (remaining < 0 ? 'LATE ' : 'T−') +
      Math.ceil(Math.abs(remaining)) +
      ' S',
    pad,
    y + 1.5 * f,
    f,
    remaining < 0 ? coral : mint,
    'left',
  )
  for (let i = 0; i < 12; i++) {
    c.fillStyle = i < intact ? mint : i < 12 - heat ? gold : coral
    c.fillRect(pad + (i * width) / 12, y + 2.15 * f, width / 12 - 2, f * 0.65)
  }
  // Neutral forecast ends at ground level, sometimes short of the strip.
  // At entry allow for the glide correction, then use the remaining offset.
  let forecast = 'PEAK ' + Math.ceil(s.peak) + '%'
  let margin
  if (d && !late) {
    const glide = s.h > 2500 ? Math.min(6, s.h / 1600) : d.landing.short / Math.max(110, d.landing.speed)
    const shortcut = field === Relief.isle && !s.island ? 31 : 0
    margin = Math.round(remaining - d.landing.seconds - glide + shortcut)
    forecast = '~' + Math.abs(margin) + 'S ' + (margin < 0 ? 'LATE' : 'EARLY')
  }
  label(
    intact + '/12  ·  ' + (late ? 'LATE −' + late : forecast),
    pad,
    y + 4.32 * f,
    f * 0.92,
    margin < 0 || late ? gold : 'white',
    'left',
  )
  const detail = final
    ? 'SINK ≤ ' + field.limit + ' M/S'
    : 'HEAT ' + (d ? 'EST ' + Math.ceil(predicted) + ' / ' : '≤ ') + Relief.heatLimit + '%'
  label(detail, pad, y + 5.99 * f, f * 0.91, risky ? coral : gold, 'left')
}
function deliveryReport() {
  const { field, elapsed, heat, late, shock, delivered } = Relief.assess(s)
  $('record').textContent = log.assisted ? 'Rehearsal / Unranked' : 'Relief / Unranked'
  $('tag').textContent =
    field.name +
    '  /  ' +
    (!s.score
      ? s.outcome
      : shock
        ? 'Impact damage'
        : delivered === 12
          ? 'Full delivery'
          : delivered
            ? 'Partial delivery'
            : 'No usable cells')
  $('title').textContent = delivered + ' / 12'
  const tip = !s.score
    ? Flight.debrief(s)
    : shock
      ? 'Flare with S below 16 m.'
      : heat
        ? 'Ease off boost or brake earlier.'
        : late
          ? 'Try a short boost at departure.'
          : 'All cells online.'
  $('desc').textContent =
    (log.assisted ? 'Simulation · ' : '') + delivered * field.unit + ' ' + field.impact + '. ' + tip
  $('result').textContent =
    (heat ? 'Heat −' + heat : 'Heat OK') +
    (late ? '  ·  Delay −' + late : '  ·  On time') +
    '  ·  ' +
    (shock
      ? 'Impact −' + (12 - heat - late)
      : !s.score
        ? 'Cargo lost'
        : 'Sink ' + s.sink.toFixed(2) + ' / ' + field.limit + ' m/s')
  $('tip').textContent = 'R  Retry   ·   U  Dispatch   ·   F  Standard'
  $('status').textContent =
    Math.ceil(elapsed) + ' / ' + field.deadline + ' s  ·  Peak ' + Math.ceil(s.peak) + '%'
  $('go').textContent = 'Retry relief ↗'
  $('choices').hidden = true
  $('practice').textContent = 'F · Standard'
  $('grid').hidden = false
  $('grid').style.setProperty('--supply', (delivered / 12) * 100 + '%')
  $('grid').setAttribute('aria-label', delivered + ' of 12 power cells delivered')
  $('retryDispatch').hidden = false
}
