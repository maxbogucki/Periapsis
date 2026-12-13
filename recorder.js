// Per-flight recording. Poses can be interpolated for display, but a pilot
// always takes over from an exact simulation sample, never an invented state.
function recorder(initial) {
  const copy = (state) => ({ ...state, survey: state.survey.slice() })
  const samples = [copy(initial)]
  const continuous = [
    'time',
    'rain',
    'wetTime',
    'h',
    'range',
    'x',
    'v',
    'bank',
    'pitch',
    'stickX',
    'stickY',
    'rollInput',
    'sink',
    'heading',
    'heat',
    'fuel',
    'wind',
    'brake',
  ]
  let assisted = false
  function find(time) {
    let lo = 0,
      hi = samples.length
    while (lo + 1 < hi) {
      const m = (lo + hi) >> 1
      if (samples[m].time <= time) lo = m
      else hi = m
    }
    return lo
  }
  function branch(time) {
    let index = find(time)
    if (samples[index].outcome) index = Math.max(0, index - 1)
    samples.length = index + 1
    assisted = true
    return copy(samples[index])
  }
  function missed() {
    return samples.at(-1).survey.findLast((g) => g.tracked && !g.points)
  }
  function retryGate() {
    const event = missed()
    if (!event) return null
    const survey = samples.at(-1).survey
    const previous = survey[survey.indexOf(event) - 1]
    // Every crossing forces an exact sample. Start the new attempt there,
    // before the old pilot started turning or committed to the wrong path.
    const live = branch(previous?.time ?? samples[0].time)
    live.tracking = true
    live.detour = !!event.detour
    samples[samples.length - 1] = copy(live)
    return live
  }
  return {
    missed,
    retryGate,
    get assisted() {
      return assisted
    },
    get first() {
      return samples[0].time
    },
    get last() {
      return samples.at(-1).time
    },
    save(state) {
      const prev = samples.at(-1)
      if (state.time <= prev.time) return
      if (
        state.outcome ||
        state.port !== prev.port ||
        state.latched !== prev.latched ||
        state.cooling !== prev.cooling ||
        state.cleared !== prev.cleared ||
        state.island !== prev.island ||
        state.thrust !== prev.thrust ||
        state.survey.length !== prev.survey.length ||
        state.tracking !== prev.tracking ||
        state.detour !== prev.detour ||
        state.time - prev.time >= 0.1
      )
        samples.push(copy(state))
    },
    available(state) {
      return state.time > samples[0].time + 0.3
    },
    rewind(state) {
      if (state.manual && !state.cleared) {
        const first = samples.find((p) => p.port === state.port)
        return branch(first.time)
      }
      return branch(state.time - 30)
    },
    branch,
    pose(time) {
      const index = find(time),
        a = samples[index],
        b = samples[index + 1]
      if (!b || time <= a.time) return copy(a)
      const f = (time - a.time) / (b.time - a.time),
        pose = copy(a)
      for (const key of continuous) pose[key] = a[key] + f * (b[key] - a[key])
      if (a.manual && !a.cleared && a.rendezvous === b.rendezvous) {
        for (const key of ['px', 'py', 'pz', 'vx', 'vy', 'vz']) pose[key] = a[key] + f * (b[key] - a[key])
      }
      return pose
    },
    // Strip away unrelated state before retaining a previous training track.
    weatherTrack() {
      const points = []
      for (const { time, x, range, rain } of samples) {
        if (range <= 16000) points.push({ time, x, range, rain })
      }
      return points
    },
    events() {
      const crossings = samples
        .at(-1)
        .survey.map((g) => ({ time: g.time, label: g.name, hit: g.points > 0 }))
      const hottest = samples.reduce((a, b) => (b.heat > a.heat ? b : a))
      if (hottest.heat > 10) crossings.push({ time: hottest.time, label: 'Peak heat', heat: true })
      const last = samples.at(-1)
      if (last.manual) {
        for (let i = 1; i <= last.port; i++)
          crossings.push({ time: samples.find((p) => p.port === i).time, label: 'Port ' + i, hit: true })
        if (last.latched) crossings.push({ time: last.latched, label: 'ARC-3', hit: true })
        if (!last.cleared) crossings.push({ time: last.time, label: 'Miss', hit: false })
      }
      // Only the final choice gets a marker, even after repeated toggles.
      if (last.island) {
        const choice = samples.findLastIndex((sample) => !sample.island) + 1
        crossings.push({ time: samples[choice].time, label: 'Kestrel', hit: last.score > 0 })
      }
      if (last.h < 240) crossings.push({ time: last.time - 10, label: 'Final', hit: last.score > 0 })
      return crossings.sort((a, b) => a.time - b.time)
    },
  }
}
if (typeof module !== 'undefined') module.exports = recorder
