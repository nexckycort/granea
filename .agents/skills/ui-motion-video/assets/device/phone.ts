// Teléfono genérico modelado con Three.js. La proporción del lienzo de la interfaz fija la del cuerpo.
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, flat, glassMaterial, mesh, rounded, type Body, type Point } from './shapes.ts'

/** Centro del objetivo principal, para entrar por él. */
export const lens: Point = [0.27, 0.8]
const screenDepth = 0.0525

function lensTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  const disc = (x: number, y: number, r: number, fill: string | CanvasGradient) => {
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fillStyle = fill
    c.fill()
  }
  c.fillStyle = '#050506'
  c.fillRect(0, 0, 1024, 1024)
  c.translate(512, 512)
  for (let i = 0; i < 9; i++) {
    c.beginPath()
    c.arc(0, 0, 500 - i * 42, 0, 7)
    c.strokeStyle = i % 2 ? '#1d1b1a' : '#0b0b0c'
    c.lineWidth = i % 2 ? 5 : 34
    c.stroke()
  }
  const coating = c.createRadialGradient(-60, -80, 10, 0, 0, 300)
  coating.addColorStop(0, '#3a2b55')
  coating.addColorStop(0.35, '#1b2440')
  coating.addColorStop(0.7, '#0b0d14')
  coating.addColorStop(1, '#040405')
  disc(0, 0, 300, coating)
  disc(0, 0, 105, '#000')
  for (const [x, y, r, alpha] of [[-120, -140, 70, 0.5], [110, 130, 38, 0.35]] as const) {
    const glint = c.createRadialGradient(x, y, 0, x, y, r)
    glint.addColorStop(0, `rgba(255,214,170,${alpha})`)
    glint.addColorStop(1, 'rgba(255,190,140,0)')
    disc(x, y, r, glint)
  }
  return canvasTexture(canvas)
}

export function createPhone(ui: HTMLCanvasElement, environment: THREE.Texture): Body {
  const width = 0.94
  const height = (width * ui.height) / ui.width
  const bodyWidth = 0.982
  const bodyHeight = height + 0.042
  const group = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, back = false) => {
    const part = mesh(group, geometry, material, x, y, z)
    if (back) part.rotation.y = Math.PI
    return part
  }
  const metal = new THREE.MeshStandardMaterial({ color: '#cbbfae', metalness: 1, roughness: 0.24 })
  const dark = new THREE.MeshStandardMaterial({ color: '#0a0908', metalness: 0.2, roughness: 0.25 })

  const body = new THREE.ExtrudeGeometry(rounded(bodyWidth - 0.03, bodyHeight - 0.03, 0.12), { depth: 0.062, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 8, curveSegments: 40 })
  add(toCreasedNormals(body, 0.6), metal, 0, 0, -0.031)
  for (const [y, length] of [[0.42, 0.16], [0.18, 0.26]] as const) add(new THREE.CapsuleGeometry(0.011, length, 6, 12), metal, bodyWidth / 2 + 0.008, y, 0)

  const front = flat(bodyWidth - 0.008, bodyHeight - 0.008, 0.135)
  add(front, new THREE.MeshBasicMaterial({ color: '#020202' }), 0, 0, 0.0515)
  const texture = canvasTexture(ui)
  add(flat(width, height, 0.115), new THREE.MeshBasicMaterial({ map: texture }), 0, 0, screenDepth)
  const glass = glassMaterial(environment)
  add(front, glass, 0, 0, 0.0535)

  add(flat(bodyWidth - 0.012, bodyHeight - 0.012, 0.133), new THREE.MeshStandardMaterial({ color: '#3a332c', metalness: 0.55, roughness: 0.42 }), 0, 0, -0.0517, true)
  const optics = new THREE.MeshBasicMaterial({ map: lensTexture() })
  for (const [x, y, r] of [[...lens, 0.125], [0.27, 0.49, 0.125], [0, 0.645, 0.085]] as const) {
    const ring = (radius: number, depth: number, material: THREE.Material, z: number) => {
      add(new THREE.CylinderGeometry(radius, radius * 1.03, depth, 72), material, x, y, z).rotation.x = -Math.PI / 2
    }
    ring(r, 0.05, metal, -0.07)
    ring(r * 0.88, 0.052, dark, -0.0705)
    const disc = new THREE.CircleGeometry(r * 0.84, 72)
    add(disc, optics, x, y, -0.0968, true)
    add(disc, glass, x, y, -0.0975, true)
  }
  add(new THREE.CircleGeometry(0.03, 40), new THREE.MeshStandardMaterial({ color: '#fff0d5', roughness: 0.5 }), 0, 0.84, -0.053, true)

  return { group, metals: [metal], texture, screenDepth, uv: (x, y) => [(x / ui.width - 0.5) * width, (0.5 - y / ui.height) * height] }
}
