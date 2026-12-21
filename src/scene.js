import * as T from 'three/webgpu'
import { random, angleDiff, clamp, DT } from './race.js'
import { pass, screenUV, vec4, length, smoothstep, mix } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { bodyGeometry } from './bodywork.js'
import { circuitLighting } from './lighting.js'
import { asphaltMaterial } from './asphalt.js'
import * as art from './art.js'
import { speedGuide } from './guide.js'
import * as props from './furniture.js'
import { RAIL_OFFSET, RAIL_WIDTH, GRAVEL_START, atDistance } from './trackside.js'
import { wreckView } from './wreck.js'
import { advanceParts } from './damage.js'
import { rainfall } from './rain.js'
import { carEffects } from './effects.js'

export async function createScene(canvas, track, carArt, reducedMotion, scenery) {
  const renderer = new T.WebGPURenderer({
    canvas,
    antialias: true,
    alpha: false,
    forceWebGL: !navigator.gpu,
  })
  await renderer.init()
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200)
  const { wetness } = track.surface
  // Composite in linear HDR on WebGPU. The cockpit instruments and the
  // leaderboard are DOM elements, so highlights never bleed into their text.
  let pipeline
  if (renderer.backend.isWebGPUBackend) {
    pipeline = new T.RenderPipeline(renderer)
    const frame = pass(scene, camera).getTextureNode()
    const glare = bloom(frame, wetness ? 0.175 : 0.085, 0.32, 0.92)
    glare.setResolutionScale(0.33)
    const vignette = smoothstep(0.25, 0.78, length(screenUV.sub(0.5)))
    const hdr = frame.rgb.add(glare.rgb).mul(mix(1, 0.74, vignette))
    // Roll highlights off gently instead of clipping the brightest kerbs.
    const bright = hdr.sub(0.62).max(0)
    const color = hdr.min(0.62).add(bright.div(bright.add(0.38)).mul(0.38))
    pipeline.outputNode = vec4(color, 1)
  }
  const rain = wetness && rainfall(scene, wetness)
  const rng = random(track.seed)
  const { boards, bends, runoff, landmarks } = scenery
  function texture(source) {
    const map = new T.CanvasTexture(source)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    return map
  }
  function material(source, transparent = false, color = 0xffffff, opacity = 1) {
    return new T.MeshBasicNodeMaterial({
      map: texture(source),
      transparent,
      color,
      opacity,
      side: T.DoubleSide,
      depthWrite: !transparent,
    })
  }
  function mesh(geo, mat, z) {
    const m = new T.Mesh(geo, mat)
    m.position.z = z
    m.renderOrder = z
    scene.add(m)
    return m
  }
  const plane = new T.PlaneGeometry()
  function decal(mat, x, y, w, h, z, a = 0) {
    const obj = mesh(plane, mat, z)
    obj.position.set(x, y, z)
    obj.rotation.z = a
    obj.scale.set(w, h, 1)
    return obj
  }
  const lighting = circuitLighting(track, runoff, scene, plane, material)
  const lawn = material(art.grass())
  lawn.map.repeat.set(80, 80)
  decal(lawn, 0, 0, 2560, 2560, 0)
  function ribbon(mat, offset, width, period, z, shift) {
    const pos = [],
      uv = [],
      tri = []
    for (let i = 0; i <= track.pts.length; i++) {
      const p = track.pts[i % track.pts.length]
      for (let j = 0; j < 2; j++) {
        const d = offset + width * (j - 0.5) + (shift?.(i % track.pts.length, j) ?? 0)
        pos.push(p.x - Math.sin(p.a) * d, p.y + Math.cos(p.a) * d, 0)
        uv.push((i === track.pts.length ? track.length : p.s) / period, j)
      }
      const k = i * 2
      if (i) tri.push(k - 2, k, k + 1, k - 2, k + 1, k - 1)
    }
    const geo = new T.BufferGeometry()
    geo.setIndex(tri)
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    mesh(geo, mat, z)
  }
  const asphalt = asphaltMaterial(texture(art.asphalt()), wetness, lighting)
  ribbon(asphalt.material, 0, 22, 32, 0.1)
  decal(lighting.shade(material(art.grid(), true)), 0, 0, 48, 16, 0.2)
  const solid = (color, opacity = 1) =>
    new T.MeshBasicNodeMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1 })
  const rail = material(art.wall())
  const shade = solid(0x121322, 0.34)
  const gravel = material(props.gravel())
  for (const s of [-1, 1]) {
    const shift = (i) => s * runoff[s][i]
    ribbon(gravel, GRAVEL_START * s, 0, 13, 0.08, (i, j) => (j ? shift(i) : 0))
    ribbon(shade, RAIL_OFFSET * s - 0.52, 1.9, 10, 0.4, shift)
    ribbon(rail, RAIL_OFFSET * s, RAIL_WIDTH, 16, 0.5, shift)
  }
  const grandstand = material(art.stand()),
    pit = material(art.pit())
  for (let i = -2; i <= 2; i++) {
    decal(shade, i * 32 + 1, 19.35, 32, 13, 0.21)
    decal(grandstand, i * 32, 21, 32, 12, 0.3)
    decal(pit, i * 32, -22.3, 32, 16, 0.25)
  }
  // Reserve clearings before placing trees so every landmark remains visible.
  const compounds = new Map()
  for (const p of landmarks) {
    const a = p.a + (p.side < 0 ? Math.PI : 0)
    if (p.kind === 'stands') {
      decal(shade, p.x + 1, p.y - 1.6, 29, 11, 0.24, a)
      decal(grandstand, p.x, p.y, 29, 11, 0.3, a)
    } else {
      const k = p.kind + p.color
      if (!compounds.has(k)) compounds.set(k, material(props.compound(p.kind, p.color), true))
      decal(compounds.get(k), p.x, p.y, 24, 14, 0.32, a)
    }
  }
  const sprites = []
  for (let i = 0; i < 4; i++) sprites.push(material(art.tree(i), true))
  const treeShadow = material(
    art.paint(128, 128, (c) => {
      c.filter = 'blur(2px)'
      c.drawImage(sprites[0].map.image, 3, 3, 122, 122)
    }),
    true,
    0x12152c,
    0.56,
  )
  for (const mat of [lawn, gravel, rail, pit, grandstand, ...compounds.values(), ...sprites])
    lighting.shade(mat)
  shade.opacity *= 1 - wetness * 0.8
  treeShadow.opacity *= 1 - wetness * 0.7
  // Group trees by texture so each group takes one draw call.
  const trees = sprites.map(() => [])
  for (const p of track.pts) {
    if (rng() > 0.58 || (Math.abs(p.x) < 87 && Math.abs(p.y) < 18)) continue
    const d = (rng() > 0.5 ? -1 : 1) * (21 + rng() * 37)
    const x = p.x - Math.sin(p.a) * d,
      y = p.y + Math.cos(p.a) * d
    if (
      track.pts.some(
        (q, i) =>
          i % 8 === 0 &&
          (q.x - x) ** 2 + (q.y - y) ** 2 < (20 + Math.max(runoff[1][i], runoff[-1][i])) ** 2,
      )
    )
      continue
    if (landmarks.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 19 ** 2)) continue
    trees[Math.floor(rng() * 4)].push([x, y, 5 + rng() * 8])
  }
  function forest(mat, items, shadow) {
    const batch = new T.InstancedMesh(plane, mat, items.length)
    const temp = new T.Object3D()
    items.forEach(([x, y, d], i) => {
      temp.position.set(x + (shadow ? d * 0.26 : 0), y - (shadow ? d * 0.39 : 0), shadow ? 0.58 : 0.65)
      temp.scale.setScalar(d * (shadow ? 1.18 : 1))
      temp.updateMatrix()
      batch.setMatrixAt(i, temp.matrix)
    })
    batch.renderOrder = shadow ? 0.58 : 0.65
    scene.add(batch)
  }
  forest(treeShadow, trees.flat(), true)
  sprites.forEach((s, i) => forest(s, trees[i], false))
  const signs = new Map([50, 100, 150, 200].map((n) => [n, material(props.marker(n), true)]))
  const white = solid(0xfaf8ec),
    yellow = solid(0xffcc14)
  const markers = boards.map((p) => {
    // A transverse paint mark remains at the measured point as the sign scales.
    for (const side of [1, -1]) {
      const mark = atDistance(track, p.s, side * 10.15)
      decal(p.distance === 50 ? yellow : white, mark.x, mark.y, 0.53, 1.56, 0.31, p.a)
    }
    const sign = decal(signs.get(p.distance), 0, 0, 1, 1, 0.73, p.a - Math.PI / 2)
    return { p, sign }
  })
  function sizeMarkers(metresPerPixel, run) {
    // Limit the apparent size at both ends of the moving camera's zoom.
    const width = clamp(clamp(7 / metresPerPixel, 44, 76) * metresPerPixel, 3, 11)
    for (const { p, sign } of markers) {
      sign.visible = Boolean(run && !run.struck?.has(p))
      const offset = p.side * (10.95 + width / 2)
      sign.position.x = p.x - Math.sin(p.a) * offset
      sign.position.y = p.y + Math.cos(p.a) * offset
      sign.scale.set(width, width * 0.55, 1)
    }
    for (const { obj, b } of posts) obj.visible = !run?.struck?.has(b)
  }
  const posts = []
  const bollards = material(props.apex(), true)
  const bases = material(props.apex(false), true)
  const direction = [-1, 1].map((s) => material(props.direction(s), true))
  const skid = material(props.brakeMarks(), true)
  for (const b of bends) {
    // Drivers see the arrow just as the straight ends. The striped bollards
    // pick out the inside of the corner, opposite the countdown boards.
    const tip = atDistance(track, b.start, b.side * 13.85)
    decal(direction[b.side === 1 ? 1 : 0], tip.x, tip.y, 5.6, 2.4, 0.72, tip.a - Math.PI / 2)
    const apex = atDistance(track, b.apex, -b.side * 10.1)
    decal(bases, apex.x, apex.y, 1.47, 5.3, 0.5, apex.a - Math.PI / 2)
    posts.push({ obj: decal(bollards, apex.x, apex.y, 1.47, 5.3, 0.51, apex.a - Math.PI / 2), b })
    if (b.radius < 120) {
      const entry = atDistance(track, b.start - 14, b.side * 3.2)
      decal(skid, entry.x, entry.y, 4.1, 22, 0.23, entry.a - Math.PI / 2)
    }
  }
  const contact = decal(
    material(
      art.paint(256, 128, (c) => {
        c.filter = 'blur(8px)'
        c.fillStyle = '#04050a'
        c.beginPath()
        c.roundRect(24, 22, 208, 84, 38)
        c.fill()
      }),
      true,
      0xffffff,
      0.68,
    ),
    0,
    0,
    6.35,
    2.76,
    0.79,
  )
  const shadow = decal(material(carArt, true, 0x060711, 0.66), 0, 0, 6.12, 2.7, 0.8)
  const car = mesh(bodyGeometry(), lighting.shade(material(carArt, true), true), 1)
  const effects = carEffects(Math.random, wetness)
  const lamp = wetness && decal(material(art.rainLight(), true), 0, 0, 1.85, 1.85, 1.1)
  if (lamp) lamp.material.blending = T.AdditiveBlending
  const exhaust = decal(material(art.exhaust(), true), 0, 0, 1, 1, 0.95)
  exhaust.material.blending = T.AdditiveBlending
  // One draw per trail, with enough instances for its maximum lifetime at 120 Hz.
  function trail(mat, particles, z, capacity, style) {
    mat.vertexColors = true
    mat.side = T.FrontSide
    const geo = new T.PlaneGeometry()
    const colors = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    geo.setAttribute('color', colors.setUsage(T.DynamicDrawUsage))
    const batch = new T.InstancedMesh(geo, mat, capacity)
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batch.frustumCulled = false
    batch.renderOrder = z
    scene.add(batch)
    const sprite = new T.Object3D()
    return () => {
      batch.count = Math.min(capacity, particles.length)
      batch.visible = batch.count > 0
      if (!batch.visible) return
      for (let i = 0; i < batch.count; i++) {
        const p = particles[i],
          t = p.age / p.life
        sprite.position.set(p.x, p.y, batch.renderOrder)
        sprite.rotation.z = p.angle
        style(sprite.scale, colors, i, p, t, sprite.position)
        sprite.updateMatrix()
        batch.setMatrixAt(i, sprite.matrix)
      }
      batch.instanceMatrix.needsUpdate = colors.needsUpdate = true
    }
  }
  const spark = material(art.spark(), true)
  spark.blending = T.AdditiveBlending
  const drawSparks = trail(spark, effects.sparks, 0.85, 128, (scale, colors, i, p, t) => {
    scale.set(p.size * (1 - 0.6 * t), p.width * (1 - 0.45 * t), 1)
    colors.setXYZW(i, 1, 1 - 0.94 * t, (1 - t) ** 4, 1 - t * t)
  })
  const drawSpray =
    wetness &&
    trail(material(art.spray(), true), effects.spray, 0.92, 136, (scale, colors, i, p, t) => {
      const width = 0.65 + p.size * Math.sqrt(t)
      scale.set(1.7 * width, width, 1)
      colors.setXYZW(i, 1, 1, 1, p.opacity * (1 - t) ** 2)
    })
  const drawRuts = trail(
    material(art.gravelRut(), true),
    effects.ruts,
    0.26,
    864,
    (scale, colors, i, p) => {
      scale.set(p.size + 0.025, 0.69, 1)
      colors.setXYZW(i, 1, 1, 1, 0.82)
    },
  )
  const drawRockShadows = trail(
    solid(0x201610, 0.55),
    effects.debris,
    0.29,
    544,
    (scale, colors, i, p, t) => {
      scale.set(p.size * 1.17, p.size * 0.78, 1)
      colors.setXYZW(i, 1, 1, 1, (1 - t * t) / (1 + p.z))
    },
  )
  const drawDebris = trail(
    solid(0xffffff, 0.99),
    effects.debris,
    1.05,
    544,
    (scale, colors, i, p, t, pos) => {
      const size = p.size * (1 + 0.55 * p.z)
      pos.x -= p.z * 0.48
      pos.y += p.z * 0.85
      scale.set(size, size * 0.74, 1)
      if (p.stone) {
        const light = 0.1 + 0.9 * p.brightness
        colors.setXYZW(i, light, 0.69 * light, 0.39 * light, 1 - t ** 4)
      } else colors.setXYZW(i, 0.024, 0.028, 0.042, 1 - t * t)
    },
  )
  const drawSmoke = trail(
    material(art.tyreSmoke(), true),
    effects.smoke,
    0.9,
    176,
    (scale, colors, i, p, t) => {
      scale.setScalar(1.35 + p.size * Math.sqrt(t))
      const alpha = p.opacity * (1 - t) ** 2
      if (p.dust) colors.setXYZW(i, 1, 0.67, 0.38, alpha)
      else colors.setXYZW(i, 1, 1, 1, alpha)
    },
  )
  const drawSkids = trail(
    material(art.rubber(), true),
    effects.skids,
    0.27,
    480,
    (scale, colors, i, p, t) => {
      scale.set(p.size + 0.015, 0.41, 1)
      colors.setXYZW(i, 1, 1, 1, p.opacity * (1 - t * t))
    },
  )
  const { draw: drawWreck, setCarArt } = wreckView(scene, material, decal, car, shadow, carArt)
  const limits = speedGuide(track)
  const chevron = material(
    art.paint(128, 128, (c) => {
      c.fillStyle = 'white'
      const path = new Path2D('M26 6L66 6L109 64L66 122L26 122L68 64Z')
      c.strokeStyle = '#000000bd'
      c.lineWidth = 12
      c.lineJoin = 'round'
      c.stroke(path)
      c.fill(path)
    }),
    true,
    0xffffff,
    0.84,
  )
  const arrows = Array.from({ length: 20 }, () => decal(chevron.clone(), 0, 0, 2.1, 2.1, 0.7))
  function updateGuide(run, enabled) {
    const first = run ? Math.ceil((run.index + 4) / 6) * 6 : 0
    arrows.forEach((arrow, i) => {
      arrow.visible = Boolean(run && enabled)
      if (!arrow.visible) return
      const j = (first + i * 6) % track.pts.length,
        p = track.pts[j]
      arrow.position.set(p.x, p.y, 0.7)
      arrow.rotation.z = p.a
      const delta = limits[j] - run.v
      arrow.material.color.setHex(delta < 0 ? 0xff382c : delta < 6 ? 0xffca36 : 0x55ffb0)
      arrow.material.opacity = (delta > 6 ? 0.56 + 0.21 * wetness : 0.95) * Math.min(1, (20 - i) / 6)
    })
  }
  let rainTime = 0,
    incident = 0,
    zoom = 0
  let rotation = -0.49,
    settled = 0
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  resize()
  function render(run, dt, guide, lightning) {
    updateGuide(run, guide && !run?.runoff && !run?.sliding && !run?.crashed)
    if (
      Math.round(canvas.clientWidth * renderer.getPixelRatio()) !== canvas.width ||
      Math.round(canvas.clientHeight * renderer.getPixelRatio()) !== canvas.height
    )
      resize()
    const { x, y, a, v, step } = run || { x: -6.6, y: 0, a: 0, v: 0, step: 0 }
    const t = Math.min(step / 143, 1),
      blend = t * t * (3 - 2 * t)
    const ratio = canvas.clientWidth / canvas.clientHeight
    const near = Math.max(21, Math.min(27, 38 / ratio), 17 / ratio)
    const far = (65 + v * 0.78) * Math.max(1, 0.67 / ratio)
    const ended = (run?.phase === 'invalid' && !run.runoff) || run?.phase === 'finish'
    let moving = false
    if (ended && settled > 0) {
      effects.advance(dt)
      moving = advanceParts(run, dt)
    }
    const motion = run && !ended && !reducedMotion.matches
    const { rumble, flash, impact, gravel: stones } = effects.cues
    if (rain) {
      if (!reducedMotion.matches) rainTime += dt
      rain(canvas.clientWidth, canvas.clientHeight, dt, ended ? 0 : v, reducedMotion.matches)
      lamp.visible = !run?.lost?.has('rearWing')
      lamp.position.set(x - 2.84 * Math.cos(a), y - 2.84 * Math.sin(a), 1.1)
      lamp.material.opacity = reducedMotion.matches ? 1 : 0.72 + 0.28 * Math.cos(9 * rainTime)
      drawSpray()
    }
    lighting.update(x, y, a, dt, lightning && !reducedMotion.matches)
    asphalt.update(
      x,
      y,
      a,
      rain ? rainTime : step * DT,
      motion && !wetness ? clamp((v - 18) / 42, 0, 1) : 0,
      lamp?.visible ? lamp.material.opacity : 0,
      ended ? 0 : flash,
    )
    settled = ended ? Math.min(1, settled + dt * 1.7) : 0
    const ease = settled * settled * (3 - 2 * settled)
    // Stop chasing the rear wing during a spin. Ease back towards the car,
    // keeping the collision and the path of the slide visible in one shot.
    const trouble = run?.sliding || run?.runoff || run?.crashed || run?.phase === 'invalid'
    if (step < 32) incident = zoom = 0
    incident += (Number(Boolean(trouble)) - incident) * (1 - Math.exp(-dt * 5))
    const target = near + (far - near) * blend * (1 - ease * 0.56)
    const close = Math.max(near, (32 + v * 0.62) * Math.max(1, 0.67 / ratio))
    const desired = target + (close - target) * incident
    zoom = incident > 0.001 ? zoom + (desired - zoom) * (1 - Math.exp(-dt * 6)) : target
    const h = zoom,
      w = h * ratio
    if (!run) rotation = -0.49
    else if (t < 1) rotation = -0.49 + (-Math.PI / 2 + 0.49) * blend
    else if (!trouble) rotation += angleDiff(a - Math.PI / 2, rotation) * (1 - Math.exp(-dt * 5))
    sizeMarkers(h / canvas.clientHeight, run)
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = h / 2
    camera.bottom = -h / 2
    camera.updateProjectionMatrix()
    // Shallow oblique view of the grid, easing to true overhead for racing.
    const pitch = reducedMotion.matches ? 0 : 0.18 * (1 - blend)
    camera.rotation.set(pitch, 0, rotation, 'ZXY')
    const look =
      h *
      ((1 - incident) * ((0.205 - 0.31 * ease) * blend - 0.018 * (1 - blend)) - 0.13 * incident * ease)
    camera.position.set(x - Math.sin(rotation) * look, y + Math.cos(rotation) * look, 80)
    camera.translateY(-80 * Math.tan(pitch))
    if (motion && rumble > 0) {
      // One red/white pair every four metres. Bound shake in screen pixels at any zoom.
      const shake = (1.35 * rumble * h) / canvas.clientHeight
      camera.translateX(shake * Math.sin((run.progress * Math.PI) / 2))
      camera.translateY(shake * 0.5 * Math.sin(run.progress * Math.PI))
    }
    if (motion && (impact || stones)) {
      const shake = ((impact * 8 + stones * 1.6) * h) / canvas.clientHeight
      camera.translateX(shake * Math.sin(step * 2.4))
      camera.translateY(shake * Math.cos(step * 1.8))
    }
    car.position.set(x, y, 1)
    const offset = lighting.shadowOffset
    shadow.position.set(x + offset.x, y + offset.y, 0.8)
    contact.position.set(x, y, 0.79)
    contact.rotation.z = car.rotation.z = shadow.rotation.z = a
    exhaust.visible = flash > 0 && !ended
    if (exhaust.visible) {
      const length = 1.4 + 2.1 * flash
      const behind = 2.55 + length * 0.39
      exhaust.position.set(x - Math.cos(a) * behind, y - Math.sin(a) * behind, 0.95)
      exhaust.rotation.z = a
      exhaust.scale.set(length, length * 0.55, 1)
      exhaust.material.opacity = Math.sqrt(flash)
    }
    drawWreck(run)
    drawSkids()
    drawSparks()
    drawSmoke()
    drawRuts()
    drawRockShadows()
    drawDebris()
    if (pipeline) pipeline.render()
    else renderer.render(scene, camera)
    return (
      ended &&
      (moving ||
        settled < 1 ||
        effects.smoke.length > 0 ||
        effects.skids.length > 0 ||
        effects.debris.length > 0)
    )
  }
  return {
    render,
    setCarArt,
    effects,
    backend,
    setAnimationLoop: renderer.setAnimationLoop.bind(renderer),
  }
}
