const $ = id => document.getElementById(id)
const tr = text => (set.lang || navigator.language).startsWith('vi') && VI[text] || text
const set = { theme: '', bg: '', shuffle: false, parallax: true, dim: 55, blur: 2, font: 15, intro: 'theme', introfile: '', lang: '' }  // lang: 'vi' or 'en', only in settings.json; empty: as Windows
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

function showBackground(name) {
  const { pictures, background = pictures[0] } = themes[theme()]
  if (!pictures.includes(name)) name = background
  for (const b of $('gallery').children) b.setAttribute('aria-pressed', b.dataset.name === name)
  if (!name) return $('bg').replaceChildren()  // a theme without pictures: only its colours
  const src = url(name)
  if ($('bg').lastElementChild?.getAttribute('src') === src) return
  const el = picture(name, src)
  el.autoplay = true
  el.onload = el.onloadeddata = () => {  // fade over the old one, then drop it
    el.classList.add('on')
    setTimeout(() => { while (el.previousElementSibling) el.previousElementSibling.remove() }, 900)
  }
  el.onerror = () => el.remove()
  $('bg').append(el)
}

function fillGallery() {
  $('gallery').replaceChildren(...themes[theme()].pictures.map(name => {
    const b = document.createElement('button')
    b.type = 'button'
    b.title = name
    b.dataset.name = name
    b.append(picture(name, url(name)))
    b.onclick = () => change('bg', name)
    return b
  }))
}

function look() {
  const c = themes[shown = theme()], root = document.documentElement.style
  root.setProperty('--tint', [1, 3, 5].map(i => parseInt(c.bg.slice(i, i + 2), 16)).join(' '))
  root.setProperty('--dim', Math.max(set.dim, c.dim || 0) / 100)  // a light theme needs a least amount of paper under the text
  root.setProperty('--blur', set.blur + 'px')
  root.setProperty('--accent', c.accent)
  root.setProperty('--fg', c.light ? c.fg : '#f4f6ff')
  document.documentElement.classList.toggle('light', !!c.light)
  const names = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
  const ansi = c.ansi.map((v, i) => [i < 8 ? names[i] : 'bright' + names[i - 8][0].toUpperCase() + names[i - 8].slice(1), v])
  // clear, but not black: the WebGL renderer fills link cells with this colour and drops the 00
  colours = { ...Object.fromEntries(ansi), background: c.bg + '00', foreground: c.fg, cursor: c.accent, selectionBackground: c.accent + '66' }
  for (const p of allPanes()) {
    p.term.options.theme = colours
    p.term.options.minimumContrastRatio = contrast()
    p.term.options.fontSize = +set.font
    fit(p)
  }
  $('bg').style.background = `radial-gradient(${c.bg_center}, ${c.bg})`
  showBackground(set.bg)
}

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
  if (!set.shuffle) return
  const names = [...$('gallery').children].map(b => b.dataset.name).filter(n => url(n) !== $('bg').lastElementChild?.getAttribute('src'))
  if (names.length) showBackground(names[Math.floor(Math.random() * names.length)])
}, 600000)
setInterval(() => { if (shown && shown !== theme()) { fillGallery(); look() } }, 60000)  // day turns to night

// ---- settings panel

function togglePanel(open = $('panel').hidden) {
  $('panel').hidden = !open
  $('gear').setAttribute('aria-expanded', open)
  if (open) $('panel').elements.theme.focus()
  else pane()?.term.focus()
}
function change(key, value) {
  if (value === 'file' && !set.introfile) return pick('intro')
  set[key] = value
  if (key === 'theme') set.bg = ''  // each theme brings its own background
  if (key === 'theme') fillGallery()
  look()
  api.save(set)
  if (key === 'theme') playIntro()
}
async function pick(kind) {
  const name = await api.pick(kind, theme())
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
function shift(by) {  // change places with the next / previous pane
  const list = current.panes, i = list.indexOf(pane()), j = (i + by + list.length) % list.length
  ;[list[i], list[j]] = [list[j], list[i]]
  arrange(current)
}

const tabName = (t, i) => `${i + 1}: ${t.active.title}${t.panes.length > 1 ? ` (${t.panes.length}${tr(' panes)')}` : ''}`
function drawBar() {
  $('bar').hidden = tabs.length < 2
  $('bar').replaceChildren(...tabs.map((t, i) => {
    const b = document.createElement('button')
    b.textContent = tabName(t, i)
    b.setAttribute('aria-selected', t === current)
    b.onclick = () => focusTab(t)
    return b
  }))
  api.title(pane().title)
}

function focusTab(tab) {
  current = tab
  for (const t of tabs) t.el.hidden = t !== tab
  focusPane(tab.active)
}
function focusPane(p) {
  p.tab.active = p
  arrange(p.tab)
  drawBar()
  p.term.focus()
}

function makeTab() {
  const tab = { el: document.createElement('section'), panes: [], active: null, layout: 'tall', zoom: false }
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
  const p = { id: ++lastId, tab: current, el: document.createElement('div'), title: 'PowerShell', folder, unsent: '', sending: false }
  p.el.className = 'pane'
  const box = document.createElement('div')
  box.className = 'term'
  p.el.append(box)
  p.el.onclick = () => { if (p.size) focusPane(p) }  // a miniature
  p.tab.el.append(p.el)
  p.tab.panes.push(p)

  const term = p.term = new Terminal({ allowTransparency: true, allowProposedApi: true, cursorBlink: true, scrollback: 10000,
    fontFamily: '"Cascadia Mono", Consolas, "Segoe UI Symbol", monospace', fontSize: +set.font, theme: colours, minimumContrastRatio: contrast(),
    windowsPty: { backend: 'conpty', buildNumber: 22621 }, linkHandler: { activate: (e, link) => api.open(link) } })
  p.fit = new FitAddon.FitAddon()
  term.loadAddon(p.fit)
  term.loadAddon(new Unicode11Addon.Unicode11Addon())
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
  focusPane(p)
  fit(p)

  await api.start(p.id, term.cols, term.rows, folder)
  term.onData(d => send(p, d))
  term.onResize(s => api.resize(p.id, s.cols, s.rows))
  let timer
  new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => fit(p), 50) }).observe(box)
}

function takeOut(p) {  // out of its tab; an empty tab goes too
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
  KeyF: [() => shift(1), 'F  B', 'swap with the next / previous pane'],
  KeyB: [() => shift(-1)],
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
  F1: [() => { togglePanel(true); $('shortcuts').open = true; $('shortcuts').scrollIntoView() }, 'F1', 'show this list'],
  KeyC: [() => document.execCommand('copy')],
  KeyV: [null],  // the browser pastes
  ArrowUp: [() => pane().term.scrollLines(-1)],  // like the mouse wheel
  ArrowDown: [() => pane().term.scrollLines(1)],
  PageUp: [() => pane().term.scrollPages(-1)],
  PageDown: [() => pane().term.scrollPages(1)],
  Home: [() => pane().term.scrollToTop()],
  End: [() => pane().term.scrollToBottom()],
}
const GROUPS = { Enter: 'Panes', KeyT: 'Tabs, windows', Equal: 'Other' }  // heading before this key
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

function translate() {  // the page is written in English
  for (const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); nodes.nextNode();) {
    const text = nodes.currentNode.data.trim()
    if (text) nodes.currentNode.data = nodes.currentNode.data.replace(text, tr(text))
  }
  $('gear').title = tr($('gear').title)
  $('gear').ariaLabel = tr($('gear').ariaLabel)
}

addEventListener('pywebviewready', async () => {
  api = pywebview.api
  const loaded = await api.load()
  Object.assign(set, loaded.settings)
  themes = loaded.themes
  translate()
  for (const name in themes) $('panel').elements.theme.add(new Option(themes[name].name, name))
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
    }
  }
})
