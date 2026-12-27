// Camera direction: each shot gives a start and end camera position (a slow dolly over the line), a look target,
// lens (fov), the focus subject for depth of field, bokeh strength and handheld drift. Positions are computed from
// where the actors' heads actually are, so shot / reverse-shot and close-ups frame correctly whatever the staging.
import * as THREE from 'three'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
// A point relative to an actor: `ang` degrees around from the direction they face, `dist` metres from the head.
function orbit(a, ang, dist, dy = 0) {
  const h = a.headWorld()
  const dir = V(0, 0, 1).applyAxisAngle(UP, a.yaw + THREE.MathUtils.degToRad(ang))
  return h.addScaledVector(dir, dist).add(V(0, dy, 0))
}
// Over-the-shoulder: from behind `a` (offset to their right/left), looking at `b`.
function ots(a, b, { back = 0.85, side = 0.45, dy = 0.08, push = 0.12 } = {}) {
  const ha = a.headWorld(), hb = b.headWorld()
  const fwd = hb.clone().sub(ha).setY(0).normalize()
  const right = V(0, 0, 0).crossVectors(fwd, UP).normalize()
  const from = ha.clone().addScaledVector(fwd, -back).addScaledVector(right, side).add(V(0, dy, 0))
  const to = from.clone().addScaledVector(fwd, push)
  return { from, to, look: hb.clone().add(V(0, -0.04, 0)), focus: b }
}
const mid = (a, b, dy = 0) => a.headWorld().add(b.headWorld()).multiplyScalar(0.5).add(V(0, dy, 0))
const lift = (p, y) => p.clone().setY(y)

// ctx: { X (xiaoyu), Z (zhou), box: Vector3 (box position) }
export const SHOTS = {
  intro: ({ X }) => ({ from: V(3.6, 1.7, 2.35), to: V(2.6, 1.55, 2.3), look: V(-1.4, 1.05, 0.5), fov: 44, focus: X, bokeh: 0.8, hand: 0.6 }),
  establish18: ({ X, box }) => ({ from: V(2.9, 1.62, 2.38), to: V(2.35, 1.5, 2.32), look: X.headWorld().lerp(lift(box, 0.6), 0.35), lookFollow: X, fov: 42, focus: X, bokeh: 1, hand: 0.7 }),
  lowBox: ({ X }) => ({ from: orbit(X, 34, 2.3, -0.72), to: orbit(X, 30, 2.1, -0.68), look: X.headWorld().add(V(0, -0.55, 0)), fov: 50, focus: X, bokeh: 1.8, hand: 0.8 }),
  insertLabel: ({ box }) => ({ from: V(box.x + 0.1, 0.5, box.z + 0.85), to: V(box.x + 0.07, 0.42, box.z + 0.68), look: V(box.x + 0.06, 0.2, box.z + 0.19), fov: 34, focusPoint: V(box.x + 0.06, 0.18, box.z + 0.19), bokeh: 3.2, hand: 0.5 }),
  mcuXiaoyu18: ({ X }) => ({ from: orbit(X, -18, 1.45, -0.1), to: orbit(X, -14, 1.3, -0.08), look: X.headWorld().add(V(0, -0.1, 0)), fov: 36, focus: X, bokeh: 2, hand: 1, track: X }),
  establish8: ({ X, Z }) => ({ from: V(0.6, 1.68, 2.48), to: V(0.25, 1.6, 2.46), look: X.headWorld(), lookFollow: X, lookBias: Z.headWorld(), fov: 50, focus: X, bokeh: 0.8, hand: 0.7 }),
  otsZhou: ({ X, Z }) => ({ ...ots(X, Z), fov: 34, bokeh: 2.4, hand: 1 }),
  otsXiaoyu: ({ X, Z }) => ({ ...ots(Z, X, { side: -0.55, back: 0.55, dy: 0.1 }), fov: 34, bokeh: 2.4, hand: 1 }),
  otsZhouWave: ({ X, Z }) => ({ ...ots(Z, X, { side: -0.68, back: 0.62, dy: 0.12 }), fov: 38, bokeh: 2, hand: 1 }),
  cuZhou: ({ Z }) => ({ from: orbit(Z, 22, 1.0, -0.03), to: orbit(Z, 18, 0.86, -0.03), look: Z.headWorld().add(V(0, -0.05, 0)), fov: 30, focus: Z, bokeh: 3, hand: 1 }),
  cuZhouNote: ({ Z }) => ({ from: orbit(Z, -18, 1.0, -0.08), to: orbit(Z, -14, 0.88, -0.08), look: Z.headWorld().add(V(0, -0.16, 0)), fov: 32, focus: Z, bokeh: 3, hand: 0.9 }),
  twoSide: ({ X, Z }) => { const m = mid(X, Z, -0.45); return { from: V(m.x - 0.25, 1.55, 2.5), to: V(m.x + 0.05, 1.5, 2.45), look: m, fov: 48, focusPoint: mid(X, Z), bokeh: 1, hand: 0.8 } },
  boxOpen: ({ Z, box }) => ({ from: V(box.x - 1.0, 1.8, box.z + 1.45), to: V(box.x - 0.85, 1.72, box.z + 1.3), look: lift(box, 0.3).lerp(Z.headWorld(), 0.55), fov: 44, focus: Z, bokeh: 1.4, hand: 0.8 }),
  mcuXiaoyu8: ({ X }) => ({ from: orbit(X, -28, 1.75, -0.25), to: orbit(X, -24, 1.6, -0.22), look: X.headWorld().add(V(0, -0.2, 0)), fov: 38, focus: X, bokeh: 1.8, hand: 1.1 }),
  twoWide8: ({ X, Z }) => { const m = mid(X, Z, -0.3); return { from: V(m.x - 1.05, 1.58, 2.48), to: V(m.x - 0.75, 1.52, 2.45), look: m, fov: 46, focusPoint: mid(X, Z), bokeh: 1, hand: 0.7 } },
  homeWide: ({ X, Z }) => ({ from: V(0.2, 1.78, 3.4), to: V(0, 1.66, 3.1), look: mid(X, Z, -0.32), fov: 40, focusPoint: mid(X, Z), bokeh: 1.2, hand: 0.6 }),
  homeXiaoyu: ({ X }) => ({ from: orbit(X, 35, 1.15, -0.05), to: orbit(X, 40, 1.3, 0), look: X.headWorld().add(V(0, -0.06, 0)), fov: 34, focus: X, bokeh: 2.6, hand: 0.9 }),
  ending: ({ X, Z }) => ({ from: V(0, 1.45, 3.0), to: V(0, 1.9, 3.4), look: mid(X, Z, -0.25), fov: 42, focusPoint: mid(X, Z), bokeh: 1.4, hand: 0.4 }),
}

const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 2.2))

// Runs the camera: cut(shot, ctx, seconds) starts a shot; update(dt, t) moves the camera.
export function createDirector(camera) {
  let shot = null, t0 = 0, dur = 5, ctxRef = null
  const look = V(0, 1, 0), lookSm = V(0, 1, 0), pos = V(0, 1.5, 3), focus = V(0, 1.4, 0)
  const n = (t, a) => Math.sin(t * 0.71 + a) * 0.6 + Math.sin(t * 1.33 + a * 2.1) * 0.3 + Math.sin(t * 2.9 + a * 0.7) * 0.1
  const tmp = V(0, 0, 0)
  let time = 0
  return {
    get shot() { return shot },
    focus,
    cut(name, ctx, seconds = 5) {
      const f = SHOTS[name] || SHOTS.intro
      shot = { name, ...f(ctx) }
      ctxRef = ctx; t0 = time; dur = Math.max(2, seconds)
      pos.copy(shot.from); look.copy(shot.look); lookSm.copy(shot.look)
      camera.fov = shot.fov || 40
      camera.updateProjectionMatrix()
    },
    update(dt) {
      time += dt
      if (!shot) return
      const k = ease((time - t0) / dur)
      pos.lerpVectors(shot.from, shot.to, k)
      // look target: fixed, or following a moving actor
      if (shot.lookFollow) {
        const h = shot.lookFollow.headWorld(tmp)
        look.copy(shot.look).lerp(h, 0.8)
        if (shot.lookBias) look.lerp(shot.lookBias, 0.2)
      } else if (shot.track) look.copy(shot.look).lerp(shot.track.headWorld(tmp).add(V(0, -0.1, 0)), 0.6)
      else look.copy(shot.look)
      lookSm.lerp(look, 1 - Math.exp(-(shot.lookFollow || shot.track ? 3 : 12) * dt))
      // handheld drift
      const a = (shot.hand ?? 0.7) * 0.012
      camera.position.set(pos.x + n(time, 1) * a, pos.y + n(time, 4) * a * 0.7, pos.z + n(time, 7) * a * 0.5)
      camera.lookAt(lookSm.x + n(time * 0.9, 2) * a * 0.6, lookSm.y + n(time * 0.8, 5) * a * 0.5, lookSm.z)
      if (shot.focusPoint) focus.copy(shot.focusPoint)
      else if (shot.focus) shot.focus.headWorld(focus)
    },
    get bokeh() { return shot?.bokeh ?? 1 },
  }
}
