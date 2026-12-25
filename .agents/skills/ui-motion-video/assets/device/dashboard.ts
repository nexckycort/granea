// Interfaz de ejemplo para scene-web.ts: un panel ficticio. Sustitúyela por la del producto o por capturas reales.
import { clamp, mix } from './motion.ts'

type Context = CanvasRenderingContext2D
export const desktop = { width: 1440, height: 900 }
export const mobile = { width: 390, height: 866 }
/** Zonas que la escena enfoca o despega, en puntos. */
export const areas = {
  sales: { x: 264, y: 132, width: 356, height: 150 },
  orders: { x: 644, y: 132, width: 356, height: 150 },
  visits: { x: 1024, y: 132, width: 384, height: 150 },
  chart: { x: 264, y: 306, width: 736, height: 562 },
  list: { x: 1024, y: 306, width: 384, height: 562 },
  year: { x: 906, y: 330, width: 70, height: 36 },
}
export const color = { page: '#f4f2ee', card: '#ffffff', ink: '#1c1a22', soft: '#8b8795', line: '#e9e6e1', accent: '#5b4bff', tint: '#e8e5ff', good: '#0f9d6b' }
const week = [0.32, 0.41, 0.36, 0.52, 0.47, 0.66, 0.58, 0.61, 0.55, 0.7, 0.64, 0.72]
const year = [0.18, 0.24, 0.31, 0.29, 0.42, 0.5, 0.47, 0.63, 0.71, 0.78, 0.86, 0.97]

function text(c: Context, value: string, x: number, y: number, size: number, fill: string, font = 'Label', align: CanvasTextAlign = 'left') {
  c.font = `${size}px ${font}`
  c.fillStyle = fill
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(value, x, y)
}

function box(c: Context, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
}

/** Curva que pasa de la semana al año según `value`. */
function chart(c: Context, value: number, x: number, y: number, w: number, h: number) {
  const points = week.map((from, i) => [x + (w * i) / (week.length - 1), y + h * (1 - mix(from, year[i]!, value))] as const)
  c.strokeStyle = color.line
  c.lineWidth = 1
  for (let i = 0; i <= 4; i++) {
    c.beginPath()
    c.moveTo(x, y + (h * i) / 4)
    c.lineTo(x + w, y + (h * i) / 4)
    c.stroke()
  }
  const curve = new Path2D()
  points.forEach(([px, py], i) => {
    const before = points[i - 1]
    if (!before) return curve.moveTo(px, py)
    const middle = (before[0] + px) / 2
    curve.bezierCurveTo(middle, before[1], middle, py, px, py)
  })
  const area = new Path2D(curve)
  area.lineTo(x + w, y + h)
  area.lineTo(x, y + h)
  const fill = c.createLinearGradient(0, y, 0, y + h)
  fill.addColorStop(0, '#5b4bff55')
  fill.addColorStop(1, '#5b4bff00')
  c.fillStyle = fill
  c.fill(area)
  c.strokeStyle = color.accent
  c.lineWidth = 4
  c.lineJoin = c.lineCap = 'round'
  c.stroke(curve)
  const [px, py] = points.at(-1)!
  box(c, px - 9, py - 9, 18, 18, 9, color.card)
  box(c, px - 6, py - 6, 12, 12, 6, color.accent)
}

const whole = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' })
const money = (value: number) => `${whole.format(value)} €`

function metric(c: Context, area: { x: number; y: number; width: number; height: number }, label: string, value: string, change: string) {
  box(c, area.x, area.y, area.width, area.height, 18, color.card)
  text(c, label, area.x + 24, area.y + 34, 17, color.soft)
  text(c, value, area.x + 24, area.y + 82, 42, color.ink, 'Strong')
  text(c, change, area.x + 24, area.y + 124, 16, color.good, 'Strong')
}

function toggle(c: Context, value: number, x: number, y: number) {
  box(c, x - 4, y - 4, 154, 44, 14, color.page)
  box(c, x + value * 76, y, 70, 36, 11, color.card)
  text(c, 'Semana', x + 35, y + 19, 15, value < 0.5 ? color.ink : color.soft, 'Strong', 'center')
  text(c, 'Año', x + 111, y + 19, 15, value > 0.5 ? color.ink : color.soft, 'Strong', 'center')
}

export interface Pointer {
  x: number
  y: number
  /** 1 mientras se pulsa. */
  press: number
}

/** `value` va de 0 (semana) a 1 (año). */
export function drawDesktop(c: Context, value: number, pointer?: Pointer) {
  c.fillStyle = color.page
  c.fillRect(0, 0, desktop.width, desktop.height)
  c.fillStyle = color.card
  c.fillRect(0, 0, 232, desktop.height)
  box(c, 28, 30, 34, 34, 11, color.accent)
  text(c, 'Panel', 76, 48, 23, color.ink, 'Strong')
  ;['Resumen', 'Ventas', 'Clientes', 'Productos', 'Informes'].forEach((name, i) => {
    if (!i) box(c, 16, 100, 200, 46, 13, color.tint)
    box(c, 34, 115 + i * 54, 16, 16, 5, i ? '#d3d0da' : color.accent)
    text(c, name, 66, 124 + i * 54, 17, i ? color.soft : color.accent, i ? 'Label' : 'Strong')
  })
  text(c, 'Resumen', 264, 62, 34, color.ink, 'Strong')
  box(c, 1268, 40, 140, 44, 14, color.accent)
  text(c, 'Compartir', 1338, 63, 17, '#fff', 'Strong', 'center')
  metric(c, areas.sales, 'Ventas', money(mix(12480, 648200, value)), `▲ ${Math.round(mix(8, 34, value))} %`)
  metric(c, areas.orders, 'Pedidos', whole.format(mix(312, 9864, value)), `▲ ${Math.round(mix(5, 27, value))} %`)
  metric(c, areas.visits, 'Visitas', `${mix(8.4, 412, value).toFixed(value > 0.5 ? 0 : 1).replace('.', ',')} mil`, `▲ ${Math.round(mix(11, 41, value))} %`)
  box(c, areas.chart.x, areas.chart.y, areas.chart.width, areas.chart.height, 18, color.card)
  text(c, 'Ingresos', areas.chart.x + 24, areas.chart.y + 42, 22, color.ink, 'Strong')
  toggle(c, value, areas.year.x - 76, areas.year.y)
  chart(c, value, areas.chart.x + 28, areas.chart.y + 104, areas.chart.width - 60, areas.chart.height - 146)
  box(c, areas.list.x, areas.list.y, areas.list.width, areas.list.height, 18, color.card)
  text(c, 'Más vendidos', areas.list.x + 24, areas.list.y + 42, 22, color.ink, 'Strong')
  ;['Lámpara Nube', 'Silla Arco', 'Mesa Lino', 'Jarrón Duna', 'Manta Brisa'].forEach((name, i) => {
    const y = areas.list.y + 88 + i * 92
    box(c, areas.list.x + 24, y, 60, 60, 15, ['#ffd9c2', '#cfe4ff', '#d8f0d4', '#f3d3e6', '#ffeab8'][i]!)
    text(c, name, areas.list.x + 102, y + 20, 18, color.ink, 'Strong')
    box(c, areas.list.x + 102, y + 42, 220, 8, 4, color.line)
    box(c, areas.list.x + 102, y + 42, 220 * clamp(mix(0.72, 0.96, value) - i * 0.15), 8, 4, color.accent)
  })
  if (!pointer) return
  if (pointer.press > 0) {
    c.beginPath()
    c.arc(pointer.x, pointer.y, 34 * pointer.press, 0, 7)
    c.fillStyle = `rgba(91,75,255,${0.35 * (1 - pointer.press)})`
    c.fill()
  }
  c.save()
  c.translate(pointer.x, pointer.y)
  c.beginPath()
  for (const [x, y] of [[0, 0], [0, 25], [6, 19.5], [10, 28.5], [14.5, 26.5], [10.5, 17.8], [18.5, 17.5]] as const) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = '#111'
  c.strokeStyle = '#fff'
  c.lineWidth = 3
  c.lineJoin = 'round'
  c.stroke()
  c.fill()
  c.restore()
}

export function drawMobile(c: Context, value: number) {
  c.fillStyle = color.page
  c.fillRect(0, 0, mobile.width, mobile.height)
  text(c, '9:41', 34, 26, 15, color.ink, 'Strong')
  text(c, 'Resumen', 24, 88, 30, color.ink, 'Strong')
  metric(c, { x: 20, y: 122, width: 350, height: 150 }, 'Ventas', money(mix(12480, 648200, value)), `▲ ${Math.round(mix(8, 34, value))} %`)
  box(c, 20, 288, 350, 336, 18, color.card)
  text(c, 'Ingresos', 44, 326, 20, color.ink, 'Strong')
  toggle(c, value, 200, 308)
  chart(c, value, 44, 384, 298, 206)
  box(c, 20, 640, 350, 128, 18, color.card)
  text(c, 'Más vendidos', 44, 672, 18, color.ink, 'Strong')
  box(c, 44, 696, 50, 50, 13, '#ffd9c2')
  text(c, 'Lámpara Nube', 108, 712, 17, color.ink, 'Strong')
  box(c, 108, 734, 220 * mix(0.72, 0.96, value), 7, 4, color.accent)
  for (let i = 0; i < 4; i++) box(c, 54 + i * 84, 802, 26, 26, 9, i ? '#d3d0da' : color.accent)
  box(c, 135, 848, 120, 4, 2, color.ink)
}
