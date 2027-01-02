// bun clip.ts original.mp4 nombre [segundo inicial] [duración]   Desde la carpeta de producción.
// Guarda media/nombre/001.jpg… a 30 fps y anota el total en media/clips.json. En la escena: openClips() y clip('nombre', segundos).
// SHARP=mascara.png desenfoca lo que la máscara tenga en negro, por ejemplo marcas detrás de la persona.
import { mkdir, readdir } from 'node:fs/promises'
import { run } from './media.ts'

const [source, name, start = '0', length = '6'] = process.argv.slice(2)
if (!source || !name || !/^[\w-]+$/.test(name)) throw new Error('clip.ts original.mp4 nombre [segundo inicial] [duración]')
if (![start, length].every(value => Number.isFinite(Number(value)) && Number(value) >= 0)) throw new Error('El inicio y la duración van en segundos')
const folder = `media/${name}`
await mkdir(folder, { recursive: true })
if ((await readdir(folder)).length) throw new Error(`${folder} ya tiene archivos. Usa otro nombre o vacíala.`)
// El lado corto queda en 1080, sin ampliar.
const size = "scale='if(gt(iw,ih),-2,min(1080,iw))':'if(gt(iw,ih),min(1080,ih),-2)':flags=lanczos,fps=30"
const { SHARP } = process.env
const filter = SHARP
  ? `[0:v]${size},format=gbrp,split=3[sharp][copy][size];[copy]gblur=sigma=60,eq=brightness=-0.06,format=gbrp[soft];[1:v]format=gbrp[mask];[mask][size]scale2ref[mask][unused];[unused]nullsink;[soft][sharp][mask]maskedmerge`
  : `[0:v]${size}`
await run(['ffmpeg', '-v', 'error', '-nostdin', '-ss', start, '-t', length, '-i', source, ...(SHARP ? ['-loop', '1', '-framerate', '30', '-i', SHARP] : []), '-filter_complex', filter, '-frames:v', String(Math.round(Number(length) * 30)), '-q:v', '3', `${folder}/%03d.jpg`])
const count = (await readdir(folder)).length
const list = Bun.file('media/clips.json')
const clips = (await list.exists()) ? ((await list.json()) as Record<string, number>) : {}
await Bun.write(list, `${JSON.stringify({ ...clips, [name]: count }, null, 2)}\n`)
console.log(`${folder}: ${count} fotogramas`)
