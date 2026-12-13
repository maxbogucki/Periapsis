// Generated in the browser. One shared output controls every source, including
// already-scheduled notes. Effects run on audio time rather than frame rate.
function soundscape(ctx) {
  const out = ctx.createGain()
  out.connect(ctx.destination)
  const ambience = ctx.createGain()
  ambience.gain.value = 0
  ambience.connect(out)
  const wind = ctx.createBiquadFilter()
  wind.type = 'lowpass'
  wind.Q.value = 0.65
  wind.connect(ambience)
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buf
  source.loop = true
  source.connect(wind)
  source.start()
  const motor = ctx.createOscillator()
  motor.type = 'triangle'
  motor.connect(ambience)
  motor.start()
  const pads = [0, 1, 2].map((i) => {
    const osc = ctx.createOscillator(),
      level = ctx.createGain()
    osc.type = 'sine'
    level.gain.value = 0.12
    osc.detune.value = i * 3
    osc.connect(level)
    level.connect(ambience)
    osc.start()
    return osc
  })
  function tone(freq, end, delay, duration, level, pan = 0) {
    const when = ctx.currentTime + delay
    const osc = ctx.createOscillator(),
      env = ctx.createGain(),
      stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    osc.frequency.setValueAtTime(freq, when)
    osc.frequency.exponentialRampToValueAtTime(end, when + duration)
    env.gain.setValueAtTime(0.0001, when)
    env.gain.exponentialRampToValueAtTime(level, when + 0.02)
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration)
    osc.connect(env)
    env.connect(stereo)
    stereo.connect(out)
    osc.start(when)
    osc.stop(when + duration + 0.02)
  }
  function notes(list) {
    list.forEach((hz, i) => tone(hz, hz, i * 0.132, 0.56, 0.064))
  }
  let boosting = false,
    braking = false
  let previous = '',
    lastAlert = -10,
    gear = false
  const set = (param, value, time = 0.1) => param.setTargetAtTime(value, ctx.currentTime, time)
  return {
    notes,
    click(pan) {
      tone(580, 160, 0, 0.062, 0.052, pan)
      tone(148, 72, 0.02, 0.095, 0.048, pan)
    },
    mute(on) {
      set(out.gain, on ? 0 : 1, 0.01)
    },
    stop() {
      set(ambience.gain, 0, 0.045)
    },
    actuators(boost, brake) {
      if (boost !== boosting) tone(boost ? 63 : 117, boost ? 149 : 48, 0, 0.24, 0.075, -0.35)
      if (brake !== braking) {
        tone(brake ? 210 : 88, brake ? 86 : 160, 0, 0.14, 0.046, -0.62)
        tone(95, 40, 0.11, 0.09, 0.05, 0.56)
      }
      boosting = boost
      braking = brake
    },
    reset(state) {
      boosting = false
      braking = false
      gear = state.h < 240
      previous = ''
      lastAlert = -10
    },
    crossing(event, index) {
      if (!event.points) {
        notes([293, 220])
        return
      }
      const hz = [330, 392, 494, 587, 660][index]
      if (event.detour) {
        tone(hz * 2, hz * 3, 0.22, 0.6, 0.038, 0.75)
        tone(hz * 3, hz * 4, 0.34, 0.7, 0.026, -0.75)
      }
      tone(85, 42, 0, 0.6, 0.11)
      tone(hz, hz, 0, 0.72, 0.08, -0.55)
      tone(hz * 1.5, hz * 1.5, 0.09, 0.64, 0.07, 0.55)
      tone(hz * 2, hz * 2, 0.18, 0.8, 0.045)
    },
    landing(ok) {
      tone(ok ? 112 : 164, 36, 0, ok ? 0.48 : 1, 0.16)
      notes(ok ? [330, 415, 495, 660] : [185, 123])
    },
    alert(message) {
      if (
        message &&
        previous !== message &&
        (message.startsWith('FLARE') || ctx.currentTime - lastAlert > 2.25)
      ) {
        if (message.startsWith('FLARE')) notes([740, 988])
        else if (message.includes('HEAT')) notes([630, 440, 630])
        else notes([392, 330])
        lastAlert = ctx.currentTime
      }
      previous = message
    },
    mix(s, boost, inside) {
      const root = s.night ? 73.42 : 82.41
      const chord =
        s.h > 50000
          ? [1, 1.5, 2.25]
          : s.h > 9000
            ? [0.75, 1.125, 1.5]
            : s.h > 1000
              ? [1, 1.25, 2]
              : [1, 1.5, 2.5]
      pads.forEach((o, i) => set(o.frequency, root * chord[i], 0.62))
      if (s.manual && !s.cleared) {
        const jets = Math.hypot(s.stickX, s.stickY)
        set(motor.frequency, 40 + s.vz * 4, 0.12)
        set(wind.frequency, 220 + jets * 960 + (s.drive !== 8 ? 460 : 0))
        set(ambience.gain, 0.026 + jets * 0.035 + (s.drive !== 8 ? 0.025 : 0))
        return
      }
      const pitch = 33 + Math.sqrt(s.v) * 0.68 + (boost ? 36 : 0) + s.brake * 7
      set(motor.frequency, pitch, 0.085)
      set(
        wind.frequency,
        (155 + s.rain * 1700 + s.heat * 24 + s.brake * 1450 + Math.abs(s.bank) * 450 + (boost ? 850 : 0)) *
          (inside ? 0.58 : 1),
      )
      set(
        ambience.gain,
        (0.048 + s.rain * 0.043 + s.heat * 0.00085 + (boost ? 0.036 : 0) + s.brake * 0.035) *
          (inside ? 0.82 : 1),
      )
      if (s.h < 240 && !gear) {
        gear = true
        tone(140, 46, 0, 0.23, 0.13, -0.42)
        tone(124, 46, 0.22, 0.23, 0.12, 0.42)
      }
    },
  }
}
