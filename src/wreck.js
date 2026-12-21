import * as T from 'three/webgpu'
import { paint } from './art.js'
import { parts } from './damage.js'
import { marker } from './furniture.js'

// Body, shadows and detached wings all use the selected car's actual paint.
// Work on a copy so damage never changes the menu preview.
function bounds(image, part) {
  const scale = image.width / 6
  return [
    (3 + part.x - part.width / 2) * scale,
    (1.3 - part.y - part.height / 2) * scale,
    part.width * scale,
    part.height * scale,
  ].map(Math.round)
}

function crop(image, [x, y, w, h]) {
  return paint(w, h, (c) => c.drawImage(image, x, y, w, h, 0, 0, w, h))
}

function wheelFace() {
  return paint(128, 128, (c) => {
    for (const [radius, color] of [
      [64, '#111115'],
      [56, '#bc2922'],
      [52, '#17171b'],
      [40, '#81838c'],
      [35, '#171a22'],
      [12, '#858893'],
    ]) {
      c.fillStyle = color
      c.beginPath()
      c.arc(64, 64, radius, 0, Math.PI * 2)
      c.fill()
    }
    c.translate(64, 64)
    c.fillStyle = '#494b57'
    for (let i = 0; i < 9; i++) {
      c.rotate((2 * Math.PI) / 9)
      c.fillRect(-3, 10, 6, 26)
    }
  })
}

function bollard() {
  return paint(96, 96, (c) => {
    for (const [radius, color] of [
      [48, '#812b0b'],
      [42, '#ff630d'],
      [31, '#fffada'],
      [21, '#fd4b0d'],
    ]) {
      c.fillStyle = color
      c.beginPath()
      c.arc(48, 48, radius, 0, Math.PI * 2)
      c.fill()
    }
  })
}

function scuff() {
  return paint(256, 96, (c, rng) => {
    for (let i = 0; i < 90; i++) {
      c.fillStyle = i % 6 ? '#0c111969' : '#dcdee280'
      c.fillRect(50 + rng() * 110, rng() * 90, 8 + rng() * 78, 1 + rng() * 6)
    }
  })
}

export function wreckView(scene, material, decal, car, shadow, art) {
  const sprites = new Map(),
    stains = []
  const wheel = new T.CylinderGeometry(0.39, 0.39, 0.44, 24)
  const rim = material(wheelFace())
  const tread = new T.MeshBasicNodeMaterial({ color: 0x151519 })
  const shade = material(
    paint(64, 64, (c) => {
      const fade = c.createRadialGradient(32, 32, 8, 32, 32, 32)
      fade.addColorStop(0, '#000000ad')
      fade.addColorStop(1, '#00000000')
      c.fillStyle = fade
      c.fillRect(0, 0, 64, 64)
    }),
    true,
  )
  const scar = material(scuff(), true)
  let original = art,
    damage,
    missing = 0
  function setCarArt(image) {
    original = image
    missing = -1
  }
  function body(lost) {
    if (missing === (lost?.size ?? 0) && lost === damage) return
    damage = lost
    missing = lost?.size ?? 0
    const source = missing
      ? paint(original.width, original.height, (c) => {
          c.drawImage(original, 0, 0)
          for (const part of parts) {
            if (!lost.has(part.id)) continue
            c.clearRect(...bounds(original, part))
            // Expose torn suspension mounts and a splintered carbon edge.
            const x = ((3 + part.x) * original.width) / 6
            const y = ((1.3 - part.y) * original.width) / 6
            c.save()
            c.translate(x, y)
            c.scale(original.width / 600, original.width / 600)
            c.rotate(part.tyre ? (-Math.sign(part.y) * Math.PI) / 2 : part.x > 0 ? 0 : Math.PI)
            c.fillStyle = '#282933'
            const edge = part.tyre ? -24 : -41
            c.translate(edge, 0)
            c.fill(new Path2D('M-6 -9L10 -7L1 -3L7 1L0 3L4 9L-6 7Z'))
            c.fillStyle = '#9ca0a8'
            c.fillRect(-4, -6, 9, 2)
            c.restore()
          }
        })
      : original
    for (const obj of [car, shadow]) {
      obj.material.map.image = source
      obj.material.map.needsUpdate = true
    }
  }
  function create(p) {
    let obj
    if (p.tyre) {
      obj = new T.Mesh(wheel, [tread, rim, rim])
      obj.renderOrder = 1.2
      scene.add(obj)
    } else {
      let image
      if (p.board) {
        const panel = marker(p.board)
        const w = panel.width / p.count
        image = crop(panel, [w * p.slice, 0, w, panel.height])
      } else if (p.bollard) image = bollard()
      else
        image = crop(
          original,
          bounds(
            original,
            parts.find((part) => part.id === p.id),
          ),
        )
      obj = decal(material(image, true), 0, 0, p.width, p.height, 1.2)
    }
    return { obj, shadow: decal(shade, 0, 0, 1, 1, 0.77) }
  }
  function draw(run) {
    body(run?.lost)
    for (const [part, pair] of sprites) {
      if (run?.wreckage?.includes(part)) continue
      scene.remove(pair.obj, pair.shadow)
      if (!part.tyre) {
        pair.obj.material.map.dispose()
        pair.obj.material.dispose()
      }
      sprites.delete(part)
    }
    for (const p of run?.wreckage ?? []) {
      if (!sprites.has(p)) sprites.set(p, create(p))
      const { obj, shadow } = sprites.get(p)
      obj.position.set(p.x, p.y, 1.2 + p.z)
      obj.rotation.set(p.roll + (p.tyre ? Math.PI / 2 : 0), 0, p.angle, 'ZXY')
      shadow.position.set(p.x + 0.12 + p.z * 0.42, p.y - 0.1 - p.z * 0.58, 0.77)
      shadow.rotation.z = p.angle
      shadow.scale.set(p.width + 0.65, p.height + 0.65, 1)
    }
    for (const stain of stains) stain.visible = false
    run?.dents?.forEach(({ x, y, normal, speed }, i) => {
      const stain = (stains[i] ??= decal(scar, 0, 0, 1, 1, 0.61))
      stain.visible = true
      stain.rotation.z = normal - Math.PI / 2
      stain.scale.set(Math.min(6, 2 + speed / 10), 1, 1)
      stain.position.set(x + Math.cos(normal) * 0.46, y + Math.sin(normal) * 0.46, 0.61)
    })
  }
  return { draw, setCarArt }
}
