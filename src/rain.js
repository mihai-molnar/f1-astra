import * as T from 'three/webgpu'
import { attribute, positionGeometry, uniform, uv, varying, vec2, vec4 } from 'three/tsl'
import { random } from './race.js'

// One batch of screen-space streaks. Nearby drops fall faster and catch more light.
// Integrate distance separately so a change of speed never teleports the rain.
export function rainfall(scene, wetness) {
  const count = 5000
  const rng = random('rain')
  const drops = Float32Array.from({ length: count * 4 }, rng)
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geometry.setAttribute('drop', new T.InstancedBufferAttribute(drops, 4))
  const size = uniform(new T.Vector2())
  const fall = uniform(new T.Vector2())
  const drop = attribute('drop', 'vec4')
  const depth = drop.z.mul(drop.z)
  const bounds = size.add(72)
  const centre = drop.xy
    .mul(bounds)
    .sub(fall.mul(depth.add(0.45)))
    .div(bounds)
    .fract()
    .mul(bounds)
    .sub(36)
  const length = depth
    .mul(26)
    .add(8)
    .mul(0.55 + 0.65 * wetness)
  const tilt = drop.w.mul(0.07).add(0.16 + 0.14 * wetness)
  const y = positionGeometry.y.mul(length)
  const x = positionGeometry.x.mul(depth.add(1)).add(y.mul(tilt))
  const strength = varying(depth.mul(0.28).add(0.12).mul(drop.w.mul(0.6).add(0.55)))
  const alpha = uv().x.mul(2).sub(1).abs().oneMinus().mul(uv().y.pow2().oneMinus())
  const material = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
  })
  material.vertexNode = vec4(centre.add(vec2(x, y)).mul(2).div(size).sub(1), 0, 1)
  material.fragmentNode = vec4(0.64, 0.81, 1, alpha.clamp().mul(strength, 0.65))
  const batch = new T.Mesh(geometry, material)
  batch.frustumCulled = false
  batch.renderOrder = 2
  scene.add(batch)
  return (width, height, dt, speed, reduced) => {
    size.value.set(width, height)
    geometry.instanceCount = Math.min(
      count,
      Math.ceil((width * height * wetness ** 1.5) / (reduced ? 3500 : 660)),
    )
    if (reduced) return
    const distance = dt * (620 + 360 * wetness + speed * 7)
    fall.value.x += distance * (0.195 + wetness * 0.14)
    fall.value.y += distance
  }
}
