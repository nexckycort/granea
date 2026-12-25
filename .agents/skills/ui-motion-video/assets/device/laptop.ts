// Portátil genérico. El plano de la pantalla es el del grupo, y la base gira sobre la bisagra.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, flat, glassMaterial, mesh, slab, type Body } from './shapes.ts'

export interface Laptop extends Body {
  /** Ángulo entre pantalla y teclado en grados: 0 cerrado, 110 en uso. */
  open(angle: number): void
}

type KeyCap = [label: string, units?: number]
const keys = (text: string): KeyCap[] => text.split(' ').map(label => [label])
const rows: KeyCap[][] = [
  [['esc', 1.5], ...keys('F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12'), ['']],
  [...keys('º 1 2 3 4 5 6 7 8 9 0 \' ¡'), ['borrar', 1.5]],
  [['tab', 1.5], ...keys('Q W E R T Y U I O P ` + ç')],
  [['mayús', 1.8], ...keys('A S D F G H J K L Ñ ´'), ['intro', 1.7]],
  [['shift', 2.35], ...keys('Z X C V B N M , . -'), ['shift', 2.15]],
  [['fn'], ['ctrl'], ['alt'], ['cmd', 1.25], ['', 5], ['cmd', 1.25], ['alt'], ['←'], ['↕'], ['→']],
]
const rowUnits = 14.5

function keyboard(width: number) {
  const unit = width / rowUnits
  const gap = unit * 0.1
  const caps: THREE.BufferGeometry[] = []
  const canvas = document.createElement('canvas')
  const height = unit * (rows.length - 0.45)
  canvas.width = 2048
  canvas.height = Math.round((2048 * height) / width)
  const c = canvas.getContext('2d')!
  const scale = canvas.width / width
  c.fillStyle = '#d8d4cc'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let top = 0
  rows.forEach((row, index) => {
    const depth = index ? unit : unit * 0.55
    let left = 0
    for (const [label, units = 1] of row) {
      const w = units * unit
      caps.push(slab(w - gap, depth - gap, unit * 0.13, 0.014, 0.003).rotateX(-Math.PI / 2).translate(left + w / 2 - width / 2, 0.004, top + depth / 2))
      c.font = `${(label.length > 1 ? 0.2 : 0.32) * unit * scale}px system-ui, sans-serif`
      c.fillText(label, (left + w / 2) * scale, (top + depth / 2) * scale)
      left += w
    }
    top += depth
  })
  return { caps: mergeGeometries(caps), legends: canvasTexture(canvas), height }
}

export function createLaptop(ui: HTMLCanvasElement, environment: THREE.Texture): Laptop {
  const width = 2.2
  const height = (width * ui.height) / ui.width
  const lidWidth = width + 0.07
  const chin = 0.05
  const lidHeight = height + 0.045 + chin
  const lidDepth = 0.034
  const screenY = (chin - 0.045) / 2
  const front = lidDepth / 2
  const screenDepth = front + 0.002
  const group = new THREE.Group()
  const aluminium = new THREE.MeshStandardMaterial({ color: '#a9a49c', metalness: 0.92, roughness: 0.36 })
  const black = new THREE.MeshBasicMaterial({ color: '#030303' })

  mesh(group, slab(lidWidth, lidHeight, 0.07, lidDepth, 0.008), aluminium)
  mesh(group, flat(lidWidth - 0.018, lidHeight - 0.018, 0.062), black, 0, 0, front + 0.001)
  const texture = canvasTexture(ui)
  mesh(group, flat(width, height, 0.03), new THREE.MeshBasicMaterial({ map: texture }), 0, screenY, screenDepth)
  mesh(group, flat(lidWidth - 0.018, lidHeight - 0.018, 0.062), glassMaterial(environment, 0.09), 0, 0, screenDepth + 0.001)
  mesh(group, new THREE.CircleGeometry(0.007, 24), new THREE.MeshBasicMaterial({ color: '#14161c' }), 0, lidHeight / 2 - 0.022, screenDepth + 0.0005)

  // La base se modela tumbada: su cara superior está en y = 0 y crece hacia +z desde la bisagra.
  const base = new THREE.Group()
  base.position.set(0, -lidHeight / 2 - 0.012, front + 0.006)
  group.add(base)
  const depth = lidHeight
  const thickness = 0.062
  mesh(base, slab(lidWidth, depth, 0.07, thickness, 0.014).rotateX(-Math.PI / 2), aluminium, 0, -thickness / 2, depth / 2)
  mesh(base, new THREE.CylinderGeometry(0.016, 0.016, lidWidth * 0.78, 24).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#17171a', metalness: 0.4, roughness: 0.5 }), 0, -0.004, -0.004)
  const deck = (w: number, d: number, r: number, material: THREE.Material, y: number, z: number) => mesh(base, flat(w, d, r).rotateX(-Math.PI / 2), material, 0, y, z)
  const board = keyboard(lidWidth * 0.86)
  const boardTop = 0.11
  deck(lidWidth * 0.86 + 0.02, board.height + 0.02, 0.02, new THREE.MeshStandardMaterial({ color: '#0b0b0c', metalness: 0.2, roughness: 0.7 }), 0.001, boardTop + board.height / 2)
  mesh(base, board.caps, new THREE.MeshStandardMaterial({ color: '#19191b', metalness: 0.1, roughness: 0.55 }), 0, 0, boardTop)
  deck(lidWidth * 0.86, board.height, 0.001, new THREE.MeshBasicMaterial({ map: board.legends, transparent: true, depthWrite: false }), 0.0118, boardTop + board.height / 2)
  const padDepth = depth - boardTop - board.height - 0.13
  const padZ = boardTop + board.height + 0.065 + padDepth / 2
  deck(lidWidth * 0.42, padDepth, 0.03, new THREE.MeshStandardMaterial({ color: '#55524d', metalness: 0.7, roughness: 0.5 }), 0.001, padZ)
  deck(lidWidth * 0.42 - 0.006, padDepth - 0.006, 0.028, new THREE.MeshStandardMaterial({ color: '#a19c94', metalness: 0.85, roughness: 0.42 }), 0.0016, padZ)

  const open = (angle: number) => {
    base.rotation.x = ((angle - 90) * Math.PI) / 180
  }
  open(110)
  return { group, metals: [aluminium], texture, screenDepth, open, uv: (x, y) => [(x / ui.width - 0.5) * width, screenY + (0.5 - y / ui.height) * height] }
}
