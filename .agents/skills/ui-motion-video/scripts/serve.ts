// bun serve.ts [carpeta] [puerto]   Sirve una producción en 127.0.0.1 y convierte los .ts para el navegador.
import { resolve, sep } from 'node:path'

export function serve(folder: string, port = 0) {
  const root = resolve(folder)
  const typescript = new Bun.Transpiler({ loader: 'ts', target: 'browser' })
  return Bun.serve({
    hostname: '127.0.0.1',
    port,
    async fetch(request) {
      const name = decodeURIComponent(new URL(request.url).pathname)
      const path = resolve(root, '.' + (name.endsWith('/') ? name + 'index.html' : name))
      const file = Bun.file(path)
      if (!path.startsWith(root + sep) || !(await file.exists())) return new Response('No existe', { status: 404 })
      if (!path.endsWith('.ts')) return new Response(file)
      return new Response(typescript.transformSync(await file.text()), { headers: { 'content-type': 'text/javascript' } })
    },
  })
}

if (import.meta.main) {
  const [folder = '.', port = '8765'] = process.argv.slice(2)
  console.log(serve(folder, Number(port)).url.href)
}
