// A VRM character: procedural body language (poses, gestures, walk cycle, breathing), blinking, emotion
// expressions, head + eye look-at, and viseme lip-sync. All motion is computed per frame on the normalized humanoid rig.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import { createMouth, MOUTH_KEYS } from './lipsync'
import { blob } from './set'

const v3 = (x, y, z) => new THREE.Vector3(x, y, z).normalize()
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt))
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

// Poses. Arms are directions in the torso frame (+x = character's left, +y up, +z forward) for the LEFT arm
// (la upper arm, lf forearm); the right arm mirrors unless ra/rf are given. Torso/head are Euler offsets (radians).
const REST = { la: v3(0.3, -1, 0.02), lf: v3(0.2, -1, 0.32), spine: [0.02, 0, 0], curl: 0.35 }
const POSES = {
  rest: REST,
  hold: { la: v3(0.25, -0.75, 0.55), lf: v3(-0.35, 0.05, 1), spine: [0.0, 0, 0], curl: 0.55 }, // carrying the box
  lean: { ...REST, spine: [0.22, 0, 0], chest: [0.12, 0, 0], neck: [0.12, 0, 0], head: [0.18, 0, 0], la: v3(0.3, -1, 0.35), lf: v3(0.1, -0.8, 0.7) },
  point: { ...REST, ra: v3(-0.3, -0.45, 0.85), rf: v3(-0.15, -0.5, 1), spine: [0.1, 0, 0], head: [0.12, 0, 0], point: 'right' },
  shrug: { la: v3(0.38, -0.95, 0.2), lf: v3(0.35, 0.1, 0.9), spine: [-0.02, 0, 0], shoulders: 0.12, head: [0, 0, 0.12], curl: 0.15 },
  think: { ...REST, ra: v3(-0.12, -0.85, 0.45), rf: v3(0.35, 0.95, 0.25), head: [0.08, 0, -0.12], curl: 0.6 },
  surprised: { la: v3(0.5, -0.75, 0.45), lf: v3(0.2, 0.6, 0.8), spine: [-0.1, 0, 0], head: [-0.08, 0, 0], curl: 0.1 },
  wave: { ...REST, ra: v3(-0.75, 0.25, 0.25), rf: v3(-0.05, 1, 0.1), head: [0, 0, 0.06], curl: 0.05 },
  read: { la: v3(0.25, -0.85, 0.45), lf: v3(-0.12, 0.45, 0.9), head: [0.28, 0, 0], neck: [0.1, 0, 0], curl: 0.6 },
  laugh: { ...REST, la: v3(0.35, -1, 0.25), lf: v3(0.0, -0.4, 1), spine: [-0.06, 0, 0], head: [-0.15, 0, 0], curl: 0.5 },
  facepalm: { ...REST, ra: v3(-0.2, -0.45, 0.85), rf: v3(0.45, 0.85, 0.15), head: [0.28, 0, 0.05], neck: [0.12, 0, 0], spine: [0.08, 0, 0], curl: 0.3 },
  jump: { la: v3(0.55, -0.55, 0.35), lf: v3(0.1, 0.8, 0.55), head: [-0.08, 0, 0], curl: 0.7 },
  nod: { ...REST },
  sit: { la: v3(0.2, -0.9, 0.5), lf: v3(-0.25, -0.15, 1), spine: [0.08, 0, 0], curl: 0.4, sit: true },
}
const mirror = d => new THREE.Vector3(-d.x, d.y, d.z)
const REST_L = new THREE.Vector3(1, 0, 0) // a left arm in T-pose points along +x
const REST_R = new THREE.Vector3(-1, 0, 0)
const AX_X = new THREE.Vector3(1, 0, 0)

const MTOON_GAIN = 0.33
const EXPR = ['happy', 'angry', 'sad', 'relaxed', 'surprised']

export async function loadActor(url, { name, onProgress, height } = {}) {
  const loader = new GLTFLoader()
  loader.register(p => new VRMLoaderPlugin(p))
  const gltf = await loader.loadAsync(url, e => onProgress?.(e.total ? e.loaded / e.total : 0))
  const vrm = gltf.userData.vrm
  VRMUtils.removeUnnecessaryVertices(gltf.scene)
  VRMUtils.combineSkeletons(gltf.scene)
  VRMUtils.rotateVRM0(vrm)
  vrm.scene.traverse(o => {
    if (!o.isMesh) return
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false
    // MToon has no 1/π Lambert term, so under the same lights as the PBR set it reads ~3× brighter: rebalance.
    for (const m of [].concat(o.material)) if (m.isMToonMaterial && !m.userData.rebalanced) {
      m.userData.rebalanced = true
      m.color.multiplyScalar(MTOON_GAIN); m.shadeColorFactor?.multiplyScalar(MTOON_GAIN)
    }
  })
  return new Actor(vrm, { name, height })
}

class Actor {
  constructor(vrm, { name, height }) {
    this.vrm = vrm
    this.name = name
    this.root = new THREE.Group()
    this.body = new THREE.Group() // sits/jumps without moving the root
    this.root.add(this.body)
    this.body.add(vrm.scene)
    this.shadow = blob(0.75, 0.75, 0.6)
    this.root.add(this.shadow)
    const H = vrm.humanoid
    this.b = n => H.getNormalizedBoneNode(n)
    vrm.scene.updateMatrixWorld(true)
    const headY = new THREE.Vector3(); this.b('head').getWorldPosition(headY)
    const hipsY = new THREE.Vector3(); this.b('hips').getWorldPosition(hipsY)
    if (height) { const s = height / (headY.y + 0.12); vrm.scene.scale.setScalar(s); headY.multiplyScalar(s); hipsY.multiplyScalar(s) }
    this.headH = headY.y
    this.hipsH = hipsY.y
    // VRM 0.x rigs sit in a frame turned 180° about Y (VRMUtils.rotateVRM0): their normalized rotations need x/z negated.
    this.v0 = vrm.meta?.metaVersion === '0'
    this.boneNodes = Object.keys(H.humanBones).map(n => H.getNormalizedBoneNode(n)).filter(Boolean)
    this.hasExpr = Object.fromEntries([...EXPR, 'blink', ...MOUTH_KEYS].map(e => [e, !!vrm.expressionManager?.getExpression(e)]))
    // state
    this.pose = { ...REST }
    this.cur = { la: REST.la.clone(), lf: REST.lf.clone(), ra: mirror(REST.la), rf: mirror(REST.lf), spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], shoulders: 0, curl: REST.curl, sit: 0 }
    this.gesture = 'rest'; this.gT = 0
    this.expr = {}; this.exprW = Object.fromEntries(EXPR.map(e => [e, 0]))
    this.mouth = createMouth()
    this.talk = null // { visemes, audio }
    this.lookAt = new THREE.Object3D() // eyes target (world)
    this.lookPoint = new THREE.Vector3(0, 1.4, 5)
    this.headYaw = 0; this.headPitch = 0
    vrm.lookAt && (vrm.lookAt.target = this.lookAt)
    this.blinkT = 2 + Math.random() * 2; this.blinkV = 0
    this.walk = null; this.walkPhase = 0; this.walkAmt = 0
    this.yaw = 0; this.yawGoal = 0
    this.jumpY = 0
    this.seed = Math.random() * 100
    this.q = new THREE.Quaternion(); this.e = new THREE.Euler()
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3()
  }
  place(x, z, yawDeg) {
    this.root.position.set(x, 0, z)
    if (yawDeg != null) { this.yaw = this.yawGoal = THREE.MathUtils.degToRad(yawDeg) }
    this.root.rotation.y = this.yaw
    this.walk = null
  }
  // Walk to (x, z), then turn to yawDeg. Returns seconds.
  walkTo(x, z, yawDeg, speed = 1.15) {
    const p = this.root.position
    const dx = x - p.x, dz = z - p.z, dist = Math.hypot(dx, dz)
    if (dist < 0.02) { if (yawDeg != null) this.yawGoal = THREE.MathUtils.degToRad(yawDeg); return 0.4 }
    this.walk = { from: p.clone(), to: new THREE.Vector3(x, 0, z), t: 0, dur: dist / speed, endYaw: yawDeg != null ? THREE.MathUtils.degToRad(yawDeg) : null }
    this.yawGoal = Math.atan2(dx, dz)
    return dist / speed + 0.35
  }
  setGesture(g) { if (g !== this.gesture || g === 'nod' || g === 'jump' || g === 'laugh' || g === 'surprised') { this.gesture = g || 'rest'; this.gT = 0 } }
  setExpr(map) { this.expr = map || {} }
  setSeated(on) { this.seated = on }
  headWorld(out = new THREE.Vector3()) { return this.b('head').getWorldPosition(out).add(this.tmp2.set(0, 0.07, 0)) }
  // chest-height point in front of the character (for props), in world space
  front(dist, h, side = 0, out = new THREE.Vector3()) {
    out.set(side, h, dist).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw).add(this.root.position)
    return out
  }
  speak(visemes, audio) { this.talk = { visemes, audio } }
  quiet() { this.talk = null }

  update(dt, t) {
    const c = this.cur, B = this.b
    this.gT += dt
    // --- locomotion ---
    if (this.walk) {
      const w = this.walk
      w.t += dt
      const k = clamp(w.t / w.dur, 0, 1)
      const e = k < 0.12 ? k * k / 0.24 / 0.12 * 0.12 : k > 0.88 ? 1 - (1 - k) * (1 - k) / 0.24 : (k - 0.06) / 0.88 // ease ends
      this.root.position.lerpVectors(w.from, w.to, clamp(e, 0, 1))
      this.walkAmt = damp(this.walkAmt, k < 1 ? 1 : 0, 8, dt)
      if (k >= 1) { this.walk = null; if (w.endYaw != null) this.yawGoal = w.endYaw }
    } else this.walkAmt = damp(this.walkAmt, 0, 8, dt)
    this.walkPhase += dt * 7.6 * (0.3 + this.walkAmt * 0.7)
    let dy = this.yawGoal - this.yaw
    dy = Math.atan2(Math.sin(dy), Math.cos(dy))
    this.yaw += dy * (1 - Math.exp(-7 * dt))
    this.root.rotation.y = this.yaw

    // --- pose blending ---
    const P = POSES[this.gesture] || REST
    const tgt = {
      la: P.la || REST.la, lf: P.lf || REST.lf,
      ra: P.ra || mirror(P.la || REST.la), rf: P.rf || mirror(P.lf || REST.lf),
    }
    if (this.holding === 'box') { tgt.la = POSES.hold.la; tgt.lf = POSES.hold.lf; tgt.ra = mirror(POSES.hold.la); tgt.rf = mirror(POSES.hold.lf) }
    if (this.holding === 'note' && this.gesture !== 'read') { tgt.ra = v3(-0.2, -0.8, 0.5); tgt.rf = v3(0.2, 0.35, 1) }
    const rate = 7
    for (const k of ['la', 'lf', 'ra', 'rf']) c[k].lerp(tgt[k], 1 - Math.exp(-rate * dt)).normalize()
    for (const k of ['spine', 'chest', 'neck', 'head']) for (let i = 0; i < 3; i++) c[k][i] = damp(c[k][i], (P[k] || [0, 0, 0])[i], 6, dt)
    c.shoulders = damp(c.shoulders, P.shoulders || 0, 8, dt)
    c.curl = damp(c.curl, P.curl ?? 0.35, 6, dt)
    c.sit = damp(c.sit, this.seated ? 1 : 0, 5, dt)

    // --- procedural layers ---
    const s = this.seed, gt = this.gT
    const breathe = Math.sin(t * 1.6 + s) // ~0.25 Hz breathing
    const sway = Math.sin(t * 0.55 + s) * (1 - this.walkAmt)
    const talking = this.talk ? 1 : 0
    const mouthOpen = this.mouth.weights.aa + this.mouth.weights.oh * 0.8 + this.mouth.weights.ou * 0.5
    const spine = [...c.spine], chest = [...c.chest], neck = [...c.neck], head = [...c.head]
    spine[0] += breathe * 0.012; chest[0] += breathe * 0.018
    spine[2] += sway * 0.018; head[2] -= sway * 0.02
    // gesture dynamics
    let la = c.la, lf = c.lf, ra = c.ra, rf = c.rf, jump = 0, bounce = 0
    const g = this.gesture
    if (g === 'nod') { const k = Math.max(0, 1 - gt / 1.4); head[0] += Math.sin(gt * 9) * 0.16 * k; neck[0] += Math.sin(gt * 9) * 0.05 * k }
    if (g === 'laugh') { const k = Math.max(0.25, 1 - gt / 2.6); bounce = Math.abs(Math.sin(gt * 11)) * 0.02 * k; chest[0] -= Math.abs(Math.sin(gt * 11)) * 0.06 * k; head[0] -= Math.sin(gt * 11) * 0.05 * k }
    if (g === 'jump') { const k = gt < 1.1 ? gt / 1.1 : 1; jump = Math.abs(Math.sin(k * Math.PI * 2)) * 0.13 * (k < 1 ? 1 : 0) }
    if (g === 'surprised') { const k = Math.exp(-gt * 3); spine[0] -= 0.12 * k; head[0] -= 0.1 * k }
    if (g === 'wave') { rf = (this._wave ||= new THREE.Vector3()).set(-0.05 - Math.sin(gt * 9) * 0.5, 1, 0.15).normalize() }
    if (g === 'shrug') { const k = smooth(gt / 0.4) * (1 - smooth((gt - 1.6) / 0.6) * 0.6); c.shoulders = 0.14 * k }
    // talking: little emphasis nods tied to the mouth
    if (talking) { head[0] += mouthOpen * 0.05 - 0.01; head[1] += Math.sin(t * 2.3 + s) * 0.04; neck[2] += Math.sin(t * 1.7 + s) * 0.02 }
    // walk cycle
    const wa = this.walkAmt, ph = this.walkPhase
    const hipBob = wa * Math.abs(Math.cos(ph)) * 0.035

    // --- look-at (head turns toward who matters; eyes do the rest) ---
    this.lookAt.position.lerp(this.lookPoint, 1 - Math.exp(-6 * dt))
    const local = this.root.worldToLocal(this.tmp2.copy(this.lookAt.position))
    const hy = this.headH * (1 - 0.3 * c.sit)
    let yawT = Math.atan2(local.x, Math.max(0.05, local.z))
    if (local.z < -0.2) yawT = Math.sign(local.x || 1) * 1.1
    const pitchT = -Math.atan2(local.y - hy, Math.max(0.3, Math.hypot(local.x, local.z)))
    this.headYaw = damp(this.headYaw, clamp(yawT, -1.1, 1.1) * (1 - wa * 0.6), 5, dt)
    this.headPitch = damp(this.headPitch, clamp(pitchT, -0.5, 0.6), 5, dt)
    chest[1] += this.headYaw * 0.2; neck[1] += this.headYaw * 0.35; head[1] += this.headYaw * 0.45
    neck[0] += this.headPitch * 0.4; head[0] += this.headPitch * 0.5

    // --- apply ---
    const set = (n, x, y, z) => { const bn = B(n); if (bn) bn.quaternion.setFromEuler(this.e.set(x, y, z)) }
    set('spine', spine[0] + wa * 0.04, spine[1] + Math.sin(ph) * 0.05 * wa, spine[2])
    set('chest', chest[0], chest[1] - Math.sin(ph) * 0.08 * wa, chest[2])
    if (B('upperChest')) set('upperChest', breathe * 0.01, 0, 0)
    set('neck', neck[0], neck[1], neck[2])
    set('head', head[0], head[1], head[2])
    set('leftShoulder', 0, 0, c.shoulders); set('rightShoulder', 0, 0, -c.shoulders)
    // arms, with walk swing
    const swing = Math.sin(ph) * 0.32 * wa * (this.holding ? 0 : 1)
    this.arm('left', la, lf, swing)
    this.arm('right', ra, rf, -swing)
    this.fingers('left', c.curl, false)
    this.fingers('right', c.curl, (POSES[g] || {}).point === 'right')
    // legs
    const sit = c.sit
    for (const [side, sg] of [['left', 1], ['right', -1]]) {
      const st = Math.sin(ph) * sg
      const thigh = -st * 0.5 * wa - sit * 1.55
      const knee = Math.max(0, Math.cos(ph) * sg) * 0.75 * wa + sit * 1.55 + 0.03
      set(`${side}UpperLeg`, thigh, 0, sg * 0.02 * (1 - sit))
      set(`${side}LowerLeg`, knee, 0, 0)
      set(`${side}Foot`, -knee * 0.25 * wa + (wa > 0 ? -thigh * 0.2 : 0), 0, 0)
    }
    set('hips', 0, Math.sin(ph) * 0.06 * wa, Math.cos(ph) * 0.03 * wa)
    this.jumpY = damp(this.jumpY, jump, 18, dt)
    this.body.position.y = hipBob + this.jumpY + bounce - sit * (this.hipsH - 0.52)
    this.body.position.z = -sit * 0.05
    this.shadow.scale.setScalar(1 - this.jumpY * 2.5)
    this.shadow.material.opacity = 0.6 - this.jumpY * 2

    if (this.v0) for (const bn of this.boneNodes) { bn.quaternion.x *= -1; bn.quaternion.z *= -1 }

    // --- face ---
    const em = this.vrm.expressionManager
    if (em) {
      const speakDamp = talking ? 0.7 : 1
      for (const e of EXPR) {
        const want = this.expr[0] === e ? this.expr[1] : 0
        this.exprW[e] = damp(this.exprW[e], want, 4, dt)
        if (this.hasExpr[e]) em.setValue(e, this.exprW[e] * (e === 'happy' || e === 'surprised' ? speakDamp : 1))
      }
      // blink (natural random interval; held off while smiling with closed eyes)
      this.blinkT -= dt
      if (this.blinkT <= 0) { this.blinkT = 2.2 + Math.random() * 3.5; this.blinkStart = t }
      const bt = this.blinkStart != null ? (t - this.blinkStart) / 0.16 : 2
      this.blinkV = bt < 1 ? Math.sin(bt * Math.PI) : 0
      if (this.hasExpr.blink) em.setValue('blink', this.blinkV * (1 - this.exprW.happy * 0.8))
      // lip-sync
      const audio = this.talk?.audio
      const tt = audio ? audio.currentTime : 0
      const live = audio && !audio.paused && !audio.ended
      const w = this.mouth.update(dt, live ? this.talk.visemes : null, tt, 1 - this.exprW.happy * 0.25)
      for (const k of MOUTH_KEYS) if (this.hasExpr[k]) em.setValue(k, w[k])
    }
    this.vrm.update(dt)
  }

  arm(side, up, fore, swing) {
    const B = this.b, L = side === 'left'
    const ub = B(`${side}UpperArm`), fb = B(`${side}LowerArm`)
    if (!ub || !fb) return
    const rest = L ? REST_L : REST_R
    const d1 = (this._d1 ||= new THREE.Vector3()).copy(up)
    if (swing) d1.applyAxisAngle(AX_X, -swing).normalize()
    ub.quaternion.setFromUnitVectors(rest, d1)
    // forearm direction expressed in the upper arm's frame
    const qi = this.q.copy(ub.quaternion).invert()
    const d2 = (this._d2 ||= new THREE.Vector3()).copy(fore)
    if (swing) d2.applyAxisAngle(AX_X, -swing * 1.3).normalize()
    d2.applyQuaternion(qi)
    fb.quaternion.setFromUnitVectors(rest, d2)
    const hb = B(`${side}Hand`)
    if (hb) hb.quaternion.setFromEuler(this.e.set(0, 0, (L ? -1 : 1) * 0.12))
  }
  fingers(side, curl, pointIndex) {
    const B = this.b, s = side === 'left' ? -1 : 1
    for (const f of ['Index', 'Middle', 'Ring', 'Little']) {
      const c = f === 'Index' && pointIndex ? 0.02 : curl * (f === 'Index' ? 0.8 : 1) + (f === 'Little' ? 0.1 : 0)
      for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
        const bn = B(`${side}${f}${seg}`)
        if (bn) bn.quaternion.setFromEuler(this.e.set(0, 0, s * c * (seg === 'Proximal' ? 1 : 1.1)))
      }
    }
    const th = B(`${side}ThumbProximal`)
    if (th) th.quaternion.setFromEuler(this.e.set(0, -s * curl * 0.5, 0))
  }
}

// Make an actor look older (used for Uncle Zhou): darken the (silver) hair to grey, recolour via material tints
// (multiplying the lit and shade colours — no texture copies), and add glasses.
//   tint: [[/material-name-regex/, [r, g, b]], …]
export function ageActor(actor, { hair = 0.62, glasses = true, tint = [] } = {}) {
  const vrm = actor.vrm
  const rules = [...(hair ? [[/hair/, [hair, hair, hair * 0.98]]] : []), ...tint]
  vrm.scene.traverse(o => {
    if (!o.isMesh) return
    for (const m of [].concat(o.material)) {
      if (m.userData.aged) continue
      const nm = (m.name || '').toLowerCase()
      for (const [re, [r, g, b]] of rules) if (re.test(nm)) {
        m.color?.multiply(new THREE.Color(r, g, b))
        m.shadeColorFactor?.multiply(new THREE.Color(r, g, b))
        m.userData.aged = true
      }
    }
  })
  if (glasses) {
    const head = vrm.humanoid.getRawBoneNode('head')
    const le = vrm.humanoid.getRawBoneNode('leftEye'), re = vrm.humanoid.getRawBoneNode('rightEye')
    vrm.scene.updateMatrixWorld(true)
    const a = new THREE.Vector3(), b = new THREE.Vector3()
    if (le && re) { le.getWorldPosition(a); re.getWorldPosition(b) } else { head.getWorldPosition(a); a.y += 0.07; b.copy(a); a.x += 0.03; b.x -= 0.03 }
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const sep = a.distanceTo(b)
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color: '#2a2320', roughness: 0.35, metalness: 0.4 })
    const lens = new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0.06, depthWrite: false })
    const r = Math.max(0.021, sep * 0.48)
    for (const sx of [1, -1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0032, 8, 32), mat)
      rim.scale.y = 0.78; rim.position.x = sx * sep / 2
      const gl = new THREE.Mesh(new THREE.CircleGeometry(r, 24), lens); gl.scale.y = 0.78; gl.position.x = sx * sep / 2
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.002, 0.1), mat); arm.position.set(sx * (sep / 2 + r), 0, -0.05)
      g.add(rim, gl, arm)
    }
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(sep / 2 - r, 0.002, 6, 12, Math.PI), mat)
    bridge.position.y = 0.002
    g.add(bridge)
    // place in front of the eyes, in head-bone space (model faces +z after rotateVRM0)
    const wp = mid.add(new THREE.Vector3(0, -0.004, 0.068))
    head.add(g)
    g.position.copy(head.worldToLocal(wp.clone()))
    const hq = new THREE.Quaternion(); head.getWorldQuaternion(hq)
    g.quaternion.copy(hq.invert())
    g.traverse(o => { o.castShadow = false })
    actor.glasses = g
  }
}
