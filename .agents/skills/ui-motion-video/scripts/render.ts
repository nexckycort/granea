// bun render.ts escena.html salida.mp4 segundos [tiempos…]   Con tiempos solo guarda fotogramas. SAVE_UI=1 guarda también la interfaz sin proyectar.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Pose } from '../assets/camera.ts'
import { openBrowser } from './browser.ts'
import { encoder } from './media.ts'

declare global {
  interface Window {
    project(source: string, pose: Pose): Promise<void>
  }
}

const [scene = '', output = '', duration, ...samples] = process.argv.slice(2)
const count = Math.round(Number(duration) * 30)
const valid = samples.every(time => Number(time) >= 0 && Number(time) < count / 30)
if (!scene || !output || !Number.isSafeInteger(count) || count < 1 || !valid) throw new Error('render.ts escena.html salida.mp4 segundos [tiempos…]')
const times = samples.length ? samples.map(Number) : Array.from({ length: count }, (_, i) => i / 30)
const paths = samples.length ? times.map(time => `${output}.${time}.jpg`) : [output]
if (paths.some(path => existsSync(path))) throw new Error('Elige una salida que no exista')

const url = pathToFileURL(resolve(scene))
const viewport = { width: 1080, height: 1920 }
const browser = await openBrowser(['--allow-file-access-from-files'])
let video: ReturnType<typeof encoder> | undefined
try {
  const studio = await browser.newPage(viewport)
  await studio.goto(new URL('studio.html?render', url).href)
  await studio.waitFor('project')
  const { cameraAt } = (await import(new URL('camera.ts', url).href)) as typeof import('../assets/camera.ts')
  const pages = await Promise.all(
    Array.from({ length: Math.min(3, times.length) }, async () => {
      const page = await browser.newPage(viewport)
      await page.goto(url.href)
      await page.evaluate(async () => {
        const load = async ({ document }: Window) => {
          // Las fuentes se piden al primer uso: sin esto, ese fotograma sale sin texto.
          await Promise.all([...document.fonts].map(font => font.load()))
          await Promise.all([...document.images].map(image => image.decode()))
          await Promise.all([...document.querySelectorAll('iframe')].map(frame => load(frame.contentWindow!)))
        }
        await load(window)
      })
      return page
    }),
  )
  if (!samples.length) video = encoder(resolve(output), { overwrite: false, preset: 'veryfast' })
  for (let i = 0; i < times.length; i += pages.length) {
    const batch = await Promise.all(
      times.slice(i, i + pages.length).map(async (time, j) => {
        const page = pages[j]!
        await page.evaluate(time => window.draw(time), time)
        return { time, png: await page.screenshot('png') }
      }),
    )
    for (const [j, { time, png }] of batch.entries()) {
      if (process.env.SAVE_UI) await Bun.write(`${output}.${time}.png`, png)
      await studio.evaluate((source, pose) => window.project(source, pose), `data:image/png;base64,${png.toString('base64')}`, cameraAt(time))
      const frame = await studio.screenshot('jpeg', 97)
      if (video) await video.write(frame)
      else await Bun.write(paths[i + j]!, frame)
    }
  }
  await video?.close()
  video = undefined
} finally {
  video?.kill()
  await browser.close()
}
