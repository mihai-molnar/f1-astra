import * as T from 'three'
import { random } from './race.js'

function waterNoise() {
  const rng = random('water')
  const map = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => rng() * 256),
    256,
    256,
    T.RedFormat,
  )
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// Distort just the road texture in the exhaust plume. The ribbon vertices
// are in world metres, so this needs no screen capture or extra render pass.
export function asphaltMaterial(map, wetness) {
  const car = new T.Vector4()
  const heat = new T.Vector2()
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    defines: wetness ? { WET: true } : {},
    uniforms: {
      wet: { value: wetness },
      noiseMap: { value: wetness ? waterNoise() : null },
      road: { value: map },
      car: { value: car },
      heat: { value: heat },
    },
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
      #ifdef WET
        uniform sampler2D noiseMap;
        uniform float wet;
        float noiseAt(vec2 p) {
          return texture2D(noiseMap, p / 256.0).r;
        }
      #endif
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
        #ifdef WET
          // Sample along the ribbon so the pools stay fixed through bends and camera turns.
          vec2 uvMetres = tex * vec2(32.0, 22.0);
          vec2 p = uvMetres * vec2(0.25, 0.53);
          float surface = 0.52 * noiseAt(p) + 0.29 * noiseAt(p * 3.9)
            + 0.14 * noiseAt(p * 14.2) + 0.05 * noiseAt(p * 75.0);
          float water = smoothstep(0.66 - 0.16 * wet, 0.75 - 0.16 * wet, surface);
          float sky = 0.22 + 0.78 * noiseAt(uvMetres * vec2(0.13, 0.23));
          float roadMask = smoothstep(0.125, 0.15, min(tex.y, 1.0 - tex.y));
          vec3 reflection = vec3(0.15, 0.22, 0.31) * sky * (0.18 + 0.82 * water);
          // Soften the contrast as the camera pulls back for a racing lap.
          float distant = smoothstep(0.05, 0.14, fwidth(uvMetres.x));
          reflection *= 1.0 - 0.38 * distant;
          // Brief expanding rings where drops hit standing water.
          vec2 cell = floor(uvMetres);
          float age = fract(heat.x * 2.4 + noiseAt(cell + 0.5) * 13.0);
          vec2 hit = 0.27 + 0.46 * vec2(noiseAt(cell), noiseAt(cell + 35.0));
          float ring = abs(length(fract(uvMetres) - hit) - age * 0.26);
          reflection += 0.22 * (1.0 - distant) * (1.0 - smoothstep(0.0, 0.045, ring)) * (1.0 - age) * water;
          gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.45, 0.63), wet);
          gl_FragColor.rgb += reflection * wet * roadMask;
          // Red rain lamp reflected in broken streaks behind the rear wing.
          float glow = max(0.0, 1.0 - length(vec2((local.x - 2.9) * 0.23, local.y * 1.6)));
          gl_FragColor.r += glow * glow * (0.08 + 0.45 * noiseAt(local * vec2(6.0, 2.0)));
        #endif
        #include <colorspace_fragment>
      }`,
  })
  function update(x, y, angle, time, strength) {
    car.set(x, y, Math.cos(angle), Math.sin(angle))
    heat.set(time, strength)
  }
  return { material, update }
}
