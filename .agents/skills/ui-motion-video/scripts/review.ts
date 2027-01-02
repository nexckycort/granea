// bun review.ts video.mp4   Muestra los datos del video, señala destellos aislados y guarda una hoja de contactos.
import { parse, resolve } from 'node:path'
import { run } from './media.ts'

const [input] = process.argv.slice(2)
if (!input) throw new Error('review.ts video.mp4')
const video = resolve(input)
const { dir, name } = parse(video)
const sheet = `${dir}/${name}.contact.jpg`
const entries = 'stream=codec_name,codec_type,width,height,avg_frame_rate,nb_frames,duration:format=duration'
const info = JSON.parse(new TextDecoder().decode(await run(['ffprobe', '-v', 'error', '-show_entries', entries, '-of', 'json', video]))) as { format: { duration: string } }
console.log(JSON.stringify(info, null, 2))

const size = 54 * 96
const command = ['ffmpeg', '-v', 'error', '-nostdin', '-i', video]
const pixels = await run([...command, '-vf', 'scale=54:96,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'])
const levels = Array.from({ length: Math.floor(pixels.length / size) }, (_, i) => {
  let sum = 0
  for (let j = i * size; j < (i + 1) * size; j++) sum += pixels[j]!
  return sum / size
})
if (!levels.length) throw new Error('El video no tiene fotogramas')
const spikes = levels.flatMap((level, i) => {
  const before = level - (levels[i - 1] ?? level)
  const after = level - (levels[i + 1] ?? level)
  return Math.abs(before) > 10 && Math.abs(after) > 10 && before * after > 0 ? [i] : []
})
console.log('Fotogramas', levels.length, 'Cambios de brillo aislados (desde cero)', JSON.stringify(spikes))
await run([...command, '-y', '-vf', `fps=60/${info.format.duration},scale=240:-2,tile=10x6`, '-frames:v', '1', sheet])
console.log(sheet)
