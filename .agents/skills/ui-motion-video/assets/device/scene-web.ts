// Ejemplo para productos web: portátil que se abre, clic en la interfaz, navegador por capas y portátil con teléfono.
import { createBrowser } from './browser.ts'
import { areas, color, desktop, drawDesktop, drawMobile, mobile } from './dashboard.ts'
import { createStage, type Key } from './engine.ts'
import { clamp, fonts, io, mix, out } from './motion.ts'
import { createLaptop } from './laptop.ts'
import { createPhone } from './phone.ts'
import { timeline } from './timeline.ts'

const beat = 0.6
const accent = '#a99fff'
const wide = new URLSearchParams(location.search).get('f') !== 'reel'
const { g, W, H, X, Y, add, only, render3D, words, shade, stack } = createStage({ canvas: document.querySelector('canvas')!, wide })

function surface({ width, height }: { width: number; height: number }, scale: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  return { canvas, c }
}
const scale = 2
const page = surface(desktop, scale)
const pocket = surface(mobile, 3)
const laptop = add(createLaptop, page.canvas)
const browser = add(createBrowser({ address: 'tuproducto.com/resumen', title: 'Resumen', dark: false }), page.canvas)
const phone = add(createPhone, pocket.canvas)
const at = (x: number, y: number) => laptop.uv(x * scale, y * scale)
const middle = at(desktop.width / 2, desktop.height / 2)
const cards = (['sales', 'orders', 'visits', 'chart', 'list'] as const).map(name => {
  const { x, y, width, height } = areas[name]
  return browser.panel({ x: x * scale, y: y * scale, width: width * scale, height: height * scale, radius: 18 * scale }, color.page)
})
const title = wide ? { x: X - W * 0.27, y: Y } : { x: X, y: H * 0.15 }
const big = wide ? 150 : 158

/** El portátil se abre y la pantalla se enciende. */
function opening(b: number) {
  only(laptop)
  drawDesktop(page.c, 0)
  page.c.fillStyle = `rgba(3,3,4,${1 - io((b - 1.7) / 1.1)})`
  page.c.fillRect(0, 0, desktop.width, desktop.height)
  const size = wide ? 0.98 : 0.74
  const place: [number, number] = wide ? [0.98, 0.16] : [0, 0.05]
  render3D(time => {
    const t = time / beat
    const angle = mix(4, 112, io((t - 0.2) / 2.6))
    laptop.open(angle)
    // La base queda quieta: la pantalla compensa el giro de la bisagra.
    const pitch = 112 - angle
    laptop.pose(
      [
        [0, [0, -0.72], [place[0], place[1] - 0.72 * size], size, [18 + pitch, wide ? -34 : -24, 0]],
        [3, [0, -0.72], [place[0], place[1] - 0.72 * size], size, [6 + pitch, wide ? -20 : -14, 0]],
        [6, [0, -0.72], [place[0], place[1] - 0.72 * size], size * 1.03, [4 + pitch, wide ? -12 : -8, 0]],
      ],
      t,
    )
  }, b * beat)
  shade(io(b / 0.6))
  words([{ text: 'Todo tu', size: big, font: 'Title' }, { text: 'negocio.', size: big * 1.12, font: 'TitleItalic', color: accent, at: 0.4 * beat }], b * beat - 1.2 * beat, 4 * beat, title)
}

/** Primer plano del control: el clic y la gráfica usan el mismo valor. */
function click(b: number) {
  only(laptop)
  laptop.open(112)
  const { x, y, width, height } = areas.year
  const move = io((b - 0.4) / 1.6)
  const value = io((b - 2.2) / 1.5)
  drawDesktop(page.c, value, { x: mix(700, x + width * 0.82, move), y: mix(620, y + height * 0.8, move), press: clamp((b - 2.1) / 0.6) % 1 })
  const chart = at(areas.chart.x + 368, areas.chart.y + 250)
  const keys: Key[] = [
    [0, chart, [0, 0], wide ? 1.75 : 1.3, [-10, 24, -4]],
    [2, at(x - 40, y + 60), [0, 0.1], wide ? 3 : 2.5, [-12, 14, -3]],
    [3.6, chart, [0, wide ? -0.12 : -0.3], wide ? 1.9 : 1.45, [-6, -12, 2]],
    [6, chart, [0, wide ? -0.12 : -0.3], wide ? 1.8 : 1.4, [-3, -18, 3]],
  ]
  render3D(time => laptop.pose(keys, time / beat), b * beat)
  if (!wide) shade(io((b - 3) / 0.6))
  if (!wide) words([{ text: 'Un clic.', size: 190, font: 'TitleItalic' }], (b - 3.1) * beat, 2.5 * beat, title)
}

/** La página se separa en capas. */
function layers(b: number) {
  only(browser)
  drawDesktop(page.c, 1)
  const size = wide ? 1.02 : 0.72
  const place: [number, number] = wide ? [0.85, 0] : [0, -0.2]
  const keys: Key[] = [
    [0, [0, 0], [place[0], place[1] - 0.6], size * 0.8, [-50, 10, 0]],
    [1.6, [0, 0], place, size, [-24, 30, 8]],
    [4.4, [0, 0], place, size, [-18, 36, 7]],
    [6, [0, 0], place, size * 1.05, [0, 8, 0]],
  ]
  render3D(time => {
    const t = time / beat
    browser.pose(keys, t)
    cards.forEach((card, i) => card.lift((0.16 + 0.05 * (i % 3)) * out((t - 1 - i * 0.16) / 1.3) * (1 - io((t - 4.2 - i * 0.08) / 1))))
  }, b * beat)
  shade(io(b / 0.6))
  words([{ text: 'Cada dato', size: big * 0.9, font: 'Title' }, { text: 'a la vista.', size: big, font: 'TitleItalic', color: accent, at: 0.4 * beat }], (b - 0.6) * beat, 4.6 * beat, title)
}

/** La misma página en el portátil y en el teléfono. */
function everywhere(b: number) {
  only(laptop, phone)
  laptop.open(112)
  const value = io((b - 1.6) / 1.6)
  drawDesktop(page.c, value)
  drawMobile(pocket.c, value)
  const size = wide ? 0.95 : 0.66
  const x = wide ? 0.62 : -0.05
  const y = wide ? 0.2 : 0
  render3D(time => {
    const t = time / beat
    laptop.pose([[0, middle, [x, y], size, [14, 22, 0]], [6, middle, [x, y], size * 1.04, [8, 10, 0]]], t)
    const enter = out((t - 0.3) / 1.5)
    const px = wide ? 1.48 : 0.4
    phone.pose([[0, [0, 0], [px, -0.3], wide ? 0.66 : 0.6, [0, -26, 0]], [6, [0, 0], [px, -0.3], wide ? 0.68 : 0.62, [0, -14, 0]]], t)
    phone.group.position.z += 0.95
    phone.group.position.y -= (1 - enter) * 2.6
  }, b * beat)
  shade(io(b / 0.6))
  words([{ text: 'En todas', size: big * 0.9, font: 'Title' }, { text: 'tus pantallas.', size: big * (wide ? 0.8 : 0.95), font: 'TitleItalic', color: accent, at: 0.4 * beat }], (b - 0.5) * beat, 5.4 * beat, title)
}

function closing(b: number) {
  // El plano anterior sigue debajo hasta que el círculo lo tapa: si no, el corte pasa por negro.
  if (b < 1.3) everywhere(6 + b)
  g.fillStyle = '#f4f2ee'
  g.beginPath()
  g.arc(X, Y, Math.hypot(W, H) * 0.52 * out(b / 1.3), 0, 7)
  g.fill()
  words([{ text: 'Tu producto.', size: wide ? 220 : 180, font: 'TitleItalic', color: '#1c1a22' }, { text: 'tuproducto.com', size: 42, font: 'Label', color: '#5b4bff', at: 0.5 }], (b - 0.5) * beat)
}

timeline(g, beat, [
  [opening, 6],
  [click, 6],
  [layers, 6],
  [everywhere, 6],
  [closing, 4],
])

/** Portada: el navegador con sus paneles despegados. */
window.cover = async () => {
  only(browser)
  const glow = g.createRadialGradient(X, H * 0.6, 0, X, H * 0.6, Math.max(W, H) * 0.46)
  for (const [stop, tone] of [[0, '#6a5cff'], [0.4, '#3a2fae'], [0.75, '#17123f'], [1, '#09080f']] as const) glow.addColorStop(stop, tone)
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  drawDesktop(page.c, 1)
  browser.pose([[0, [0, 0], wide ? [0.9, 0] : [0, -0.28], wide ? 1.05 : 0.74, [-22, 28, 7]]], 0)
  cards.forEach((card, i) => card.lift(0.18 + 0.05 * (i % 3)))
  words([{ text: 'Cada dato', size: 150, font: 'Title' }, { text: 'a la vista.', size: 190, font: 'TitleItalic', color: '#c9c2ff' }], 99, Infinity, wide ? title : { x: X, y: 470 })
  stack([{ show: [browser.group], shadow: { x: 24, y: 60, blur: 50, strength: 0.55 } }])
  return g.canvas.toDataURL('image/png')
}

window.ready = (async () => {
  const files = 'node_modules/@fontsource'
  await fonts({
    Title: `${files}/instrument-serif/files/instrument-serif-latin-400-normal.woff2`,
    TitleItalic: `${files}/instrument-serif/files/instrument-serif-latin-400-italic.woff2`,
    Label: `${files}/inter/files/inter-latin-500-normal.woff2`,
    Strong: `${files}/inter/files/inter-latin-700-normal.woff2`,
  })
  await window.draw(0)
})()
