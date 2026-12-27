// Real-time 3D engine for Theater episodes: renderer + post-processing with adaptive quality, the sets, the VRM
// cast, props, staging per line (walks, doors, the box), and the camera director. The React player drives it:
//   const eng = await createEngine(container, { lines, data, onProgress, quality })
//   const settle = eng.prepare(k, { contiguous })   // seconds until the line can start (walks, doors…)
//   eng.speak(k, audioElement) … eng.quiet() … const s = eng.exit(k)
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, DepthOfFieldEffect, ToneMappingEffect, ToneMappingMode, NoiseEffect, BlendFunction, SMAAEffect } from 'postprocessing'
import { buildHall, buildHome, buildBox, buildNote } from './set'
import { loadActor, ageActor } from './actor'
import { createDirector } from './director'

export const hasWebGL2 = () => {
  try { const c = document.createElement('canvas'); return !!c.getContext('webgl2') } catch { return false }
}
const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820

export const TIERS = {
  high: { dpr: 2, shadow: 2048, post: true, dof: true, msaa: 4, bloomRes: 0.5 },
  medium: { dpr: 1.5, shadow: 1024, post: true, dof: false, msaa: 2, bloomRes: 0.35 },
  low: { dpr: 1, shadow: 0, post: false, dof: false, msaa: 0 },
}
const ORDER = ['high', 'medium', 'low']

// Resolve per-line staging: positions, holds, box and set carry forward until changed.
function resolveStates(lines, scenes) {
  const out = []
  let st = null
  for (const L of lines) {
    if (L.set) st = { set: L.set, pos: {}, hold: {}, box: { at: null, state: 'none' }, seated: false, door802: false, look: {} }
    else st = { ...st, pos: { ...st.pos }, hold: { ...st.hold }, box: { ...st.box } }
    Object.assign(st.pos, L.pos || {})
    Object.assign(st.hold, L.hold || {})
    if (L.box) st.box = { ...st.box, ...L.box }
    if (L.seated != null) st.seated = L.seated
    if (L.door802) st.door802 = true
    st.scene = scenes[st.set]
    out.push({ ...st, line: L })
  }
  return out
}

export async function createEngine(container, { lines, scenes, data, cast, onProgress, quality = 'auto' }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor('#120d0a')
  const canvas = renderer.domElement
  canvas.className = 'th3d-canvas'
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2('#1e140e', 0.045)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.16
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 40)
  const director = createDirector(camera)

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight('#ffe8cf', '#4b3426', 0.28)
  const key = new THREE.SpotLight('#ffd2a1', 16, 10, 0.95, 0.75, 1.0)
  key.position.set(0, 2.68, 1.3); key.target.position.set(0, 0, 0.9)
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.025; key.shadow.radius = 5; key.shadow.camera.near = 0.3; key.shadow.camera.far = 6
  const fill = new THREE.SpotLight('#ffe2bf', 6, 8, 1.1, 0.8, 1.6)
  fill.position.set(0, 2.68, 1.4); fill.target.position.set(0, 0, 1.3)
  const rim = new THREE.DirectionalLight('#9db7ff', 0.7)
  rim.position.set(-2, 2.4, -1.5)
  const front = new THREE.DirectionalLight('#ffe7cf', 0.25) // soft "camera-side" fill so faces never go muddy
  front.position.set(0.5, 1.8, 4)
  scene.add(hemi, key, key.target, fill, fill.target, rim, rim.target, front, front.target)

  // ---------- sets ----------
  const sets = {}
  const getSet = name => {
    if (sets[name]) return sets[name]
    const cfg = scenes[name]
    const s = cfg.home ? buildHome() : buildHall(cfg)
    s.root.visible = false
    scene.add(s.root)
    return (sets[name] = s)
  }
  let curSet = null
  function showSet(name) {
    if (curSet === name) return
    Object.entries(sets).forEach(([n, s]) => { s.root.visible = n === name })
    getSet(name).root.visible = true
    curSet = name
    const home = !!scenes[name].home
    scene.fog.color.set(home ? '#24170f' : '#1e140e')
    scene.fog.density = home ? 0.03 : 0.045
    hemi.intensity = home ? 0.24 : 0.28
    key.color.set(home ? '#ffc98e' : '#ffd2a1')
    if (home) { key.position.set(0, 1.62, 1); key.target.position.set(0, 0, 1); key.angle = 1.15; key.intensity = 16; key.distance = 6; fill.intensity = 0; rim.intensity = 0.45 }
    else { key.angle = 0.95; key.intensity = 16; key.distance = 10; fill.intensity = 6; rim.intensity = 0.7 }
  }

  // ---------- props ----------
  const box = buildBox()
  scene.add(box.group)
  const note = buildNote()
  scene.add(note)
  note.visible = false

  // ---------- cast ----------
  const prog = { xiaoyu: 0, zhou: 0 }
  const report = () => onProgress?.((prog.xiaoyu + prog.zhou) / 2)
  const [X, Z] = await Promise.all(cast.map(c => loadActor(c.url, { name: c.id, height: c.height, onProgress: p => { prog[c.id] = p; report() } })))
  const actors = { xiaoyu: X, zhou: Z }
  for (const c of cast) if (c.age) ageActor(actors[c.id], c.age)
  scene.add(X.root, Z.root)

  // ---------- quality ----------
  let tierName = quality === 'auto' ? (isPhone() ? 'medium' : 'high') : quality
  let auto = quality === 'auto'
  let composer = null, dof = null, bloom = null
  function buildPost() {
    composer?.dispose(); composer = null; dof = null; bloom = null
    const T = TIERS[tierName]
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, T.dpr))
    renderer.shadowMap.enabled = T.shadow > 0
    key.castShadow = T.shadow > 0
    if (T.shadow) { key.shadow.mapSize.set(T.shadow, T.shadow); key.shadow.map?.dispose(); key.shadow.map = null }
    scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => {
      m.needsUpdate = true
      if (m.isMToonMaterial && m.isOutline) m.visible = tierName !== 'low' // outlines double the characters' draw calls
    }) })
    if (!T.post) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; resize(); return }
    renderer.toneMapping = THREE.NoToneMapping
    composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: T.msaa })
    composer.addPass(new RenderPass(scene, camera))
    bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.85, luminanceSmoothing: 0.3, intensity: 0.9, radius: 0.72, resolutionScale: T.bloomRes })
    const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.62 })
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false })
    grain.blendMode.opacity.value = 0.09
    if (T.dof) {
      dof = new DepthOfFieldEffect(camera, { focusDistance: 2, focusRange: 1.2, bokehScale: 2, resolutionScale: 0.5 })
      composer.addPass(new EffectPass(camera, dof))
    }
    composer.addPass(new EffectPass(camera, bloom, tone, vignette, grain))
    resize()
  }
  function setTier(name) { tierName = name; buildPost() }

  // ---------- sizing ----------
  let W = 1, H = 1
  function resize() {
    const r = container.getBoundingClientRect()
    W = Math.max(1, r.width | 0); H = Math.max(1, r.height | 0)
    renderer.setSize(W, H, false)
    composer?.setSize(W, H)
    camera.aspect = W / H
    applyFov()
  }
  let baseFov = 40
  function applyFov() {
    // keep the horizontal framing on narrow screens: widen the vertical fov below 16:9
    const a = camera.aspect, ref = 16 / 9
    camera.fov = a < ref ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) * ref / a)) : baseFov
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)

  // ---------- staging ----------
  const states = resolveStates(lines, scenes)
  const boxPos = new THREE.Vector3()
  let boxAnim = null, doorAnim = null
  const ctx = () => ({ X, Z, box: boxPos.clone() })
  function lookTargets(k) {
    const L = lines[k], st = states[k], spk = data.speakers[k]
    const other = spk === 'xiaoyu' ? 'zhou' : 'xiaoyu'
    const zhouHere = Z.root.visible
    for (const id of ['xiaoyu', 'zhou']) {
      const a = actors[id]
      const want = L.look?.[id] ?? st.look?.[id]
      if (want === 'box') a.lookPoint.copy(boxPos).setY(0.35)
      else if (want === 'note') a.lookPoint.copy(note.position)
      else if (want === 'ahead') a.front(2, a.headH, 0, a.lookPoint).lerp(camera.position, 0.45) // thinking aloud, half to camera
      else if (!zhouHere) a.lookPoint.copy(boxPos).setY(0.3)
      else if (id === spk) actors[other].headWorld(a.lookPoint)
      else actors[spk].headWorld(a.lookPoint)
    }
  }
  function placeAll(k) {
    const st = states[k]
    showSet(st.set)
    const set = getSet(st.set)
    for (const [id, a] of Object.entries(actors)) {
      const p = st.pos[id]
      a.root.visible = !!p
      if (p) a.place(p[0], p[1], p[2])
      a.holding = st.hold[id] || null
      a.setSeated(st.seated)
    }
    if (set.doors['802']) set.doors['802'].set(st.door802 ? 1 : 0)
    if (set.doors.lift) set.doors.lift.set(0)
    applyBox(st, true)
  }
  function applyBox(st, instant) {
    const b = st.box
    box.group.visible = b.state !== 'none'
    if (b.at) boxPos.set(b.at[0], 0, b.at[1])
    if (b.state === 'held') { boxAnim = null }
    box.setOpen(b.state === 'open' && instant ? 1 : b.state === 'open' ? box.open : 0)
    if (b.state === 'open' && !instant) boxAnim = { open: true, t: 0 }
  }
  // Frame a shot from where walking actors will end up, not where they start.
  function atDestinations(fn) {
    const saved = []
    for (const a of Object.values(actors)) if (a.walk) {
      saved.push([a, a.root.position.clone(), a.yaw])
      a.root.position.copy(a.walk.to)
      if (a.walk.endYaw != null) { a.yaw = a.walk.endYaw; a.root.rotation.y = a.yaw }
      a.root.updateMatrixWorld(true)
    }
    fn()
    for (const [a, p, y] of saved) { a.root.position.copy(p); a.yaw = y; a.root.rotation.y = y; a.root.updateMatrixWorld(true) }
  }
  let cutTimer = 0
  function prepare(k, { contiguous = false } = {}) {
    const st = states[k], L = lines[k], prev = states[k - 1]
    const sceneChange = !prev || prev.set !== st.set
    let settle = 0.25
    for (const a of Object.values(actors)) a.quiet()
    if (!contiguous || sceneChange) {
      placeAll(k)
      if (L.enter && contiguous !== 'instant') {
        // entrance: walk in (from the lift), then the door opens and Zhou steps out
        const set = getSet(st.set)
        for (const [id, [ex, ez]] of Object.entries(L.enter)) {
          const a = actors[id], p = st.pos[id]
          a.place(ex, ez, 90)
          settle = Math.max(settle, a.walkTo(p[0], p[1], p[2], 1.25) + 0.3)
        }
        if (set.doors.lift) { set.doors.lift.set(1); setTimeout(() => set.doors.lift?.set(0.0), 2600) }
        if (st.door802 && set.doors['802']) {
          set.doors['802'].set(0)
          Z.root.visible = false
          const zp = st.pos.zhou
          const openAt = Math.max(0.5, settle - 1.4) * 1000
          setTimeout(() => {
            doorAnim = { d: set.doors['802'], t: 0 }
            Z.place(zp[0], 0.05, zp[2]); Z.root.visible = true
            Z.walkTo(zp[0], zp[1], zp[2], 0.9)
          }, openAt)
          settle = Math.max(settle, openAt / 1000 + 1.3)
        }
      }
    } else {
      // continuing from the previous line: walk anyone who moved, animate the props
      for (const [id, a] of Object.entries(actors)) {
        const p = st.pos[id], q = prev.pos[id]
        if (p && q && (p[0] !== q[0] || p[1] !== q[1])) settle = Math.max(settle, a.walkTo(p[0], p[1], p[2], 0.9))
        else if (p && q && p[2] !== q[2]) a.walkTo(p[0], p[1], p[2])
        a.holding = st.hold[id] || null
        a.setSeated(st.seated)
      }
      if (prev.box.state === 'held' && st.box.state === 'floor') {
        // put the box down
        X.setGesture('lean')
        boxAnim = { from: box.group.position.clone(), to: new THREE.Vector3(st.box.at[0], 0, st.box.at[1]), t: 0, dur: 0.9 }
        boxPos.copy(boxAnim.to)
        settle = Math.max(settle, 1.1)
      } else if (st.box.state === 'open' && prev.box.state !== 'open') {
        Z.setGesture('lean')
        boxAnim = { open: true, t: 0 }
        settle = Math.max(settle, 1.2)
      } else applyBox(st, false)
    }
    // expressions (reactions read on the cut), looks, camera
    for (const [id, a] of Object.entries(actors)) a.setExpr(L.expr?.[id] || null)
    if (!L.act || !Object.keys(L.act).length) for (const a of Object.values(actors)) if (!a.walk) a.setGesture(a.holding === 'box' ? 'hold' : 'rest')
    lookTargets(k)
    const dur = settle + (data.lines[k]?.dur || 4)
    atDestinations(() => director.cut(L.shot, ctx(), dur + 0.8))
    baseFov = camera.fov; applyFov()
    clearTimeout(cutTimer)
    // retarget looks after the walk-in so eyes land on the right person
    cutTimer = setTimeout(() => lookTargets(k), settle * 1000)
    return settle
  }
  let reactTimer = 0
  function speak(k, audio) {
    const L = lines[k], spk = data.speakers[k]
    lookTargets(k)
    for (const [id, a] of Object.entries(actors)) {
      const g = L.act?.[id]
      if (g) a.setGesture(g)
      else if (a.gesture !== 'sit') a.setGesture(a.holding === 'box' ? 'hold' : 'rest')
    }
    actors[spk]?.speak(data.lines[k]?.visemes || [], audio)
    clearTimeout(reactTimer)
    if (L.react) reactTimer = setTimeout(() => { for (const [id, g] of Object.entries(L.react)) actors[id]?.setGesture(g) }, 900)
  }
  function quiet() { for (const a of Object.values(actors)) a.quiet() }
  function exit(k) {
    const L = lines[k]
    let s = 0
    if (L.after?.hold) for (const [id, h] of Object.entries(L.after.hold)) {
      actors[id].holding = h
      if (h === 'box') { box.group.visible = true; boxAnim = null }
    }
    if (L.exit) for (const [id, [x, z]] of Object.entries(L.exit)) { actors[id].setGesture('hold'); s = Math.max(s, Math.min(2.2, actors[id].walkTo(x, z, null, 1.2))) }
    return s
  }
  function intro() {
    placeAll(0)
    X.setExpr(['relaxed', 0.3]); X.setGesture('rest')
    X.lookPoint.set(-0.55, 0.3, 0.62)
    director.cut('intro', ctx(), 14)
    baseFov = camera.fov; applyFov()
  }
  function ending() {
    director.cut('ending', ctx(), 9)
    baseFov = camera.fov; applyFov()
    for (const a of Object.values(actors)) a.setExpr(['happy', 0.6])
  }

  // ---------- loop ----------
  let last = performance.now()
  let t = 0, frames = 0, acc = 0, fps = 60, slow = 0, disposed = false
  const tmpV = new THREE.Vector3()
  const handR = Z.vrm.humanoid.getRawBoneNode('rightHand'), handL = Z.vrm.humanoid.getRawBoneNode('leftHand')
  function frame() {
    if (disposed) return
    const now = performance.now(), dt = Math.min((now - last) / 1000, 1 / 20)
    last = now
    t += dt
    // props follow
    const holder = X.holding === 'box' ? X : Z.holding === 'box' ? Z : null
    if (holder && !boxAnim) {
      holder.front(0.27, holder.headH * 0.55, 0, tmpV)
      box.group.position.copy(tmpV).add({ x: 0, y: -0.17, z: 0 })
      box.group.rotation.y = holder.yaw
      box.group.children.at(-1).visible = false // no floor shadow while carried
    } else if (boxAnim?.to) {
      boxAnim.t += dt
      const k = Math.min(1, boxAnim.t / boxAnim.dur), e = k * k * (3 - 2 * k)
      box.group.position.lerpVectors(boxAnim.from, boxAnim.to, e)
      if (k >= 1) boxAnim = null
    } else if (boxAnim?.open) {
      boxAnim.t += dt
      box.setOpen(Math.min(1, boxAnim.t / 0.9))
      if (boxAnim.t > 0.9) boxAnim = null
    } else if (box.group.visible) {
      box.group.position.copy(boxPos)
      box.group.children.at(-1).visible = true
    }
    if (!holder && !boxAnim?.to) box.group.rotation.y = 0.12
    if (Z.holding === 'note' && Z.root.visible) {
      // the note lives in Zhou's right hand (both hands while reading)
      note.visible = true
      handR.getWorldPosition(note.position)
      if (Z.gesture === 'read') note.position.lerp(handL.getWorldPosition(tmpV), 0.5).y += 0.05
      note.lookAt(Z.headWorld(tmpV))
      note.rotateX(-0.25)
    } else note.visible = false
    if (doorAnim) { doorAnim.t += dt; doorAnim.d.set(Math.min(1, doorAnim.t / 0.8)); if (doorAnim.t >= 0.8) doorAnim = null }
    // the key light follows the action
    const ax = Z.root.visible ? (X.root.position.x + Z.root.position.x) / 2 : X.root.position.x
    if (!scenes[curSet]?.home) { key.position.x += (ax - key.position.x) * (1 - Math.exp(-2 * dt)); key.target.position.x = key.position.x; fill.position.x = key.position.x - 1.6; fill.target.position.x = fill.position.x }
    X.update(dt, t); Z.update(dt, t)
    sets[curSet]?.tick.forEach(f => f(dt, t))
    director.update(dt)
    if (dof) {
      dof.target = director.focus
      dof.bokehScale += (director.bokeh * 1.6 - dof.bokehScale) * (1 - Math.exp(-6 * dt))
    }
    if (composer) composer.render(dt)
    else renderer.render(scene, camera)
    // adaptive quality: step down when the frame rate stays low
    frames++; acc += dt
    if (acc >= 1) {
      fps = frames / acc; frames = 0; acc = 0
      if (auto && fps < 42 && document.visibilityState === 'visible') {
        if (++slow >= 3) { const i = ORDER.indexOf(tierName); if (i < ORDER.length - 1) setTier(ORDER[i + 1]); slow = 0 }
      } else slow = 0
    }
  }
  buildPost()
  showSet(states[0].set)
  intro()
  // warm up the other sets so the first cut to them doesn't hitch
  for (const n of Object.keys(scenes)) getSet(n)
  showSet(states[0].set)
  renderer.compile(scene, camera)
  renderer.setAnimationLoop(frame)

  return {
    prepare, speak, quiet, exit, intro, ending,
    get fps() { return fps },
    get tier() { return tierName },
    get auto() { return auto },
    setQuality(q) { auto = q === 'auto'; setTier(q === 'auto' ? (isPhone() ? 'medium' : 'high') : q) },
    states,
    debug: { scene, camera, actors, director, renderer, sets, box },
    dispose() {
      disposed = true
      renderer.setAnimationLoop(null)
      clearTimeout(cutTimer); clearTimeout(reactTimer)
      ro.disconnect()
      composer?.dispose()
      scene.traverse(o => {
        o.geometry?.dispose()
        if (o.material) [].concat(o.material).forEach(m => { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose() })
      })
      pmrem.dispose()
      renderer.dispose()
      renderer.forceContextLoss?.()
      canvas.remove()
    },
  }
}
