// Revela una foto con el motor de Granea (photoStages) sobre CanvasKit, sin teléfono.
// bun granea-looks.ts foto.jpg salida.jpg '{"camera":"silver","crop":"16:9","long":2112,"edit":{"grain":40}}'
// Desde la raíz de Granea. Tarda entre 5 y 20 s por foto de 12 MP: genera las variantes una vez y anima entre ellas.
import { mock } from 'bun:test'
import { encodeJpeg } from './media.ts'

interface Options {
  camera?: string
  crop?: string
  long?: number
  film?: string
  edit?: Record<string, unknown>
}
/** Lo que se usa de Skia. Los módulos se cargan desde Granea, fuera del alcance de los tipos de la skill. */
interface SkiaImage {
  width(): number
  height(): number
  encodeToBytes(): Uint8Array
}
interface Stage {
  width: number
  height: number
  build(own: (image: SkiaImage) => SkiaImage, finished: (index: number) => SkiaImage | undefined): unknown
}

const [input, output, json = '{}'] = process.argv.slice(2)
if (!input || !output) throw new Error('granea-looks.ts foto.jpg salida.jpg [opciones]')
const { camera = 'field', crop = '4:5', long = 1800, film, edit: patch } = JSON.parse(json) as Options
const app = `${process.cwd()}/apps/mobile/`
const { Skia, skiaModule } = await import(`${app}tests/fixtures/skia.mjs`)
class File {
  uri: string
  constructor(...parts: string[]) {
    this.uri = parts.join('/')
  }
}
mock.module('expo', () => ({ requireOptionalNativeModule: () => null }))
mock.module('expo-file-system', () => ({ File, Directory: File, Paths: { document: { uri: 'x' }, cache: { uri: 'x' } } }))
mock.module('@shopify/react-native-skia', () => skiaModule)
mock.module('react-native', () => ({ AppState: { addEventListener() {} }, PixelRatio: { get: () => 1 }, Platform: { OS: 'android' } }))
const { photoStages } = await import(`${app}src/render/compose`)
const { cropSize } = await import(`${app}src/editor/model`)
const { cameraEdit } = await import(`${app}src/camera/analog-camera`)

const edit = { ...cameraEdit({ profile: camera, film, crop, seed: 50, exposure: 0, temperature: 0 }), ...patch }
const image: SkiaImage = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(await Bun.file(input).bytes()))
const sourceW = image.width()
const sourceH = image.height()
const size: { w: number; h: number } = cropSize(sourceW, sourceH, edit)
const scale = long / Math.max(size.w, size.h)
const { stages } = photoStages({ image, edit, width: Math.round(size.w * scale), height: Math.round(size.h * scale), sourceW, sourceH }) as { stages: Stage[] }
const finished: SkiaImage[] = []
for (const stage of stages) {
  const surface = Skia.Surface.Make(stage.width, stage.height)
  const paint = Skia.Paint()
  paint.setShader(stage.build(own => own, index => finished[index]))
  surface.getCanvas().drawRect(Skia.XYWHRect(0, 0, stage.width, stage.height), paint)
  finished.push(surface.makeImageSnapshot() as SkiaImage)
  paint.dispose()
  surface.dispose()
}
const result = finished.at(-1)
if (!result) throw new Error('No se pudo revelar la foto')
await encodeJpeg(output, result.encodeToBytes())
