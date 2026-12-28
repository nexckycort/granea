// bun beats.ts cancion.mp3 [bpm aproximado]   Tempo, fase y energía por compás, para que la entrada de la canción caiga en el plano clave.
import { run } from './media.ts'

const [path, guess] = process.argv.slice(2)
if (!path) throw new Error('beats.ts cancion.mp3 [bpm aproximado]')
const rate = 11025
const hop = 55
const size = 512
const audio = new Float32Array((await run(['ffmpeg', '-v', 'error', '-nostdin', '-i', path, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'])).buffer)

/** FFT radix 2 en el sitio, con las raíces de la unidad calculadas una sola vez. */
const cosines = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size))
const sines = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / size))
const reversed = Uint16Array.from({ length: size }, (_, i) => parseInt(i.toString(2).padStart(Math.log2(size), '0').split('').reverse().join(''), 2))
function fft(re: Float64Array, im: Float64Array) {
  for (let width = 2; width <= size; width *= 2) {
    const half = width / 2
    const step = size / width
    for (let start = 0; start < size; start += width)
      for (let k = 0; k < half; k++) {
        const a = start + k
        const b = a + half
        const c = cosines[k * step]!
        const s = sines[k * step]!
        const x = re[b]! * c - im[b]! * s
        const y = re[b]! * s + im[b]! * c
        re[b] = re[a]! - x
        im[b] = im[a]! - y
        re[a]! += x
        im[a]! += y
      }
  }
}

const hann = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)))
const count = Math.floor((audio.length - size) / hop) + 1
if (count < 2) throw new Error('La canción es demasiado corta')
/** Flujo espectral: cuánta energía nueva aparece en cada ventana. */
const flux = new Float64Array(count - 1)
const re = new Float64Array(size)
const im = new Float64Array(size)
let previous = new Float64Array(size / 2 + 1)
let current = new Float64Array(size / 2 + 1)
for (let frame = 0; frame < count; frame++) {
  for (let i = 0; i < size; i++) {
    const j = reversed[i]!
    re[i] = audio[frame * hop + j]! * hann[j]!
  }
  im.fill(0)
  fft(re, im)
  let rise = 0
  for (let i = 0; i <= size / 2; i++) {
    current[i] = Math.log1p(30 * Math.hypot(re[i]!, im[i]!))
    rise += Math.max(0, current[i]! - previous[i]!)
  }
  if (frame) flux[frame - 1] = rise
  ;[previous, current] = [current, previous]
}

const mean = (values: Float64Array) => values.reduce((sum, value) => sum + value, 0) / values.length
const average = mean(flux)
if (!(average > 0)) throw new Error('No se detectaron ataques en el audio')
const fps = rate / hop
const length = audio.length / rate
interface Beat {
  score: number
  bpm: number
  phase: number
}
function score(bpm: number, phase: number): Beat {
  const beats = Math.floor(((length - 2) * bpm) / 60)
  let sum = 0
  for (let i = 0; i < beats; i++) sum += flux[Math.floor((phase + (i * 60) / bpm) * fps)] ?? 0
  return { score: sum / beats / average, bpm, phase }
}
const range = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step - 1e-9) }, (_, i) => from + i * step)
const best = (beats: Beat[]) => beats.reduce((a, b) => (b.score > a.score ? b : a))

if (guess && (!Number.isFinite(Number(guess)) || Number(guess) <= 2)) throw new Error('Tempo aproximado no válido')
const tempos = (guess ? range(Number(guess) - 2, Number(guess) + 2, 0.05) : range(80, 160, 0.25)).filter(bpm => (length - 2) * bpm >= 60)
if (!tempos.length) throw new Error('La canción es demasiado corta para estimar el tempo')
const { bpm } = best(tempos.flatMap(bpm => range(0, 60 / bpm, 0.02).map(phase => score(bpm, phase))))
const beat = best(range(0, 60 / bpm, 0.005).map(phase => score(bpm, phase)))
// El ataque cae en el centro de la ventana de análisis.
const first = (beat.phase + size / 2 / rate) % (60 / bpm)
console.log(`${bpm.toFixed(2)} BPM, primer pulso en ${first.toFixed(2)} s, nitidez ${beat.score.toFixed(1)}`)
console.log('segundo  volumen  ataques')
const bar = 240 / bpm
for (let i = 0; i < Math.floor(length / bar); i++) {
  const from = i * bar
  const volume = Math.sqrt(mean(Float64Array.from(audio.subarray(Math.floor(from * rate), Math.floor((from + bar) * rate)), value => value * value)))
  const attacks = mean(flux.subarray(Math.floor(from * fps), Math.floor((from + bar) * fps)))
  console.log(`${from.toFixed(1).padStart(7)}  ${volume.toFixed(2)}     ${attacks.toFixed(0)}`)
}
