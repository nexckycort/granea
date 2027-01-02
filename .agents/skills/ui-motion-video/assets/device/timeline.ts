import { withClips } from './clips.ts'

// Línea de tiempo por pulsos y lo que la página ofrece a los scripts de render.
declare global {
  interface Window {
    /** Duración en segundos. */
    duration: number
    draw(time: number): void | Promise<void>
    ready: Promise<void>
    /** Devuelve la portada como PNG en una URL de datos. */
    cover(): Promise<string>
  }
}

/** Un plano recibe el pulso desde su comienzo. */
export type Shot = (beat: number) => void

export function timeline(g: CanvasRenderingContext2D, secondsPerBeat: number, plan: [shot: Shot, beats: number][]) {
  let total = 0
  const table = plan.map(([shot, beats]) => {
    const start = total
    total += beats
    return { shot, start }
  })
  window.duration = total * secondsPerBeat
  window.draw = time =>
    withClips(() => {
      const beat = time / secondsPerBeat + 1e-6
      const current = table.findLast(({ start }) => start <= beat)
      g.fillStyle = '#000'
      g.fillRect(0, 0, g.canvas.width, g.canvas.height)
      current?.shot(beat - current.start)
    })
}
