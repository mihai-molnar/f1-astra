import { PlaneGeometry } from 'three/webgpu'
import { dot, mix, normalLocal, smoothstep, vec3 } from 'three/tsl'
import { clamp } from './race.js'
import { wheels } from './damage.js'

// Height in metres above the carbon floor. Keep the livery UVs continuous
// so cutting away a damaged corner also removes its raised surface.
function profile(x, y) {
  const b = Math.abs(y)
  for (const wheel of wheels) {
    const dx = (x - wheel.x) / 0.38,
      dy = (y - wheel.y) / 0.225
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1)
      return 0.32 + 0.36 * Math.sqrt(1 - dx * dx) * (1 - 0.18 * dy ** 6)
  }
  if (x < -2.05) return 0.81 + 0.07 * Math.cos((x + 2.55) * 7)
  const wing = x > 2.08 ? 0.12 + 0.05 * Math.cos((x - 2.2) * 42) + 0.08 * b : 0
  const pod = 1 - ((x + 0.19) / 1.16) ** 2 - ((b - 0.32) / 0.39) ** 2
  const width = 0.13 + 0.16 * clamp(1 - Math.abs(x - 0.25) / 2.3, 0, 1)
  const spine = Math.max(0, 1 - (b / width) ** 2)
  const height = 0.31 + 0.59 * Math.exp(-((x + 0.35) ** 2) / 1.5)
  const helmet = 1 - ((x - 0.28) / 0.17) ** 2 - (b / 0.16) ** 2
  const cockpit = ((x - 0.38) / 0.48) ** 2 + (b / 0.225) ** 2
  if (helmet > 0) return 0.74 + 0.17 * Math.sqrt(helmet)
  if (cockpit < 0.86) return 0.58
  if (cockpit < 1.18) return 0.81
  return Math.max(wing, 0.07, 0.56 * Math.sqrt(Math.max(0, pod)), height * Math.sqrt(spine))
}

export function bodyGeometry() {
  const mesh = new PlaneGeometry(6, 2.6, 168, 74)
  const pos = mesh.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, profile(pos.getX(i), pos.getY(i)))
  mesh.computeVertexNormals()
  return mesh
}

// Broad sky reflection at grazing angles, narrow clearcoat glints towards
// the sun. Keep the dark rubber and carbon parts much rougher than paint.
export function paintFinish(base, light, sunLocal) {
  const n = normalLocal.normalize()
  const source = vec3(sunLocal, 0.76).normalize()
  const half = source.add(vec3(0, 0, 1)).normalize()
  const facing = dot(n, source).max(0)
  const spec = dot(n, half).max(0)
  const gloss = smoothstep(0.022, 0.17, base.r.max(base.g).max(base.b))
  const fresnel = n.z.clamp().oneMinus().pow(3)
  const sky = vec3(0.26, 0.38, 0.58).mul(fresnel, gloss)
  const reflection = spec.pow(12).mul(0.1).add(spec.pow(90).mul(1.7, gloss))
  return base
    .mul(light.mul(facing.mul(0.83).add(0.26)).add(0.51))
    .add(reflection.mul(light, mix(0.18, 1, gloss)), sky)
}
