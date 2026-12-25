// Ejemplo mínimo para una app móvil: tres planos y una portada. Sustituye drawUI y los planos por los del producto.
import { createStage, type Key, type Pose } from './engine.ts'
import { cover, fonts, io, picture, pictures } from './motion.ts'
import { createPhone, lens } from './phone.ts'
import { timeline } from './timeline.ts'

const beat = 0.6
const amber = '#FFB45C'
const wide = new URLSearchParams(location.search).get('f') !== 'reel'
const scale = 3
const ui = document.createElement('canvas')
ui.width = 390 * scale
ui.height = 866 * scale
const c = ui.getContext('2d')!
const { g, W, H, X, Y, add, render3D, words, shade, cutout, stack } = createStage({ canvas: document.querySelector('canvas')!, wide })
const phone = add(createPhone, ui)
let images: Record<'before' | 'after', HTMLImageElement>

/** Pantalla del producto, en puntos. `value` va de 0 a 1. */
function drawUI(value: number, photo?: { x: number; y: number; width: number }) {
  const place = (image: HTMLImageElement) => (photo ? c.drawImage(image, photo.x, photo.y, photo.width, (photo.width * image.height) / image.width) : cover(c, image, 31, 98, 328, 410))
  const clip = (width: number) => {
    c.beginPath()
    c.rect(31, 98, width, 410)
    c.clip()
  }
  c.setTransform(scale, 0, 0, scale, 0, 0)
  c.fillStyle = '#111110'
  c.fillRect(0, 0, 390, 866)
  c.save()
  clip(328)
  place(images.before)
  clip(328 * value)
  place(images.after)
  c.restore()
  c.font = '16px Label'
  c.fillStyle = '#F5F0E9'
  c.textAlign = 'left'
  c.fillText('Intensidad', 31, 570)
  c.textAlign = 'right'
  c.fillStyle = amber
  c.fillText(String(Math.round(value * 100)), 359, 570)
  c.fillStyle = '#302E2A'
  c.fillRect(31, 596, 328, 3)
  c.fillStyle = amber
  c.fillRect(31, 596, 328 * value, 3)
  c.beginPath()
  c.arc(31 + 328 * value, 597.5, 10, 0, 7)
  c.fillStyle = '#FAF3E6'
  c.fill()
}

const side: [number, number] = wide ? [1.16, 0] : [0, -0.46]
const size = wide ? 1.13 : 1.18
const center = phone.uv(585, 1300)
const film = (keys: Key[], b: number) => render3D(time => phone.pose(keys, time / beat), b * beat)

function control(b: number) {
  drawUI(io((b - 1.6) / 2.4))
  film(
    [
      [0, center, side, size * 0.95, [5, 30, -3]],
      [1.4, center, side, size, [0, -12, 0]],
      [3.4, phone.uv(585, 1750), wide ? [1, -0.05] : [0, -0.4], wide ? 2.2 : 1.7, [-24, -20, 9]],
      [6, center, side, size, [0, 8, 0]],
    ],
    b,
  )
  shade(io(b / 0.6))
  words(
    [
      { text: 'Un gesto.', size: 160, font: 'Title' },
      { text: 'Otra foto.', size: 176, font: 'TitleItalic', color: amber, at: 0.5 * beat },
    ],
    b * beat,
    5.4 * beat,
    wide ? { x: X - W * 0.235, y: Y } : { x: X, y: H * 0.155 },
  )
}

/** Gira el teléfono y entra por la cámara trasera. */
function enterLens(b: number) {
  drawUI(1)
  film(
    [
      [0, center, side, size, [0, 8, 0]],
      [1.3, [0, 0], [0, 0], 1, [4, 130, 2]],
      [2, lens, [0, 0], 1.7, [2, 180, 0]],
      [3, lens, [0, 0], 34, [0, 180, 0]],
    ],
    b,
  )
}

function result(b: number) {
  cover(g, images.after, 0, 0, W, H, 1.02 + 0.03 * b)
  words([{ text: 'Tu mirada.', size: 200, font: 'TitleItalic' }], b * beat - 0.2, Infinity, { x: X, y: H * 0.8 })
}

timeline(g, beat, [
  [control, 6],
  [enterLens, 3],
  [result, 4],
])

/** Portada vertical: la persona de media/person.png sale del teléfono. Ajusta la foto, en puntos, hasta que cabeza y brazos queden enteros. */
window.cover = async () => {
  const photo = { x: -322, y: -119, width: 1035 }
  const glow = g.createRadialGradient(X, H * 0.57, 0, X, H * 0.57, 800)
  for (const [stop, color] of [[0, '#e58a35'], [0.32, '#b4561f'], [0.62, '#5a2510'], [1, '#120b08']] as const) glow.addColorStop(stop, color)
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  words(
    [
      { text: 'Un gesto.', size: 130, font: 'Title' },
      { text: 'Otra foto.', size: 230, font: 'TitleItalic', color: amber },
    ],
    99,
    Infinity,
    { x: X, y: 420 },
  )
  drawUI(1, photo)
  const pose: Pose = [center, [0.02, -0.8], 1.14, [-3, -13, 4]]
  phone.pose([[0, ...pose]], 0)
  const person = cutout(phone, await picture('media/person.png'), { x: photo.x * scale, y: photo.y * scale, width: photo.width * scale, clip: 508 * scale })
  stack([
    { show: [phone.group], shadow: { x: 30, y: 50, blur: 45, strength: 0.42 } },
    { show: [person], shadow: { x: 10, y: 26, blur: 22, strength: 0.5 } },
  ])
  return document.querySelector('canvas')!.toDataURL('image/png')
}

window.ready = (async () => {
  const files = 'node_modules/@fontsource'
  await fonts({
    Title: `${files}/instrument-serif/files/instrument-serif-latin-400-normal.woff2`,
    TitleItalic: `${files}/instrument-serif/files/instrument-serif-latin-400-italic.woff2`,
    Label: `${files}/inter/files/inter-latin-500-normal.woff2`,
  })
  images = await pictures({ before: 'media/before.jpg', after: 'media/after.jpg' })
  await window.draw(0)
})()
