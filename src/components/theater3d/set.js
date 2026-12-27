// Procedural sets for the 3D Theater: apartment hallways (18th and 8th floor) and a small dining room.
// Everything is geometry + canvas textures built at runtime — no image files.
import * as THREE from 'three'

// ---------- canvas textures ----------
const cache = new Map()
function canvasTex(key, w, h, draw, { repeat, srgb = true, aniso = 4 } = {}) {
  const k = key + (repeat ? repeat.join('x') : '')
  if (cache.has(k)) return cache.get(k)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  cache.set(k, t)
  return t
}
const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647) })()
function noise(g, w, h, n, a, light = true) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${light ? '255,255,255' : '0,0,0'},${a * rnd()})`
    const r = 0.5 + rnd() * 1.6
    g.fillRect(rnd() * w, rnd() * h, r, r)
  }
}

const WALLS = {
  cream: { top: '#efe4d0', low: '#c9a884', rail: '#f7efe2' },
  mint: { top: '#d7e6dc', low: '#7f9f8f', rail: '#eef5ef' },
  home: { top: '#f2dcc2', low: '#b98a63', rail: '#f6e7d3' },
}
// One wall tile: 2 m wide × 2.8 m tall. Plaster top, panelled wainscot, rail and skirting.
function wallTex(kind, metres) {
  const p = WALLS[kind]
  return canvasTex(`wall-${kind}`, 512, 716, (g, w, h) => {
    const y = v => h - (v / 2.8) * h
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, shade(p.top, -10)); grd.addColorStop(0.6, p.top)
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
    noise(g, w, h, 5000, 0.05); noise(g, w, h, 4000, 0.035, false)
    g.fillStyle = p.low; g.fillRect(0, y(0.95), w, h)
    // panels
    g.strokeStyle = shade(p.low, -22); g.lineWidth = 3
    for (const x of [0.06, 0.53]) { g.strokeRect(w * x, y(0.85), w * 0.41, y(0.16) - y(0.85)) }
    g.strokeStyle = shade(p.low, 18); g.lineWidth = 1.5
    for (const x of [0.06, 0.53]) { g.strokeRect(w * x + 3, y(0.85) + 3, w * 0.41, y(0.16) - y(0.85)) }
    noise(g, w, h, 1500, 0.05, false)
    g.fillStyle = p.rail; g.fillRect(0, y(1.0), w, y(0.93) - y(1.0))
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y(0.93), w, 3)
    g.fillStyle = shade(p.low, -35); g.fillRect(0, y(0.1), w, h)
  }, { repeat: [metres / 2, 1] })
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, v + amt)))
  return `rgb(${c.join(',')})`
}
function tileTex(metres) {
  return canvasTex('floor-tile', 512, 512, (g, w, h) => {
    g.fillStyle = '#7d6f60'; g.fillRect(0, 0, w, h)
    const n = 4, s = w / n
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 128 + rnd() * 22
      g.fillStyle = `rgb(${v + 16},${v + 6},${v - 8})`
      g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4)
      noise(g, w, h, 60, 0.05)
    }
    noise(g, w, h, 9000, 0.05); noise(g, w, h, 6000, 0.05, false)
  }, { repeat: metres })
}
function woodTex(metres, key = 'wood', base = [150, 100, 64]) {
  return canvasTex(key, 512, 512, (g, w, h) => {
    const rows = 8, rh = h / rows
    for (let r = 0; r < rows; r++) {
      const v = (rnd() - 0.5) * 30
      g.fillStyle = `rgb(${base[0] + v},${base[1] + v * 0.8},${base[2] + v * 0.6})`
      g.fillRect(0, r * rh, w, rh)
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(60,35,18,${0.05 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 1.5
        g.beginPath(); const yy = r * rh + rnd() * rh
        g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + (rnd() - 0.5) * 8, w * 0.7, yy + (rnd() - 0.5) * 8, w, yy); g.stroke()
      }
      g.fillStyle = 'rgba(30,18,10,.55)'; g.fillRect(0, r * rh, w, 2)
      const off = rnd() * w
      g.fillRect(off, r * rh, 2, rh)
    }
  }, { repeat: metres })
}
function doorTex(color) {
  return canvasTex(`door-${color}`, 256, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h)
    for (let k = 0; k < 160; k++) {
      g.strokeStyle = `rgba(40,22,10,${0.04 + rnd() * 0.08})`; g.lineWidth = 1
      g.beginPath(); const x = rnd() * w; g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 6, h); g.stroke()
    }
    const panel = (x, y, pw, ph) => {
      g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x, y, pw, ph)
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(x, y, pw, ph)
      g.strokeStyle = 'rgba(255,240,220,.22)'; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, pw - 8, ph - 8)
    }
    panel(w * 0.14, h * 0.07, w * 0.72, h * 0.36)
    panel(w * 0.14, h * 0.5, w * 0.72, h * 0.42)
  })
}
function plateTex(label) {
  return canvasTex(`plate-${label}`, 256, 128, (g, w, h) => {
    g.fillStyle = '#2c2a28'; roundRect(g, 0, 0, w, h, 18); g.fill()
    g.strokeStyle = '#c8a56a'; g.lineWidth = 6; roundRect(g, 6, 6, w - 12, h - 12, 14); g.stroke()
    g.fillStyle = '#f3dfb0'; g.font = 'bold 74px "Avenir Next", "Helvetica Neue", Arial, sans-serif'
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w / 2, h / 2 + 4)
  })
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath()
}
function cardboardTex(top) {
  return canvasTex(`cardboard-${top}`, 512, 512, (g, w, h) => {
    g.fillStyle = '#b88a55'; g.fillRect(0, 0, w, h)
    noise(g, w, h, 9000, 0.06); noise(g, w, h, 9000, 0.06, false)
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(80,50,20,${rnd() * 0.05})`; g.fillRect(0, rnd() * h, w, 1 + rnd() * 3) }
    // rain stains
    for (let k = 0; k < 18; k++) {
      const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 70
      const grd = g.createRadialGradient(x, y, r * 0.2, x, y, r)
      grd.addColorStop(0, 'rgba(70,40,15,.28)'); grd.addColorStop(0.85, 'rgba(70,40,15,.14)'); grd.addColorStop(1, 'rgba(70,40,15,0)')
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
    }
    if (top) {
      g.fillStyle = 'rgba(205,180,140,.85)'; g.fillRect(w * 0.44, 0, w * 0.12, h) // tape
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(w * 0.45, 0, w * 0.02, h)
    }
  })
}
// The soaked label: "周" and "802" survive; the leading "1" and most of the rest have run.
function labelTex() {
  return canvasTex('label', 512, 360, (g, w, h) => {
    g.fillStyle = '#f2eee4'; g.fillRect(0, 0, w, h)
    noise(g, w, h, 3000, 0.05, false)
    g.fillStyle = '#d14b3a'; g.fillRect(0, 0, w, 54)
    g.fillStyle = '#fff'; g.font = 'bold 34px "PingFang SC", "Noto Sans SC", sans-serif'; g.textBaseline = 'middle'; g.fillText('快递  EXPRESS', 22, 28)
    g.fillStyle = '#2a2a33'; g.font = '30px "PingFang SC", "Noto Sans SC", sans-serif'
    g.fillText('收件人：', 22, 100); g.fillText('地址：', 22, 196)
    g.filter = 'blur(5px)'; g.globalAlpha = 0.45
    g.font = '40px "PingFang SC", sans-serif'; g.fillText('丝雨', 150, 100); g.fillText('幸福小区 3栋', 120, 196)
    g.filter = 'blur(1.2px)'; g.globalAlpha = 0.9
    g.font = 'bold 64px "PingFang SC", "Noto Sans SC", sans-serif'; g.fillText('周', 340, 120)
    g.filter = 'blur(7px)'; g.globalAlpha = 0.35; g.font = 'bold 76px Arial'; g.fillText('1', 104, 290)
    g.filter = 'blur(1px)'; g.globalAlpha = 0.92; g.fillText('802', 150, 290)
    g.filter = 'none'; g.globalAlpha = 1
    for (let k = 0; k < 14; k++) {
      const x = rnd() * w, y = 60 + rnd() * (h - 60), r = 25 + rnd() * 60
      const grd = g.createRadialGradient(x, y, 2, x, y, r)
      grd.addColorStop(0, 'rgba(120,110,90,.18)'); grd.addColorStop(1, 'rgba(120,110,90,0)')
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
    }
    // a run of ink below the smudge
    g.strokeStyle = 'rgba(40,40,60,.2)'; g.lineWidth = 6
    for (let k = 0; k < 5; k++) { g.beginPath(); const x = 100 + k * 9; g.moveTo(x, 300); g.lineTo(x + 2, 340 + rnd() * 20); g.stroke() }
  })
}
function noteTex() {
  return canvasTex('note', 384, 256, (g, w, h) => {
    g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(120,150,200,.35)'; g.lineWidth = 2
    for (let y = 60; y < h; y += 44) { g.beginPath(); g.moveTo(16, y); g.lineTo(w - 16, y); g.stroke() }
    g.fillStyle = '#2b3a67'; g.font = '34px "Kaiti SC", "STKaiti", "KaiTi", serif'
    g.fillText('丝雨，天冷了，', 24, 52); g.fillText('记得多穿衣服。', 24, 96); g.fillText('妈妈', w - 110, 186)
    g.fillStyle = '#e05a6a'; g.font = '30px serif'; g.fillText('♥', w - 140, 186)
  })
}
// Rainy night city behind the hallway window.
function nightTex(key, rain) {
  return canvasTex(key, 512, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h)
    grd.addColorStop(0, '#0d1530'); grd.addColorStop(0.55, '#263257'); grd.addColorStop(1, '#3c3550')
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 9; i++) { // far towers
      const bw = 40 + rnd() * 70, bx = rnd() * w, bh = 120 + rnd() * 260
      g.fillStyle = `rgba(16,20,40,${0.7 + rnd() * 0.3})`; g.fillRect(bx, h - bh, bw, bh)
      for (let yy = h - bh + 10; yy < h - 6; yy += 14) for (let xx = bx + 6; xx < bx + bw - 6; xx += 12) {
        if (rnd() < 0.42) { g.fillStyle = rnd() < 0.7 ? 'rgba(255,205,130,.85)' : 'rgba(170,210,255,.7)'; g.fillRect(xx, yy, 6, 7) }
      }
    }
    for (let i = 0; i < 70; i++) { // bokeh
      const x = rnd() * w, y = h * (0.35 + rnd() * 0.65), r = 4 + rnd() * 16
      const cg = g.createRadialGradient(x, y, 0, x, y, r)
      const col = rnd() < 0.6 ? '255,190,110' : rnd() < 0.5 ? '255,120,120' : '150,200,255'
      cg.addColorStop(0, `rgba(${col},.55)`); cg.addColorStop(1, `rgba(${col},0)`)
      g.fillStyle = cg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
    }
    if (rain) { g.fillStyle = 'rgba(160,180,220,.12)'; g.fillRect(0, 0, w, h) }
  }, { aniso: 1 })
}
function rainTex() {
  return canvasTex('rain', 256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    for (let i = 0; i < 220; i++) {
      const x = rnd() * w, y = rnd() * h, l = 12 + rnd() * 30
      g.strokeStyle = `rgba(210,225,255,${0.15 + rnd() * 0.35})`; g.lineWidth = 1
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.12, y + l); g.stroke()
    }
    for (let i = 0; i < 40; i++) { // droplets on glass
      const x = rnd() * w, y = rnd() * h, r = 1.5 + rnd() * 3
      g.fillStyle = 'rgba(220,230,255,.35)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
    }
  }, { repeat: [1, 1], srgb: true, aniso: 1 })
}
export function blobTex() {
  return canvasTex('blob', 128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.45, 'rgba(0,0,0,.6)'); grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
  }, { srgb: false, aniso: 1 })
}
function glowTex() {
  return canvasTex('glow', 128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
  }, { srgb: false, aniso: 1 })
}

// ---------- helpers ----------
const std = (o = {}) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o })
function mesh(geo, mat, { cast = true, receive = true, at, rot } = {}) {
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = cast; m.receiveShadow = receive
  if (at) m.position.set(...at)
  if (rot) m.rotation.set(...rot)
  return m
}
export function blob(w, d, opacity = 0.55) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity, depthWrite: false, color: 0x1a0f08 }))
  m.rotation.x = -Math.PI / 2; m.position.y = 0.004; m.renderOrder = 1
  return m
}

// A door in a wall. side 'back' (wall at z=0, facing +z) or 'front' (wall at z=D, facing -z).
function makeDoor({ x, label, open, side = 'back', color = '#8a5a3b', hinge: hingeSide = 'left' }, D, glows) {
  const g = new THREE.Group()
  const face = side === 'back' ? 1 : -1
  g.position.set(x, 0, side === 'back' ? 0 : D)
  if (side === 'front') g.rotation.y = Math.PI
  const W = 0.92, H = 2.08
  const frameMat = std({ color: '#efe6d6', roughness: 0.55 })
  g.add(mesh(new THREE.BoxGeometry(0.08, H + 0.08, 0.1), frameMat, { at: [-W / 2 - 0.04, (H + 0.08) / 2, 0.03] }))
  g.add(mesh(new THREE.BoxGeometry(0.08, H + 0.08, 0.1), frameMat, { at: [W / 2 + 0.04, (H + 0.08) / 2, 0.03] }))
  g.add(mesh(new THREE.BoxGeometry(W + 0.16, 0.08, 0.1), frameMat, { at: [0, H + 0.04, 0.03] }))
  // doorway interior (seen when open): warm light from inside the flat
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#000', toneMapped: true }))
  inside.position.set(0, H / 2, 0.006)
  const ic = canvasTex('doorway', 128, 256, (c, w, h) => {
    const grd = c.createLinearGradient(0, 0, w, h)
    grd.addColorStop(0, '#ffd9a0'); grd.addColorStop(0.5, '#e8a868'); grd.addColorStop(1, '#6b4a33')
    c.fillStyle = grd; c.fillRect(0, 0, w, h)
    c.fillStyle = 'rgba(80,50,30,.5)'; c.fillRect(0, h * 0.78, w, h * 0.22)
  })
  inside.material = new THREE.MeshBasicMaterial({ map: ic, color: new THREE.Color(1.6, 1.4, 1.2) })
  g.add(inside)
  const hr = hingeSide === 'right' ? -1 : 1 // right-hinged doors are built mirrored
  const hinge = new THREE.Group(); hinge.position.set(-hr * W / 2, 0, 0.02); hinge.scale.x = hr
  const slab = mesh(new THREE.BoxGeometry(W, H, 0.045), [std({ color: color }), std({ color }), std({ color }), std({ color }), std({ map: doorTex(color), roughness: 0.6 }), std({ map: doorTex(color), roughness: 0.6 })], { at: [W / 2, H / 2, 0.022] })
  hinge.add(slab)
  const brass = std({ color: '#c9a35b', metalness: 0.9, roughness: 0.3 })
  const handle = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 10), brass, { at: [W - 0.1, 1.02, 0.07], rot: [0, 0, Math.PI / 2] })
  hinge.add(handle)
  hinge.add(mesh(new THREE.BoxGeometry(0.05, 0.16, 0.012), brass, { at: [W - 0.08, 1.0, 0.05] }))
  // peephole
  hinge.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 12), brass, { at: [W / 2, 1.55, 0.05], rot: [Math.PI / 2, 0, 0] }))
  g.add(hinge)
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), new THREE.MeshStandardMaterial({ map: plateTex(label), roughness: 0.4, metalness: 0.2, emissive: '#ffffff', emissiveMap: plateTex(label), emissiveIntensity: 0.25 }))
  plate.position.set(0, H + 0.22, 0.012)
  g.add(plate)
  const mat = mesh(new THREE.PlaneGeometry(0.8, 0.5), std({ color: '#6d4c3c', roughness: 1 }), { at: [0, 0.006, 0.35], rot: [-Math.PI / 2, 0, 0], cast: false })
  g.add(mat)
  // light spilling from an open door
  const spill = new THREE.PointLight('#ffb36b', 0, 4.5, 1.6)
  spill.position.set(0.1, 1.5, -0.35)
  g.add(spill)
  const door = { group: g, hinge, spill, face, open: 0, target: open ? 1 : 0 }
  door.set = v => { door.open = v; hinge.rotation.y = -hr * v * 1.25; spill.intensity = v * 5 }
  door.set(door.target)
  glows.push(plate)
  return door
}

function ceilingLamp(x, z, H, lamps, { color = '#ffd8a8', r = 0.2 } = {}) {
  const g = new THREE.Group(); g.position.set(x, H, z)
  g.add(mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.05, 28), std({ color: '#f4ede3', roughness: 0.4 }), { at: [0, -0.025, 0], cast: false }))
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4) }))
  bulb.rotation.x = Math.PI / 2; bulb.position.y = -0.052
  g.add(bulb)
  lamps.push(bulb)
  return g
}

function poolMat(color, opacity) {
  return new THREE.MeshBasicMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: true })
}
// A lamp's light falling down a wall: bright under the ceiling, fading toward the floor.
function washMat() {
  const t = canvasTex('wash', 128, 256, (g, w, h) => {
    const gx = g.createRadialGradient(w / 2, 0, 0, w / 2, 0, h * 1.05)
    gx.addColorStop(0, 'rgba(255,255,255,.95)'); gx.addColorStop(0.35, 'rgba(255,255,255,.35)'); gx.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gx; g.fillRect(0, 0, w, h)
  }, { srgb: false, aniso: 1 })
  return new THREE.MeshBasicMaterial({ map: t, color: '#ffb877', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })
}

// ---------- hallway ----------
export function buildHall(cfg) {
  const root = new THREE.Group()
  const L = 16, D = 2.7, H = 2.75
  const glows = [], lamps = [], doors = {}, tick = []
  const wallMat = std({ map: wallTex(cfg.wall, L), roughness: 0.92 })
  const back = mesh(new THREE.PlaneGeometry(L, H), wallMat, { at: [0, H / 2, 0], cast: false })
  const front = mesh(new THREE.PlaneGeometry(L, H), wallMat, { at: [0, H / 2, D], rot: [0, Math.PI, 0], cast: false })
  const endMat = std({ map: wallTex(cfg.wall, D), roughness: 0.92 })
  const endL = mesh(new THREE.PlaneGeometry(D, H), endMat, { at: [-L / 2, H / 2, D / 2], rot: [0, Math.PI / 2, 0], cast: false })
  const endR = mesh(new THREE.PlaneGeometry(D, H), endMat, { at: [L / 2, H / 2, D / 2], rot: [0, -Math.PI / 2, 0], cast: false })
  const floor = mesh(new THREE.PlaneGeometry(L, D), std({ map: tileTex([L / 1.2, D / 1.2]), roughness: 0.35, metalness: 0.05 }), { at: [0, 0, D / 2], rot: [-Math.PI / 2, 0, 0], cast: false })
  const ceil = mesh(new THREE.PlaneGeometry(L, D), std({ color: '#f3efe8', roughness: 1 }), { at: [0, H, D / 2], rot: [Math.PI / 2, 0, 0], cast: false })
  root.add(back, front, endL, endR, floor, ceil)
  // cornice
  const corn = std({ color: '#fbf7f0', roughness: 0.6 })
  root.add(mesh(new THREE.BoxGeometry(L, 0.08, 0.06), corn, { at: [0, H - 0.04, 0.03], cast: false }))
  root.add(mesh(new THREE.BoxGeometry(L, 0.08, 0.06), corn, { at: [0, H - 0.04, D - 0.03], cast: false }))

  for (const d of cfg.doors || []) doors[d.label] = makeDoor({ ...d, open: d.open }, D, glows)
  Object.values(doors).forEach(d => root.add(d.group))

  for (const x of [-5.5, -2.6, 0.3, 3.2, 6.1]) {
    root.add(ceilingLamp(x, D / 2, H, lamps))
    // fake light pools: soft additive decals on the floor and both walls under each lamp
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.3), poolMat('#ffc890', 0.32))
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.003, D / 2); pool.renderOrder = 2
    root.add(pool)
    for (const [z, ry] of [[0.004, 0], [D - 0.004, Math.PI]]) {
      const wash = new THREE.Mesh(new THREE.PlaneGeometry(2.2, H), washMat())
      wash.position.set(x, H / 2, z); wash.rotation.y = ry; wash.renderOrder = 2
      root.add(wash)
    }
  }

  if (cfg.window != null) {
    const wx = cfg.window, ww = 1.3, wh = 1.25, wy = 1.55
    const frame = std({ color: '#f2ede4', roughness: 0.5 })
    const night = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: nightTex('night-hall', true), color: new THREE.Color(1.15, 1.15, 1.2) }))
    night.position.set(wx, wy, 0.004)
    const rt = rainTex().clone(); rt.needsUpdate = true; rt.wrapS = rt.wrapT = THREE.RepeatWrapping
    const rain = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: rt, transparent: true, depthWrite: false, opacity: 0.9 }))
    rain.position.set(wx, wy, 0.008)
    root.add(night, rain)
    tick.push((dt, t) => { rt.offset.y = (t * 0.9) % 1; rt.offset.x = (t * 0.05) % 1 })
    root.add(mesh(new THREE.BoxGeometry(ww + 0.12, 0.06, 0.12), frame, { at: [wx, wy - wh / 2 - 0.03, 0.05] }))
    root.add(mesh(new THREE.BoxGeometry(ww + 0.12, 0.06, 0.08), frame, { at: [wx, wy + wh / 2 + 0.03, 0.03] }))
    for (const s of [-1, 0, 1]) root.add(mesh(new THREE.BoxGeometry(s ? 0.06 : 0.035, wh, 0.07), frame, { at: [wx + s * (ww / 2 + 0.03), wy, 0.03] }))
    // cool moonlight through the window
    const cool = new THREE.PointLight('#8fb0ff', 2.2, 4, 1.8)
    cool.position.set(wx, wy, 0.6)
    root.add(cool)
    // a radiator under the window
    const rad = std({ color: '#ece7df', roughness: 0.45, metalness: 0.2 })
    for (let i = 0; i < 9; i++) root.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.08), rad, { at: [wx - 0.4 + i * 0.1, 0.42, 0.07] }))
  }
  if (cfg.lift != null) {
    const lx = cfg.lift
    const steel = std({ color: '#c9ccd0', metalness: 0.95, roughness: 0.28 })
    const dark = std({ color: '#3a3d42', metalness: 0.6, roughness: 0.4 })
    root.add(mesh(new THREE.BoxGeometry(1.5, 2.3, 0.06), dark, { at: [lx, 1.15, 0.02] }))
    const ldoors = [-1, 1].map(s => {
      const m = mesh(new THREE.BoxGeometry(0.6, 2.1, 0.03), steel, { at: [lx + s * 0.3, 1.05, 0.06] })
      root.add(m)
      return { m, s }
    })
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.18), new THREE.MeshBasicMaterial({ map: canvasTex('liftdisp', 128, 64, (g, w, h) => {
      g.fillStyle = '#120806'; g.fillRect(0, 0, w, h)
      g.fillStyle = '#ff5a3c'; g.font = 'bold 50px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('▼ 8', w / 2, h / 2 + 2)
    }), color: new THREE.Color(2.2, 2.2, 2.2) }))
    disp.position.set(lx, 2.45, 0.012)
    root.add(disp)
    const btn = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.2) }))
    btn.position.set(lx + 0.95, 1.1, 0.012)
    root.add(btn, mesh(new THREE.BoxGeometry(0.1, 0.22, 0.015), steel, { at: [lx + 0.95, 1.1, 0.006] }))
    doors.lift = { ldoors, open: 0, target: 0, set(v) { this.open = v; ldoors.forEach(({ m, s }) => { m.position.x = lx + s * (0.3 + v * 0.55) }) } }
    // inside of the lift
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.45, 1.35) }))
    inner.position.set(lx, 1.05, 0.04); root.add(inner)
    // a potted plant to dress the corner
  }
  root.add(plant(cfg.lift != null ? -6.6 : 6.4, 0.45))
  // dust motes drifting in the light
  root.add(motes([-L / 2 + 1, L / 2 - 1], [0.3, H - 0.3], [0.2, D - 0.2], 160, tick))

  return { root, doors, glows, lamps, tick, bounds: { L, D, H } }
}

function plant(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z)
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 20), std({ color: '#d9d2c6', roughness: 0.6 }), { at: [0, 0.2, 0] }))
  const leaf = std({ color: '#3d7a4e', roughness: 0.7, side: THREE.DoubleSide })
  for (let i = 0; i < 16; i++) {
    const l = mesh(new THREE.SphereGeometry(0.12, 10, 8), leaf, { at: [0, 0.6 + rnd() * 0.6, 0] })
    l.scale.set(0.5, 1.6, 0.18)
    const a = rnd() * Math.PI * 2, tilt = 0.4 + rnd() * 0.6
    l.position.x = Math.cos(a) * 0.15 * tilt; l.position.z = Math.sin(a) * 0.15 * tilt
    l.rotation.set(Math.sin(a) * tilt, a, -Math.cos(a) * tilt)
    g.add(l)
  }
  return g
}

function motes([x0, x1], [y0, y1], [z0, z1], n, tick) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    pos[i * 3] = x0 + rnd() * (x1 - x0); pos[i * 3 + 1] = y0 + rnd() * (y1 - y0); pos[i * 3 + 2] = z0 + rnd() * (z1 - z0); seed[i] = rnd() * 100
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const base = pos.slice()
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.012, map: glowTex(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffe2b8' }))
  tick.push((dt, t) => {
    for (let i = 0; i < n; i++) {
      const s = seed[i]
      pos[i * 3] = base[i * 3] + Math.sin(t * 0.13 + s) * 0.15
      pos[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.09 + s * 1.7) * 0.12
      pos[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.11 + s) * 0.1
    }
    geo.attributes.position.needsUpdate = true
  })
  pts.frustumCulled = false
  return pts
}

// ---------- dining room ----------
export function buildHome() {
  const root = new THREE.Group()
  const glows = [], lamps = [], tick = []
  const W = 6, D = 4.6, H = 2.7
  const wallMat = std({ map: wallTex('home', W), roughness: 0.95 })
  const sideMat = std({ map: wallTex('home', D), roughness: 0.95 })
  root.add(mesh(new THREE.PlaneGeometry(W, H), wallMat, { at: [0, H / 2, -1], cast: false }))
  root.add(mesh(new THREE.PlaneGeometry(W, H), wallMat, { at: [0, H / 2, D - 1], rot: [0, Math.PI, 0], cast: false }))
  root.add(mesh(new THREE.PlaneGeometry(D, H), sideMat, { at: [-W / 2, H / 2, D / 2 - 1], rot: [0, Math.PI / 2, 0], cast: false }))
  root.add(mesh(new THREE.PlaneGeometry(D, H), sideMat, { at: [W / 2, H / 2, D / 2 - 1], rot: [0, -Math.PI / 2, 0], cast: false }))
  root.add(mesh(new THREE.PlaneGeometry(W, D), std({ map: woodTex([3, 2.3], 'floorwood', [128, 84, 52]), roughness: 0.45 }), { at: [0, 0, D / 2 - 1], rot: [-Math.PI / 2, 0, 0], cast: false }))
  root.add(mesh(new THREE.PlaneGeometry(W, D), std({ color: '#f4ecdf', roughness: 1 }), { at: [0, H, D / 2 - 1], rot: [Math.PI / 2, 0, 0], cast: false }))
  // rug
  root.add(mesh(new THREE.CircleGeometry(1.5, 48), std({ map: canvasTex('rug', 256, 256, (g, w, h) => {
    g.fillStyle = '#a8483a'; g.fillRect(0, 0, w, h)
    for (let r = 120; r > 10; r -= 16) { g.strokeStyle = r % 32 ? '#e4c28a' : '#6e2a24'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, r, 0, 7); g.stroke() }
    noise(g, w, h, 4000, 0.08, false)
  }), roughness: 1 }), { at: [0, 0.005, 1], rot: [-Math.PI / 2, 0, 0], cast: false }))

  // window with the city at night
  const night = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.35), new THREE.MeshBasicMaterial({ map: nightTex('night-home', false), color: new THREE.Color(1.2, 1.2, 1.25) }))
  night.position.set(0, 1.6, -0.995); root.add(night)
  const frame = std({ color: '#5a3b28', roughness: 0.5 })
  root.add(mesh(new THREE.BoxGeometry(2.02, 0.07, 0.1), frame, { at: [0, 0.9, -0.96] }), mesh(new THREE.BoxGeometry(2.02, 0.07, 0.1), frame, { at: [0, 2.3, -0.96] }))
  for (const s of [-1, 0, 1]) root.add(mesh(new THREE.BoxGeometry(0.06, 1.42, 0.08), frame, { at: [s * 0.98, 1.6, -0.96] }))
  // curtains
  const cur = std({ color: '#d9a35e', roughness: 1, side: THREE.DoubleSide })
  for (const s of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(0.55, 2.2, 24, 1)
    const p = geo.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 28) * 0.03)
    geo.computeVertexNormals()
    root.add(mesh(geo, cur, { at: [s * 1.25, 1.45, -0.9] }))
  }
  // sideboard + picture
  const wood = std({ map: woodTex([1, 1], 'furn', [120, 72, 44]), roughness: 0.55 })
  root.add(mesh(new THREE.BoxGeometry(1.4, 0.8, 0.45), wood, { at: [-2.1, 0.4, -0.75] }))
  root.add(mesh(new THREE.BoxGeometry(0.62, 0.46, 0.03), std({ color: '#3b2a20' }), { at: [-2.1, 1.65, -0.98] }))
  root.add(mesh(new THREE.PlaneGeometry(0.54, 0.38), new THREE.MeshStandardMaterial({ map: canvasTex('painting', 256, 180, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#f6d7a4'); grd.addColorStop(1, '#e48b6a')
    g.fillStyle = grd; g.fillRect(0, 0, w, h)
    g.fillStyle = '#b8513f'; g.beginPath(); g.arc(w * 0.68, h * 0.42, 26, 0, 7); g.fill()
    g.fillStyle = '#5c6e8a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.3, h * 0.45); g.lineTo(w * 0.55, h * 0.8); g.lineTo(w * 0.8, h * 0.55); g.lineTo(w, h); g.fill()
  }), roughness: 0.7 }), { at: [-2.1, 1.65, -0.962] }))
  root.add(plant(2.4, -0.55))

  // table + chairs
  const table = new THREE.Group(); table.position.set(0, 0, 1)
  table.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 48), wood, { at: [0, 0.74, 0] }))
  table.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.72, 16), wood, { at: [0, 0.36, 0] }))
  table.add(mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.03, 32), wood, { at: [0, 0.015, 0] }))
  root.add(table)
  const tableShadow = blob(1.8, 1.8, 0.45); tableShadow.position.set(0, 0.006, 1); root.add(tableShadow)
  for (const s of [-1, 1]) {
    const ch = new THREE.Group(); ch.position.set(s * 0.82, 0, 1); ch.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2
    ch.add(mesh(new THREE.BoxGeometry(0.44, 0.04, 0.42), wood, { at: [0, 0.45, 0] }))
    for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) ch.add(mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.45, 8), wood, { at: [lx, 0.225, lz] }))
    ch.add(mesh(new THREE.BoxGeometry(0.44, 0.42, 0.03), wood, { at: [0, 0.72, -0.2] }))
    root.add(ch)
  }
  // dumplings on plates, bowls, chopsticks
  const porcelain = std({ color: '#f7f4ee', roughness: 0.25 })
  const dough = std({ color: '#f6eedf', roughness: 0.55 })
  const plate = (x, z, r) => table.add(mesh(new THREE.CylinderGeometry(r, r * 0.8, 0.02, 32), porcelain, { at: [x, 0.775, z] }))
  plate(0, 0, 0.22)
  const dGeo = dumplingGeo()
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, rr = i === 8 ? 0 : 0.12
    const d = mesh(dGeo, dough, { at: [Math.cos(a) * rr, 0.8, Math.sin(a) * rr] })
    d.rotation.y = a + Math.PI / 2
    table.add(d)
  }
  for (const s of [-1, 1]) {
    plate(s * 0.4, 0.05, 0.1)
    table.add(mesh(new THREE.CylinderGeometry(0.065, 0.04, 0.05, 24, 1, true), porcelain, { at: [s * 0.38, 0.8, -0.16] }))
    for (const o of [-0.01, 0.01]) table.add(mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.24, 6), std({ color: '#8b3a2a' }), { at: [s * 0.4 + o, 0.775, 0.2], rot: [Math.PI / 2, 0, 0.08 * s] }))
  }
  // a bowl of fruit that Zhou brought
  table.add(mesh(new THREE.SphereGeometry(0.14, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), porcelain, { at: [0.1, 0.9, 0.36], rot: [0, 0, 0] }))
  const orange = std({ color: '#f08a24', roughness: 0.6 })
  for (const [fx, fz] of [[0.05, 0.34], [0.15, 0.38], [0.1, 0.3]]) table.add(mesh(new THREE.SphereGeometry(0.045, 16, 12), orange, { at: [fx, 0.83, fz] }))
  // steam
  tick.push(steam(table, [0, 0.82, 0]))

  // pendant lamp over the table
  const pend = new THREE.Group(); pend.position.set(0, H, 1)
  pend.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 6), std({ color: '#222' }), { at: [0, -0.45, 0], cast: false }))
  const shadeMat = std({ color: '#e9dcc6', roughness: 0.6, side: THREE.DoubleSide, emissive: '#ffcc88', emissiveIntensity: 0.25 })
  pend.add(mesh(new THREE.ConeGeometry(0.3, 0.26, 32, 1, true), shadeMat, { at: [0, -1.0, 0], cast: false }))
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.6, 3) }))
  bulb.position.y = -1.08; pend.add(bulb); lamps.push(bulb)
  root.add(pend)
  return { root, doors: {}, glows, lamps, tick, bounds: { W, D, H } }
}

function dumplingGeo() {
  const g = new THREE.SphereGeometry(0.05, 18, 10)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    z *= 0.55; y = Math.max(y, -0.012) * 0.75
    if (y > 0.02) { y += Math.abs(Math.sin(x * 90)) * 0.004; z *= 0.6 }
    x *= 1 + (y > 0 ? 0 : 0.05)
    p.setXYZ(i, x * (1 - Math.abs(x) * 2), y, z)
  }
  g.computeVertexNormals()
  return g
}
function steam(parent, [x, y, z]) {
  const n = 10, sprites = []
  const mat = new THREE.SpriteMaterial({ map: glowTex(), transparent: true, opacity: 0.0, depthWrite: false, color: '#ffffff' })
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(mat.clone()); s.position.set(x, y, z); parent.add(s); sprites.push({ s, o: i / n }) }
  return (dt, t) => {
    for (const p of sprites) {
      const k = (t * 0.25 + p.o) % 1
      p.s.position.set(x + Math.sin(t + p.o * 9) * 0.04 * k, y + k * 0.45, z + Math.cos(t * 0.8 + p.o * 7) * 0.03 * k)
      p.s.scale.setScalar(0.05 + k * 0.18)
      p.s.material.opacity = Math.sin(k * Math.PI) * 0.16
    }
  }
}

// ---------- props ----------
export function buildBox() {
  const g = new THREE.Group()
  const W = 0.5, Hh = 0.34, Dd = 0.38
  const side = std({ map: cardboardTex(false), roughness: 0.95 })
  const top = std({ map: cardboardTex(true), roughness: 0.95 })
  // open-topped box body (5 faces) so it can be opened
  const body = new THREE.Group()
  const face = (w, h, at, rot, m = side) => body.add(mesh(new THREE.PlaneGeometry(w, h), m, { at, rot }))
  face(W, Hh, [0, Hh / 2, Dd / 2], [0, 0, 0]); face(W, Hh, [0, Hh / 2, -Dd / 2], [0, Math.PI, 0])
  face(Dd, Hh, [W / 2, Hh / 2, 0], [0, Math.PI / 2, 0]); face(Dd, Hh, [-W / 2, Hh / 2, 0], [0, -Math.PI / 2, 0])
  face(W, Dd, [0, 0.002, 0], [-Math.PI / 2, 0, 0])
  body.children.forEach(m => { m.material = m.material.clone(); m.material.side = THREE.DoubleSide })
  const inner = std({ color: '#8a6338', roughness: 1, side: THREE.BackSide })
  body.add(mesh(new THREE.BoxGeometry(W - 0.01, Hh - 0.01, Dd - 0.01), inner, { at: [0, Hh / 2, 0], cast: false }))
  g.add(body)
  // label on the front face
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.18), std({ map: labelTex(), roughness: 0.7 }))
  label.position.set(0.06, Hh * 0.52, Dd / 2 + 0.002); label.rotation.z = -0.04
  g.add(label)
  // flaps hinged on the long edges
  const flaps = []
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(0, Hh, s * Dd / 2)
    const f = mesh(new THREE.PlaneGeometry(W, Dd / 2), top, { at: [0, 0, -s * Dd / 4], rot: [-Math.PI / 2, 0, 0] })
    f.material = f.material.clone(); f.material.side = THREE.DoubleSide
    hinge.add(f); g.add(hinge); flaps.push({ hinge, s })
  }
  // contents: dumplings in a tray, the note
  const contents = new THREE.Group(); contents.visible = false
  contents.add(mesh(new THREE.BoxGeometry(W - 0.06, 0.03, Dd - 0.06), std({ color: '#f5f1ea', roughness: 0.4 }), { at: [0, Hh - 0.06, 0] }))
  const dGeo = dumplingGeo(), dough = std({ color: '#f6eedf', roughness: 0.55 })
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const d = mesh(dGeo, dough, { at: [-0.16 + i * 0.105, Hh - 0.03, -0.1 + j * 0.1] }); d.scale.setScalar(0.85); contents.add(d)
  }
  g.add(contents)
  g.add(blob(0.8, 0.65, 0.6))
  const box = { group: g, flaps, contents, label, open: 0 }
  box.setOpen = v => {
    box.open = v
    flaps.forEach(({ hinge, s }) => { hinge.rotation.x = s * v * 2.1 })
    contents.visible = v > 0.05
  }
  return box
}
export function buildNote() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.107), std({ map: noteTex(), roughness: 0.8, side: THREE.DoubleSide }))
  m.castShadow = true
  return m
}
