const get = <T extends Element>(selector: string) => {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`Missing ${selector}`)
  return element
}

const canvas = get<HTMLCanvasElement>('#scene')
const grain = get<HTMLCanvasElement>('#grain')
const mix = get<HTMLInputElement>('#mix')
const compare = get<HTMLButtonElement>('#compare')
const message = get<HTMLElement>('#msg')
const phoneScreen = get<HTMLImageElement>('#screen')
const context = canvas.getContext('2d')
const grainContext = grain.getContext('2d')

const photos = [
  { file: 'sol', title: 'Retrato con margarita' },
  { file: 'mar', title: 'Ola al amanecer' },
  { file: 'sierra', title: 'Montañas al atardecer' },
  { file: 'piel', title: 'Retrato de estudio' },
  { file: 'ruta', title: 'Ruta del desierto' },
]
const looks = [
  { name: 'Original', filter: 'none' },
  { name: 'Solar', filter: 'sepia(.34) saturate(1.5) contrast(1.12) brightness(1.07)' },
  { name: 'Cine', filter: 'saturate(.73) hue-rotate(19deg) contrast(1.25)' },
  { name: 'Ámbar', filter: 'sepia(.66) saturate(1.15) brightness(1.08) contrast(.88)' },
  { name: 'Plata', filter: 'grayscale(1) contrast(1.18)' },
]
const neutralAtOne = new Set(['brightness', 'contrast', 'saturate'])
const photoUrl = (file: string) => `/photos/${file}.jpg`
// The hero and the CSS backgrounds already download sol, mar and sierra in full, so a thumbnail would only add bytes.
const withThumbnail = new Set(['piel', 'ruta'])
const galleryUrl = (file: string) => (withThumbnail.has(file) ? `/photos/${file}-640.webp` : photoUrl(file))

let look = 1
let photo = 0
let source: HTMLImageElement | undefined
let showOriginal = false
let custom = false
let request = 0

function drawGrain(width: number, height: number) {
  if (!grainContext) return
  grain.width = width
  grain.height = height
  const pixels = grainContext.createImageData(width, height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = Math.random() * 255
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = noise
    pixels.data[i + 3] = 255
  }
  grainContext.putImageData(pixels, 0, 0)
}

function draw() {
  if (!source || !context) return
  const ratio = Math.min(devicePixelRatio, 1.6)
  const w = (canvas.width = Math.round(canvas.clientWidth * ratio))
  const h = (canvas.height = Math.round(canvas.clientHeight * ratio))
  const mobile = w / h < 0.93
  const a = source.naturalWidth
  const b = source.naturalHeight
  if (!custom && photo === 0) {
    // The hero portrait sits right of the headline; its edges are stretched to fill the frame.
    const k = Math.max((w * (mobile ? 1.23 : 0.83)) / a, (h * 1.12) / b)
    const x = w * (mobile ? 0.62 : 0.714) - (a * k) / 2
    const y = Math.min(0, h * (mobile ? 0.216 : 0.334) - b * k * 0.28)
    if (x > 0) context.drawImage(source, 0, 0, 2, b, 0, y, x + 2, k * b)
    context.drawImage(source, x, y, k * a, k * b)
    if (y + k * b < h)
      context.drawImage(source, 0, b - 3, a, 2, x, y + k * b - 1, k * a, h - y - k * b + 2)
  } else {
    const k = Math.max(w / a, h / b)
    const bias = photo === 3 && !custom ? 0.31 : 0.5
    context.drawImage(source, (w - k * a) / 2, (h - k * b) * bias, a * k, b * k)
  }
  drawGrain(w, h)
}

function scaledFilter(filter: string, amount: number) {
  return filter.replace(/([\w-]+)\(([\d.]+)(deg)?\)/g, (_, key: string, value: string, deg?: string) => {
    const base = neutralAtOne.has(key) ? 1 : 0
    return `${key}(${base + (Number(value) - base) * amount}${deg ?? ''})`
  })
}

function refresh() {
  const amount = Number(mix.value) / 100
  const plain = showOriginal || look === 0
  const filter = plain ? 'none' : scaledFilter(looks[look]?.filter ?? 'none', amount)
  canvas.style.filter = filter
  grain.style.opacity = String(plain ? 0 : amount * 0.23)
  get<HTMLOutputElement>('#val').value = mix.value
  mix.style.setProperty('--pos', `${mix.value}%`)
  mix.disabled = look === 0
  get<HTMLElement>('.amount').style.opacity = look === 0 ? '.5' : '1'
  compare.setAttribute('aria-pressed', String(showOriginal))
  get('#compare span').textContent = showOriginal ? 'Ver edición' : 'Ver original'
  document
    .querySelectorAll('.looks button')
    .forEach((button, i) => button.setAttribute('aria-pressed', String(look === i)))
  document.querySelectorAll<HTMLImageElement>('.photos img').forEach((image) => {
    image.style.filter = filter
  })
}

function updateThumbnails(image: HTMLImageElement) {
  const thumb = document.createElement('canvas')
  thumb.width = 200
  thumb.height = 150
  const k = Math.max(200 / image.width, 150 / image.height)
  thumb
    .getContext('2d')
    ?.drawImage(image, (200 - image.width * k) / 2, (150 - image.height * k) * 0.29, image.width * k, image.height * k)
  const src = thumb.toDataURL('image/jpeg', 0.84)
  document.querySelectorAll<HTMLImageElement>('.looks img').forEach((thumbnail) => {
    thumbnail.src = src
  })
}

function choose(url: string, index: number) {
  const id = ++request
  const image = new Image()
  image.onload = () => {
    if (id !== request) return
    source = image
    custom = index < 0
    photo = index
    showOriginal = false
    draw()
    refresh()
    updateThumbnails(image)
    message.textContent = custom ? 'Vista previa local. Tu foto se queda en este dispositivo.' : ''
    if (custom) URL.revokeObjectURL(url)
  }
  image.onerror = () => {
    message.textContent = 'No se pudo abrir la imagen. Prueba con JPG o PNG.'
    if (index < 0) URL.revokeObjectURL(url)
  }
  image.src = url
}

looks.forEach(({ name, filter }, i) => {
  const button = document.createElement('button')
  const image = document.createElement('img')
  const label = document.createElement('span')
  image.alt = ''
  image.style.filter = filter
  label.textContent = name
  button.append(image, label)
  button.onclick = () => {
    look = i
    showOriginal = false
    refresh()
  }
  get('.looks').append(button)
})

photos.forEach(({ file, title }, i) => {
  const button = document.createElement('button')
  const image = document.createElement('img')
  image.alt = title
  image.loading = 'lazy'
  image.src = galleryUrl(file)
  button.append(image)
  button.setAttribute('aria-label', `Probar con ${title}`)
  button.onclick = () => {
    choose(photoUrl(file), i)
    get('#inicio').scrollIntoView()
  }
  get('.photos').append(button)
})

mix.oninput = () => {
  showOriginal = false
  refresh()
}
compare.onclick = () => {
  showOriginal = !showOriginal
  refresh()
}
get<HTMLButtonElement>('#next').onclick = () => {
  const next = (Math.max(photo, -1) + 1) % photos.length
  choose(photoUrl(photos[next]?.file ?? 'sol'), next)
}

const fileInput = get<HTMLInputElement>('#file')
get<HTMLButtonElement>('#open').onclick = () => fileInput.click()
fileInput.onchange = () => {
  const file = fileInput.files?.[0]
  if (file) choose(URL.createObjectURL(file), -1)
  fileInput.value = ''
}

const tools = document.querySelectorAll<HTMLDetailsElement>('#estudio details')
tools.forEach((details) => {
  details.ontoggle = () => {
    if (!details.open) return
    tools.forEach((other) => {
      if (other !== details) other.open = false
    })
    phoneScreen.src = `/screens/${details.dataset.img}.png`
    phoneScreen.alt = `${details.querySelector('summary')?.textContent ?? ''} en Granea`
  }
})

new ResizeObserver(draw).observe(canvas)
choose(photoUrl('sol'), 0)
refresh()
export {}
