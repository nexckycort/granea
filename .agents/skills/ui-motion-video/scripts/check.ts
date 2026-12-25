// bun check.ts   Comprueba que Chromium arranca y con qué dibuja. Lo usa setup.sh.
import { openGraphics } from './browser.ts'

try {
  const { browser, version, gpu, software } = await openGraphics()
  console.log(`${version}  ${gpu}`)
  if (software) console.log('Aviso: no hay tarjeta gráfica disponible. Funciona, pero el render será mucho más lento.')
  await browser.close()
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  // Si falta una biblioteca, basta con su nombre.
  console.error(message.match(/error while loading shared libraries: .*/)?.[0] ?? message.split('\n').slice(0, 12).join('\n'))
  process.exit(1)
}
