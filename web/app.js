const $ = id => document.getElementById(id)
const tr = text => (set.lang || navigator.language).startsWith('vi') && VI[text] || text
const set = { theme: '', bg: '', shuffle: false, parallax: true, rain: false, away: true, sound: 0, dim: 55, blur: 2, ink: '', edge: true, font: 15, fontname: '', shell: '', intro: 'theme', introfile: '', lang: '' }  // ink: the text colour, empty: of the theme; lang: 'vi' or 'en', only in settings.json; empty: as Windows
let api, themes, shown, colours  // shown: the theme on the screen; themes: theme.json of each + its pictures; colours: the xterm.js theme

// ---- look: theme, background, start animation

function theme() {
  const name = themes[set.theme] ? set.theme : Object.keys(themes).find(n => !themes[n].day), { day, night } = themes[name], h = new Date().getHours()
  return !day ? name : h >= 21 || h < 6 ? night : day  // a theme with only `day` and `night` names two others
}
const isVideo = name => /\.(mp4|webm)$/i.test(name)
const url = name => `themes/${theme()}/${encodeURIComponent(name)}`

function picture(name, src) {
  const el = document.createElement(isVideo(name) ? 'video' : 'img')
  if (isVideo(name)) Object.assign(el, { muted: true, loop: true })
  el.src = src
  return el
}

const ready = el => el?.tagName === 'VIDEO' ? el.readyState > 1 : el?.complete && el.naturalWidth  // has something to draw
function drop(el) {  // a video without a source gives its decoder and its file back at once, not some day
  el.removeAttribute('src')
  el.load?.()
  el.remove()
}

const sound = video => Object.assign(video, { muted: !+set.sound, volume: set.sound / 100 })  // of the background; a picture does not mind

function showBackground(name) {
  const { pictures, background = pictures[0] } = themes[theme()]
  if (set.bg === 'off') name = ''
  else if (!pictures.includes(name)) name = background
  for (const b of $('gallery').querySelectorAll('[data-name]')) b.setAttribute('aria-pressed', b.dataset.name === (name || 'off'))
  if (!name) return [...$('bg').children].forEach(drop)  // turned off, or a theme without pictures: only its colours
  const src = url(name)
  if ($('bg').lastElementChild?.getAttribute('src') === src) return
  const el = picture(name, src)
  el.autoplay = true
  sound(el)
  el.onload = el.onloadeddata = () => {  // fade over the old one, then drop it
    el.classList.add('on')
    suggest()
    setTimeout(() => { while (el.previousElementSibling) drop(el.previousElementSibling) }, 900)
  }
  el.onerror = () => el.remove()
  $('bg').append(el)
}

function fillGallery() {  // empty while the panel is closed: every video in it holds a decoder and its pictures
  $('gallery').querySelectorAll('img, video').forEach(drop)
  const { pictures, background, idle } = themes[theme()], src = $('bg').lastElementChild?.getAttribute('src')
  $('gallery').replaceChildren(...($('panel').hidden ? [] : pictures).map(name => {
    const box = document.createElement('div'), b = document.createElement('button')
    b.type = 'button'
    b.title = name
    b.dataset.name = name
    b.setAttribute('aria-pressed', url(name) === src)
    b.append(picture(name, url(name)))
    b.onclick = () => change('bg', name)
    box.append(b)
    if (name === background || name === idle) return box  // theme.json names these two
    const x = Object.assign(document.createElement('button'), { type: 'button', className: 'delete', textContent: '×', title: tr('Delete'), ariaLabel: `${tr('Delete')} ${name}` })
    x.onclick = () => removePicture(name)
    box.append(x)
    return box
  }))
  if (!$('gallery').children.length) return
  const off = Object.assign(document.createElement('button'), { type: 'button', textContent: tr('Off'), onclick: () => change('bg', 'off') })
  off.dataset.name = 'off'
  off.setAttribute('aria-pressed', set.bg === 'off')
  $('gallery').prepend(off)
}
async function removePicture(name) {
  const folder = theme(), { pictures } = themes[folder], src = url(name)
  pictures.splice(pictures.indexOf(name), 1)
  if (set.bg === name) set.bg = ''
  for (const el of $('bg').children) if (el.getAttribute('src') === src) drop(el)  // Windows does not delete a file somebody reads
  fillGallery()
  change('bg', set.bg)
  if (await api.remove(folder, name)) return toast('Moved to the recycle bin')
  pictures.push(name)
  fillGallery()
  toast('This file cannot be deleted')
}

function look() {
  const c = themes[shown = theme()], root = document.documentElement.style
  root.setProperty('--tint', [1, 3, 5].map(i => parseInt(c.bg.slice(i, i + 2), 16)).join(' '))
  root.setProperty('--dim', Math.max(set.dim, c.dim || 0) / 100)  // a light theme needs a least amount of paper under the text
  root.setProperty('--blur', set.blur + 'px')
  root.setProperty('--accent', c.accent)
  root.setProperty('--fail', c.ansi[9])
  root.setProperty('--fg', c.light ? c.fg : '#f4f6ff')
  document.documentElement.classList.toggle('light', !!c.light)
  document.documentElement.classList.toggle('away', set.away)
  document.documentElement.classList.toggle('edge', set.edge)
  rain(set.rain)
  for (const el of $('bg').children) sound(el)
  const names = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
  const ansi = c.ansi.map((v, i) => [i < 8 ? names[i] : 'bright' + names[i - 8][0].toUpperCase() + names[i - 8].slice(1), v])
  // clear, but not black: the WebGL renderer fills link cells with this colour and drops the 00
  colours = { ...Object.fromEntries(ansi), background: c.bg + '00', foreground: set.ink || c.fg, cursor: c.accent, selectionBackground: c.accent + '66' }
  $('panel').elements.ink.value = set.ink || c.fg
  for (const p of allPanes()) {
    p.term.options.theme = colours
    p.term.options.minimumContrastRatio = contrast()
    p.term.options.fontSize = +set.font
    p.term.options.fontFamily = fontFamily()
    fit(p)
  }
  $('bg').style.background = `radial-gradient(${c.bg_center}, ${c.bg})`
  showBackground(set.bg)
}

const fontFamily = () => `"${set.fontname.replaceAll('"', '')}", "Cascadia Mono", Consolas, "Segoe UI Symbol", monospace`  // a name nobody has: the next one
const contrast = () => themes[theme()].light ? 4.5 : 1  // programs print colours for a dark terminal: xterm.js darkens them on paper
const playing = () => document.body.classList.contains('playing')
function playIntro() {
  const src = { theme: `themes/${theme()}/intro.webm`, file: set.introfile && encodeURIComponent(set.introfile) }[set.intro]
  if (!src) return endIntro()  // off: show the terminal, hidden while the page loads
  $('intro').hidden = false
  $('intro').src = src
  document.body.classList.add('playing')
}
function endIntro() {
  if (!playing()) return
  document.body.classList.remove('playing')
  setTimeout(() => { if (!playing()) { $('intro').hidden = true; $('intro').removeAttribute('src') } }, 900)  // after the fade
  if ($('panel').hidden) pane()?.term.focus()
}
$('intro').onended = $('intro').onerror = endIntro

addEventListener('mousemove', e => {
  const move = (at, size) => set.parallax ? (0.5 - at / size) * 24 + 'px' : '0px'
  document.documentElement.style.setProperty('--px', move(e.clientX, innerWidth))
  document.documentElement.style.setProperty('--py', move(e.clientY, innerHeight))
  if (themes && !playing()) mouseEffects(themes[theme()].mouse, e.clientX, e.clientY)
})
setInterval(() => {
  if (!set.shuffle || set.bg === 'off' || idle() || document.hidden) return
  const names = themes[theme()].pictures.filter(n => url(n) !== $('bg').lastElementChild?.getAttribute('src'))
  if (names.length) showBackground(names[Math.floor(Math.random() * names.length)])
}, 600000)
setInterval(() => { if (shown && shown !== theme()) { fillGallery(); look() } }, 60000)  // day turns to night

// ---- text colours that stand out from the background: calculated from its pixels, as the glass shows them

function lab([r, g, b]) {  // sRGB to OKLab, where distance is how different two colours look
  ;[r, g, b] = [r, g, b].map(v => (v /= 255) > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92)
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b)
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]
}
function inksFor(el, c, dim) {  // the four best, each of another hue
  const g = small(el, c.bg_center), tint = [1, 3, 5].map(i => parseInt(c.bg.slice(i, i + 2), 16)), px = g.getImageData(0, 0, 64, 36).data, seen = [], found = []
  for (let i = 0; i < px.length; i += 16) seen.push(lab(tint.map((t, k) => t * dim + px[i + k] * (1 - dim))))
  for (let hue = 0; hue < 360; hue += 15) for (const chroma of [.05, .13]) {
    g.fillStyle = `oklch(${c.light ? .35 : .9} ${chroma} ${hue})`  // on the side of the theme: the edge of the text and the colours of programs are made for it
    g.fillRect(0, 0, 1, 1)
    const rgb = [...g.getImageData(0, 0, 1, 1).data.subarray(0, 3)], [l, a, b] = lab(rgb)
    const far = seen.map(p => Math.hypot(p[0] - l, p[1] - a, p[2] - b)).sort((x, y) => x - y)
    found.push({ hue, score: far[Math.floor(far.length / 10)], colour: '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('') })  // how it does in the worst tenth of the picture
  }
  const best = []
  for (const f of found.sort((x, y) => y.score - x.score)) if (best.length < 4 && best.every(b => Math.abs((b.hue - f.hue + 540) % 360 - 180) >= 45)) best.push(f)
  return best
}
function suggest() {
  const el = $('bg').lastElementChild
  if ($('panel').hidden || el && !ready(el)) return  // showBackground() asks again when it is loaded
  $('inks').replaceChildren(...inksFor(el, themes[theme()], getComputedStyle(document.documentElement).getPropertyValue('--dim')).map(({ colour }) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Aa', title: colour, ariaLabel: `${tr('Text colour')} ${colour}` })
    b.style.color = colour
    b.onclick = () => change('ink', colour)
    return b
  }))
}

// ---- a new theme around a picture or video: its colours are read from the picture

function small(el, under = '#000') {  // a picture, a frame of a video or only a colour, on a canvas of 64 x 36
  const g = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d', { willReadFrequently: true })
  g.fillStyle = under
  g.fillRect(0, 0, 64, 36)
  if (el) g.drawImage(el, 0, 0, 64, 36)
  return g
}

// The hue most of the vivid pixels have tints the glass, the text and the accent; red, green... stay themselves.
// shortcut: always light text on dark glass, a bright picture is dimmed by the glass; add "light" by hand, or here when asked for.
function coloursOf(el) {
  const g = small(el), hues = Array(36).fill(0)
  const px = g.getImageData(0, 0, 64, 36).data
  for (let i = 0; i < px.length; i += 4) {
    const [r, gr, b] = px.subarray(i, i + 3), max = Math.max(r, gr, b), d = max - Math.min(r, gr, b)
    if (d) hues[Math.floor((max === r ? (gr - b) / d + 6 : max === gr ? (b - r) / d + 2 : (r - gr) / d + 4) % 6 * 6)] += d * max
  }
  const most = Math.max(...hues), h = hues.indexOf(most) * 10 + 5, vivid = Math.min(1, most / 64 / 36 / 400)  // a grey picture: grey glass
  const tone = (hue, s, l) => (g.fillStyle = `hsl(${hue} ${s}% ${l}%)`, g.fillStyle)  // the canvas answers with #rrggbb
  const six = l => [350, 155, 40, 222, 270, 192].map(hue => tone(hue, 100, l))
  return { bg: tone(h, 42 * vivid, 12), bg_center: tone(h, 42 * vivid, 30), accent: tone(h, 100 * vivid, 82), fg: tone(h, 80 * vivid, 96),
    ansi: [tone(h, 44 * vivid, 20), ...six(79), tone(h, 50 * vivid, 92), tone(h, 38 * vivid, 77), ...six(87), '#ffffff'] }
}

async function newTheme(made) {  // made: { folder, file, name }, from adopt() in webterm.py; the picture is in the folder
  if (!made) return
  const el = picture(made.file, `themes/${made.folder}/${encodeURIComponent(made.file)}`)
  try {
    await new Promise((ok, no) => { el.onload = el.onseeked = ok; el.onerror = no; el.onloadedmetadata = () => { el.currentTime = 1 } })  // a video often starts black
    themes[made.folder] = { name: made.name, background: made.file, ...coloursOf(el) }
  } catch { return toast('This picture or video cannot be read') }
  await api.theme(made.folder, themes[made.folder])
  themes[made.folder].pictures = [made.file]
  $('panel').elements.theme.add(new Option(made.name, made.folder, false, true))
  change('theme', made.folder)
}

// nobody at the keys and nothing printed for five minutes: the glass fades and leaves the background (style.css), and
// the theme may show another picture ("idle" in theme.json), until somebody is back
const idle = () => document.body.classList.contains('idle')
let idleTimer
function awake() {
  if (idle()) showBackground(set.bg)
  document.body.classList.remove('idle')
  clearTimeout(idleTimer)
  idleTimer = setTimeout(() => {
    if (set.bg === 'off') return  // nothing to look at
    document.body.classList.add('idle')
    if (themes[theme()].idle) showBackground(themes[theme()].idle)
  }, 300000)
}
for (const e of ['keydown', 'mousemove', 'mousedown', 'wheel']) addEventListener(e, awake, true)
awake()

// ---- settings panel

function togglePanel(open = $('panel').hidden) {
  $('panel').hidden = !open
  $('gear').setAttribute('aria-expanded', open)
  fillGallery()
  suggest()
  if (open) fillFonts()
  if (open) $('panel').elements.theme.focus()
  else pane()?.term.focus()
}
async function fillFonts() {  // the ones where all letters, those of the language too, are as wide as each other; the rest is no use in a terminal
  const list = $('panel').elements.fontname, g = document.createElement('canvas').getContext('2d')
  if (list.length > 2) return
  const width = (name, text) => (g.font = `40px "${name}", serif`, g.measureText(text).width), ours = tr('Font') === 'Font' ? 'ő' : 'ế'
  for (const name of await api.fonts()) {
    if (name === 'Cascadia Mono' || name === set.fontname || new Set(['i', 'W', ours].map(letter => width(name, letter))).size > 1) continue
    list.add(Object.assign(new Option(name, name), { style: `font-family: "${name}"` }))
  }
}
function change(key, value) {
  if (value === 'file' && !set.introfile) return pick('intro')
  set[key] = value
  if (key === 'theme') set.bg = ''  // each theme brings its own background
  if (key === 'theme') fillGallery()
  look()
  if (key === 'theme' || key === 'dim' || key === 'bg') suggest()
  api.save(set)
  if (key === 'theme') playIntro()
}
async function pick(kind) {
  const name = await api.pick(kind, theme())
  if (kind === 'theme') return newTheme(name)
  if (name && kind === 'intro') { set.introfile = name; change('intro', 'file') }
  else if (name) {
    const { pictures } = themes[theme()]
    if (!pictures.includes(name)) pictures.push(name)
    fillGallery()
    change('bg', name)
  }
  $('panel').elements.intro.value = set.intro  // cancelled: back to what it was
}
$('gear').onclick = () => togglePanel()
$('panel').oninput = e => change(e.target.name, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
$('panel').onsubmit = e => e.preventDefault()
$('panel').onkeydown = e => { if (e.key === 'Escape') togglePanel(false) }
$('ink-theme').onclick = () => change('ink', '')
$('preview').onclick = () => { togglePanel(false); playIntro() }
for (const b of document.querySelectorAll('[data-pick]')) b.onclick = () => pick(b.dataset.pick)

// ---- tabs and panes

const LAYOUTS = { tall: 'main pane on the left', fat: 'main pane on top', grid: 'even grid' }
const tabs = []
let current, lastId = 0
const allPanes = () => tabs.flatMap(t => t.panes)
const pane = () => current?.active

function fit(p) {
  if (p.el.offsetWidth) p.fit.fit()  // not in a hidden tab
}

function arrange(tab) {
  const n = tab.panes.length, many = n > 1, zoom = many && tab.zoom
  if (zoom && !tab.el.offsetWidth) return  // hidden: done when the tab is shown
  const first = { tall: ['gridRow', `1 / span ${n - 1}`], fat: ['gridColumn', '1 / -1'] }[tab.layout]
  tab.el.classList.toggle('many', many)
  tab.el.style.gridTemplateColumns = many ? `repeat(${{ tall: 2, fat: n - 1, grid: Math.ceil(Math.sqrt(n)) }[tab.layout]}, minmax(0, 1fr))` : ''
  for (const p of tab.panes) {
    if (zoom && p !== tab.active) p.size ??= [p.el.offsetWidth, p.el.offsetHeight]
    else p.size = null
  }
  tab.panes.forEach((p, i) => {
    p.el.style.cssText = `order: ${i}`
    if (many && i === 0 && first) p.el.style[first[0]] = first[1]
    p.el.classList.toggle('active', p === tab.active)
    p.el.classList.toggle('mini', !!p.size)
    p.el.dataset.title = `${i + 1}: ${p.title}`
  })
  if (zoom) miniatures(tab)
}

// zoomed: the active pane is large, the others run on as live miniatures on the right. They keep their size
// and are only drawn smaller, so their programs do not have to redraw.
function miniatures(tab) {
  const gap = 8, minis = tab.panes.filter(p => p.size)
  const width = Math.min(220, (tab.el.clientHeight - gap * (minis.length - 1)) / minis.reduce((sum, { size: [w, h] }) => sum + h / w, 0))
  let top = 0
  for (const { el, size: [w, h] } of minis) {
    Object.assign(el.style, { width: w + 'px', height: h + 'px', top: top + 'px', transform: `scale(${width / w})` })
    el.style.setProperty('--unscale', w / width)
    top += h * width / w + gap
  }
  Object.assign(tab.active.el.style, { position: 'absolute', inset: `0 ${width + gap}px 0 0` })
}
addEventListener('resize', () => current && arrange(current))

let toastTimer
function toast(text) {
  $('toast').textContent = tr(text)
  $('toast').classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 1500)
}
function nextLayout() {
  const tab = current, names = Object.keys(LAYOUTS).slice(0, tab.panes.length > 2 ? 3 : 2)  // grid of two = tall
  if (tab.panes.length < 2) return toast('This tab has only one pane (Ctrl+Shift+Enter adds one)')
  if (tab.zoom) tab.zoom = false  // back to the layout from before
  else tab.layout = names[(names.indexOf(tab.layout) + 1) % names.length]
  arrange(tab)
  toast(tr('Layout: ') + tr(LAYOUTS[tab.layout]))
}
function zoom() {
  if (current.panes.length < 2) return toast('This tab has only one pane')
  current.zoom = !current.zoom
  arrange(current)
}
const tabName = (t, i) => `${i + 1}: ${t.active.title}${t.panes.length > 1 ? ` (${t.panes.length}${tr(' panes)')}` : ''}`
function drawBar() {
  $('bar').hidden = tabs.length < 2
  $('bar').replaceChildren(...tabs.map((t, i) => {
    const b = document.createElement('button')
    b.textContent = tabName(t, i)
    b.setAttribute('aria-selected', t === current)
    if (t.news) b.dataset.news = t.news
    b.onclick = () => focusTab(t)
    return b
  }))
  api.title(pane().title)
}

function focusTab(tab) {
  current = tab
  tab.news = ''
  for (const t of tabs) t.el.hidden = t !== tab
  focusPane(tab.active)
}
function focusPane(p) {
  if (finding && finding.p !== p) toggleFind(false)
  p.tab.active = p
  arrange(p.tab)
  drawBar()
  p.term.focus()
}

function makeTab() {
  const tab = { el: document.createElement('section'), panes: [], active: null, layout: 'tall', zoom: false, news: '' }
  tab.el.className = 'tab'
  tabs.push(tab)
  $('tabs').append(tab.el)
  return tab
}
function newTab() {
  const folder = pane()?.folder, tab = current = makeTab()
  for (const t of tabs) t.el.hidden = t !== tab
  newPane(folder)
}

async function newPane(folder = pane()?.folder) {
  const p = { id: ++lastId, tab: current, el: document.createElement('div'), title: set.shell, folder, unsent: '', sending: false }
  p.el.className = 'pane'
  const box = document.createElement('div')
  box.className = 'term'
  p.el.append(box)
  p.el.onclick = () => { if (p.size) focusPane(p) }  // a miniature
  p.tab.el.append(p.el)
  p.tab.panes.push(p)

  const term = p.term = new Terminal({ allowTransparency: true, allowProposedApi: true, cursorBlink: true, scrollback: 10000,
    fontFamily: fontFamily(), fontSize: +set.font, theme: colours, minimumContrastRatio: contrast(),
    windowsPty: { backend: 'conpty', buildNumber: 22621 }, linkHandler: { activate: (e, link) => api.open(link) } })
  p.fit = new FitAddon.FitAddon()
  term.loadAddon(p.fit)
  term.loadAddon(new Unicode11Addon.Unicode11Addon())
  term.loadAddon(p.search = new SearchAddon.SearchAddon())
  p.search.onDidChangeResults(({ resultIndex, resultCount }) => { if (p === finding?.p) found(resultIndex + 1, resultCount) })
  term.onWriteParsed(() => { if (p === finding?.p && finding.claude) readClaude() })
  term.unicode.activeVersion = '11'
  term.open(box)
  try {  // draw the text on the GPU; without it xterm.js falls back to page elements
    const gl = new WebglAddon.WebglAddon()
    gl.onContextLoss(() => gl.dispose())
    term.loadAddon(gl)
  } catch (e) { console.warn(e) }
  term.attachCustomKeyEventHandler(e => keys(e, p))
  term.textarea.addEventListener('focus', () => { if (p.tab.active !== p) focusPane(p) })
  term.onTitleChange(t => {
    p.title = /\.exe$/i.test(t) ? t.split('\\').pop().slice(0, -4) : t || 'Terminal'
    p.el.dataset.title = `${p.tab.panes.indexOf(p) + 1}: ${p.title}`
    if (p === p.tab.active) drawBar()
  })
  // sent by shell-integration.ps1: the current folder
  term.parser.registerOscHandler(9, d => d.startsWith('9;') && !!(p.folder = d.slice(2).replaceAll('"', '')))
  term.parser.registerOscHandler(133, d => { commandMark(p, ...d.split(';')); return true })
  focusPane(p)
  fit(p)

  await api.start(p.id, term.cols, term.rows, folder, set.shell)
  term.onData(d => send(p, d))
  term.onResize(s => api.resize(p.id, s.cols, s.rows))
  let timer
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => fit(p), 50) }).observe(box)
}

// Marks of the shell (OSC 133; shell-integration.ps1 sends them): C, a command starts; D;code, it has ended.
// A failed command gets the theme's mouse effect along its line. A long one that ends where nobody looks is shown too.
const STOPPED = ['130', '-1073741510']  // Ctrl+C is not a failure
function commandMark(p, mark, code) {
  if (mark === 'C') p.began = performance.now()
  if (mark !== 'D') return
  const long = p.began && performance.now() - p.began > 10000, failed = +code && !STOPPED.includes(code)
  p.began = 0
  if (!failed && !(long && (p !== pane() || !document.hasFocus()))) return
  const colour = getComputedStyle(p.el).getPropertyValue(failed ? '--fail' : '--accent')
  p.el.animate([{ borderColor: colour, boxShadow: `inset 0 0 0 2px ${colour}, inset 0 0 70px ${colour}` }, {}], 1400)
  if (p.tab !== current) { p.tab.news = failed ? 'fail' : 'done'; return drawBar() }
  const at = p.el.getBoundingClientRect(), box = p.term.element.getBoundingClientRect()
  if (failed && !playing()) burst(themes[theme()].mouse, at.left + 12, at.right - 12, box.top + (p.term.buffer.active.cursorY + .5) * box.height / p.term.rows)
}

function takeOut(p) {  // out of its tab; an empty tab goes too
  if (finding?.p === p) toggleFind(false)
  const tab = p.tab, i = tab.panes.indexOf(p)
  tab.panes.splice(i, 1)
  p.el.remove()
  if (tab.active === p) tab.active = tab.panes[Math.min(i, tab.panes.length - 1)]
  if (tab.panes.length) return
  tabs.splice(tabs.indexOf(tab), 1)
  tab.el.remove()
}
function removePane(p) {
  const tab = p.tab, at = tabs.indexOf(tab)
  if (!tab.panes.includes(p)) return
  takeOut(p)
  p.term.dispose()
  if (!tabs.length) api.close()
  else if (tab === current) focusTab(tab.panes.length ? tab : tabs[Math.min(at, tabs.length - 1)])
  else { if (tab.panes.length) arrange(tab); drawBar() }
}
function movePane(p, tab = makeTab()) {
  takeOut(p)
  arrange(p.tab)
  p.tab = tab
  tab.panes.push(p)
  tab.el.append(p.el)
  tab.active = p
  focusTab(tab)
}
function chooseTab() {  // "move this pane to ..."
  const p = pane(), others = tabs.filter(t => t !== current)
  const choices = others.map(t => [tabs.indexOf(t) + 1, tabName(t, tabs.indexOf(t)), () => movePane(p, t)])
  if (current.panes.length > 1) choices.push(['T', 'T: new tab', () => movePane(p)])
  if (!choices.length) return toast('This pane already has a tab of its own')
  $('move-to').replaceChildren(...choices.map(([key, label, move]) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = tr(label)
    b.dataset.key = key
    b.onclick = () => { $('move').close(); if (tabs.includes(p.tab)) move() }
    return b
  }))
  $('move').showModal()
}
$('move').onkeydown = e => {
  const all = [...$('move-to').children], by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (by) step(all, document.activeElement, by).focus()
  else all.find(b => b.dataset.key === e.key.toUpperCase())?.click()
}
$('move').onclose = () => pane()?.term.focus()
function closePanes(list) {
  for (const p of [...list]) { api.kill(p.id); removePane(p) }
}

async function send(p, text) {  // one call at a time: pywebview runs every call in its own thread, keys could swap places
  p.unsent += text
  if (p.sending) return
  p.sending = true
  while (p.unsent) {
    const now = p.unsent
    p.unsent = ''
    await api.write(p.id, now)
  }
  p.sending = false
}

// ---- find: Ctrl+F, Ctrl+Shift+F. Typing tells how many places there are, Enter goes to the first, then to the next ones.
// Claude Code keeps its conversation to itself (full screen), so there is nothing here to find in: the same bar works its
// own search with keys instead: Ctrl+O shows the conversation, g goes to the top, / searches, n and N go on.

let finding  // { p: the pane, claude: it is Claude Code, fresh: Enter goes to the first place, turn: counts the texts }
const isClaude = p => p.term.buffer.active.type === 'alternate' && /^(claude$|[✳\u2800-\u28ff] )/.test(p.title)  // the titles it sets: waiting, working
function found(at, count) {
  $('find').elements.count.value = !$('find').elements.text.value ? '' : count ? (finding.fresh || !at ? count + tr(' found') : `${at}/${count}`) : tr('none')
  Object.assign(finding, { at, count })
}
const screen = p => Array.from({ length: p.term.rows }, (_, y) => p.term.buffer.active.getLine(p.term.buffer.active.baseY + y)?.translateToString().trim())
function footer(p) {  // the last line of Claude while it shows its conversation, otherwise ''; the same words higher up are only talk
  const last = screen(p).findLast(l => l) ?? ''
  return /^(⌕|Showing detailed transcript)/.test(last) ? last : ''
}
function readClaude() {
  const line = footer(finding.p), [, at, count] = /(\d+) of (\d+)/.exec(line) ?? []
  if (finding.typed && (count || line.includes('no matches'))) found(+at || 0, +count || 0)
}
async function until(right, ms) {
  for (const end = performance.now() + ms; !right(); await new Promise(r => setTimeout(r, 30))) if (performance.now() > end) return false
  return true
}
async function press(p, key) {  // and wait for an answer on the screen: keys that arrive together count as pasted text
  const was = screen(p).join('\n')
  send(p, key)
  await until(() => screen(p).join('\n') !== was, 800)
}
const claudeDoes = (mine, job) => mine.busy = (mine.busy ?? Promise.resolve()).then(job).catch(console.warn)  // one job after the other

function searchClaude(mine, text) {
  const { p } = mine, turn = mine.turn = (mine.turn ?? 0) + 1, old = () => finding !== mine || turn !== mine.turn
  mine.typed = false
  claudeDoes(mine, async () => {
    if (!old()) await new Promise(r => setTimeout(r, 200))  // the end of a word, not every letter
    if (old()) return
    if (!footer(p)) await press(p, '\x0f')
    if (!await until(() => footer(p), 3000)) return toast('Claude Code does not show its conversation now')  // never a letter into its prompt
    if (footer(p).includes('⌕')) await press(p, '\x1b')
    if (!text || old()) return
    await press(p, 'g')
    await press(p, '/')
    if (!await until(() => footer(p).includes('⌕'), 3000)) return
    send(p, text)
    mine.typed = await until(() => footer(p).includes(text) && /\d of \d|no matches/.test(footer(p)), 5000)
    if (!old()) readClaude()
  })
}
const goInClaude = (mine, by) => claudeDoes(mine, async () => {
  const { p } = mine
  if (finding !== mine || !mine.typed || !mine.count) return
  if (!mine.fresh) return press(p, by < 0 ? 'N' : 'n')
  mine.fresh = false
  await press(p, '\r')
  for (let i = 0; mine.at > 1 && i < 20; i++) await press(p, 'N')  // from the top it finds the first or one a little after it
  if (by < 0) await press(p, 'N')
  readClaude()
})
const leaveClaude = mine => claudeDoes(mine, async () => {  // back to its prompt
  if (footer(mine.p).includes('⌕')) await press(mine.p, '\x1b')
  if (footer(mine.p)) await press(mine.p, '\x0f')
})

function find(by) {  // 1 the next place, -1 the one before, 0 the text has changed
  const c = themes[theme()], text = $('find').elements.text.value, { p, claude, fresh } = finding
  if (!by) $('find').elements.count.value = ''
  if (claude && by) return goInClaude(finding, by)
  finding.fresh = !by
  if (claude) return searchClaude(finding, text)
  const marks = { matchBackground: c.ansi[0], matchBorder: c.ansi[8], matchOverviewRuler: c.accent, activeMatchBackground: c.ansi[0], activeMatchBorder: c.accent, activeMatchColorOverviewRuler: c.accent }
  if (!by || fresh) p.term.clearSelection()  // from the top, or for -1 from the bottom
  p.search[by < 0 ? 'findPrevious' : 'findNext'](text, { decorations: marks }, { noScroll: !by })
}
function toggleFind(open) {
  if (open && finding) return $('find').elements.text.select()
  const was = finding
  finding = open ? { p: pane(), claude: isClaude(pane()), fresh: true } : null
  $('find').hidden = !open
  $('find').elements.count.value = ''
  if (open) { $('find').elements.text.select(); return $('find').elements.text.value && find(0) }
  if (was?.claude) leaveClaude(was)
  else was?.p.search.clearDecorations()
  pane()?.term.focus()
}
$('find').oninput = () => find(0)
$('find').onsubmit = e => e.preventDefault()
$('find').onclick = e => { if (e.target.value === '0') toggleFind(false); else if (e.target.type === 'button') { find(+e.target.value); $('find').elements.text.focus() } }
$('find').onkeydown = e => {
  const by = { Enter: e.shiftKey ? -1 : 1, ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (e.key === 'Escape') toggleFind(false)
  if (!by || e.target.type === 'button' && e.key === 'Enter') return
  e.preventDefault()
  find(by)
}

// ---- keys, the same as in kitty

const step = (list, item, by) => list[(list.indexOf(item) + by + list.length) % list.length]
const fontSize = size => { change('font', Math.max(8, Math.min(32, size))); $('panel').elements.font.value = set.font }
const nextTab = by => focusTab(step(tabs, current, by))
const KEYS = {  // code: [action, label, what it does]; no label: works, but is not in the list
  Enter: [() => newPane(), 'Enter', 'add a pane'],
  KeyW: [() => closePanes([pane()]), 'W', 'close the pane'],
  KeyZ: [() => zoom(), 'Z', 'zoom the pane / back'],
  KeyM: [() => chooseTab(), 'M', 'move the pane to another tab'],
  KeyL: [() => nextLayout(), 'L', 'change the layout'],
  BracketRight: [() => focusPane(step(current.panes, pane(), 1)), ']  [', 'go to the next / previous pane'],
  BracketLeft: [() => focusPane(step(current.panes, pane(), -1))],
  Digit: [null, '1…9', 'go to pane number'],
  KeyT: [() => newTab(), 'T', 'new tab'],
  KeyQ: [() => closePanes(current.panes), 'Q', 'close the tab'],
  ArrowRight: [() => nextTab(1), '→  ←', 'go to the next / previous tab'],
  ArrowLeft: [() => nextTab(-1)],
  KeyN: [() => api.window(pane().folder), 'N', 'new window'],
  Equal: [() => fontSize(+set.font + 1), '+  −', 'larger / smaller text'],
  Minus: [() => fontSize(+set.font - 1)],
  Backspace: [() => fontSize(15), 'Backspace', 'default text size'],
  F11: [() => api.fullscreen(), 'F11', 'full screen'],
  F2: [() => togglePanel(), 'F2', 'settings'],
  F1: [() => { togglePanel(true); $('guide').open = true; $('guide').scrollIntoView() }, 'F1', 'show this list'],
  KeyF: [() => toggleFind(true), 'F', 'find, also in a program that fills the screen'],
  KeyC: [() => document.execCommand('copy'), 'C  V', 'copy / paste'],
  KeyV: [null],  // the browser pastes
  ArrowUp: [() => pane().term.scrollLines(-1), '↑  ↓', 'scroll one line'],  // like the mouse wheel
  ArrowDown: [() => pane().term.scrollLines(1)],
  PageUp: [() => pane().term.scrollPages(-1), 'PgUp  PgDn', 'scroll one page'],
  PageDown: [() => pane().term.scrollPages(1)],
  Home: [() => pane().term.scrollToTop(), 'Home  End', 'to the top / bottom'],
  End: [() => pane().term.scrollToBottom()],
}
const GROUPS = { Enter: 'Panes', KeyT: 'Tabs, windows', Equal: 'Other', KeyF: 'Text' }  // heading before this key
for (const [code, [, label, what]] of Object.entries(KEYS)) {
  const add = (tag, text) => $('keys').append(Object.assign(document.createElement(tag), { textContent: text }))
  if (GROUPS[code]) add('h4', GROUPS[code])
  if (label) { add('dt', label); add('dd', what) }
}

document.addEventListener('keydown', e => {
  if (playing()) {  // any key skips the start animation and goes no further
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) endIntro()
    return
  }
  if ($('move').open) return
  if (e.ctrlKey && !e.altKey && e.key === 'Tab') {
    e.preventDefault()
    e.stopPropagation()
    return nextTab(e.shiftKey ? -1 : 1)
  }
  // Ctrl+F finds; another program that fills the screen (vim, less) gets the key itself: there it is Ctrl+Shift+F
  const printed = pane()?.term.buffer.active.type === 'normal'
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === 'KeyF' && pane() && (printed || isClaude(pane()))) {
    e.preventDefault()
    e.stopPropagation()
    return toggleFind(true)
  }
  if (!e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey) return
  const nth = /^Digit([1-9])$/.exec(e.code)
  const action = nth ? () => current.panes[nth[1] - 1] && focusPane(current.panes[nth[1] - 1]) : KEYS[e.code]?.[0]
  if (action === undefined) return
  e.stopPropagation()
  if (action) { e.preventDefault(); action() }
}, true)

function keys(e, p) {  // the rest goes to xterm.js, except:
  if (e.type !== 'keydown') return true
  if (e.ctrlKey && !e.altKey && e.code === 'KeyV') return false  // the browser pastes, xterm.js handles it
  if (e.ctrlKey && !e.altKey && e.code === 'KeyC' && p.term.hasSelection()) {
    setTimeout(() => p.term.clearSelection())  // the browser copies first
    return false
  }
  if (e.shiftKey && e.key === 'Enter') {  // new line in Claude Code
    e.preventDefault()
    send(p, '\x1b\r')
    return false
  }
  return true
}

// ---- start

for (const e of ['dragover', 'drop']) addEventListener(e, e => e.preventDefault())  // a dropped file must not take the place of the page

function translate() {  // the page is written in English
  for (const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); nodes.nextNode();) {
    const text = nodes.currentNode.data.trim()
    if (text) nodes.currentNode.data = nodes.currentNode.data.replace(text, tr(text))
  }
  for (const el of document.querySelectorAll('[title], [aria-label], [placeholder]')) for (const name of ['title', 'aria-label', 'placeholder']) if (el.hasAttribute(name)) el.setAttribute(name, tr(el.getAttribute(name)))
}

addEventListener('pywebviewready', async () => {
  api = pywebview.api
  const loaded = await api.load()
  Object.assign(set, loaded.settings)
  themes = loaded.themes
  $('workshop').hidden = !loaded.workshop.length
  $('videos').replaceChildren(...loaded.workshop.map(({ title, path, preview }) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.title = title
    b.append(Object.assign(new Image(), { src: preview, loading: 'lazy', alt: title }))
    b.onclick = async () => newTheme(await api.adopt(path, title))
    return b
  }))
  translate()
  for (const name in themes) $('panel').elements.theme.add(new Option(themes[name].name, name))
  for (const name of loaded.shells) $('panel').elements.shell.add(new Option(name))
  set.shell ||= loaded.shells[0]
  if (set.fontname) $('panel').elements.fontname.add(new Option(set.fontname))  // the others when the panel opens
  for (const el of $('panel').elements) {
    if (el.type === 'checkbox') el.checked = set[el.name]
    else if (el.name) el.value = set[el.name]
  }
  fillGallery()
  look()
  playIntro()
  newTab()
  while (true) {
    for (const [id, text] of await api.read()) {
      const p = allPanes().find(p => p.id === id)
      if (!p) continue
      if (text === null) removePane(p)
      else p.term.write(text)
      awake()
    }
  }
})
