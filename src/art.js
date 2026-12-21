import { random } from './race.js'
export function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')
  draw(c, random('astra' + w + h))
  return canvas
}
function grain(c, r, amount) {
  const { width: w, height: h } = c.canvas,
    img = c.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (r() + r() - 1) * amount
    for (let j = 0; j < 3; j++) img.data[i + j] += v
  }
  c.putImageData(img, 0, 0)
}
function box(c, x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}
function dot(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.fill()
}
export function grass() {
  return paint(1024, 1024, (c, r) => {
    for (let i = 0; i < 4; i++) box(c, 0, i * 256, 1024, 256, i % 2 ? '#638443' : '#71934a')
    for (let i = 0; i < 85000; i++) {
      const s = 1 + Math.pow(r(), 6) * 24
      dot(c, r() * 1024, r() * 1024, s, r() < 0.5 ? '#3048240e' : '#d0c4660c')
    }
    grain(c, r, 54)
  })
}
export function asphalt() {
  // Source texture uses 48 pixels per metre.
  return paint(1536, 1056, (c, r) => {
    box(c, 0, 0, 1536, 1056, '#484b50')
    for (let i = 0; i < 16000; i++) {
      const s = 2 + r() ** 4 * 55
      dot(c, r() * 1536, r() * 1056, s, r() < 0.5 ? '#11152208' : '#aaaaaa08')
    }
    for (let j of [235, 365, 635, 782]) {
      for (let i = 0; i < 190; i++) {
        const y = j + (r() - 0.5) * 95,
          w = r() * 16
        box(c, 0, y, 1536, w, '#0e111406')
      }
    }
    for (let i = 0; i < 85; i++) {
      const x = r() * 1536,
        y = 195 + r() * 666
      c.save()
      c.translate(x, y)
      c.rotate((r() - 0.5) * 0.11)
      const grad = c.createLinearGradient(-340, 0, 340, 0)
      grad.addColorStop(0, '#00000000')
      grad.addColorStop(0.5, '#05080f23')
      grad.addColorStop(1, '#00000000')
      for (let off of [0, 83]) box(c, -340, off, 680, 3 + r() * 13, grad)
      c.restore()
    }
    for (let y of [291, 526, 764]) {
      box(c, 0, y, 1536, 1.4, '#080d1640')
      box(c, 0, y + 1.4, 1536, 1, '#ffffff14')
    }
    for (let side = 0; side < 2; side++) {
      c.save()
      if (side) {
        c.translate(0, 1056)
        c.scale(1, -1)
      }
      box(c, 0, 0, 1536, 144, '#187e69')
      box(c, 0, 0, 1536, 6, '#c7d7bd')
      box(c, 0, 76, 1536, 68, '#454648')
      for (let i = 0; i < 16; i++) {
        box(c, i * 96, 82, 96, 55, i % 2 ? '#f0ede4' : '#e52a26')
        box(c, i * 96, 82, 2, 55, '#1c272f50')
      }
      for (let y = 83; y < 138; y += 11) {
        box(c, 0, y, 1536, 3, '#22232718')
        box(c, 0, y + 3, 1536, 2, '#ffffff27')
      }
      // Kerb joints, recessed fixings, and chips worn through the paint.
      for (let x = 0; x < 1536; x += 96) {
        for (const edge of [8, 88]) {
          dot(c, x + edge, 109, 2.1, '#11172266')
          dot(c, x + edge, 109.8, 1.35, '#c7c9c4aa')
        }
        for (let j = 0; j < 65; j++) {
          const y = r() < 0.5 ? 83 + r() * 9 : 136 - r() * 10
          box(c, x + r() * 96, y, r() * 8, r() * 3, '#21202647')
        }
      }
      box(c, 0, 137, 1536, 5, '#191a1b99')
      box(c, 0, 144, 1536, 10, '#f9f8ec')
      for (let i = 0; i < 2300; i++) box(c, r() * 1536, r() * 187, r() * 16, r() * 4, '#191d1b20')
      c.restore()
    }
    for (let i = 0; i < 10000; i++) dot(c, r() * 1536, r() * 1056, 1.4 * r(), '#14171860')
    // Shredded tyre rubber accumulates off the driving line.
    for (let i = 0; i < 1650; i++) {
      const x = r() * 1536,
        d = 159 + Math.pow(r(), 2.3) * 150
      const y = r() < 0.5 ? d : 1056 - d
      const size = 0.4 + Math.pow(r(), 5) * 3.2
      box(c, x + 0.5, y + 0.9, size * 1.6, size, '#0c0d12aa')
      box(c, x, y, size * 1.6, 0.65, '#bebdc655')
    }
    // Narrow tar repairs break up the long seams between paving runs.
    for (let i = 0; i < 12; i++) {
      let x = r() * 1536,
        y = 172 + r() * 578
      c.beginPath()
      c.moveTo(x, y)
      const dx = (r() - 0.5) * 7
      for (let j = 0; j < 24; j++) {
        x += dx + 8 * (r() - 0.5)
        y += r() * 7
        c.lineTo(x, y)
      }
      c.lineWidth = 1 + r() * 1.5
      c.strokeStyle = '#1919206b'
      c.stroke()
    }
    grain(c, r, 32)
  })
}
export function grid() {
  return paint(3072, 1024, (c, r) => {
    c.scale(64, 64)
    c.translate(24, 8)
    for (let i = 0; i < 40; i++)
      for (let j = 0; j < 2; j++)
        box(c, -0.4 + j * 0.4, -8 + i * 0.4, 0.405, 0.405, (i + j) % 2 ? '#ebebe5' : '#16181d')
    for (let x of [-0.47, 0.4]) box(c, x, -8, 0.07, 16, '#fdfcf1')
    for (let i = 0; i < 4; i++) {
      const x = -3.6 - i * 6.7,
        y = i % 2 ? 4.6 : -4.6
      box(c, x, y - 1.42, 0.12, 2.84, '#e7e7dc')
      for (let edge of [-1.42, 1.3]) box(c, x - 1.35, y + edge, 1.4, 0.12, '#e7e7dc')
      box(c, x - 0.85, y - 0.57, 0.085, 1.14, '#eab337')
      box(c, x - 4.8, y - 1.42, 0.09, 2.84, '#ffffff77')
      c.fillStyle = '#fffbecaa'
      c.font = 'bold .72px Arial'
      c.save()
      c.translate(x + 0.58, y + 1.3)
      c.rotate(Math.PI / 2)
      c.fillText(i + 1, 0, 0)
      c.restore()
    }
    c.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 85000; i++) box(c, r() * 48 - 24, r() * 16 - 8, r() * 0.12, r() * 0.04, '#0005')
  })
}
export function wall() {
  return paint(1536, 128, (c, r) => {
    box(c, 0, 4, 1536, 116, '#20232a')
    for (let i = 0; i < 16; i++) {
      box(c, 96 * i, 4, 94, 105, Math.floor(i / 4) % 2 ? '#e93330' : '#f0eee3')
      box(c, 96 * i + 2, 9, 90, 4, '#ffffff66')
      box(c, 96 * i + 2, 94, 90, 12, '#18172533')
    }
    for (let i = 0; i < 16; i++) box(c, i * 96, 0, 8, 121, '#1a202aaa')
    box(c, 0, 26, 1536, 7, '#85878b')
    box(c, 0, 26, 1536, 2, '#fff')
    grain(c, r, 17)
  })
}
export function stand() {
  return paint(2048, 768, (c, r) => {
    box(c, 0, 0, 2048, 768, '#333844')
    const fans = [
      '#f32b16',
      '#ccd1dd',
      '#111523',
      '#d03126',
      '#007bd8',
      '#ededdf',
      '#f59618',
      '#4a5269',
      '#d51d1b',
      '#192958',
    ]
    for (let row = 0; row < 14; row++) {
      const y = 8 + row * 48
      box(c, 0, y, 2048, 39, '#63646a')
      box(c, 0, y, 2048, 5, '#a4a4a0')
      for (let x = 14; x < 2048; x += 32) {
        if (x % 1024 < 90 || r() < 0.09) continue
        const u = x + r() * 9,
          v = y + 15 + r() * 8
        dot(c, u + 5, v + 6, 17, '#171a24b0')
        box(c, u - 14, v - 8, 28, 21, fans[Math.floor(r() * fans.length)])
        dot(c, u, v + 5, 9, '#301e1a')
        dot(c, u - 1, v + 2, 8, r() < 0.45 ? '#282227' : r() < 0.4 ? '#eee7dc' : '#ce2623')
        dot(c, u - 3, v - 1, 4, '#ffffff36')
      }
    }
    box(c, 0, 682, 2048, 86, '#171c27')
    c.fillStyle = '#faf9ed'
    c.font = 'italic 900 60px Arial'
    for (let x = 0; x < 2048; x += 512) {
      c.fillText('A S T R A', x + 150, 748)
      for (let j = 0; j < 3; j++) {
        c.save()
        c.translate(x + 65 + j * 22, 704)
        c.transform(1, 0, -0.4, 1, 0, 0)
        box(c, 0, 0, 15, 44, '#fa3024')
        c.restore()
      }
    }
    grain(c, r, 25)
  })
}
export function pit() {
  return paint(1536, 768, (c, r) => {
    box(c, 0, 0, 1536, 768, '#88898b')
    box(c, 0, 38, 1536, 5, '#fcf9eb')
    box(c, 0, 250, 1536, 8, '#faf1cd')
    for (let i = 0; i < 4; i++) {
      const x = i * 384
      box(c, x + 3, 276, 378, 185, ['#b32c22', '#177d87', '#223b71', '#a8411a'][i])
      box(c, x + 4, 300, 378, 8, '#dfdfdc')
      box(c, x + 13, 324, 355, 130, '#171e26')
      box(c, x, 445, 381, 323, '#bec2c2')
      box(c, x, 446, 381, 7, '#fbfcf1')
      for (let j = 0; j < 26; j++) box(c, x + j * 14, 455, 3, 313, '#777c8099')
      box(c, x + 36, 556, 180, 102, '#63666a')
      box(c, x + 24, 540, 180, 102, '#d7d9d4')
      for (let off of [68, 158]) {
        dot(c, x + off, 590, 39, '#42474d')
        for (let a = 0; a < 15; a++)
          dot(c, x + off + 25 * Math.cos(a * 0.419), 590 + 25 * Math.sin(a * 0.419), 8, '#878889')
      }
    }
    grain(c, r, 26)
  })
}
export function tree(i) {
  return paint(256 + i, 256, (c, r) => {
    const greens = ['#1b4824', '#25562a', '#345f26', '#467329', '#558334', '#7d9b40', '#a1b349']
    for (let j = 0; j < 180; j++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 95,
        x = 128 + Math.cos(a) * d,
        y = 128 + Math.sin(a) * d
      const light = Math.floor((256 - x - y) / 100 + 2 + r())
      dot(c, x + 4, y + 6, 24, '#163d23')
      for (let k = 0; k < 52; k++)
        dot(
          c,
          x + r() * 35 - 20,
          y + r() * 35 - 20,
          2 + r() * 7,
          greens[Math.max(0, Math.min(6, light + Math.floor(r() * 3) - 1))],
        )
    }
    grain(c, r, 29)
  })
}

export function spark() {
  return paint(128, 48, (c) => {
    c.scale(1, 0.375)
    const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    glow.addColorStop(0, '#ffb42c')
    glow.addColorStop(0.35, '#ff6200a0')
    glow.addColorStop(1, '#ff450000')
    c.fillStyle = glow
    c.fillRect(0, 0, 128, 128)
    const core = c.createLinearGradient(10, 0, 125, 0)
    core.addColorStop(0, '#fffacb')
    core.addColorStop(0.4, '#fff6a5')
    core.addColorStop(1, '#ff800000')
    c.fillStyle = core
    c.fill(new Path2D('M4 64 Q16 32 126 64 Q16 96 4 64'))
  })
}

export function tyreSmoke() {
  return paint(128, 128, (c, r) => {
    // Layer soft-edged wisps so each rotating puff breaks up as it expands.
    for (let i = 0; i < 52; i++) {
      const a = r() * 2 * Math.PI,
        d = r() * 39
      const x = 64 + Math.cos(a) * d,
        y = 64 + Math.sin(a) * d
      const cloud = c.createRadialGradient(x, y, 0, x, y, 10 + r() * 15)
      cloud.addColorStop(0, '#f4f7ff99')
      cloud.addColorStop(1, '#dae0ea00')
      c.fillStyle = cloud
      c.fillRect(x - 25, y - 25, 50, 50)
    }
  })
}

export function rubber() {
  return paint(32, 64, (c, r) => {
    // Uneven contact across the tread. Keep both ends seamless between segments.
    for (let y = 0; y < 64; y++) {
      c.globalAlpha = Math.min(1, y / 7, (63 - y) / 7) * (0.56 + r() * 0.44)
      box(c, 0, y, 32, 1, '#090b11')
    }
  })
}

export function exhaust() {
  return paint(192, 96, (c) => {
    const halo = c.createRadialGradient(122, 48, 0, 122, 48, 48)
    halo.addColorStop(0, '#fff3b7')
    halo.addColorStop(0.45, '#ff751ba0')
    halo.addColorStop(1, '#ff4c0000')
    box(c, 0, 0, 192, 96, halo)
    const flame = c.createLinearGradient(4, 0, 171, 0)
    flame.addColorStop(0, '#ff4c0000')
    flame.addColorStop(0.36, '#ff7820')
    flame.addColorStop(0.66, '#fffac6')
    flame.addColorStop(0.9, '#c6f7ff')
    flame.addColorStop(1, '#498cff')
    c.fillStyle = flame
    c.fill(new Path2D('M171 40Q155 31 88 34L104 41L2 47L66 54L50 62Q138 67 171 56Z'))
  })
}

export function spray() {
  return paint(128, 128, (c, r) => {
    const mist = c.createRadialGradient(64, 64, 0, 64, 64, 60)
    mist.addColorStop(0, '#d7eaffad')
    mist.addColorStop(0.55, '#bfdcf84d')
    mist.addColorStop(1, '#bfdcf800')
    box(c, 0, 0, 128, 128, mist)
    for (let i = 0; i < 145; i++) {
      const x = r() * 105
      const y = 64 + (r() - r()) * 60
      box(c, x, y, 3 + r() * 18, 0.8 + r() * 2, '#edfaffad')
    }
  })
}

export function rainLight() {
  return paint(128, 128, (c) => {
    const glow = c.createRadialGradient(64, 64, 3, 64, 64, 64)
    glow.addColorStop(0, '#ff3421')
    glow.addColorStop(0.28, '#ff15109e')
    glow.addColorStop(1, '#ff020000')
    box(c, 0, 0, 128, 128, glow)
    box(c, 57, 52, 14, 24, '#ffe2cd')
  })
}

// A dark channel with raised, uneven lips where the tyres pushed gravel aside.
export function gravelRut() {
  return paint(48, 96, (c, r) => {
    for (let i = 0; i < 48; i++) {
      const edge = 12 + r() * 6
      box(c, i, edge, 1, 96 - 2 * edge, '#382716aa')
      box(c, i, edge, 1, 9, '#2218099c')
      box(c, i, 96 - edge, 1, 6, '#ffdea795')
    }
    for (let i = 0; i < 120; i++) {
      box(c, r() * 48, r() * 92, 2 + r() * 4, 2 + r() * 5, r() < 0.45 ? '#ffe9c54d' : '#2f1e0e61')
    }
  })
}
