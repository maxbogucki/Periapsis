// Compressed corridor. Distance and altitude in metres, time in seconds.
const Flight = (() => {
  const sampleLimit = 68
  const dt = 1 / 60,
    clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const slope = (h) => 0.048 + 0.15 * (1 - Math.exp(-h / 8000))
  // Closed-form integral of horizontal distance left on a trimmed descent.
  const route = (h) => (h + 8000 * Math.log(slope(h) / 0.048)) / 0.198
  const start = (night = false, front = false) => ({
    front,
    rain: 0,
    wetTime: 0,
    night,
    wind: 0,
    h: 96000,
    v: 7300,
    x: -3200,
    island: false,
    range: route(96000) + 4500,
    time: 0,
    stickX: 0,
    stickY: 0,
    rollInput: 0,
    thrust: false,
    pitch: 0,
    bank: 0,
    heading: 0,
    heat: 0,
    peak: 0,
    fuel: 100,
    sink: 0,
    brake: 0,
    outcome: '',
    score: 0,
    survey: [],
    tracking: false,
    detour: false,
    bonus: 0,
    chain: 0,
    drill: false,
  })
  function crosswind(h) {
    return 26 * Math.sin(h / 3200) * Math.exp(-h / 22000) + 6 * Math.exp(-h / 900)
  }
  function drill() {
    return { ...start(), drill: true, h: 540, v: 137, range: route(540) + 610, x: 305, time: 340, fuel: 35 }
  }
  // Wind depends on altitude rather than wall time. Forecast, rewind and
  // repeated approaches all encounter the same layers.
  const lessons = [
    {
      name: 'Still water',
      night: false,
      x: 155,
      short: 220,
      v: 127,
      brief: 'Calm air. Settle on the centerline, then flare at 15 m.',
      wind: () => 0,
    },
    {
      name: 'Sea breeze',
      night: false,
      x: -205,
      short: -510,
      v: 145,
      brief: 'Wind pushes left at 9 m/s. Turn right and shorten a long glide.',
      wind: () => -9,
    },
    {
      name: 'Channel',
      night: true,
      x: 230,
      short: 730,
      v: 120,
      brief: 'A 14 m/s gust pushes right near 130 m. Save boost for final.',
      wind: (h) => 6 + 8 * Math.exp(-(((h - 130) / 50) ** 2)),
    },
    {
      name: 'Switchback',
      reversal: true,
      night: true,
      x: -245,
      short: -770,
      v: 156,
      brief: 'Wind flips from left to right at 95 m. Unwind the turn before the flare.',
      wind: (h) => -11 * Math.tanh((h - 95) / 24),
    },
  ]
  const courses = [
    ...lessons,
    {
      name: 'Reef passage',
      night: false,
      front: true,
      h: 700,
      v: 150,
      x: 640,
      brief: 'Turn left into the break. Land on Kestrel’s amber strip.',
    },
    {
      name: 'Polar passage',
      night: true,
      front: true,
      h: 870,
      v: 158,
      x: -760,
      brief: 'Correct right, then counter the crosswind into Pelago.',
    },
  ]
  function training(id) {
    const l = courses[id]
    if (l.front) {
      const island = !l.night
      return {
        ...start(l.night, true),
        drill: true,
        lesson: id,
        island,
        h: l.h,
        v: l.v,
        range: 16000,
        x: (island ? kestrel.x : 0) + l.x,
        time: 320,
        fuel: 26,
        wind: l.night ? crosswind(l.h) : 0,
      }
    }
    const h = 280
    return {
      ...start(l.night),
      drill: true,
      lesson: id,
      h,
      v: l.v,
      range: route(h) + l.short,
      x: l.x,
      time: 380,
      fuel: 22,
      wind: l.wind(h),
    }
  }
  // Weather is fixed in world coordinates. Changing destinations never
  // moves the gap or changes the air around the shuttle.
  const squall = Object.freeze({ near: 5400, far: 11800, clear: 400, edge: 1320 })
  const gapX = (s) => (s.night ? 0 : kestrel.x)
  function intensity(s, x = s.x, range = s.range) {
    if (!s.front || range >= squall.far || range <= squall.near) return 0
    const smooth = (t) => {
      t = clamp(t, 0, 1)
      return t * t * (3 - 2 * t)
    }
    const depth = Math.min(squall.far - range, range - squall.near)
    return (
      smooth(depth / 1250) * smooth((Math.abs(x - gapX(s)) - squall.clear) / (squall.edge - squall.clear))
    )
  }
  function gust(s, rain) {
    return rain * (s.night ? -1 : 1) * (8 + 13 * Math.sin((s.range - 5500) / 685))
  }
  function windAt(s, h) {
    return s.lesson != null && !s.front
      ? lessons[s.lesson].wind(h)
      : (s.night ? crosswind(h) : 0) + (s.front ? gust(s, intensity(s)) : 0)
  }
  const yawRate = (h) => 0.009 + 0.06 * Math.exp(-h / 9600)
  function advance(s, k, dt) {
    const approach = (a, b, t) => a + ((b - a) * dt) / t
    s.time += dt
    s.pitch = approach(s.pitch, k.pitch || 0, 0.55)
    s.bank = approach(s.bank, (k.bank || 0) * 1.05, 0.64)
    s.brake = approach(s.brake, k.brake ? 1 : 0, 0.32)
    const air = Math.exp(-s.h / 9600)
    const thrust = k.boost && s.fuel > 0
    // Extra mass lowers acceleration and raises the ballistic coefficient.
    // advance() is shared with the neutral-stick forecast.
    const mass = s.latched ? 1.075 : 1
    const fuelUse = thrust ? dt * 5 * mass : 0
    // Fuel doubles as a heat sink during loaded entry. Charge only for
    // coolant actually available after thrust, including the final fraction.
    const cooling = s.latched && k.cool && s.heat > 1 ? clamp((s.fuel - fuelUse) / (dt * 3), 0, 1) : 0
    if (s.latched) s.cooling = cooling > 0
    s.fuel = Math.max(0, s.fuel - fuelUse - dt * 3 * cooling)
    const drag =
      (0.0000014 + 0.000052 * air) * (1 + s.brake * 1.45 + 0.5 * Math.abs(s.bank) + 0.38 * s.pitch)
    s.v = Math.max(
      45,
      s.v + dt * (slope(s.h) * 9 + (thrust ? 18 + 100 * (1 - air) : 0) / mass - (drag * s.v * s.v) / mass),
    )
    s.heading = clamp(
      s.heading + dt * (Math.sin(s.bank) * (0.023 + air * 0.12) + (k.yaw || 0) * yawRate(s.h)),
      -0.65,
      0.65,
    )
    const stall = clamp((110 - s.v) / 55, 0, 1)
    s.sink = s.v * slope(s.h) * (1 - s.pitch * (0.56 + 0.16 * air) + 0.45 * s.bank * s.bank) + stall * 18
    if (s.front) {
      s.rain = intensity(s)
      s.wetTime += dt * s.rain
      s.sink += s.rain * (1.75 + 0.6 * Math.sin(s.range / 390))
    }
    s.h = Math.max(0, s.h - dt * s.sink)
    s.range -= dt * s.v * Math.cos(s.heading)
    // Integrate forward first, then sample the wind before lateral drift.
    s.wind = windAt(s, s.h)
    s.x += dt * (s.v * Math.sin(s.heading) + s.wind)
    // Deployed panels take some of the heat load off the main shield.
    const flux = Math.sqrt(air) * (s.v / 3500) ** 3
    s.heat = Math.max(
      0,
      s.heat + dt * (flux * 12 * (1 - 0.5 * s.brake) - 1.5 - s.heat * 0.024 - cooling * 3.5),
    )
    s.peak = Math.max(s.peak, s.heat)
  }

  // The gate plane is fixed in the world. Crossing is interpolated even on the
  // fastest part of the flight. Credit is provisional until a safe touchdown.
  const course = [
    { name: 'Cirrus', h: 54000, range: route(54000) - 7200, x: 7400, radius: 2200 },
    { name: 'Ember', h: 21800, range: route(21800) + 8200, x: -6900, radius: 1700 },
    { name: 'Reef', h: 4100, range: route(4100) - 3900, x: 2900, radius: 675 },
    { name: 'Tide', h: 1300, range: route(1300) + 2350, x: -1700, radius: 390 },
    { name: 'Beacon', h: 365, range: route(365) - 600, x: 610, radius: 160 },
  ]
  // Both apertures occupy the same range plane. Switching never changes
  // crossing time or allows the same station to be sampled twice.
  function fork(s) {
    const i = s.survey.length
    if (s.drill || (i !== 1 && i !== 3)) return null
    const g = course[i]
    const outer = s.night
      ? { name: i === 1 ? 'Halo' : 'Gale', x: i === 1 ? 11800 : 4150 }
      : { name: i === 1 ? 'Cinder' : 'Foam', h: i === 1 ? 17300 : 620 }
    return { ...g, ...outer, radius: g.radius * 0.66, extra: 150 }
  }
  // Both fields stay in the same world frame, even on a last-second switch.
  const pelago = Object.freeze({ name: 'PELAGO', x: 0, range: 0, width: 105, length: 1600 })
  const kestrel = Object.freeze({ name: 'KESTREL', x: -1450, range: 3200, width: 65, length: 900 })
  const site = (s) => (s.island ? kestrel : pelago)
  const lockRange = 13000
  const canDivert = (s) => !s.drill && !s.outcome && s.survey.length === 4 && s.range > lockRange
  function divert(s) {
    if (!canDivert(s)) return false
    s.island = !s.island
    return true
  }
  function nextGate(s) {
    if (s.island) return null
    if (s.drill) return null
    const g = course[s.survey.length]
    if (!g) return null
    if (s.detour) return fork(s) || standardGate(s)
    return standardGate(s)
  }
  function standardGate(s) {
    const g = course[s.survey.length]
    return s.night ? { ...g, x: -g.x } : g
  }
  function alternate(s) {
    if (!s.tracking || !fork(s)) return null
    return s.detour ? standardGate(s) : fork(s)
  }
  // A static range comparison, independent of the forecast and control inputs.
  function geometry(s) {
    const gate = s.tracking ? nextGate(s) : null
    const ahead = s.range - (gate?.range ?? site(s).range)
    const lateral = s.x - (gate?.x ?? site(s).x)
    const short = ahead + route(gate?.h || 0) - route(s.h)
    return { gate, ahead, lateral, short }
  }
  function step(s, k = {}) {
    if (s.outcome) return
    const before = s.range,
      x = s.x,
      h = s.h
    s.stickX = k.yaw || 0
    s.stickY = k.pitch || 0
    s.rollInput = k.bank || 0
    s.thrust = !!k.boost && s.fuel > 0
    advance(s, k, dt)
    const gate = nextGate(s)
    if (gate && before >= gate.range && s.range <= gate.range) {
      const f = (before - gate.range) / (before - s.range)
      const miss = Math.hypot(x + f * (s.x - x) - gate.x, h + f * (s.h - h) - gate.h)
      const hit = s.tracking && miss <= gate.radius
      const points = hit ? 100 + s.chain * 50 + (gate.extra || 0) : 0
      s.survey.push({ name: gate.name, miss, points, detour: s.detour, time: s.time, tracked: s.tracking })
      s.detour = false
      s.bonus += points
      s.chain = hit ? s.chain + 1 : 0
      // A dispatch reserves a field until the normal diversion window opens.
      if (s.relief === 'isle' && s.survey.length === 4) divert(s)
      if (!nextGate(s)) s.tracking = false
    }
    if (s.heat >= 100) s.outcome = 'Heat shield lost'
    else if (s.range < site(s).range - site(s).length) s.outcome = 'Overshot the strip'
    else if (s.h <= 0) {
      if (s.range > site(s).range + site(s).length) s.outcome = 'Short of the strip'
      else if (Math.abs(s.x - site(s).x) > site(s).width) s.outcome = 'Off the runway'
      else if (s.sink > 6 || s.v > 175 || s.v < 70 || Math.abs(s.bank) > 0.23 || Math.abs(s.heading) > 0.14)
        s.outcome = 'Hard landing'
      else {
        s.outcome = 'Touchdown'
        s.score = Math.round(deductions(s).reduce((points, item) => points - item.loss, 1000))
      }
    }
  }
  // Roll a separate neutral-stick trajectory forward. Short steps resolve the
  // initial control release; longer steps make the far approach cheap to sample.
  function predict(s, gate = null, planFlare = false, stretch = false) {
    const sim = { ...s },
      goal = gate ? gate.range : -Infinity,
      neutral = stretch ? { pitch: 1 } : {}
    let peak = s.heat
    for (let i = 0; i < 15000 && sim.h > 0 && sim.range > goal; i++) {
      const x = sim.x,
        h = sim.h,
        range = sim.range
      const seconds = i < 90 || h < 25 ? dt : 0.1
      advance(sim, planFlare && sim.h < 15 ? { pitch: 1 } : neutral, seconds)
      peak = Math.max(peak, sim.heat)
      if (sim.range <= goal) {
        const f = (range - goal) / (range - sim.range)
        sim.x = x + f * (sim.x - x)
        sim.h = h + f * (sim.h - h)
        sim.range = goal
        sim.time -= seconds * (1 - f)
      } else if (!sim.h) {
        const overrun = seconds - h / sim.sink
        sim.range += overrun * sim.v * Math.cos(sim.heading)
        sim.x -= overrun * (sim.v * Math.sin(sim.heading) + sim.wind)
        sim.time -= overrun
      }
    }
    return {
      lateral: sim.x - (gate?.x ?? site(s).x),
      short: gate ? sim.range - goal + route(gate.h) - route(sim.h) : sim.range - site(s).range,
      vertical: sim.h - (gate?.h || 0),
      wetTime: sim.wetTime,
      speed: sim.v,
      sink: sim.sink,
      peak,
      seconds: sim.time - s.time,
    }
  }
  // Only one objective drives the steering cues at a time. The runway
  // forecast stays live so banking for the survey never hides an energy loss.
  function director(s) {
    const gate = s.tracking ? nextGate(s) : null
    const landing = predict(s, null, true)
    const target = gate ? predict(s, gate) : landing
    // A tap must not sail through the entire guidance band. Allow settling
    // room proportional to the distance ahead and the current turn rate.
    const ahead = Math.max(0, s.range - (gate?.range ?? site(s).range))
    const lateralTolerance = Math.max(
      gate ? gate.radius * 0.4 : 20,
      ahead * yawRate(s.h) * (s.lesson == null || s.front ? 0.62 : 0.34),
    )
    const pitchTolerance = Math.max(gate ? (gate.radius * 0.4) / slope(gate.h) : 150, s.v * 0.43)
    // Start lining up before the runway. A perfect intercept at a steep
    // crossing angle is still an unsafe landing, especially with a crosswind.
    // Delay alignment in reversing wind so the first turn does not chase the surface layer.
    const lead = gate ? 0 : clamp(ahead - 500, 0, 2000) * (lessons[s.lesson]?.reversal ? 0.22 : 0.65)
    const drift = s.lesson == null || s.front ? s.wind / s.v : windAt(s, 0) / landing.speed
    const correction = target.lateral - lead * (Math.sin(s.heading) + drift)
    let yaw = Math.abs(correction) > lateralTolerance ? -Math.sign(correction) : 0
    // In a passage lesson, intercept the dry lane first. Waiting to
    // align with the distant runway lets the craft drift through rain.
    if (s.front && s.drill && s.range > squall.near) {
      const cross = s.x - gapX(s)
      const look = clamp(s.range - squall.near, 2200, 3800)
      const track = Math.atan2(s.v * Math.sin(s.heading) + s.wind, s.v * Math.cos(s.heading))
      const error = Math.atan2(-cross, look) - track
      if (Math.abs(cross) > 180) yaw = Math.abs(error) > 0.018 ? Math.sign(error) : 0
    }
    // In the short exercises, a gust can push the projected intercept out
    // while another turn into wind would violate the landing heading limit.
    // Allow intercept turns early, then reserve room for a human-scale tap.
    if (s.lesson != null && !s.front) {
      const limit = 0.084 + clamp((s.h - 110) / 90, 0, 1) * 0.18
      if (yaw * s.heading >= limit) yaw = 0
      if (s.h < 105 && Math.abs(s.heading) > 0.124) yaw = -Math.sign(s.heading)
    }
    const pitch = Math.abs(target.short) > pitchTolerance ? Math.sign(target.short) : 0
    const heatRisk =
      landing.peak > (s.latched && s.peak <= sampleLimit ? sampleLimit - 1 : 90) &&
      landing.peak > s.heat + 1
    const slow = landing.speed < 105 && s.h < 9000
    const fast = landing.speed > 164 && s.h < 9000
    let warning = ''
    if (s.h < 16) {
      const align =
        Math.abs(s.bank) > 0.18
          ? '  +  LEVEL WINGS'
          : Math.abs(s.heading) > 0.13
            ? s.heading > 0
              ? '  +  Q LEFT'
              : '  +  E RIGHT'
            : ''
      warning = 'FLARE  ·  HOLD S' + align
    } else if (heatRisk)
      warning =
        s.latched && s.peak <= sampleLimit && s.fuel > 0
          ? 'HEAT  ·  SPACE BRAKE OR Z COOL'
          : 'HEAT RISING  ·  SPACE TO BRAKE'
    else if (fast) warning = 'TOO FAST  ·  SPACE TO BRAKE'
    else if (slow && s.brake > 0.1) warning = 'LOW ENERGY  ·  RELEASE BRAKE'
    else if (slow && s.fuel > 0) warning = 'LOW ENERGY  ·  TAP SHIFT'
    else if (s.h < 120 && Math.abs(s.bank) > 0.18) warning = 'LEVEL WINGS  ·  RELEASE BANK'
    else if (s.h < 95 && Math.abs(s.heading) > 0.13)
      warning = s.heading > 0 ? 'ALIGN LEFT  ·  Q' : 'ALIGN RIGHT  ·  E'
    // Both candidates share a plane, so the existing crossing projection
    // can also tell us if the other aperture would rescue a missed streak.
    const other = alternate(s)
    const rescue =
      other &&
      Math.hypot(target.lateral, target.vertical) > gate.radius &&
      Math.hypot(target.lateral + gate.x - other.x, target.vertical + gate.h - other.h) <= other.radius
    // Compare against a sustained pull with controls otherwise released.
    // This is a glide estimate, not a promise of alignment or safe speed.
    const pullRange =
      canDivert(s) && landing.short + site(s).range > pelago.length
        ? predict(s, null, false, true).short + site(s).range
        : null
    return { gate, landing, target, yaw, pitch, warning, rescue, pullRange }
  }

  function deductions(s) {
    return [
      {
        loss: (250 * Math.abs(s.x - site(s).x)) / site(s).width,
        label: 'Centerline',
        tip: 'Fine-tune with Q / E',
      },
      {
        loss: (250 * Math.abs(s.range - site(s).range)) / site(s).length,
        label: 'Target',
        tip: s.range - site(s).range > 0 ? 'Pull up earlier' : 'Shorten the glide',
      },
      {
        loss: (200 * s.sink) / 6,
        label: 'Sink rate',
        tip: s.v < 107 ? 'Save boost for final' : 'Ease into the flare',
      },
      { loss: (100 * Math.abs(s.heading)) / 0.14, label: 'Heading', tip: 'Align before the flare' },
      { loss: (100 * s.peak) / 100, label: 'Peak heat', tip: 'Try a short early brake' },
    ]
  }
  function nextTry(s) {
    const main = deductions(s).reduce((a, b) => (a.loss > b.loss ? a : b))
    return main.loss < 0.5
      ? 'Perfect landing'
      : main.label + ' −' + Math.round(main.loss) + '   ·   ' + main.tip
  }

  const dryLimit = 4
  const weatherBonus = (s) => (s.front && s.score && s.wetTime <= dryLimit ? 180 : 0)
  function recordKey(night, front, island) {
    const base = island ? (night ? 'periKestrelNight' : 'periKestrelDay') : night ? 'periNight' : 'periBest'
    return front ? base + 'Squall' : base
  }
  function total(s) {
    return s.score ? s.score + s.bonus + (s.island ? 250 : 0) + weatherBonus(s) : 0
  }

  function debrief(s) {
    const meters = (n) => Math.round(Math.abs(n)).toLocaleString('en-US') + ' m'
    if (s.outcome === 'Heat shield lost')
      return (
        'Shield limit reached at ' +
        meters(s.h) +
        '. Release W and use Space as soon as the heat forecast rises.'
      )
    if (s.outcome === 'Off the runway')
      return (
        meters(s.x - site(s).x) +
        (s.x - site(s).x > 0 ? ' right' : ' left') +
        ' of center. Use ' +
        (s.x - site(s).x > 0 ? 'Q' : 'E') +
        ' earlier to bring the predicted drift inside ' +
        site(s).width +
        ' m.'
      )
    if (s.outcome === 'Short of the strip')
      return (
        meters(s.range - site(s).range) +
        ' short of the mark. ' +
        (s.v < 105
          ? 'Low airspeed increased sink. Use shorter brake taps and save boost for final.'
          : 'Pull up with S earlier to stretch the glide.')
      )
    if (s.outcome === 'Overshot the strip')
      return (
        'Passed the far end at ' +
        meters(s.h) +
        ' altitude. Pitch down with W while the forecast reads LONG.'
      )
    if (s.outcome === 'Hard landing') {
      if (s.v > 175 || s.v < 70)
        return (
          Math.round(s.v) +
          ' m/s at contact. ' +
          (s.v > 175 ? 'Brake earlier with Space.' : 'Save boost for the approach.') +
          ' Target 70–175 m/s.'
        )
      if (Math.abs(s.bank) > 0.23)
        return (
          'Wings tilted ' +
          Math.round(Math.abs(s.bank) * 57.3) +
          '°. Release bank before the flare to level out.'
        )
      if (Math.abs(s.heading) > 0.14)
        return (
          'Heading off by ' +
          (Math.abs(s.heading) * 57.3).toFixed(1) +
          '°. Tap ' +
          (s.heading > 0 ? 'Q' : 'E') +
          ' to align within 8°.'
        )
      return (
        'Sink ' +
        s.sink.toFixed(1) +
        ' m/s exceeded 6 m/s. ' +
        (s.v < 105 ? 'Add speed earlier with Shift.' : 'Hold S through the final 15 m.')
      )
    }
    return (
      meters(s.x - site(s).x) +
      ' off center  ·  ' +
      meters(s.range - site(s).range) +
      ' from the mark  ·  ' +
      Math.round(s.peak) +
      '% peak heat'
    )
  }
  return {
    squall,
    gapX,
    intensity,
    dryLimit,
    weatherBonus,
    recordKey,
    site,
    kestrel,
    lockRange,
    canDivert,
    divert,
    start,
    drill,
    lessons,
    courses,
    training,
    windAt,
    step,
    slope,
    route,
    dt,
    sampleLimit,
    clamp,
    nextGate,
    fork,
    alternate,
    geometry,
    predict,
    director,
    total,
    nextTry,
    debrief,
  }
})()
if (typeof module !== 'undefined') module.exports = Flight
