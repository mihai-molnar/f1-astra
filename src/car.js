import { paint } from './art.js'

function team(name, body, spine, wing, stripe, trim, split) {
  return { name, body, spine, wing, stripe, trim, split }
}

export const liveries = [
  team('Ferrano', '#f5160a', '#ff2210', '#e9170a', '#fff7ed', '#ffcb30'),
  team('MacLarin', '#ff8400', '#ff9000', '#252632', '#171921', '#fff8ed'),
  team('Merceden', '#21242c', '#c4ccd2', '#191c22', '#00f1ce', '#00ceba'),
  team('Red Bison', '#143c99', '#112765', '#12214a', '#ff2441', '#ffcb15'),
  team('Williston', '#0441cb', '#102773', '#1252db', '#26cfff', '#f6faff'),
  team('Racing Bison', '#f8fafc', '#f5f8ff', '#1554cd', '#145fe3', '#ff3846'),
  team('Aston Marlow', '#007263', '#008578', '#004a44', '#c3fa2f', '#bcf742'),
  team('Haase', '#f0eff1', '#2a2a32', '#cf1022', '#e10b25', '#ff2334'),
  team('Alpienne', '#1674e8', '#ff93c7', '#1460cc', '#ff98d6', '#ff97d2'),
  team('Auden', '#b5bcc1', '#d3d8dc', '#27272e', '#191b22', '#ff3c18'),
  team('Cadilux', '#f8f8f6', '#f8f8f6', '#202126', '#9da2af', '#cbad74', '#1b1c22'),
]

// The same artwork is used for the race texture and the smaller menu previews.
export function formula({ body, spine, wing, stripe, trim, split }, width = 1200, wetness = 0) {
  return paint(width, Math.round((width * 13) / 30), (c) => {
    c.scale(width / 600, width / 600)
    c.translate(300, 130)
    const poly = (d, color, stroke, w = 1) => {
      const p = new Path2D(d)
      c.fillStyle = color
      c.fill(p)
      if (stroke) {
        c.lineWidth = w
        c.strokeStyle = stroke
        c.stroke(p)
      }
    }
    const rect = (x, y, w, h, color, r = 0) => {
      c.fillStyle = color
      c.beginPath()
      c.roundRect(x, y, w, h, r)
      c.fill()
    }
    const shine = (y, h, ...cols) => {
      const g = c.createLinearGradient(0, y, 0, y + h)
      cols.forEach((v, i) => g.addColorStop(i / (cols.length - 1), v))
      return g
    }
    const black = '#0b0c11',
      carbon = shine(-82, 164, '#44444a', '#121217', '#07080b', '#38383e', '#09090c')
    const finish = (color, radius, other = color) => {
      const g = shine(
        -radius,
        radius * 2,
        `color-mix(in srgb, ${color} 64%, black)`,
        `color-mix(in srgb, ${color} 74%, white)`,
        color,
        other,
        `color-mix(in srgb, ${other} 74%, black)`,
        `color-mix(in srgb, ${other} 42%, black)`,
      )
      if (color !== other) {
        g.addColorStop(0.5, color)
        g.addColorStop(0.5, other)
      }
      return g
    }
    const ink = (color) => {
      const [r, g, b] = color
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16))
      return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? black : 'white'
    }
    const tyre = shine(-21, 42, '#04050a', '#212024', '#303036', '#1c1c22', '#0d0e13', '#07080e')
    // Carbon floor, diffuser and suspension
    poly(
      'M-246 -44L-165 -53L-125 -88L83 -88L114 -62L128 -20H187V20H128L114 62L83 88H-125L-165 53L-246 44Z',
      carbon,
      black,
      4,
    )
    for (const side of [1, -1]) {
      c.save()
      c.scale(1, side)
      poly('M-131 82L78 81L104 60L65 72L-118 74Z', stripe)
      for (const x of [-176, 171]) {
        poly(`M${x - 70} 9l65 71h18l46 -70h-12l-43 52l-53 -55Z`, black, '#313239', 2)
        rect(x - 4, 9, 10, 75, black)
        rect(x + 19, 16, 5, 64, '#26262b')
        rect(x - 37, 62, 74, 43, tyre, 9)
        const compound = wetness === 1 ? '#2187f6' : wetness ? '#26c968' : '#bf1719'
        for (const y of [65, 99]) rect(x - 36, y, 72, 2, compound, 1)
        if (wetness) {
          for (const y of [74, 82, 91]) rect(x - 36, y, 72, 2, '#060810')
          for (let j = -30; j <= 30; j += 9) {
            for (const side of [-1, 1]) {
              c.save()
              c.translate(x + j, 83)
              c.scale(1, side)
              poly('M-3 1L4 14V17L-6 1Z', '#0a0b0f', '#4b4c52', 0.6)
              c.restore()
            }
          }
        }
        rect(x - 30, 71, 61, 1, '#ffffff2e')
        rect(x - 34, 91, 67, 2, '#090a0d')
      }
      poly('M212 6L210 56L221 102H263L283 9Z', black, '#15141c', 2)
      for (let j = 0; j < 3; j++) {
        c.save()
        c.translate(j * 14, 0)
        poly('M215 10Q212 59 226 99H235Q224 42 225 10Z', j === 2 ? body : '#303139', '#04040a', 2)
        c.restore()
      }
      rect(216, 97, 48, 6, trim, 3)
      rect(232, 87, 23, 4, stripe)
      c.restore()
    }
    rect(-279, -55, 74, 110, black, 6)
    rect(-276, -53, 47, 106, finish(wing, 53), 3)
    rect(-227, -52, 7, 104, '#38383d')
    for (const y of [-57, 53]) rect(-281, y, 74, 5, trim)
    c.save()
    c.translate(-242, 0)
    c.rotate(-Math.PI / 2)
    c.textAlign = 'center'
    c.font = 'italic 900 22px Arial'
    c.fillStyle = ink(wing)
    c.fillText('ASTRA', 0, 0)
    c.restore()
    poly(
      'M-198 -16Q-114 -23 -85 -50Q-57 -72 48 -66L77 -38L95 -23L265 -10Q281 0 265 10L95 23L77 38L48 66Q-57 72 -85 50Q-114 23 -198 16Z',
      finish(body, 66, split),
      black,
      2,
    )
    for (const side of [1, -1]) {
      c.save()
      c.scale(1, side)
      poly('M-122 32Q-50 71 52 63L66 48L20 52Q-58 52 -122 32', stripe)
      poly('M-155 21Q-52 45 45 39L52 46Q-65 47 -155 21', trim)
      // Recessed cooling louvres along the sidepod shoulders.
      for (let j = 0; j < 7; j++) {
        c.save()
        c.translate(-55 + j * 8, 29 + j * 0.68)
        poly('M0 0L6 0L1 10H-2Z', '#1b1319bb', '#fff2', 0.7)
        c.restore()
      }
      poly('M55 60L78 36L41 40L23 57Z', carbon)
      rect(76, 29, 4, 36, black)
      rect(71, 55, 12, 22, trim, 4)
      c.restore()
    }
    poly(
      'M-204 0L-69 -20L-18 -26L89 -21L266 -9L273 0L266 9L89 21L-18 26L-69 20Z',
      finish(spine, 23, split),
    )
    poly('M-198 0L-52 -7L-29 0L-52 7Z', trim)
    poly('M-12 0C-12 -40 83 -27 92 0C83 27 -12 40 -12 0', black, stripe, 4)
    rect(-32, -13, 22, 26, black, 7)
    rect(-29, -9, 16, 18, '#06070a', 5)
    const helmet = c.createRadialGradient(24, -6, 2, 29, 0, 18)
    helmet.addColorStop(0, '#fff')
    helmet.addColorStop(0.5, '#ffdc45')
    helmet.addColorStop(1, '#ec5614')
    rect(11, -16, 34, 32, helmet, 15)
    rect(33, -14, 9, 28, '#171925', 5)
    poly(
      'M12 -22C69 -30 74 -8 75 -4L98 -2V2L75 4C74 8 69 30 12 22L15 17C84 20 84 -20 15 -17Z',
      '#2e2e33',
      '#06070a',
      3,
    )
    c.save()
    c.translate(132, 0)
    c.rotate(Math.PI / 2)
    c.font = 'italic 900 34px Arial'
    c.fillStyle = ink(spine)
    c.textAlign = 'center'
    c.fillText('7', 0, 11)
    c.restore()
    for (let i = 0; i < 3; i++) rect(173 + i * 10, -10, 5, 20, stripe)
    rect(227, -10, 13, 20, trim, 2)
    rect(-290, -9, 9, 18, '#f31310', 2)
  })
}
