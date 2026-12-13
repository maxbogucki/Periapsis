// Replay never steps the model or calls the scoring panel. The result is kept
// intact until the pilot explicitly starts a new run or takes control.
const replay = (() => {
  const ui = document.getElementById('playback'),
    slider = document.getElementById('scrub')
  const toggle = document.getElementById('toggleReplay')
  const speed = document.getElementById('replaySpeed')
  let elapsed = 0,
    playing = false,
    rate = 4,
    finalState,
    oldCam,
    finalT
  const stamp = (seconds) =>
    Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
  function play(active) {
    playing = active
    toggle.textContent = playing ? 'Pause' : 'Play'
  }
  function seek(value) {
    elapsed = Flight.clamp(value, 0, log.last - log.first)
    if (elapsed >= log.last - log.first) play(false)
    s = log.pose(log.first + elapsed)
    slider.value = elapsed
    t = finalT - (finalState.time - s.time) * 0.5
    $('clock').textContent = stamp(elapsed) + ' / ' + stamp(log.last - log.first)
    const tooLate = log.last - log.first - elapsed < 1
    $('takeover').disabled = tooLate
    $('takeover').textContent = tooLate ? 'Seek earlier to take over' : 'T · Take over unranked'
    $('telemetry').textContent =
      s.manual && !s.cleared
        ? s.rendezvous
          ? 'ARC-3 / ' + (s.latched ? 'LATCHED' : Capsule.read(s).drift.toFixed(2) + ' M/S DRIFT')
          : 'PORT ' + (s.port + 1) + '  ·  ' + s.vz.toFixed(1) + ' M/S  ·  FUEL ' + Math.floor(s.fuel) + '%'
        : Math.round(s.h) +
          ' M   ·   ' +
          Math.round(s.v) +
          ' M/S   ·   ' +
          Math.round(s.heat) +
          '% HEAT' +
          (s.island ? '   ·   KESTREL' : '') +
          (s.front ? '   ·   RAIN ' + s.wetTime.toFixed(1) + ' S' : '')
  }
  function begin() {
    if (mode !== 'end') return
    finalState = s
    finalT = t
    oldCam = cam
    mode = 'replay'
    $('menu').hidden = true
    ui.hidden = false
    ui.classList.toggle('inside', cam)
    slider.max = log.last - log.first
    $('moments').replaceChildren()
    for (const event of log.events()) {
      const button = document.createElement('button')
      button.textContent = event.label
      button.className = event.heat ? 'heat' : event.hit ? 'hit' : 'skip'
      button.onclick = () => {
        seek(event.time - log.first - 4)
        play(true)
      }
      $('moments').append(button)
    }
    seek(0)
    play(true)
    toggle.focus()
  }
  function exit() {
    ui.hidden = true
    cam = oldCam
    t = finalT
    s = finalState
    mode = 'end'
    $('menu').hidden = false
    $('watch').focus()
  }
  function takeOver() {
    if ($('takeover').disabled) return
    ui.hidden = true
    s = log.branch(log.first + elapsed)
    resumeBranch()
  }
  toggle.onclick = () => {
    if (!playing && elapsed >= log.last - log.first) seek(0)
    play(!playing)
  }
  slider.oninput = () => {
    play(false)
    seek(+slider.value)
  }
  speed.onclick = () => {
    rate = rate === 1 ? 4 : rate === 4 ? 12 : 1
    speed.textContent = rate + '×'
  }
  document.getElementById('takeover').onclick = takeOver
  document.getElementById('endReplay').onclick = exit
  document.getElementById('watch').onclick = begin
  return {
    begin,
    review(time) {
      if (mode !== 'end') return
      begin()
      seek(time - log.first)
      play(false)
    },
    tick(seconds) {
      if (playing) seek(elapsed + seconds * rate)
    },
    pause() {
      play(false)
    },
    key(e) {
      switch (e.code) {
        case 'KeyR':
          exit()
          launch(true)
          break
        case 'KeyT':
          takeOver()
          break
        case 'KeyC':
          cam = !cam
          ui.classList.toggle('inside', cam)
          break
        case 'KeyM':
          toggleMute()
          break
        case 'Escape':
          exit()
          break
        case 'Space':
          toggle.click()
          break
        case 'ArrowLeft':
          play(false)
          seek(elapsed - 5)
          break
        case 'ArrowRight':
          play(false)
          seek(elapsed + 5)
          break
        default:
          return
      }
      e.preventDefault()
    },
  }
})()
