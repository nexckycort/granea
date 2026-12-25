// Ventana de navegador flotante, sin marca. La barra también se puede dibujar dentro de otra pantalla con drawBar.
import * as THREE from 'three'
import { canvasTexture, flat, glassMaterial, mesh, slab, type Body } from './shapes.ts'

export interface BarOptions {
  address: string
  title?: string
  dark?: boolean
  font?: string
}

/** Pestaña, flechas y dirección. `h` fija la escala de todo lo demás. */
export function drawBar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, { address, title = address, dark = true, font = 'system-ui, sans-serif' }: BarOptions) {
  const [back, tab, field, ink, faint] = dark ? ['#1b1b1e', '#2b2b30', '#1b1b1e', '#f1eee9', '#8f8c88'] : ['#dedbd6', '#f8f6f3', '#e6e3de', '#23211e', '#85817b']
  const strip = h * 0.44
  const box = (left: number, top: number, width: number, height: number, r: number, fill: string) => {
    c.beginPath()
    c.roundRect(x + left, y + top, width, height, r)
    c.fillStyle = fill
    c.fill()
  }
  const label = (text: string, left: number, middle: number, size: number, color: string, room: number) => {
    c.font = `${size}px ${font}`
    c.fillStyle = color
    c.fillText(text, x + left, y + middle, room)
  }
  c.save()
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.fillStyle = back
  c.fillRect(x, y, w, h)
  c.fillStyle = tab
  c.fillRect(x, y + strip, w, h - strip)
  for (let i = 0; i < 3; i++) box(h * (0.2 + i * 0.2), strip * 0.5 - h * 0.055, h * 0.11, h * 0.11, h, faint)
  c.beginPath()
  c.roundRect(x + h * 0.95, y + strip * 0.18, h * 2.5, strip, [h * 0.1, h * 0.1, 0, 0])
  c.fillStyle = tab
  c.fill()
  label(title, h * 1.15, strip * 0.6, h * 0.15, ink, h * 1.9)
  label('×', h * 3.22, strip * 0.6, h * 0.17, faint, h)
  label('+', h * 3.62, strip * 0.58, h * 0.2, faint, h)
  const middle = strip + (h - strip) / 2
  label('←', h * 0.22, middle, h * 0.22, ink, h)
  label('→', h * 0.58, middle, h * 0.22, faint, h)
  label('↻', h * 0.94, middle, h * 0.22, ink, h)
  box(h * 1.35, strip + h * 0.09, w - h * 1.65, h - strip - h * 0.18, h, field)
  label(address, h * 1.62, middle, h * 0.165, ink, w - h * 2.2)
  c.restore()
}

export function createBrowser(options: BarOptions) {
  return (ui: HTMLCanvasElement, environment: THREE.Texture): Body => {
    const width = 2.4
    const height = (width * ui.height) / ui.width
    const barHeight = 0.15
    const total = height + barHeight
    const depth = 0.026
    const screenDepth = depth / 2 + 0.002
    const radius = 0.05
    const group = new THREE.Group()
    const frame = new THREE.MeshStandardMaterial({ color: options.dark === false ? '#d9d5cf' : '#77736d', metalness: 0.8, roughness: 0.32 })
    mesh(group, slab(width + 0.012, total + 0.012, radius + 0.006, depth, 0.006), frame)

    // Barra y contenido comparten placa redondeada: cada uno ocupa su franja.
    const bar = document.createElement('canvas')
    bar.width = 2880
    bar.height = Math.round((2880 * barHeight) / width)
    drawBar(bar.getContext('2d')!, 0, 0, bar.width, bar.height, options)
    const texture = canvasTexture(ui)
    const split = height / total
    const material = new THREE.ShaderMaterial({
      uniforms: { page: { value: texture }, bar: { value: canvasTexture(bar) }, split: { value: split } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // Las dos lecturas van fuera de la condición para que el mipmap no se rompa en la unión.
      fragmentShader: 'uniform sampler2D page,bar;uniform float split;varying vec2 u;void main(){vec4 a=texture2D(page,vec2(u.x,u.y/split)),b=texture2D(bar,vec2(u.x,(u.y-split)/(1.-split)));gl_FragColor=vec4((u.y<split?a:b).rgb,1.);}',
    })
    mesh(group, flat(width, total, radius), material, 0, 0, screenDepth)
    mesh(group, flat(width, total, radius), glassMaterial(environment, 0.05), 0, 0, screenDepth + 0.001)
    const contentY = -barHeight / 2
    return { group, metals: [frame], texture, screenDepth, uv: (x, y) => [(x / ui.width - 0.5) * width, contentY + (0.5 - y / ui.height) * height] }
  }
}
