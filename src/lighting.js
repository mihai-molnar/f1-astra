import * as T from 'three/webgpu'
import {
  materialColor,
  mix,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { paintFinish } from './bodywork.js'
import { paint } from './art.js'
import { random } from './race.js'
import { RAIL_OFFSET } from './trackside.js'

function surfaceNoise() {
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

// Stagger lights along the barriers, following the extra width of gravel traps.
// Distribute the remainder around the lap to avoid a double light at the line.
export function lightPositions(track, runoff) {
  const count = 2 * Math.round(track.length / 32)
  const lights = []
  let i = 0
  for (let j = 0; j < count; j++) {
    const s = 4 + (j * track.length) / count
    while (i + 1 < track.pts.length && track.pts[i + 1].s <= s) i++
    const { x, y, a } = track.pts[i]
    const side = j % 2 ? 1 : -1
    const d = side * (RAIL_OFFSET + 1.05 + runoff[side][i])
    lights.push({ x: x - Math.sin(a) * d, y: y + Math.cos(a) * d, a: side > 0 ? a : a + Math.PI })
  }
  return lights
}

// A single, low resolution light map for the entire circuit. Red stores diffuse
// illumination, green the long specular lobes, blue the bright central strip.
// Use canvas pixels as world metres, with positive y pointing up in the scene.
function bakeLights(lights) {
  const bounds = new T.Box2().setFromPoints(lights).expandByScalar(40)
  const size = bounds.getSize(new T.Vector2()).ceil()
  const map = new T.CanvasTexture(
    paint(size.x, size.y, (c) => {
      c.fillStyle = 'black'
      c.fillRect(0, 0, size.x, size.y)
      c.translate(-bounds.min.x, -bounds.min.y)
      c.globalCompositeOperation = 'lighter'
      function pool(y, w, h, color) {
        c.save()
        c.translate(0, y)
        c.scale(w, h)
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, color)
        g.addColorStop(1, 'black')
        c.fillStyle = g
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
      for (const { x, y, a } of lights) {
        c.save()
        c.translate(x, y)
        c.rotate(a)
        pool(-6, 16, 23, '#ff0000')
        pool(-7, 5, 18, '#00ff00')
        pool(-6, 1.65, 15, '#0000ff')
        c.restore()
      }
    }),
  )
  map.flipY = false
  const origin = uniform(bounds.min)
  const extent = uniform(size)
  return (point) => texture(map, point.sub(origin).div(extent)).rgb
}

function fixture(wet) {
  return paint(256, 128, (c) => {
    c.fillStyle = '#131722'
    c.fillRect(101, 2, 54, 70)
    c.fillRect(4, 36, 248, 86)
    c.fillStyle = '#454957'
    c.fillRect(7, 38, 242, 14)
    for (let i = 0; i < 12; i++) {
      c.fillStyle = '#343849'
      c.fillRect(14 + i * 20, 42, 8, 7)
      c.fillStyle = wet ? '#dbebff' : '#85909a'
      c.fillRect(10 + i * 20, 58, 16, 27)
      c.fillRect(10 + i * 20, 89, 16, 26)
    }
  })
}

function flare() {
  return paint(512, 512, (c) => {
    c.translate(256, 256)
    c.globalCompositeOperation = 'lighter'
    for (const [w, h, color] of [
      [256, 256, '96caff'],
      [238, 6, 'b5caff'],
      [75, 29, 'fff3d4'],
    ]) {
      c.save()
      c.scale(w, h)
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(0.25, '#' + color + '7a')
      g.addColorStop(1, '#' + color + '00')
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
  })
}

// One broad pulse, followed by a long quiet interval. Keep the storm clock
// independent of lap restarts and the simulation's seeded random stream.
export function storm({ seed, weather }) {
  if (weather !== 'heavy-rain') return () => 0
  const rng = random(seed + '-lightning')
  let age = -4 - rng() * 4
  return (dt, enabled) => {
    if (!enabled) {
      // Avoid resuming mid-flash when a player changes motion preferences.
      age = Math.min(age, -4)
      return 0
    }
    age += dt
    if (age < 0) return 0
    if (age >= 1.2) {
      age = -12 - rng() * 12
      return 0
    }
    return Math.min(1, age / 0.13) * ((1.2 - age) / 1.07) ** 3
  }
}

export function circuitLighting(track, runoff, scene, plane, material) {
  const wet = track.surface.wetness
  const lightning = uniform(0)
  const sunLocal = uniform(new T.Vector2())
  const shadowOffset = new T.Vector2()
  const noise = surfaceNoise()
  const noiseAt = (p) => texture(noise, p.div(256)).r
  const lights = lightPositions(track, runoff)
  const lightingAt = wet && bakeLights(lights)
  function irradiance() {
    const world = positionWorld.xy
    if (wet) {
      const pool = lightingAt(world).r
      const ambient = mix(vec3(0.83, 0.89, 1), vec3(0.12, 0.21, 0.38), wet)
      const direct = vec3(1.42, 1.36, 1.24).mul(pool.pow2())
      return ambient.add(direct.mul(wet), lightning.mul(vec3(0.62, 0.82, 1.25)))
    }
    const p = world.mul(vec2(0.041, 0.058)).add(vec2(4.5, 7.5))
    const cloud = noiseAt(p)
      .mul(0.68)
      .add(noiseAt(p.mul(2.71)).mul(0.24), noiseAt(p.mul(8.3)).mul(0.08))
    return mix(vec3(0.43, 0.55, 0.77), vec3(1.58, 1.21, 0.87), smoothstep(0.29, 0.65, cloud))
  }
  const light = irradiance()
  function batch(mat, w, h, z, dx = 0, dy = 0, angle) {
    const group = new T.InstancedMesh(plane, mat, lights.length)
    const temp = new T.Object3D()
    temp.scale.set(w, h, 1)
    lights.forEach(({ x, y, a }, i) => {
      temp.position.set(x + dx, y + dy, z)
      temp.rotation.z = angle ?? a
      temp.updateMatrix()
      group.setMatrixAt(i, temp.matrix)
    })
    group.renderOrder = z
    scene.add(group)
  }
  const lamps = material(fixture(wet), true)
  batch(lamps, 3.1, 1.55, 0.66)
  if (wet) {
    lamps.colorNode = materialColor.mul(vec4(3.2, 3.2, 3.2, 1))
    const glow = material(flare(), true, 0xffffff, wet * 0.47)
    glow.blending = T.AdditiveBlending
    batch(glow, 13, 13, 0.67)
  } else {
    // All masts cast in the same world direction as the car and trees.
    const pole = new T.MeshBasicNodeMaterial({
      color: 0x101528,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
    })
    batch(pole, 0.18, Math.hypot(4.8, 7.2), 0.55, 2.4, -3.6, Math.atan2(4.8, 7.2))
    const shadow = lamps.clone()
    shadow.color.setHex(0x101528)
    shadow.opacity = 0.46
    batch(shadow, 3.1, 1.55, 0.56, 4.8, -7.2)
    shade(lamps)
  }

  function shade(mat, body = false) {
    const rgb = body ? paintFinish(materialColor.rgb, light, sunLocal) : materialColor.rgb.mul(light)
    mat.colorNode = vec4(rgb, materialColor.a)
    return mat
  }

  const pulse = storm(track)
  function update(x, y, a, dt, enabled) {
    lightning.value = pulse(dt, enabled)
    const sun = sunLocal.value
    if (wet) {
      sun.set(0, 0)
      for (const p of lights) {
        const dx = p.x - x,
          dy = p.y - y,
          d2 = dx * dx + dy * dy
        if (d2 > 900) continue
        const weight = (1 - d2 / 900) ** 2 / (30 + d2)
        sun.x += dx * weight
        sun.y += dy * weight
      }
      sun.multiplyScalar(24).clampLength(0, 1)
    } else sun.set(-0.56, 0.83)
    // Short, diffuse shadows follow the nearest floodlights as the car passes.
    shadowOffset.copy(sun).multiplyScalar(wet ? -0.22 : -0.52)
    const c = Math.cos(a),
      s = Math.sin(a)
    sun.set(sun.x * c + sun.y * s, sun.y * c - sun.x * s)
  }
  return { light, lightning, noiseAt, lightingAt, shade, update, shadowOffset }
}
