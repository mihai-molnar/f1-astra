import * as T from 'three'
import { random } from './race.js'

// One batch of screen-space streaks. Nearby drops fall faster and catch more light.
// Integrate distance separately so a change of speed never teleports the rain.
export function rainfall(scene, wetness) {
  const count = 5000
  const rng = random('rain')
  const drops = Float32Array.from({ length: count * 4 }, rng)
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry())
  geometry.setAttribute('drop', new T.InstancedBufferAttribute(drops, 4))
  const size = new T.Vector2()
  const fall = new T.Vector2()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { size: { value: size }, fall: { value: fall }, wet: { value: wetness } },
    vertexShader: `
      attribute vec4 drop;
      uniform vec2 size, fall;
      uniform float wet;
      varying vec2 tex;
      varying float strength;
      void main() {
        float depth = drop.z * drop.z;
        float speed = 0.45 + depth;
        vec2 bounds = size + 72.0;
        vec2 pos = mod(drop.xy * bounds - fall * speed, bounds) - 36.0;
        float len = (8.0 + 26.0 * depth) * (0.55 + 0.65 * wet);
        float tilt = 0.16 + 0.14 * wet + 0.07 * drop.w;
        pos += vec2(position.x * (1.0 + depth) + tilt * len * position.y, len * position.y);
        gl_Position = vec4(pos * 2.0 / size - 1.0, 0.0, 1.0);
        tex = uv;
        strength = (0.12 + 0.28 * depth) * (0.55 + drop.w * 0.6);
      }`,
    fragmentShader: `
      varying vec2 tex;
      varying float strength;
      void main() {
        float alpha = (1.0 - abs(tex.x * 2.0 - 1.0)) * (1.0 - tex.y * tex.y);
        gl_FragColor = vec4(0.82, 0.91, 1.0, alpha * strength);
      }`,
  })
  const batch = new T.Mesh(geometry, material)
  batch.frustumCulled = false
  batch.renderOrder = 2
  scene.add(batch)
  return (width, height, dt, speed, reduced) => {
    size.set(width, height)
    geometry.instanceCount = Math.min(
      count,
      Math.ceil((width * height * wetness ** 1.5) / (reduced ? 3500 : 660)),
    )
    if (reduced) return
    const distance = dt * (620 + 360 * wetness + speed * 7)
    fall.x += distance * (0.195 + wetness * 0.14)
    fall.y += distance
  }
}
