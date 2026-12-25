// Geometrías y materiales que comparten los aparatos, y lo que cada uno debe ofrecer al motor.
import * as THREE from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point = [x: number, y: number]

export interface Body {
  group: THREE.Group
  /** Metales del cuerpo. La portada los suaviza para que el reflejo no se vea punteado. */
  metals: THREE.MeshStandardMaterial[]
  /** Interfaz, tomada del lienzo que recibe el aparato. */
  texture: THREE.CanvasTexture
  /** Punto de la interfaz, en píxeles del lienzo, dentro del aparato. */
  uv: (x: number, y: number) => Point
  screenDepth: number
}

export function rounded(w: number, h: number, r: number) {
  const shape = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  shape.moveTo(x + r, y)
  shape.lineTo(x + w - r, y)
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0)
  shape.lineTo(x + w, y + h - r)
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2)
  shape.lineTo(x + r, y + h)
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
  shape.lineTo(x, y + r)
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return shape
}

/** Placa plana con esquinas redondeadas y la textura completa de borde a borde. */
export function flat(w: number, h: number, r: number) {
  const geometry = new THREE.ShapeGeometry(rounded(w, h, r), 24)
  const { position, uv } = geometry.attributes
  if (position && uv) for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5)
  return geometry
}

/** Placa con volumen y canto biselado, centrada en el origen. */
export function slab(w: number, h: number, r: number, depth: number, bevel: number) {
  const geometry = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 32 })
  return toCreasedNormals(geometry.translate(0, 0, bevel - depth / 2), 0.6)
}

export function canvasTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 16
  texture.minFilter = THREE.LinearMipmapLinearFilter
  return texture
}

/** Reflejo del estudio sobre la pantalla. Three.js ignora envMapIntensity si el entorno viene de la escena, así que lleva su propio envMap. */
export function glassMaterial(environment: THREE.Texture, intensity = 0.13) {
  return new THREE.MeshStandardMaterial({ color: '#000', metalness: 0, roughness: 0.06, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMap: environment, envMapIntensity: intensity })
}

export function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}
