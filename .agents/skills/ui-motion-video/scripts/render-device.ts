// bun render-device.ts wide|reel salida.mp4 [tiempos…]   Desde la carpeta de producción.
// Con tiempos solo guarda fotogramas. FROM y TO limitan los fotogramas, para rehacer un tramo.
// DRAFT=1 renderiza un borrador: más rápido y menos nítido, con los mismos planos y tiempos.
// COVER=1 guarda en su lugar la portada: bun render-device.ts reel portada.png
import { resolve } from 'node:path'
import { openGraphics } from './browser.ts'
import { encoder } from './media.ts'
import { serve } from './serve.ts'
import type {} from '../assets/device/timeline.ts'

const [format, output, ...times] = process.argv.slice(2)
if ((format !== 'wide' && format !== 'reel') || !output) throw new Error('render-device.ts wide|reel salida.mp4 [tiempos…]')
const { COVER, DRAFT, FROM = 0, TO = Infinity, SCENE = '.' } = process.env
// La portada siempre sale a calidad completa.
const draft = Boolean(DRAFT) && !COVER
const root = resolve(SCENE)
const server = serve(root)
const { browser, gpu, software } = await openGraphics()
// Sin tarjeta gráfica cada página ya ocupa todos los núcleos.
const count = Number(process.env.PAGES ?? (software ? 1 : 3))
const bytes = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
let video: ReturnType<typeof encoder> | undefined
try {
  const open = async () => {
    const page = await browser.newPage()
    await page.goto(`${server.url.href}index.html?f=${format}${draft ? '&draft' : ''}`)
    await page.waitFor('ready')
    await page.evaluate(() => window.ready)
    return page
  }
  const first = await open()
  const duration = await first.evaluate(() => window.duration)
  console.log(duration, gpu, draft ? 'borrador' : '')
  if (COVER) await Bun.write(output, bytes(await first.evaluate(() => window.cover())))
  else {
    const stills = times.length > 0
    const frames = stills ? times.map(Number) : Array.from({ length: Math.round(duration * 30) }, (_, i) => i / 30).slice(Number(FROM), Number(TO))
    const pages = [first, ...(await Promise.all(Array.from({ length: stills ? 0 : count - 1 }, open)))]
    if (!stills) video = encoder(output, { preset: draft ? 'ultrafast' : 'fast' })
    const start = performance.now()
    for (let i = 0; i < frames.length; i += pages.length) {
      const shots = await Promise.all(
        frames.slice(i, i + pages.length).map((time, j) =>
          pages[j]!.evaluate(async time => {
            await window.draw(time)
            return document.querySelector('canvas')!.toDataURL('image/jpeg', 0.96)
          }, time),
        ),
      )
      for (const [j, shot] of shots.entries()) {
        if (video) await video.write(bytes(shot))
        else await Bun.write(`${output}${String(i + j).padStart(3, '0')}.jpg`, bytes(shot))
      }
      if (i % 150 < pages.length) console.log(i, `${((performance.now() - start) / 1000).toFixed(0)}s`)
    }
    await video?.close()
    video = undefined
  }
} finally {
  video?.kill()
  await browser.close()
  await server.stop(true)
}
