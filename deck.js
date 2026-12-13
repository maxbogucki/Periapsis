// Keep all pointer coordinates on the fixed panel. Buffeting only moves the
// outside view, so a turbulent approach cannot pull a switch away from a hand.
const deck = flightControls()
let pointerPilot = false
const glass = $('glass')
const lowMotion = matchMedia('(prefers-reduced-motion: reduce)')
function releaseDeck() {
  deck.clear()
  glass.style.cursor = ''
}
function deckAction(name) {
  if (name === 'divert' && Flight.divert(s)) chime(s.island ? [659, 988] : [988, 659])
  if (name === 'pause') panel('paused')
  if (name === 'view') {
    releaseDeck()
    cam = !cam
  }
  if (name === 'survey' && !s.relief && Flight.nextGate(s)) {
    s.tracking = !s.tracking
    s.detour = false
    chime(s.tracking ? [440, 660] : [330])
  }
  if (name === 'fork' && s.tracking && Flight.fork(s)) {
    s.detour = !s.detour
    chime(s.detour ? [554, 830, 1108] : [660, 440])
  }
  if (name === 'guide') {
    visual = !visual
    chime(visual ? [440, 330] : [330, 440])
  }
}
function available(name) {
  if (name === 'survey') return !s.relief && !!Flight.nextGate(s)
  if (name === 'fork') return s.tracking && !!Flight.fork(s)
  if (name === 'boost') return s.fuel > 0
  return !!name
}
let lastDivertTap = -Infinity
function overDivert(e) {
  const box = divertBox()
  return (
    Flight.canDivert(s) &&
    e.clientX >= box.x &&
    e.clientX <= box.x + box.w &&
    e.clientY >= box.y &&
    e.clientY <= box.y + box.h
  )
}
glass.addEventListener('pointerdown', (e) => {
  if ((s.manual && !s.cleared) || mode !== 'flight' || e.button !== 0) return
  if (overDivert(e)) {
    if (e.timeStamp - lastDivertTap < 280) return
    lastDivertTap = e.timeStamp
    e.preventDefault()
    deckAction('divert')
    return
  }
  const name = deck.zone(e.clientX, e.clientY, W, H, cam)
  if (!available(name)) return
  // Acquire capture before arming a held control. A cancelled pointer may
  // already be inactive by the time the canvas handles its down event.
  try {
    glass.setPointerCapture(e.pointerId)
  } catch {
    return
  }
  if (!deck.press(e.pointerId, name, e.clientX, e.clientY, W, H)) return
  e.preventDefault()
  if (['stick', 'brake', 'boost', 'view', 'axis'].includes(name)) pointerPilot = true
  if (name === 'stick') glass.style.cursor = 'grabbing'
  else if (name !== 'pause') mix?.click((e.clientX / W) * 2 - 1)
  deckAction(name)
})
glass.addEventListener('pointermove', (e) => {
  if (mode !== 'flight' || (s.manual && !s.cleared)) return
  if (!(e.buttons & 1) && e.pointerType === 'mouse') deck.release(e.pointerId)
  deck.move(e.pointerId, e.clientX, e.clientY)
  const name = deck.zone(e.clientX, e.clientY, W, H, cam)
  glass.style.cursor = deck.stick
    ? 'grabbing'
    : overDivert(e)
      ? 'pointer'
      : !available(name)
        ? ''
        : name === 'stick'
          ? 'grab'
          : 'pointer'
})
for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'])
  glass.addEventListener(kind, (e) => {
    deck.release(e.pointerId)
    glass.style.cursor = ''
  })
addEventListener('resize', releaseDeck)
function panelFace(x, y, w, h, top, bottom, r = 4) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  c.fillStyle = g
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function deckKey(r, text, lit = false, disabled = false, tint = mint) {
  const { x, y, w, h } = r
  panelFace(x, y, w, h, '#010409', '#445267')
  const base = y + (lit ? 4 : 2)
  panelFace(x + 2, base, w - 4, h - 6, lit ? '#0b1823' : '#415062', '#101b29', 3)
  line(
    disabled ? '#394455' : lit ? tint : '#738394',
    x + w * 0.23,
    base + h * 0.16,
    x + w * 0.77,
    base + h * 0.16,
    lit ? 3 : 1.2,
  )
  c.save()
  if (lit) {
    c.shadowColor = tint
    c.shadowBlur = 8
  }
  label(
    text,
    x + w / 2,
    base + h * 0.59,
    clamp(Math.min(h * 0.32, w * 0.19), 8, 15),
    disabled ? '#7990a5' : lit ? tint : '#e0e8f2',
  )
  c.restore()
}
function shifter(r, name, lit, tint, amount) {
  const { x, y, w, h } = r
  panelFace(x, y, w, h, '#02060b', '#293649')
  const mid = x + w / 2
  line('#020711', mid, y + h * 0.15, mid, y + h * 0.68, w * 0.24)
  for (let j = 0; j <= 4; j++) {
    const v = y + h * (0.14 + 0.125 * j)
    for (const side of [-1, 1]) line('#748399', mid + side * w * 0.22, v, mid + side * w * 0.34, v, 1)
  }
  const top = y + h * (0.49 - 0.42 * amount)
  panelFace(x + 3, top, w - 6, h * 0.29, lit ? tint : '#acbcd0', lit ? '#543629' : '#364559')
  for (let i = 0; i < 3; i++)
    line(
      '#08101c9c',
      x + w * 0.24,
      top + h * (0.08 + 0.065 * i),
      x + w * 0.76,
      top + h * (0.08 + 0.065 * i),
      1.4,
    )
  label(name, mid, y + h * 0.925, clamp(w * 0.15, 8, 14), tint)
}
function deckStick(r) {
  const { x, y, w, h } = r
  panelFace(x, y, w, h, '#02060c', '#344358', 8)
  const mid = x + w * 0.5,
    cy = y + h * 0.43
  const rad = Math.min(w * 0.27, h * 0.36)
  const key = clamp(w * 0.095, 8, 13)
  c.save()
  c.translate(mid, cy)
  for (let i = 4; i >= 1; i--) {
    c.beginPath()
    c.arc(0, 0, (rad * i) / 4, 0, Math.PI * 2)
    c.fillStyle = i % 2 ? '#182332' : '#0b111e'
    c.fill()
    c.strokeStyle = '#445160'
    c.lineWidth = 1
    c.stroke()
  }
  const dx = clamp(s.stickX + s.rollInput, -1, 1) * rad * 0.71,
    dy = s.stickY * rad * 0.62
  line('#04070e', 0, 2, dx, dy, rad * 0.68)
  line('#616f82', 0, 0, dx, dy, rad * 0.38)
  const rr = rad * 0.42
  panelFace(dx - rr, dy - rr, 2 * rr, 2 * rr, '#99abc0', '#253343', rr * 0.65)
  line(coral, dx - rr * 0.55, dy, dx + rr * 0.55, dy, 3)
  c.restore()
  label(mode === 'replay' ? 'STICK' : 'DRAG', mid, y + h * 0.94, key, deck.stick ? mint : 'white')
}
function paintDeck() {
  const r = deckLayout(W, H),
    f = clamp(U * 0.018, 9, 15)
  const bezel = c.createLinearGradient(0, H * 0.8, 0, H)
  bezel.addColorStop(0, '#546479')
  bezel.addColorStop(0.22, '#172638')
  bezel.addColorStop(1, '#050914')
  c.fillStyle = bezel
  c.fillRect(0, H * 0.82, W, H * 0.18)
  panelFace(W * 0.35, H * 0.828, W * 0.3, H * 0.083, '#000511', '#0f2330')
  const yaw = (s.heading * 180) / Math.PI
  // The index stays fixed while the scale moves underneath. A mint
  // diamond shows ground track relative to the orange nose index.
  c.save()
  c.beginPath()
  c.rect(W * 0.35, H * 0.828, W * 0.3, H * 0.083)
  c.clip()
  for (let i = Math.floor(yaw) - 20; i <= Math.ceil(yaw) + 20; i++) {
    const x = W * (0.5 + (i - yaw) * 0.008)
    const major = i % 5 === 0
    line(major ? mint : '#507485', x, H * 0.834, x, H * (major ? 0.851 : 0.843), major ? 1.5 : 1)
    if (major) label(String((i + 360) % 360).padStart(3, '0'), x, H * 0.883, f, mint)
  }
  const track = Math.atan2(s.v * Math.sin(s.heading) + s.wind, s.v * Math.cos(s.heading))
  const tx = W * (0.5 + (((track - s.heading) * 180) / Math.PI) * 0.008)
  const ty = H * 0.845
  polygon(mint, [tx, ty - 5], [tx + 5, ty], [tx, ty + 5], [tx - 5, ty])
  polygon(coral, [W * 0.5 - 5, H * 0.908], [W * 0.5, H * 0.89], [W * 0.5 + 5, H * 0.908])
  c.restore()
  shifter(r.brake, 'BRAKE', s.brake > 0.1, coral, s.brake)
  shifter(r.boost, s.fuel ? 'BOOST' : 'EMPTY', s.thrust, mint, Number(s.thrust))
  deckStick(r.stick)
  if (mode === 'replay') {
    const captions = [
      ['PITCH', s.stickY],
      ['YAW', s.stickX],
      ['ROLL', s.rollInput],
    ]
    captions.forEach(([name, v], i) => {
      const x = W * (0.4 + 0.1 * i)
      label(name, x, H * 0.945, f * 0.82, mint)
      line('#536c7e', x - W * 0.042, H * 0.966, x + W * 0.042, H * 0.966, 3)
      line(coral, x, H * 0.966, x + W * 0.042 * v, H * 0.966, 4)
    })
    return
  }
  deckKey(r.axis, deck.bankMode ? 'BANK' : 'YAW', deck.bankMode)
  deckKey(r.guide, visual ? 'VISUAL' : 'GUIDE', !visual)
  deckKey(r.survey, 'SURVEY', s.tracking && !s.island, !available('survey'), gold)
  deckKey(r.fork, 'FORK', s.detour, !available('fork'), '#e7abff')
  deckKey(r.view, 'CHASE')
  deckKey(r.pause, 'PAUSE')
  const p = deck.stick
  if (p && p.y < H * 0.82) {
    const x = p.x + clamp(p.dx, -p.travel, p.travel),
      y = p.y + clamp(p.dy, -p.travel, p.travel)
    c.save()
    c.globalAlpha = 0.65
    line(mint, p.x, p.y, x, y, 2)
    for (const [a, b, r] of [
      [p.x, p.y, 13],
      [x, y, 7],
    ]) {
      c.beginPath()
      c.arc(a, b, r, 0, Math.PI * 2)
      c.strokeStyle = mint
      c.stroke()
    }
    c.restore()
  }
}

// Layered canopy spars, recessed fasteners and a narrow band of light from
// the atmosphere. The middle of the windscreen stays clear for the runway.
function canopy() {
  const sun = s.night ? '#60ccff' : '#ffbc7a'
  const rim = s.heat > 55 ? '#ff6739' : sun
  for (const side of [-1, 1]) {
    c.save()
    c.translate(W / 2, H)
    c.scale(side, 1)
    const x = W * 0.331,
      y = -H * 0.18,
      dx = W * 0.19,
      dy = -H * 0.64
    const shade = c.createLinearGradient(x, 0, W * 0.5, 0)
    shade.addColorStop(0, '#040811')
    shade.addColorStop(0.7, '#0e1c2c')
    shade.addColorStop(1, '#020711')
    polygon(shade, [x, y], [x + dx, y + dy], [W * 0.55, 0], [x, 0])
    c.save()
    c.translate(x, y)
    c.rotate(Math.atan2(dy, dx))
    const len = Math.hypot(dx, dy)
    const rib = U * 0.041
    const metal = c.createLinearGradient(0, -rib * 0.5, 0, rib * 0.55)
    for (const [v, color] of [
      [0, rim],
      [0.06, '#4e6177'],
      [0.18, '#202e40'],
      [0.32, '#0b111b'],
      [0.5, '#384455'],
      [0.63, '#141e2b'],
      [1, '#030713'],
    ])
      metal.addColorStop(v, color)
    c.fillStyle = metal
    c.fillRect(0, -rib * 0.5, len, rib * 1.05)
    for (let i = 1; i <= 5; i++) {
      const at = (len * i) / 6
      for (const [radius, tint] of [
        [0.134, '#060b11'],
        [0.077, '#607287'],
      ]) {
        c.beginPath()
        c.arc(at, 0, rib * radius, 0, Math.PI * 2)
        c.fillStyle = tint
        c.fill()
      }
      line('#192633', at - 1.5, 1, at + 1.5, -1)
    }
    const reflection = c.createLinearGradient(0, -rib * 0.5, 0, -rib * 3.8)
    reflection.addColorStop(0, rim + '21')
    reflection.addColorStop(1, rim + '00')
    c.fillStyle = reflection
    c.fillRect(0, -rib * 3.8, len, rib * 3.3)
    c.restore()
    polygon('#121c29', [0, -H * 0.157], [W * 0.28, -H * 0.2], [W * 0.5, -H * 0.19], [W * 0.5, 0], [0, 0])
    line('#8297a8', 0, -H * 0.157, W * 0.28, -H * 0.2, 2)
    line(rim + '94', W * 0.28, -H * 0.2, W * 0.5, -H * 0.19, 1.5)
    for (let i = 0; i < 8; i++) {
      const vx = W * (0.305 + i * 0.013)
      line('#050a10', vx, -H * 0.194 + i * H * 0.0006, vx + 4, -H * 0.181, 4)
    }
    c.restore()
  }
}
