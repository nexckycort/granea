// Easings y utilidades de lienzo.
export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Entrada y salida suaves. */
export const io = (x: number) => {
  const t = clamp(x)
  return t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2
}
/** Entrada rápida, final suave. */
export const out = (x: number) => 1 - (1 - clamp(x)) ** 4

type Context = CanvasRenderingContext2D

/** Dibuja la imagen recortada para llenar el rectángulo. Ignora un clip que aún no ha cargado. `zoom` la amplía y `fx`, `fy` eligen el punto que se conserva. */
export function cover(c: Context, image: HTMLImageElement | ImageBitmap | null, x: number, y: number, w: number, h: number, zoom = 1, fx = 0.5, fy = 0.5) {
  if (!image) return
  const scale = Math.max(w / image.width, h / image.height) * zoom
  const sw = w / scale
  const sh = h / scale
  c.drawImage(image, (image.width - sw) * fx, (image.height - sh) * fy, sw, sh, x, y, w, h)
}

export async function fonts(sources: Record<string, string>) {
  for (const [name, url] of Object.entries(sources)) document.fonts.add(await new FontFace(name, `url(${url})`).load())
}

export async function picture(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

export async function pictures<Name extends string>(sources: Record<Name, string>) {
  const entries = await Promise.all(Object.entries<string>(sources).map(async ([name, url]) => [name, await picture(url)] as const))
  return Object.fromEntries(entries) as Record<Name, HTMLImageElement>
}

export interface Line {
  text: string
  size: number
  font: string
  color?: string
  /** Segundos de espera antes de entrar. */
  at?: number
}

/** Palabras que suben desde una máscara y ganan foco. `time` y `end` van en segundos. */
export function words(c: Context, lines: Line[], time: number, end: number, { x, y, align = 'center' }: { x: number; y: number; align?: 'center' | 'left' }) {
  let order = 0
  let top = y - lines.reduce((sum, line) => sum + line.size * 0.98, 0) / 2
  c.save()
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  for (const { text, size, font, color = '#FAF3E6', at = 0 } of lines) {
    const middle = top + size * 0.49
    c.font = `${size}px ${font}`
    c.letterSpacing = `${-size * 0.018}px`
    const space = c.measureText(' ').width
    const parts = text.split(' ').map(word => ({ word, width: c.measureText(word).width }))
    const width = parts.reduce((sum, part) => sum + part.width, 0) + space * (parts.length - 1)
    let left = align === 'center' ? x - width / 2 : x
    for (const part of parts) {
      const enter = out((time - at - 0.07 * order++) / 0.62)
      const leave = io((time - end) / 0.38)
      const alpha = clamp(enter * 1.3) * (1 - leave)
      if (alpha > 0.003) {
        c.save()
        c.globalAlpha = alpha
        const blur = (1 - enter) * 18 + leave * 14
        if (blur > 0.4) c.filter = `blur(${blur}px)`
        c.fillStyle = color
        c.fillText(part.word, left, middle + (1 - enter) * size * 0.55 - leave * size * 0.2)
        c.restore()
      }
      left += part.width + space
    }
    top += size * 0.98
  }
  c.restore()
}
