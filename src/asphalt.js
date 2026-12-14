import * as T from 'three'

// Distort just the road texture in the exhaust plume. The ribbon vertices
// are in world metres, so this needs no screen capture or extra render pass.
export function asphaltMaterial(map) {
  const car = new T.Vector4()
  const heat = new T.Vector2()
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { road: { value: map }, car: { value: car }, heat: { value: heat } },
    vertexShader: `
      uniform vec4 car;
      varying vec2 local;
      varying vec2 tex;
      void main() {
        vec2 delta = car.xy - position.xy;
        local = vec2(dot(delta, car.zw), dot(delta, vec2(-car.w, car.z)));
        tex = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D road;
      uniform vec2 heat;
      varying vec2 local;
      varying vec2 tex;
      void main() {
        vec2 offset = vec2(0.0);
        float glint = 0.0;
        float d = local.x - 2.5;
        if (heat.y > 0.0 && d > 0.0 && d < 8.0 && abs(local.y) < 2.0) {
          float plume = heat.y * smoothstep(0.0, 0.7, d) * (1.0 - smoothstep(2.0, 8.0, d))
            * (1.0 - smoothstep(0.0, 0.85 + 0.14 * d, abs(local.y)));
          float ripple = sin(6.0 * d - heat.x * 26.0 + local.y * 3.0);
          float drift = sin(3.7 * d - heat.x * 15.0 - local.y * 5.0 + ripple);
          offset = plume * vec2(ripple, drift) * vec2(0.12 / 32.0, 0.23 / 22.0);
          glint = plume * (0.009 + 0.013 * drift);
        }
        gl_FragColor = texture2D(road, tex + offset) + vec4(vec3(glint), 0.0);
        #include <colorspace_fragment>
      }`,
  })
  function update(x, y, angle, time, strength) {
    car.set(x, y, Math.cos(angle), Math.sin(angle))
    heat.set(time, strength)
  }
  return { material, update }
}
