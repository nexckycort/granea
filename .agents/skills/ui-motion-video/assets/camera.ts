export interface Pose {
  pitch: number
  yaw: number
  roll: number
  zoom: number
  focus: number
  aperture: number
}

type Shot = [seconds: number, pitch: number, yaw: number, roll: number, zoom: number, focus: number, aperture: number]
const shots: Shot[] = [
  [0, 0, 0, 0, 1, 0, 0],
  [4, 0, 0, 0, 1, 0, 0],
  [5, 6, -4, -2, 1.14, -0.04, 24],
  [6.5, 0, 0, 0, 1, 0, 0],
]

export function cameraAt(time: number): Pose {
  const next = shots.findIndex(([seconds]) => seconds >= time)
  const from = shots[next < 0 ? shots.length - 1 : Math.max(0, next - 1)]!
  const to = shots[next] ?? from
  const u = (time - from[0]) / (to[0] - from[0] || 1)
  const eased = u * u * (3 - 2 * u)
  const at = (index: 1 | 2 | 3 | 4 | 5 | 6) => from[index] + (to[index] - from[index]) * eased
  return { pitch: at(1), yaw: at(2), roll: at(3), zoom: at(4), focus: at(5), aperture: at(6) }
}
