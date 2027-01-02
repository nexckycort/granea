// Clips de video como secuencias de JPEG. Solo se cargan los fotogramas que pide cada instante, porque cientos de ellos no caben en memoria.
const counts = new Map<string, number>()
const loaded = new Map<string, ImageBitmap>()
const missing = new Set<string>()
const limit = 40
let collecting = false

/** Durante la pasada previa no hay que dibujar en 3D ni leer píxeles: solo se anota qué fotogramas hacen falta. */
export const isCollecting = () => collecting

/** Lee media/clips.json, que escribe scripts/clip.ts. */
export async function openClips(url = 'media/clips.json') {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`No se pudo leer ${url}`)
  for (const [name, count] of Object.entries((await response.json()) as Record<string, number>)) counts.set(name, count)
}

/** Fotograma del clip en ese segundo. Al llegar al final vuelve hacia atrás. Es null solo en la pasada previa. */
export function clip(name: string, seconds: number) {
  const count = counts.get(name)
  if (!count) throw new Error(`Falta el clip ${name}`)
  const loop = Math.max(1, 2 * count - 2)
  const step = Math.floor(Math.max(0, seconds) * 30 + 1e-4) % loop
  const key = `${name}/${String((step < count ? step : loop - step) + 1).padStart(3, '0')}`
  const image = loaded.get(key)
  if (!image) {
    missing.add(key)
    return null
  }
  loaded.delete(key)
  loaded.set(key, image)
  return image
}

/** Dibuja un instante cuando ya están cargados todos sus fotogramas. */
export async function withClips(draw: () => void) {
  // Un fotograma cargado puede llevar a pedir otro, así que se repite hasta que no falte ninguno.
  while (counts.size) {
    missing.clear()
    collecting = true
    try {
      draw()
    } finally {
      collecting = false
    }
    if (!missing.size) break
    await Promise.all(
      [...missing].map(async key => {
        const response = await fetch(`media/${key}.jpg`)
        if (!response.ok) throw new Error(`Falta media/${key}.jpg`)
        loaded.set(key, await createImageBitmap(await response.blob()))
      }),
    )
  }
  draw()
  for (const [key, image] of loaded) {
    if (loaded.size <= limit) break
    image.close()
    loaded.delete(key)
  }
}
