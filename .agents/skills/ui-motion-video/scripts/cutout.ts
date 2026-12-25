// bun cutout.ts foto.jpg persona.png   Separa a la persona del fondo. Necesita onnxruntime-node en la carpeta de producción.
// La primera vez descarga BiRefNet (214 MB, licencia MIT) en ~/.cache/ui-motion-video, o en MODEL_DIR.
import { mkdir, rename } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type * as Onnx from 'onnxruntime-node'
import { readPixels, resize, writePng } from './media.ts'

const [source, target] = process.argv.slice(2)
if (!source || !target) throw new Error('cutout.ts foto.jpg persona.png')
const model = {
  url: 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx',
  md5: '4fab47adc4ff364be1713e97b7e66334',
}

async function modelPath() {
  const folder = process.env.MODEL_DIR ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'ui-motion-video')
  const path = join(folder, 'birefnet-general-lite.onnx')
  if (await Bun.file(path).exists()) return path
  await mkdir(folder, { recursive: true })
  console.log('Descargando el modelo (214 MB)…')
  const response = await fetch(model.url)
  if (!response.ok) throw new Error(`No se pudo descargar el modelo: ${response.status}`)
  const data = await response.arrayBuffer()
  if (new Bun.CryptoHasher('md5').update(data).digest('hex') !== model.md5) throw new Error('El modelo descargado está dañado')
  await Bun.write(path + '.part', data)
  await rename(path + '.part', path)
  return path
}

/** Desenfoque gaussiano separable de un canal. Repite el borde de la imagen. */
function blur(values: Float32Array, width: number, height: number, sigma: number) {
  const radius = Math.ceil(sigma * 3)
  const kernel = Float32Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)))
  const total = kernel.reduce((sum, value) => sum + value, 0)
  const pass = (input: Float32Array, step: number, line: number, size: number, lines: number) => {
    const output = new Float32Array(input.length)
    for (let l = 0; l < lines; l++)
      for (let i = 0; i < size; i++) {
        let sum = 0
        for (let k = -radius; k <= radius; k++) sum += input[l * line + Math.min(size - 1, Math.max(0, i + k)) * step]! * kernel[k + radius]!
        output[l * line + i * step] = sum / total
      }
    return output
  }
  return pass(pass(values, 1, width, width, height), width, 1, height, width)
}

const image = await readPixels(source)
const { width, height } = image
const pixels = width * height
const side = 1024

const { InferenceSession, Tensor } = (await import(Bun.resolveSync('onnxruntime-node', process.cwd()))) as typeof Onnx
const session = await InferenceSession.create(await modelPath())
const small = await resize(image, 'rgb24', { width: side, height: side })
const input = new Float32Array(3 * side * side)
const means = [0.485, 0.456, 0.406]
const deviations = [0.229, 0.224, 0.225]
for (let channel = 0; channel < 3; channel++)
  for (let i = 0; i < side * side; i++) input[channel * side * side + i] = (small[i * 3 + channel]! / 255 - means[channel]!) / deviations[channel]!
const result = await session.run({ [session.inputNames[0]!]: new Tensor('float32', input, [1, 3, side, side]) })
const scores = Float32Array.from(result[session.outputNames[0]!]!.data as Float32Array, value => 1 / (1 + Math.exp(-value)))
let low = Infinity
let high = -Infinity
for (const value of scores) {
  low = Math.min(low, value)
  high = Math.max(high, value)
}
const coarse = Uint8Array.from(scores, value => ((value - low) / (high - low)) * 255)
const mask = await resize({ width: side, height: side, data: coarse }, 'gray', image)

// Extiende el color interior hacia el borde para que no quede un halo del fondo original.
const clamp = (value: number) => Math.min(1, Math.max(0, value))
const solid = Float32Array.from(mask, value => (value / 255 > 0.97 ? 1 : 0))
const weight = blur(solid, width, height, 5)
const data = new Uint8Array(pixels * 4)
for (let channel = 0; channel < 3; channel++) {
  const inner = blur(solid.map((value, i) => value * image.data[i * 3 + channel]!), width, height, 5)
  for (let i = 0; i < pixels; i++) {
    const edge = weight[i]! > 0.02 ? clamp((0.99 - mask[i]! / 255) / 0.35) : 0
    data[i * 4 + channel] = Math.min(255, image.data[i * 3 + channel]! * (1 - edge) + (edge && (inner[i]! / weight[i]!) * edge))
  }
}
for (let i = 0; i < pixels; i++) data[i * 4 + 3] = clamp((mask[i]! / 255 - 0.12) / 0.8) * 255
await writePng(target, { width, height, data })
