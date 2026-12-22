// Draws every own-brand label as a flat PNG, ready to be wrapped round a pack in packs.py.
// Usage: node tools/photos/labels.mjs [out dir]
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const out = process.argv[2] ?? '/tmp/shopsphere-labels'
const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(require.resolve(`${pkg}/files/${file}`)).toString('base64')}`

const c = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`
const almond = (x, y, s, rot, fill) =>
  `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M0-50C34-22 34 22 0 50C-34 22-34-22 0-50Z" fill="${fill}"/>`
const wheel = (x, y, r, rind, pith, flesh) => {
  const n = 8
  let s = c(x, y, r, rind) + c(x, y, r * 0.9, pith)
  for (let i = 0; i < n; i++) {
    const a0 = ((i + 0.06) / n) * 2 * Math.PI, a1 = ((i + 0.94) / n) * 2 * Math.PI, q = r * 0.82, k = r * 0.1
    const m = (a0 + a1) / 2, ox = x + k * Math.cos(m), oy = y + k * Math.sin(m)
    s += `<path d="M${ox} ${oy}L${x + q * Math.cos(a0)} ${y + q * Math.sin(a0)}A${q} ${q} 0 0 1 ${x + q * Math.cos(a1)} ${y + q * Math.sin(a1)}Z" fill="${flesh}"/>`
  }
  return s
}

// Each pattern is a tile: [width, height, svg]. Everything is built from circles.
const art = {
  tomatoes: [300, 300, c(150, 170, 128, '#ff6a4d') + [0, 72, 144, 216, 288].map((a) => almond(150 + 34 * Math.sin((a * Math.PI) / 180), 78 - 34 * Math.cos((a * Math.PI) / 180), 0.7, a, '#2f7d46')).join('')],
  chickpeas: [200, 200, [[50, 50], [150, 150]].map(([x, y]) => c(x, y, 44, '#f3d9a0') + c(x + 14, y - 34, 13, '#f3d9a0') + `<path d="M${x - 4} ${y - 34}q-4 26 10 40" stroke="#c99a4e" stroke-width="6" fill="none" stroke-linecap="round"/>`).join('')],
  olives: [220, 220, [[60, 60, '#9db43c'], [165, 170, '#4b5a1c']].map(([x, y, f]) => c(x, y, 52, f) + c(x + 12, y - 10, 15, '#e8402a')).join('')],
  sun: [320, 320, [150, 116, 82, 48].map((r, i) => c(160, 160, r, i % 2 ? '#ffd83d' : '#e98a0c')).join('')],
  berries: [200, 220, [[56, 60], [156, 170]].map(([x, y]) => `<path d="M${x - 46} ${y - 24}a46 34 0 0 1 92 0c0 40-28 66-46 78c-18-12-46-38-46-78Z" fill="#e4263a"/>` + [[-20, -14], [8, -20], [22, 4], [-6, 8], [-20, 22], [8, 32]].map(([a, b]) => c(x + a, y + b, 4.5, '#ffd9c7')).join('') + almond(x - 12, y - 54, 0.36, -60, '#2f7d46') + almond(x + 12, y - 54, 0.36, 60, '#2f7d46')).join('')],
  peanuts: [240, 240, [[70, 62, 35], [175, 180, -35]].map(([x, y, a]) => `<g transform="rotate(${a} ${x} ${y})">${c(x, y - 27, 32, '#e6a94f')}${c(x, y + 27, 36, '#e6a94f')}<path d="M${x - 8} ${y - 38}v14M${x + 9} ${y - 20}v14M${x - 12} ${y + 14}v16M${x + 10} ${y + 26}v16" stroke="#b97a26" stroke-width="6" stroke-linecap="round"/></g>`).join('')],
  pasta: [240, 120, [118, 98, 78, 58, 38, 18].map((r, i) => `<circle cx="120" cy="120" r="${r}" fill="none" stroke="${i % 2 ? '#ffffff' : '#ffd83d'}" stroke-width="10"/>`).join('')],
  oats: [180, 180, [[40, 44, 20], [120, 30, -30], [84, 104, 70], [160, 112, 10], [36, 152, -50], [124, 164, 40]].map(([x, y, a]) => almond(x, y, 0.62, a, '#f7e3b5')).join('')],
  rice: [150, 150, [[24, 30, 10], [78, 18, 60], [122, 52, -20], [44, 82, -60], [96, 104, 25], [20, 128, 80], [136, 132, -45]].map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="21" transform="rotate(${a} ${x} ${y})" fill="#ffffff"/>`).join('')],
  oranges: [260, 260, wheel(130, 130, 118, '#ff8a12', '#fff3dc', '#ffae3b')],
  bubbles: [240, 260, [[60, 60, 44], [170, 40, 20], [190, 130, 40], [90, 160, 24], [40, 215, 18], [150, 220, 30], [118, 96, 11]].map(([x, y, r]) => c(x, y, r, 'none', `stroke="#ffffff" stroke-width="9"`)).join('')],
  moon: [300, 300, c(150, 150, 120, '#bfe0f3') + c(196, 124, 104, '#2a1512')],
  beans: [200, 200, [[55, 55, 30], [150, 150, -40]].map(([x, y, a]) => `<g transform="rotate(${a} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="34" ry="48" fill="#f0a02c"/><path d="M${x} ${y - 46}c-22 28 22 60 0 92" stroke="#e8402a" stroke-width="8" fill="none"/></g>`).join('')],
  rings: [240, 240, [112, 86, 60, 34].map((r, i) => c(120, 120, r, i % 2 ? '#ffd83d' : '#c2521a')).join('')],
  leaves: [220, 220, [[55, 60, 30], [100, 60, -30], [165, 170, 30], [210, 170, -30], [-10, 170, -30]].map(([x, y, a]) => almond(x, y, 1, a, '#ffd83d')).join('')],
  squares: [200, 200, c(100, 100, 84, '#e8402a') + `<path d="M100 16A84 84 0 0 1 100 184Z" fill="#f9b5a6"/>`],
  almonds: [220, 220, [[60, 60, 30, '#d08a4c'], [165, 165, -30, '#f3d9a0']].map(([x, y, a, f]) => almond(x, y, 1, a, f)).join('')],
  swirl: [320, 320, [140, 108, 76, 44].map((r, i) => c(160 + i * 9, 160 - i * 5, r, i % 2 ? '#ffffff' : '#7fb8e6')).join('')],
  halfsun: [300, 170, [140, 104, 68].map((r, i) => c(150, 170, r, i % 2 ? '#fff6d8' : '#ffd83d')).join('')],
  spots: [420, 300, `<ellipse cx="90" cy="80" rx="82" ry="54" fill="#2a4fb0" transform="rotate(-18 90 80)"/><ellipse cx="300" cy="200" rx="100" ry="62" fill="#2a4fb0" transform="rotate(24 300 200)"/>` + c(230, 60, 26, '#2a4fb0') + c(120, 230, 34, '#2a4fb0')],
  salt: [120, 120, [[20, 20, 6], [70, 34, 9], [104, 80, 6], [40, 86, 10], [84, 112, 5], [8, 62, 4]].map(([x, y, r]) => c(x, y, r, '#ffffff')).join('')],
}

// ratio is wrap length divided by label height, measured from the models.
const wraps = [
  ['chopped-tomatoes', 2.57, '#c9261a', '#ffffff', 'Chopped tomatoes', 'In rich tomato juice', '14.5 oz', 'tomatoes'],
  ['chickpeas', 2.57, '#2f7d46', '#fff4d6', 'Chickpeas', 'In water, no added salt', '15 oz', 'chickpeas'],
  ['olive-oil', 2.9, '#f4efcf', '#33401a', 'Olive oil', 'Extra virgin, cold pressed', '17 fl oz', 'olives'],
  ['honey', 6.14, '#ffb81c', '#4b0f23', 'Honey', 'Wildflower, unfiltered', '12 oz', 'sun'],
  ['strawberry-jam', 6.14, '#ffd3d0', '#8a0f1c', 'Strawberry jam', 'Made with whole fruit', '11 oz', 'berries'],
  ['peanut-butter', 5.9, '#2a4fb0', '#ffffff', 'Peanut butter', 'Crunchy, just nuts and salt', '16 oz', 'peanuts'],
  ['roasted-almonds', 5.4, '#2f7d46', '#fff4d6', 'Roasted almonds', 'Sea salted', '7 oz', 'almonds'],
  ['spaghetti', 2.59, '#2a4fb0', '#ffffff', 'Spaghetti', 'Bronze cut, 10 minutes', '16 oz', 'pasta'],
  ['rolled-oats', 2.65, '#e2703a', '#fff4e0', 'Rolled oats', 'Whole grain', '18 oz', 'oats'],
  ['sea-salt', 3.98, '#7fb8e6', '#1d2f5e', 'Sea salt', 'Fine flakes', '8 oz', 'salt'],
  ['ground-coffee', 3.27, '#e8402a', '#ffffff', 'Ground coffee', 'Medium roast', '12 oz', 'beans'],
  ['orange-juice', 3.28, '#ffffff', '#c44e00', 'Orange juice', 'Not from concentrate', '32 fl oz', 'oranges'],
  ['ginger-beer', 3.29, '#ffe9b0', '#7a2e08', 'Ginger beer', 'Cloudy and fiery', '12 fl oz', 'rings'],
  ['sparkling-lime', 1.76, '#6fb53a', '#ffffff', 'Lime fizz', 'Sparkling water', '12 fl oz', 'bubbles'],
  ['cold-brew', 1.76, '#2a1512', '#bfe0f3', 'Cold brew', 'Black, no sugar', '11 fl oz', 'moon'],
  ['whole-milk', 3.92, '#ffffff', '#2a4fb0', 'Whole milk', 'Pasteurized', '1 quart', 'spots'],
  ['greek-yogurt', 3.16, '#ffffff', '#24468f', 'Greek yogurt', 'Whole milk, strained', '32 oz', 'swirl'],
]
// Boxes: front w x h, side d x h, top w x d.
const boxes = [
  ['basmati-rice', 1.7, 0.75, 2.6, '#7a3f9d', '#ffffff', 'Basmati rice', 'Aged one year', '2 lb', 'rice'],
  ['breakfast-tea', 1.75, 1.0, 1.9, '#2f7d46', '#ffffff', 'Breakfast tea', '80 bags', '8.8 oz', 'leaves'],
  ['salted-butter', 2.5, 1.25, 1.1, '#f6f1e2', '#24468f', 'Salted butter', 'Churned slowly', '8 oz', 'halfsun'],
  ['dark-chocolate', 1.75, 0.2, 3.1, '#3a1420', '#ffd3cb', 'Dark chocolate', '72% cocoa', '3.5 oz', 'squares'],
]

let ids = 0
const fillWith = (key, scale) => {
  const [w, h, svg] = art[key], id = `p${ids++}`
  return `<svg width="100%" height="100%" style="position:absolute;inset:0"><defs><pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse" patternTransform="scale(${scale})">${svg}</pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`
}
const sticker = (bg, fg) => `<div class="sticker" style="background:${fg};color:${bg}">ShopSphere</div>`
const words = (name, note, weight, bg, fg, size) =>
  `<div class="words" style="color:${fg};font-size:${size}px">${sticker(bg, fg)}<h1>${name.replaceAll(' ', '<br>')}</h1><p>${note}<br>${weight}</p></div>`

function wrap([, ratio, bg, fg, name, note, weight, key]) {
  const h = 800, w = Math.round(h * ratio)
  if (ratio > 4.5) { // Short jar labels: words on a plain panel, pattern everywhere else.
    const panel = h * 1.72
    return [w, h, `<div style="position:absolute;inset:0;background:${bg}">${fillWith(key, 1.5)}</div>
      <div style="position:absolute;top:0;bottom:0;left:${w / 2 - panel / 2}px;width:${panel}px;background:${bg};border-radius:0"></div>
      <div class="mid" style="height:${h}px">${words(name, note, weight, bg, fg, 250)}</div>`]
  }
  const band = 0.36, size = ratio < 2 ? 150 : 156
  return [w, h, `<div style="position:absolute;inset:0;background:${bg}"></div>
    <div style="position:absolute;left:0;right:0;bottom:0;height:${band * 100}%;overflow:hidden">${fillWith(key, (band * h) / art[key][1])}</div>
    <div class="mid" style="height:${(1 - band) * h}px">${words(name, note, weight, bg, fg, size)}</div>`]
}

function carton([, fw, fd, fh, bg, fg, name, note, weight, key]) {
  const u = 420, H = 1100, W = 900
  const face = (w, h, inner) => `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;flex:none"><div style="position:absolute;left:0;top:0;width:${w * u}px;height:${h * u}px;transform-origin:0 0;transform:scale(${W / (w * u)},${H / (h * u)});background:${bg};overflow:hidden">${inner}</div></div>`
  const wide = fw > fh
  const size = wide ? 128 : 138
  const front = wide
    ? `<div style="position:absolute;right:0;top:0;bottom:0;width:44%;overflow:hidden">${fillWith(key, (0.44 * fw * u) / art[key][0])}</div><div style="position:absolute;left:44px;top:0;height:100%;display:flex;align-items:center">${words(name, note, weight, bg, fg, size)}</div>`
    : `<div style="position:absolute;left:0;right:0;bottom:0;height:42%;overflow:hidden">${fillWith(key, (fw * u) / art[key][0] / (key === 'squares' ? 2 : 2.4))}</div><div style="position:absolute;left:48px;top:52px">${words(name, note, weight, bg, fg, size)}</div>`
  return [W * 3, H, `<div style="display:flex">${face(fw, fh, front)}${face(fd, fh, wide ? '' : `<div style="position:absolute;left:0;right:0;bottom:0;height:42%;overflow:hidden">${fillWith(key, (fw * u) / art[key][0] / (key === 'squares' ? 2 : 2.4))}</div>`)}${face(fw, fd, fd > 0.5 ? `<div style="position:absolute;inset:0;display:grid;place-items:center">${words(name.replace(' ', '&nbsp;'), '', '', bg, fg, 96).replace(/<p>.*?<\/p>/, '')}</div>` : '')}</div>`]
}

const css = `
@font-face{font-family:Sansita;font-weight:800;src:url(${font('@fontsource/sansita', 'sansita-latin-800-normal.woff2')})}
@font-face{font-family:Hanken;font-weight:100 900;src:url(${font('@fontsource-variable/hanken-grotesk', 'hanken-grotesk-latin-wght-normal.woff2')})}
*{margin:0;box-sizing:border-box}body{position:relative;overflow:hidden}
.mid{position:absolute;left:0;right:0;top:0;display:grid;place-items:center}
.words{position:relative;top:.07em}
h1{font:800 1em/.86 Sansita;letter-spacing:-.02em}
p{font:600 .21em/1.25 Hanken;margin-top:.9em}
.sticker{display:inline-block;font:800 .2em/1 Sansita;padding:.42em .8em .5em;border-radius:50%;margin-bottom:.7em;transform:rotate(-4deg)}`

await mkdir(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage()
for (const label of [...wraps.map((l) => [l[0], ...wrap(l)]), ...boxes.map((l) => [l[0], ...carton(l)])]) {
  const [slug, w, h, html] = label
  await page.setViewportSize({ width: w, height: h })
  await page.setContent(`<style>${css}</style>${html}`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: `${out}/${slug}.png` })
}
await browser.close()
