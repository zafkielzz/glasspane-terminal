// What the mouse leaves behind, drawn on #mouse under the glass. A theme picks its effects and their colours in
// theme.json: "mouse": {"ripple": "#e2f5ff"}. Every effect leaves a mark each `every` pixels that lives `life` ms;
// draw(g, mark, age) gets the canvas moved to the mark and its age from 0 to 1.
const EFFECTS = {
  ink: {  // soft blots that spread and dry
    every: 9, life: 1500,
    add: (m, speed) => ({ x: m.x + (Math.random() - .5) * 7, y: m.y + (Math.random() - .5) * 7, turn: Math.random() * 7,
      size: (15 + 13 * Math.exp(-speed * 1.5)) * (.7 + Math.random() * .6), shape: blot(m.colour) }),  // a fast stroke is thinner
    draw(g, m, age) {
      const r = m.size * (1 + 1.3 * Math.sqrt(age))
      g.globalAlpha = .5 * (1 - age) ** 1.6
      g.rotate(m.turn)
      g.drawImage(m.shape, -r, -r, 2 * r, 2 * r)
    },
  },
  ripple: {  // rings on water, seen at an angle
    every: 48, life: 1900,
    add: () => ({ size: 34 + Math.random() * 26 }),
    draw(g, m, age) {
      for (const late of [0, .18, .36]) {
        const a = (age - late) / (1 - late), r = m.size * Math.sqrt(Math.max(a, 0))
        if (a <= 0) continue
        g.globalAlpha = .6 * (1 - a) ** 1.5 * (1 - late)
        g.lineWidth = 1.6 - a
        g.beginPath()
        g.ellipse(0, 0, r, r * .42, 0, 0, 7)
        g.stroke()
      }
    },
  },
  star: {  // glints beside the path
    every: 70, life: 1500,
    add: m => ({ x: m.x + (Math.random() - .5) * 70, y: m.y + (Math.random() - .5) * 50, size: 4 + Math.random() * 6 }),
    draw(g, m, age) {
      const r = m.size * Math.sin(age * Math.PI)
      g.globalAlpha = .9 * Math.sin(age * Math.PI)
      g.beginPath()
      for (let i = 0; i < 8; i++) { const d = i % 2 ? r * .16 : r; g.lineTo(Math.cos(i * Math.PI / 4) * d, Math.sin(i * Math.PI / 4) * d) }
      g.fill()
    },
  },
  spark: {  // thin lightning along the path, only for a quick flick
    every: 55, life: 380, speed: 1.3,
    add(m) {
      const dx = m.fromX - m.x, dy = m.fromY - m.y, bolt = (dx, dy, n, wild) => Array.from({ length: n + 1 }, (_, i) => {
        const off = i % n ? (Math.random() - .5) * wild : 0  // both ends stay in place, so the pieces join
        return [dx * i / n - dy * off, dy * i / n + dx * off]
      })
      const side = Math.random() < .5 ? 1 : -1
      return { bolts: [bolt(dx, dy, 5, .45), bolt((dx - dy * side) * .5, (dy + dx * side) * .5, 4, .6)] }
    },
    draw(g, m, age) {
      for (const [width, alpha] of [[11, .2], [4.5, .3], [1.9, 1]]) {  // glow, then the bolt
        g.lineWidth = width
        g.globalAlpha = alpha * (1 - age) ** 1.5
        for (const bolt of m.bolts) { g.beginPath(); for (const [x, y] of bolt) g.lineTo(x, y); g.stroke() }
      }
    },
  },
  ember: {  // glowing bits that rise and go out
    every: 14, life: 1700,
    add: () => ({ up: 40 + Math.random() * 80, sway: Math.random() * 7, size: 1.6 + Math.random() * 2.4 }),
    draw(g, m, age) {
      g.translate(Math.sin(m.sway + age * 5) * 12 * age, -m.up * age)
      for (const [size, alpha] of [[4.5, .13], [2.4, .28], [1, 1]]) {
        g.globalAlpha = alpha * (1 - age) * (.75 + .25 * Math.sin(age * 40 + m.sway))
        g.beginPath()
        g.arc(0, 0, m.size * size * (1 - age * .5), 0, 7)
        g.fill()
      }
    },
  },
}

const blots = {}
function blot(colour) {  // a feathered shape: many faint circles around a middle; four per colour
  blots[colour] ??= [0, 1, 2, 3].map(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 7, d = Math.random() ** 1.5 * 40, r = 6 + Math.random() * 16
      const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, soft = g.createRadialGradient(x, y, 0, x, y, r)
      soft.addColorStop(0, colour + '48')
      soft.addColorStop(1, colour + '00')
      g.fillStyle = soft
      g.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    return c
  })
  return blots[colour][Math.floor(Math.random() * 4)]
}

let marks = [], last = {}, seen = 0  // last: where each effect left its last mark; seen: when the mouse last moved
const still = matchMedia('(prefers-reduced-motion: reduce)')

function mouseEffects(effects = {}, x, y, sweep = 0) {  // sweep: ms from the first mark of this step to the last
  const now = performance.now()
  if (still.matches || now - seen > 200) last = {}  // after a pause a new path starts
  seen = now
  if (still.matches) return
  for (const [name, colour] of Object.entries(effects)) {
    const effect = EFFECTS[name], from = last[name] ??= { x, y, now }
    const dx = x - from.x, dy = y - from.y, far = Math.hypot(dx, dy), steps = Math.min(Math.floor(far / effect?.every), 40)
    if (!(steps > 0)) continue
    const speed = far / Math.max(now - from.now, 1)  // pixels per ms
    last[name] = { x, y, now }
    if (speed < (effect.speed || 0)) continue
    for (let i = 1; i <= steps; i++) {
      const m = { name, colour, born: now + sweep * i / steps, x: from.x + dx * i / steps, y: from.y + dy * i / steps, fromX: from.x + dx * (i - 1) / steps, fromY: from.y + dy * (i - 1) / steps }
      if (!marks.length) requestAnimationFrame(drawMarks)
      marks.push(Object.assign(m, effect.add(m, speed)))
    }
  }
  marks = marks.slice(-300)
}

function burst(effects, x, toX, y) {  // a quick stroke nobody drew, along a line of the window: a command has failed
  seen = 0
  mouseEffects(effects, x, y)
  mouseEffects(effects, toX, y, 350)
  seen = 0  // the mouse does not go on from here
}

function drawMarks(now) {
  const c = $('mouse'), g = c.getContext('2d'), sharp = devicePixelRatio, w = Math.round(innerWidth * sharp), h = Math.round(innerHeight * sharp)
  if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h })
  g.clearRect(0, 0, w, h)
  marks = marks.filter(m => now - m.born < EFFECTS[m.name].life)
  for (const m of marks) {
    if (now < m.born) continue
    g.setTransform(sharp, 0, 0, sharp, m.x * sharp, m.y * sharp)
    g.fillStyle = g.strokeStyle = m.colour
    EFFECTS[m.name].draw(g, m, Math.max(now - m.born, 0) / EFFECTS[m.name].life)
  }
  g.resetTransform()
  if (marks.length) requestAnimationFrame(drawMarks)
}
