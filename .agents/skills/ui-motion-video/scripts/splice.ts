// Cambia el final de un video terminado sin volver a codificar el resto, y comprueba que cada fotograma coincida.
// bun splice.ts video.mp4 1519                       Dice desde qué fotograma hay que rehacer.
// bun splice.ts video.mp4 1505 final.mp4 salida.mp4  Une. final.mp4 sale de FROM=1505 ./motion render-device …
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { run } from './media.ts'

const [video, from, tail, output] = process.argv.slice(2)
const frame = Number(from)
if (!video || !Number.isInteger(frame) || frame < 0 || (tail && !output)) throw new Error('splice.ts video.mp4 fotograma [final.mp4 salida.mp4]')
if (output && resolve(output) === resolve(video)) throw new Error('La salida debe ser otro archivo')
const text = async (command: string[]) => new TextDecoder().decode(await run(command))
const ffmpeg = ['ffmpeg', '-v', 'error', '-nostdin']

const times = await text(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', video])
const keys = times.trim().split('\n').map(line => Math.round(parseFloat(line) * 30))
const key = keys.findLast(value => value <= frame) ?? 0
if (!tail || !output) console.log(`FROM=${key}`)
else {
  if (key !== frame || !frame) throw new Error(`El corte debe caer en un fotograma clave: ${key}`)
  const folder = await mkdtemp(join(tmpdir(), 'splice-'))
  const hashes = async (path: string) => (await text([...ffmpeg, '-i', path, '-map', '0:v:0', '-f', 'framemd5', '-'])).split('\n').flatMap(line => (line && !line.startsWith('#') ? [line.split(',').at(-1)!.trim()] : []))
  try {
    await run([...ffmpeg, '-i', video, '-map', '0:v:0', '-c', 'copy', '-f', 'segment', '-segment_frames', String(frame), '-reset_timestamps', '1', join(folder, 'part%d.mp4')])
    const list = join(folder, 'list.txt')
    const quote = (path: string) => `file '${resolve(path).replaceAll("'", "'\\''")}'`
    await Bun.write(list, [join(folder, 'part0.mp4'), tail].map(quote).join('\n'))
    const joined = join(folder, 'joined.mp4')
    await run([...ffmpeg, '-f', 'concat', '-safe', '0', '-i', list, '-i', video, '-map', '0:v:0', '-map', '1:a?', '-c', 'copy', '-movflags', '+faststart', joined])
    // Si los dos tramos se codificaron con ajustes distintos, la unión se ve rota aunque FFmpeg no avise.
    const [before, after, result] = await Promise.all([video, tail, joined].map(hashes)) as [string[], string[], string[]]
    const expected = [...before.slice(0, frame), ...after]
    if (result.length !== expected.length || result.some((hash, i) => hash !== expected[i])) throw new Error('La unión no coincide con los originales. Renderiza el video completo.')
    if (before.length !== result.length) console.log(`Aviso: la duración cambió de ${before.length} a ${result.length} fotogramas`)
    await Bun.write(output, Bun.file(joined))
    console.log(`${output}: ${result.length} fotogramas, ${frame} sin cambios`)
  } finally {
    await rm(folder, { recursive: true })
  }
}
