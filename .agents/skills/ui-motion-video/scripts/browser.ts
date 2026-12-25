// Abre Chromium y lo controla con Bun.WebView.   bun browser.ts   Muestra dónde está el Chromium de la skill.
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

// La revisión fija que instala setup.sh, para que el mismo proyecto se vea igual en cualquier equipo.
const revision = 1260

export function findChromium() {
  if (process.env.CHROME) return process.env.CHROME
  const cache = process.platform === 'darwin' ? join(homedir(), 'Library/Caches') : process.env.XDG_CACHE_HOME || join(homedir(), '.cache')
  const folder = process.env.PLAYWRIGHT_BROWSERS_PATH || join(cache, 'ms-playwright')
  const cwd = join(folder, `chromium_headless_shell-${revision}`)
  // El instalador escribe esta marca al terminar: sin ella, la descarga quedó a medias.
  const complete = new Bun.Glob('INSTALLATION_COMPLETE')
  const program = new Bun.Glob('*/{chrome-headless-shell,headless_shell}')
  try {
    const [path] = [...complete.scanSync({ cwd })].length ? [...program.scanSync({ cwd, absolute: true })] : []
    if (path) return path
  } catch {
    // La carpeta no existe.
  }
  throw new Error('Falta Chromium. Ejecuta setup.sh.')
}

export type Browser = Awaited<ReturnType<typeof openBrowser>>
export type Page = Awaited<ReturnType<Browser['newPage']>>

const flags = [
  '--headless',
  '--remote-debugging-port=0',
  // Solo abre páginas locales de la producción. El aislamiento falla en contenedores y en algunas distribuciones.
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-background-networking',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-ipc-flooding-protection',
  '--hide-scrollbars',
  '--mute-audio',
  // Sin tarjeta gráfica, WebGL dibuja con el procesador.
  '--enable-unsafe-swiftshader',
  // Mismos colores en cualquier pantalla.
  '--force-color-profile=srgb',
]

/** Bun.WebView desactiva la tarjeta gráfica del Chromium que abre, así que se abre aparte y se conecta a él. */
export async function openBrowser(args: string[]) {
  const program = findChromium()
  const profile = await mkdtemp(join(tmpdir(), 'ui-motion-'))
  const chromium = Bun.spawn([program, ...flags, `--user-data-dir=${profile}`, ...args, 'about:blank'], { stdin: 'ignore', stdout: 'ignore', stderr: 'pipe' })
  const kill = () => chromium.kill('SIGKILL')
  process.once('exit', kill)
  const views: Bun.WebView[] = []

  async function close() {
    for (const view of views) view.close()
    // Con SIGTERM cierra también sus procesos, que si no siguen escribiendo en el perfil.
    chromium.kill('SIGTERM')
    const timer = setTimeout(kill, 5000)
    await chromium.exited
    clearTimeout(timer)
    process.off('exit', kill)
    await rm(profile, { recursive: true, force: true, maxRetries: 5 })
  }

  const address = Promise.withResolvers<string>()
  // Se lee hasta el final: si el canal se llena, Chromium se detiene.
  void (async () => {
    const decoder = new TextDecoder()
    let log = ''
    let found = false
    for await (const chunk of chromium.stderr) {
      if (found) continue
      log += decoder.decode(chunk, { stream: true })
      const url = log.match(/DevTools listening on (ws:\/\/\S+)\s/)?.[1]
      if (!url) continue
      found = true
      address.resolve(url)
    }
    address.reject(new Error(`Chromium no arranca.\n${log.trim()}`))
  })()
  const timer = setTimeout(() => address.reject(new Error('Chromium no responde')), 60_000)
  let url: string
  try {
    url = await address.promise
  } catch (error) {
    await close()
    throw error
  } finally {
    clearTimeout(timer)
  }

  async function newPage({ width = 800, height = 600 } = {}) {
    const view = new Bun.WebView({ width, height, backend: { type: 'chrome', url } })
    views.push(view)
    await view.navigate('about:blank')
    const report = (text: string) => {
      if (!text.includes('GPU stall due to ReadPixels')) console.error(text.slice(0, 400))
    }
    const on = <Data>(name: `${string}.${string}`, listener: (data: Data) => void) => view.addEventListener(name, event => listener((event as unknown as { data: Data }).data))
    let failure = ''
    on<{ exceptionDetails: { text: string; exception?: { description?: string } } }>('Runtime.exceptionThrown', data => {
      failure = data.exceptionDetails.exception?.description ?? data.exceptionDetails.text
      report(`PAGE ${failure}`)
    })
    on<{ type: string; args: { value?: unknown; description?: string }[] }>('Runtime.consoleAPICalled', data => {
      if (data.type === 'error' || data.type === 'warning') report(data.args.map(arg => typeof arg.value === 'string' ? arg.value : arg.value === undefined ? arg.description : JSON.stringify(arg.value)).join(' '))
    })
    on<{ entry: { level: string; text: string; url?: string } }>('Log.entryAdded', ({ entry }) => {
      if (entry.level === 'error' || entry.level === 'warning') report(`${entry.text} ${entry.url ?? ''}`)
    })
    await view.cdp('Runtime.enable')
    await view.cdp('Log.enable')

    /** Ejecuta la función dentro de la página. Solo ve sus argumentos, que viajan como JSON. */
    const evaluate = <Args extends unknown[], Result>(action: (...args: Args) => Result, ...args: Args) =>
      view.evaluate<Awaited<Result>>(`(${action.toString()})(${args.map(arg => JSON.stringify(arg)).join(',')})`)

    /** Espera a que la página defina `window[name]`. Falla si antes hay un error en la página. */
    async function waitFor(name: string, timeout = 300_000) {
      const limit = performance.now() + timeout
      while (!(await evaluate(name => name in window, name))) {
        if (failure) throw new Error(`La página falló: ${failure}`)
        if (performance.now() > limit) throw new Error(`La página no define window.${name}`)
        await Bun.sleep(50)
      }
    }

    return {
      evaluate,
      waitFor,
      goto: (address: string) => view.navigate(address),
      screenshot: (format: 'png' | 'jpeg', quality?: number) => view.screenshot({ format, quality, encoding: 'buffer' }),
      version: async () => (await view.cdp<{ product: string }>('Browser.getVersion')).product,
      close: () => view.close(),
    }
  }

  return { newPage, close }
}

/** Navegador con WebGL 2. Usa la tarjeta gráfica y, si no hay, dibuja con el procesador. GL cambia las opciones. */
export async function openGraphics() {
  const angle = process.platform === 'darwin' ? 'metal' : 'gl-egl'
  const hardware = `--use-angle=${angle} --ignore-gpu-blocklist --enable-gpu`
  const options = process.env.GL ? [process.env.GL] : [hardware, '--use-angle=swiftshader']
  for (const option of options) {
    const browser = await openBrowser(option.split(' '))
    try {
      const page = await browser.newPage()
      const version = await page.version()
      const gpu = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2')
        const info = gl?.getExtension('WEBGL_debug_renderer_info')
        return gl && String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
      })
      if (gpu) return { browser, version, gpu, software: /swiftshader|llvmpipe/i.test(gpu) }
    } catch (error) {
      await browser.close()
      throw error
    }
    await browser.close()
  }
  throw new Error('Chromium no ofrece WebGL 2 en este equipo')
}

if (import.meta.main) {
  try {
    console.log(findChromium())
  } catch {
    process.exit(1)
  }
}
