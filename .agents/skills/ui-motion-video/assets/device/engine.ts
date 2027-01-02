// Motor de demos con aparatos 3D: escena, poses, desenfoque de movimiento y portada. Todo depende solo del tiempo.
import * as THREE from 'three'
import { isCollecting } from './clips.ts'
import { clamp, words as drawWords, type Line } from './motion.ts'
import { canvasTexture, flat, type Body, type Point } from './shapes.ts'

export type Turn = [pitch: number, yaw: number, roll: number]
/** Un punto del aparato, su lugar en el encuadre, la escala y los giros en grados. */
export type Pose = [point: Point, place: Point, scale: number, turn: Turn]
export type Key = [time: number, ...pose: Pose]

export interface Area {
  x: number
  y: number
  width: number
  height: number
  radius: number
}

export interface Panel {
  /** Separa el panel de la pantalla, en unidades de la escena. 0 lo deja pegado e invisible. */
  lift(height: number): void
}

export type Device<B extends Body = Body> = B & {
  /** Coloca el aparato según sus claves. La curva de Hermite evita que la cámara se frene en cada una. */
  pose(keys: Key[], time: number): void
  /** Trozo de la interfaz, en píxeles del lienzo, que puede despegarse de la pantalla. `under` es el color del hueco que deja. */
  panel(area: Area, under: string): Panel
}

export interface Layer {
  /** Objetos de la escena que forman la capa. */
  show: THREE.Object3D[]
  shadow: { x: number; y: number; blur: number; strength: number }
}

interface StageOptions {
  /** Recibe el fotograma terminado. */
  canvas: HTMLCanvasElement
  wide: boolean
  /** Tiempo de obturador en segundos: más largo, más estela. */
  shutter?: number
  samples?: number
}

const quadVertex = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}'

function studioLight(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene()
  room.background = new THREE.Color('#050505')
  const softbox = (position: [number, number, number], width: number, height: number, power: number, color = '#fff') => {
    const light = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    light.position.set(...position)
    light.lookAt(0, 0, 0)
    room.add(light)
  }
  softbox([-6, 2, 2], 1.6, 9, 14, '#fff3e2')
  softbox([6, 1, 1], 1, 9, 10, '#ffe6c8')
  softbox([0, 7, 2], 9, 1.6, 9)
  softbox([2, -6, 4], 7, 0.8, 5, '#ffcf9a')
  softbox([-3, 3, 8], 2.4, 3, 0.8)
  softbox([4, -1, -7], 3, 8, 7)
  softbox([-5, 0, -6], 1, 8, 9, '#ffd9ae')
  return new THREE.PMREMGenerator(renderer).fromScene(room, 0.015).texture
}

/** Con `?draft` en la dirección, o DRAFT=1 al renderizar: mismos planos y tiempos, con menos pasadas y el 3D a la mitad de tamaño. */
const draft = new URLSearchParams(location.search).has('draft')
const detail = draft ? 0.5 : 1

export function createStage({ canvas, wide, shutter = 0.42 / 30, samples = 28 }: StageOptions) {
  const count = draft ? Math.min(8, samples) : samples
  const W = (canvas.width = wide ? 1920 : 1080)
  const H = (canvas.height = wide ? 1080 : 1920)
  const g = canvas.getContext('2d', { alpha: false })!
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  renderer.setSize(W * detail, H * detail, false)
  renderer.toneMapping = THREE.NoToneMapping
  renderer.autoClear = false
  const VH = wide ? 2.75 : 3.3
  const VW = (VH * W) / H
  const fov = 26
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, W / H, 0.05, 60)
  camera.position.z = VH / 2 / Math.tan((fov * Math.PI) / 360)
  const environment = (scene.environment = studioLight(renderer))
  const devices: Device[] = []
  const panels: THREE.Group[] = []
  const refresh = () => {
    for (const { group, texture } of devices) if (group.visible) texture.needsUpdate = true
  }

  /** Añade un aparato. `ui` es su pantalla y fija la proporción del modelo. */
  function add<B extends Body>(create: (ui: HTMLCanvasElement, environment: THREE.Texture) => B, ui: HTMLCanvasElement): Device<B> {
    const body = create(ui, environment)
    const device = Object.assign(body, {
      pose: (keys: Key[], time: number) => pose(body.group, keys, time),
      panel: (area: Area, under: string) => panel(body, ui, area, under),
    })
    scene.add(body.group)
    devices.push(device)
    return device
  }

  /** Muestra solo estos aparatos. */
  const only = (...shown: Device[]) => {
    for (const { group } of devices) group.visible = shown.some(device => device.group === group)
  }

  function panel(body: Body, ui: HTMLCanvasElement, { x, y, width, height, radius }: Area, under: string): Panel {
    const [left, top] = body.uv(x, y)
    const [right, bottom] = body.uv(x + width, y + height)
    const w = right - left
    const h = top - bottom
    const r = (radius * w) / width
    const geometry = flat(w, h, r)
    const { uv } = geometry.attributes
    if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * width) / ui.width, 1 - (y + (1 - uv.getY(i)) * height) / ui.height)
    const card = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: body.texture }))
    const soft = document.createElement('canvas')
    const margin = 0.25 * Math.max(w, h)
    soft.width = 512
    soft.height = Math.round((512 * (h + margin * 2)) / (w + margin * 2))
    const c = soft.getContext('2d')!
    const scale = 512 / (w + margin * 2)
    c.filter = `blur(${margin * 0.32 * scale}px)`
    c.beginPath()
    c.roundRect(margin * scale, margin * scale, w * scale, h * scale, r * scale)
    c.fill()
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w + margin * 2, h + margin * 2), new THREE.MeshBasicMaterial({ map: canvasTexture(soft), transparent: true, depthWrite: false }))
    const center = [(left + right) / 2, (top + bottom) / 2] as const
    // El hueco es un poco mayor para tapar el borde suavizado del panel original.
    const hole = new THREE.Mesh(flat(w * 1.004, h * 1.004, r), new THREE.MeshBasicMaterial({ color: under }))
    hole.position.set(...center, body.screenDepth + 0.0015)
    const group = new THREE.Group().add(hole, shadow, card)
    group.visible = false
    body.group.add(group)
    panels.push(group)
    return {
      lift(amount) {
        group.visible = amount > 0.001
        card.position.set(...center, body.screenDepth + 0.0025 + amount)
        shadow.position.set(center[0] + amount * 0.12, center[1] - amount * 0.25, body.screenDepth + 0.002)
        shadow.material.opacity = Math.min(0.5, amount * 4)
      },
    }
  }

  function pose(group: THREE.Group, keys: Key[], time: number) {
    const rows = keys.map(([t, point, place, scale, turn]) => [t, [...point, ...place, Math.log(scale), ...turn]] as const)
    let i = 0
    while (i < rows.length - 2 && time > rows[i + 1]![0]) i++
    const [t0, p0] = rows[i]!
    const [t1, p1] = rows[i + 1] ?? rows[i]!
    const before = rows[i - 1]
    const after = rows[i + 2]
    const span = t1 - t0 || 1
    const u = clamp((time - t0) / span)
    const slope = (a: number, b: number) => (Math.sign(a) === Math.sign(b) ? (2 * a * b) / (a + b || 1) : 0)
    const [px, py, x, y, logScale, pitch, yaw, roll] = p0.map((a, j) => {
      const b = p1[j]!
      const d = (b - a) / span
      const start = before ? slope((a - before[1][j]!) / (t0 - before[0]), d) : 0
      const end = after ? slope(d, (after[1][j]! - b) / (after[0] - t1)) : 0
      return (2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * span * start + (-2 * u ** 3 + 3 * u * u) * b + (u ** 3 - u * u) * span * end
    }) as [number, number, number, number, number, number, number, number]
    const degrees = Math.PI / 180
    const scale = Math.exp(logScale)
    group.rotation.set((pitch + 1.2 * Math.sin(time * 0.9)) * degrees, (yaw + 1.8 * Math.sin(time * 0.65 + 1)) * degrees, (roll + 0.6 * Math.sin(time * 0.5)) * degrees)
    group.scale.setScalar(scale)
    const anchor = new THREE.Vector3(px, py, 0).applyEuler(group.rotation).multiplyScalar(scale)
    group.position.set(x - anchor.x, y - anchor.y, -anchor.z)
  }

  // Acumula varias pasadas en luz lineal: desenfoque de movimiento en el video y bordes suaves en la portada.
  const one = new THREE.WebGLRenderTarget(W * detail, H * detail, { type: THREE.HalfFloatType, samples: 4 })
  // Sumar en media precisión desvía los colores. Si la tarjeta no sabe mezclar en precisión completa, es lo que queda.
  const exact = renderer.extensions.has('EXT_color_buffer_float') && renderer.extensions.has('EXT_float_blend')
  const sum = new THREE.WebGLRenderTarget(W * detail, H * detail, { type: exact ? THREE.FloatType : THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const accumulator = new THREE.ShaderMaterial({
    uniforms: { image: { value: one.texture }, weight: { value: 1 } },
    vertexShader: quadVertex,
    fragmentShader: 'uniform sampler2D image;uniform float weight;varying vec2 u;void main(){gl_FragColor=vec4(min(texture2D(image,u).rgb,vec3(4.))*weight,1.);}',
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  })
  const show = new THREE.ShaderMaterial({
    uniforms: { image: { value: sum.texture } },
    vertexShader: quadVertex,
    fragmentShader: 'uniform sampler2D image;varying vec2 u;void main(){vec3 c=clamp(texture2D(image,u).rgb,0.,1.);c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c,1.);}',
    depthTest: false,
  })
  const quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2), accumulator)
  const quadScene = new THREE.Scene().add(quad)
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  function accumulate(count: number, background: THREE.Color, prepare: (index: number) => void) {
    renderer.setClearColor(0, 1)
    renderer.setRenderTarget(sum)
    renderer.clear()
    renderer.setClearColor(background, 1)
    accumulator.uniforms.weight!.value = 1 / count
    for (let i = 0; i < count; i++) {
      prepare(i)
      renderer.setRenderTarget(one)
      renderer.clear()
      renderer.render(scene, camera)
      quad.material = accumulator
      renderer.setRenderTarget(sum)
      renderer.render(quadScene, quadCamera)
    }
    quad.material = show
    renderer.setRenderTarget(null)
    renderer.render(quadScene, quadCamera)
  }

  /** Dibuja el fotograma. `set` coloca la escena en cada instante mientras el obturador está abierto. `background` es un color, como '#CDFF3D'. */
  function render3D(set: (time: number) => void, time: number, background = '#000') {
    // Cada plano levanta los suyos en `set`. Sin esto quedarían los del plano dibujado antes.
    for (const panel of panels) panel.visible = false
    if (isCollecting()) return set(time)
    refresh()
    accumulate(count, new THREE.Color(background), i => set(time + ((i + 0.5) / count - 0.5) * shutter))
    g.drawImage(renderer.domElement, 0, 0, W, H)
  }

  /** En vertical el título va arriba: funde lo que pase por detrás hacia el color del fondo, en `r,g,b`. */
  function shade(amount: number, color = '0,0,0') {
    if (wide || amount <= 0) return
    const gradient = g.createLinearGradient(0, 0, 0, H * 0.31)
    gradient.addColorStop(0, `rgba(${color},${0.96 * amount})`)
    gradient.addColorStop(0.72, `rgba(${color},${0.9 * amount})`)
    gradient.addColorStop(1, `rgba(${color},0)`)
    g.fillStyle = gradient
    g.fillRect(0, 0, W, H * 0.31)
  }

  const words = (lines: Line[], time: number, end = Infinity, place: { x: number; y: number; align?: 'center' | 'left' } = { x: W / 2, y: H / 2 }) => drawWords(g, lines, time, end, place)

  /**
   * Recorte de una persona en el plano de la pantalla, que puede salirse del aparato.
   * Las medidas son píxeles del lienzo de la interfaz. `clip` es la altura donde termina la persona.
   */
  function cutout({ group: body, uv, screenDepth }: Body, image: HTMLImageElement, { x, y, width, clip }: { x: number; y: number; width: number; clip: number }) {
    const height = (width * image.height) / image.width
    const kept = Math.min(1, (clip - y) / height)
    const [left, top] = uv(x, y)
    const [right, bottom] = uv(x + width, y + height * kept)
    const map = new THREE.Texture(image)
    map.premultiplyAlpha = true
    map.anisotropy = 16
    map.needsUpdate = true
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, kept: { value: kept } },
      vertexShader: 'uniform float kept;varying vec2 u;void main(){u=vec2(uv.x,1.-(1.-uv.y)*kept);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // Pasa a luz lineal con el color sin multiplicar, para no oscurecer el pelo.
      fragmentShader: 'uniform sampler2D map;varying vec2 u;void main(){vec4 t=texture2D(map,u);vec3 c=t.rgb/max(t.a,1e-4);c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));gl_FragColor=vec4(c*t.a,t.a);}',
      transparent: true,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    })
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(right - left, top - bottom), material)
    plane.position.set((left + right) / 2, (top + bottom) / 2, screenDepth)
    const group = new THREE.Group().add(plane)
    body.updateMatrix()
    group.applyMatrix4(body.matrix)
    scene.add(group)
    return group
  }

  /** La misma pose sobre negro y sobre blanco: su diferencia es la transparencia. */
  function capture(objects: THREE.Object3D[]) {
    const visible = scene.children.map(child => child.visible)
    for (const child of scene.children) child.visible = objects.includes(child)
    const metals = devices.flatMap(device => device.metals).map(metal => ({ metal, roughness: metal.roughness }))
    for (const { metal } of metals) metal.roughness = Math.max(0.5, metal.roughness) // En una imagen fija el reflejo nítido se ve punteado.
    refresh()
    const picture = document.createElement('canvas')
    picture.width = W
    picture.height = H
    const c = picture.getContext('2d', { willReadFrequently: true })!
    const [black, white] = [0, 0xffffff].map(background => {
      accumulate(25, new THREE.Color(background), i => camera.setViewOffset(W, H, ((i % 5) - 2) / 5, (Math.floor(i / 5) - 2) / 5, W, H))
      c.drawImage(renderer.domElement, 0, 0, W, H)
      return c.getImageData(0, 0, W, H)
    }) as [ImageData, ImageData]
    camera.clearViewOffset()
    for (const { metal, roughness } of metals) metal.roughness = roughness
    scene.children.forEach((child, i) => (child.visible = visible[i]!))
    for (let i = 0; i < black.data.length; i += 4) {
      let difference = 0
      for (let j = i; j < i + 3; j++) difference += white.data[j]! - black.data[j]!
      const alpha = clamp(1 - difference / 765)
      for (let j = i; j < i + 3; j++) black.data[j] = alpha ? black.data[j]! / alpha : 0
      black.data[i + 3] = alpha * 255
    }
    c.putImageData(black, 0, 0)
    return picture
  }

  /** Pinta las capas de atrás hacia delante, cada una con su sombra, sobre lo que ya hay en el fotograma. */
  function stack(layers: Layer[]) {
    for (const { show, shadow } of layers) {
      const picture = capture(show)
      const shape = document.createElement('canvas')
      shape.width = W
      shape.height = H
      const c = shape.getContext('2d')!
      c.drawImage(picture, 0, 0)
      c.globalCompositeOperation = 'source-in'
      c.fillStyle = '#331a0d'
      c.fillRect(0, 0, W, H)
      g.save()
      g.globalCompositeOperation = 'multiply'
      g.globalAlpha = shadow.strength
      g.filter = `blur(${shadow.blur}px)`
      g.drawImage(shape, shadow.x, shadow.y)
      g.restore()
      g.drawImage(picture, 0, 0)
    }
  }

  return { g, W, H, X: W / 2, Y: H / 2, VW, VH, scene, camera, add, only, render3D, words, shade, cutout, stack }
}
