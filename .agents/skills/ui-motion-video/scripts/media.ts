// Puente con FFmpeg: decodifica, codifica y convierte sin otras librerías de imagen.
export interface Pixels {
  width: number
  height: number
  data: Uint8Array
}

/** Ejecuta un programa y devuelve su salida. Falla si el programa falla. */
export async function run(command: string[], input?: Uint8Array) {
  const process = Bun.spawn(command, { stdin: input ? new Blob([input as Uint8Array<ArrayBuffer>]) : 'ignore', stdout: 'pipe', stderr: 'inherit' })
  const output = new Uint8Array(await new Response(process.stdout).arrayBuffer())
  if (await process.exited) throw new Error(`${command[0]} falló`)
  return output
}

const ffmpeg = ['ffmpeg', '-v', 'error', '-nostdin']

export async function readPixels(path: string): Promise<Pixels> {
  const probe = JSON.parse(new TextDecoder().decode(await run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', path]))) as { streams: { width: number; height: number }[] }
  const size = probe.streams[0]
  if (!size) throw new Error(`${path} no es una imagen`)
  // -noautorotate mantiene el tamaño que informa ffprobe. Las fotos deben venir ya giradas.
  const data = await run([...ffmpeg, '-noautorotate', '-i', path, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return { ...size, data }
}

const raw = (format: string, width: number, height: number) => ['-f', 'rawvideo', '-pix_fmt', format, '-s', `${width}x${height}`, '-i', 'pipe:0']

export function resize({ width, height, data }: Pixels, format: 'rgb24' | 'gray', to: { width: number; height: number }) {
  return run(['ffmpeg', '-v', 'error', ...raw(format, width, height), '-vf', `scale=${to.width}:${to.height}:flags=lanczos+accurate_rnd+full_chroma_int`, '-f', 'rawvideo', '-pix_fmt', format, '-'], data)
}

export async function writePng(path: string, { width, height, data }: Pixels) {
  await run(['ffmpeg', '-v', 'error', '-y', ...raw('rgba', width, height), '-frames:v', '1', '-update', '1', path], data)
}

/** Codificador H.264 que recibe fotogramas JPEG en orden. */
export function encoder(output: string, { overwrite = true, preset = 'fast' } = {}) {
  const options = '-f image2pipe -framerate 30 -vcodec mjpeg -i - -vf scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:v libx264 -threads 6 -crf 15 -g 60 -movflags +faststart'
  const process = Bun.spawn(['ffmpeg', '-v', 'error', overwrite ? '-y' : '-n', ...options.split(' '), '-preset', preset, output], { stdin: 'pipe', stdout: 'inherit', stderr: 'inherit' })
  return {
    async write(frame: Uint8Array) {
      process.stdin.write(frame)
      await process.stdin.flush()
    },
    async close() {
      await process.stdin.end()
      if (await process.exited) throw new Error('ffmpeg falló')
    },
    kill: () => process.kill(),
  }
}

/** Guarda una imagen PNG como JPEG de alta calidad. */
export async function encodeJpeg(path: string, png: Uint8Array) {
  await run(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-i', 'pipe:0', '-frames:v', '1', '-update', '1', '-pix_fmt', 'yuvj444p', '-q:v', '2', path], png)
}
