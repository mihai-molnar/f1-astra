import { paint } from './art.js'

function rect(c, x, y, w, h, fill, r = 0) {
  c.fillStyle = fill
  if (!r) return c.fillRect(x, y, w, h)
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function shape(c, d, fill) {
  c.fillStyle = fill
  c.fill(new Path2D(d))
}

export function marker(distance) {
  return paint(480, 264, (c) => {
    rect(c, 14, 19, 460, 240, '#0e1117a6', 21)
    rect(c, 2, 2, 458, 240, '#181a1d', 17)
    rect(c, 12, 12, 438, 216, distance === 50 ? '#ffdc36' : '#fffef2', 10)
    rect(c, 12, 14, 438, 6, '#ffffffaa')
    c.fillStyle = '#101116'
    c.textAlign = 'center'
    c.font = '900 221px Arial, sans-serif'
    c.fillText(String(distance), 230, 200, 395)
    for (const x of [25, 436])
      for (const y of [26, 213]) {
        rect(c, x - 4, y - 4, 8, 8, '#565658', 4)
        rect(c, x - 3, y - 3, 5, 4, '#a6a7a5', 2)
      }
  })
}

export function direction(side) {
  return paint(384, 164, (c) => {
    rect(c, 9, 12, 372, 150, '#11141ca6', 9)
    rect(c, 0, 0, 372, 150, '#171a1f', 9)
    rect(c, 6, 6, 360, 138, '#ffcb13', 5)
    if (side === -1) {
      c.translate(372, 0)
      c.scale(-1, 1)
    }
    for (let i = 0; i < 3; i++) {
      shape(c, 'M13 6H69L126 75L69 144H13L70 75Z', '#141619')
      c.translate(116, 0)
    }
  })
}

export function gravel() {
  return paint(512, 512, (c, r) => {
    rect(c, 0, 0, 512, 512, '#c7ae88')
    for (let j = 0; j < 60000; j++) {
      const n = 1 + r() * 4
      rect(c, r() * 512, r() * 512, n, n * 0.75, r() < 0.5 ? '#5e422244' : '#ffefd588')
    }
    for (let i = 0; i < 512; i += 16) {
      rect(c, 0, i, 512, 2, '#593e282e')
      rect(c, 0, i + 2, 512, 2, '#f8eaca51')
    }
    for (const y of [49, 112, 330, 395]) {
      c.strokeStyle = '#6c563929'
      c.lineWidth = 11
      c.beginPath()
      c.moveTo(0, y)
      c.bezierCurveTo(180, y + 4, 380, y - 28, 512, y)
      c.stroke()
    }
  })
}

export function apex(standing = true) {
  return paint(144, 448, (c) => {
    for (let i = 0; i < 7; i++) {
      rect(c, 7, 10 + i * 60, 125, 60, i % 2 ? '#191b20' : '#fcb800')
    }
    if (!standing) return
    for (const y of [48, 220, 392]) {
      rect(c, 43, y - 22, 82, 66, '#15192188', 24)
      rect(c, 33, y - 32, 68, 64, '#692213', 9)
      rect(c, 36, y - 32, 62, 56, '#ff560d', 7)
      rect(c, 44, y - 24, 46, 46, '#fffbdd', 23)
      rect(c, 50, y - 19, 34, 33, '#f6430b', 16)
      rect(c, 53, y - 17, 21, 16, '#ff964a', 8)
    }
  })
}

export function brakeMarks() {
  return paint(192, 1024, (c, r) => {
    for (let i = 0; i < 28; i++) {
      c.save()
      c.translate(40 + r() * 32, 0)
      c.rotate((r() - 0.5) * 0.043)
      const g = c.createLinearGradient(0, 0, 0, 1024)
      g.addColorStop(0, '#13141700')
      g.addColorStop(0.15 + r() * 0.4, '#08081032')
      g.addColorStop(1, '#08081000')
      for (const x of [0, 78]) rect(c, x, 0, 5 + r() * 14, 1024, g)
      c.restore()
    }
  })
}

const colors = ['#ec2f22', '#3185df', '#f7a516', '#1ba7a2']
function canopy(c, x, y, w, color) {
  c.save()
  c.translate(x, y)
  c.scale(w / 100, w / 100)
  rect(c, 8, 11, 101, 103, '#1819267d', 3)
  rect(c, 0, 0, 100, 100, color)
  shape(c, 'M0 0H100L50 50Z', '#ffffff59')
  shape(c, 'M0 0V100L50 50Z', '#ffffff22')
  shape(c, 'M0 100H100L50 50Z', '#10121f56')
  shape(c, 'M100 0V100L50 50Z', '#171e3036')
  rect(c, 48, 48, 4, 4, '#fff')
  c.restore()
}
function vehicle(c, x, y, color, medical = false) {
  c.save()
  c.translate(x, y)
  rect(c, 9, 10, 166, 81, '#17192277', 12)
  for (const a of [18, 124]) rect(c, a, -3, 26, 85, '#191a1c', 3)
  rect(c, 0, 0, 164, 78, color, 10)
  rect(c, 5, 4, 147, 4, '#ffffff8c')
  rect(c, 4, 69, 150, 8, '#10152355')
  shape(c, 'M98 7L124 11Q135 38 124 67L98 71Z', '#131e29')
  shape(c, 'M115 9L124 11Q135 38 124 67L122 67Z', '#45535c')
  rect(c, 11, 8, 90, 62, color, 6)
  rect(c, 91, -3, 9, 84, '#1c1d22')
  for (const a of [5, 51]) {
    rect(c, 86, a, 17, 22, '#1b75ec', 3)
    rect(c, 89, a + 2, 5, 15, '#71e6ff')
    rect(c, 156, a + 5, 7, 13, '#fffce9', 2)
  }
  if (medical) {
    rect(c, 40, 13, 16, 52, '#e33227')
    rect(c, 22, 31, 52, 16, '#e33227')
  } else {
    rect(c, 15, 12, 60, 54, '#333844')
    for (let i = 0; i < 7; i++) rect(c, 17 + i * 8, 15, 5, 49, '#686d72')
  }
  c.restore()
}
function crane(c) {
  c.save()
  c.translate(155, 162)
  rect(c, -91, -67, 242, 173, '#15191c66', 11)
  for (const y of [-81, 48]) {
    rect(c, -106, y, 238, 34, '#1b2025', 10)
    for (let x = -100; x < 130; x += 10) rect(c, x, y + 2, 5, 28, '#494c4a')
  }
  rect(c, -108, -55, 231, 110, '#df8a07', 8)
  rect(c, -98, -47, 197, 92, '#ffbc0a', 5)
  rect(c, -87, -37, 43, 73, '#212326', 5)
  for (let y = -30; y < 38; y += 8) rect(c, -85, y, 38, 4, '#51534f')
  rect(c, 42, -59, 74, 47, '#242b32', 5)
  rect(c, 44, -56, 46, 39, '#ffd334')
  c.rotate(-0.25)
  rect(c, 7, -4, 310, 36, '#1d202888')
  rect(c, -12, -23, 214, 44, '#854613', 5)
  rect(c, -12, -23, 212, 37, '#ffb300', 5)
  rect(c, -7, -19, 198, 5, '#ffeb86')
  rect(c, 200, -14, 101, 22, '#252629')
  rect(c, 200, -12, 101, 8, '#8a9499')
  rect(c, 284, -25, 27, 45, '#ffc511')
  for (let x = 14; x < 190; x += 22) rect(c, x, -16, 5, 25, '#b76a12')
  c.restore()
}

export function compound(kind, color) {
  return paint(576, 336, (c, r) => {
    const accent = colors[color]
    rect(c, 16, 20, 551, 308, '#16242b5e', 14)
    rect(c, 8, 8, 548, 303, '#777c7d', 11)
    rect(c, 13, 13, 538, 293, '#9b9e99', 8)
    for (let i = 0; i < 15000; i++) rect(c, r() * 531 + 13, r() * 284 + 14, 4, 3, '#1c253214')
    for (let x = 26; x < 490; x += 76) rect(c, x, 268, 48, 5, '#fff7da')
    rect(c, 20, 13, 520, 14, accent)
    if (kind === 'crane') {
      crane(c)
      for (let j = 0; j < 4; j++) rect(c, 348 + 42 * j, 192, 32, 49, j % 2 ? '#2b3032' : '#f9890a', 4)
    } else if (kind === 'rescue') {
      canopy(c, 34, 44, 163, '#e53120')
      vehicle(c, 251, 48, '#fcf5e4', true)
      vehicle(c, 301, 158, '#de2b17')
      for (let x = 44; x <= 180; x += 31) rect(c, x, 224, 22, 22, '#ff5a14', 4)
    } else {
      for (let i = 0; i < 4; i++) canopy(c, 29 + 126 * i, 42, 110, i % 2 ? '#fffef4' : accent)
      vehicle(c, 335, 174, accent)
      for (let j = 0; j < 5; j++) {
        const x = 42 + j * 56
        rect(c, x + 3, 192, 39, 39, '#15162455', 20)
        rect(c, x, 185, 39, 39, j % 2 ? '#fffcf0' : accent, 20)
        rect(c, x + 9, 192, 22, 20, '#ffffff52', 10)
      }
    }
  })
}
