import { DoubleSide, MeshBasicNodeMaterial, Vector2, Vector4 } from 'three/webgpu'
import {
  Fn,
  dot,
  float,
  fwidth,
  length,
  mix,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl'

// All distances are in metres. Anchor the water to the ribbon, the floodlights
// to the circuit and exhaust distortion to the moving car.
export function asphaltMaterial(map, wet, lighting) {
  const car = uniform(new Vector4())
  const heat = uniform(new Vector2())
  const tail = uniform(new Vector2())
  const { light, noiseAt, lightingAt, lightning } = lighting
  const material = new MeshBasicNodeMaterial({ side: DoubleSide })
  material.colorNode = Fn(() => {
    const delta = car.xy.sub(positionWorld.xy)
    const local = vec2(dot(delta, car.zw), dot(delta, vec2(car.w.negate(), car.z)))
    const d = local.x.sub(2.5)
    let coord = uv()
    let glint = float(0)
    if (!wet) {
      const plume = heat.y.mul(
        smoothstep(0, 0.7, d),
        smoothstep(2, 8, d).oneMinus(),
        smoothstep(0, d.mul(0.14).add(0.85).max(0.1), local.y.abs()).oneMinus(),
      )
      const ripple = d.mul(6).sub(heat.x.mul(26)).add(local.y.mul(3)).sin()
      const drift = d.mul(3.7).sub(heat.x.mul(15), local.y.mul(5)).add(ripple).sin()
      coord = uv().add(plume.mul(vec2(ripple, drift), vec2(0.12 / 32, 0.23 / 22)))
      glint = plume.mul(drift.mul(0.013).add(0.009))
    }
    const base = texture(map, coord).rgb.add(glint)
    const backfire = length(local.sub(vec2(3.4, 0)).mul(vec2(0.35, 0.68)))
      .oneMinus()
      .max(0)
    const road = base.mul(light).add(vec3(1, 0.28, 0.055).mul(backfire.pow2(), tail.y))
    const metres = uv().mul(vec2(32, 22))
    const roadMask = smoothstep(0.125, 0.15, uv().y.min(uv().y.oneMinus()))
    const distant = smoothstep(0.05, 0.14, fwidth(metres.x))
    if (!wet) {
      const sheen = smoothstep(0.045, 0.19, road.g)
      return road.add(vec3(0.052, 0.035, 0.016).mul(sheen, light.r))
    }
    const p = metres.mul(vec2(0.25, 0.53))
    const surface = noiseAt(p)
      .mul(0.52)
      .add(noiseAt(p.mul(3.9)).mul(0.29), noiseAt(p.mul(14.2)).mul(0.14), noiseAt(p.mul(75)).mul(0.05))
    const water = smoothstep(0.66 - 0.16 * wet, 0.75 - 0.16 * wet, surface)
    const sky = noiseAt(metres.mul(vec2(0.13, 0.23)))
      .mul(0.78)
      .add(0.22)
    const ripple = noiseAt(metres.mul(vec2(0.85, 8))).sub(0.5)
    const beam = lightingAt(positionWorld.xy.add(vec2(1.85, 1.2).mul(ripple)))
    const specular = beam.g
      .pow2()
      .mul(0.32)
      .add(beam.b.mul(ripple.mul(0.74).add(0.46)))
    const reflection = vec3(0.105, 0.18, 0.3)
      .mul(sky, water.mul(0.82).add(0.18))
      .add(
        vec3(1, 0.93, 0.76).mul(specular, water.add(0.24)),
        vec3(0.13, 0.22, 0.38).mul(lightning, water.add(0.12)),
      )
      .mul(mix(1, 0.5, distant))
    // Expanding rings where drops hit standing water.
    const cell = metres.floor()
    const age = heat.x
      .mul(2.4)
      .add(noiseAt(cell.add(0.5)).mul(13))
      .fract()
    const hit = vec2(noiseAt(cell), noiseAt(cell.add(35)))
      .mul(0.46)
      .add(0.27)
    const ring = length(metres.fract().sub(hit)).sub(age.mul(0.26)).abs()
    const splash = smoothstep(0, 0.045, ring)
      .oneMinus()
      .mul(0.22, distant.oneMinus(), age.oneMinus(), water)
    const glow = length(local.sub(vec2(2.9, 0)).mul(vec2(0.23, 1.6)))
      .oneMinus()
      .max(0)
    const red = tail.x.mul(
      glow.pow2(),
      noiseAt(local.mul(vec2(6, 2)))
        .mul(0.45)
        .add(0.08),
    )
    return road.add(reflection.add(splash).mul(wet, roadMask), vec3(red, 0, 0))
  })()
  function update(x, y, angle, time, strength, lamp, flash) {
    car.value.set(x, y, Math.cos(angle), Math.sin(angle))
    heat.value.set(time, strength)
    tail.value.set(lamp, flash)
  }
  return { material, update, heat, tail }
}
