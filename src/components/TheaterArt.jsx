// SVG art for the Theater: characters, backgrounds, props, weather and the parallax camera.
// World space is 1600 x 900 with the ground at y = 800. Characters are drawn facing right around their feet (0, 0).
import { useEffect, useId, useMemo, useRef, useState } from 'react'

export const W = 1600, H = 900, GROUND = 800

// ---------- helpers ----------
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const ch = s => {
    const v = (n >> s) & 255
    return Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)
  }
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}
function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }
export const walkDur = dx => Math.min(2.6, Math.max(0.9, Math.abs(dx) / 420))

// World state at beat bi of scene si (bi = -1: before the first beat).
export function worldAt(ep, si, bi) {
  const sc = ep.scenes[si]
  const cast = {}
  for (const [id, c] of Object.entries(sc.cast || {})) cast[id] = { x: 800, hidden: false, hold: null, ...c }
  let env = { ...sc.env }, props = sc.props || []
  for (let k = 0; k <= bi; k++) {
    const b = sc.beats[k]
    if (b.set) for (const [id, p] of Object.entries(b.set)) cast[id] = { ...(cast[id] || { x: 800 }), ...p }
    if (b.env) env = { ...env, ...b.env }
    if (b.props) props = b.props
  }
  return { cast, env, props, bg: sc.bg }
}

// Camera: { x, z } in world units. 'wide' frames everything; otherwise lean toward the speaker.
export function camFor(beat, world, first, reduced) {
  const c = beat?.cam ?? (first ? 'wide' : null)
  if (reduced || c === 'wide' || !beat) return { x: 800, z: 1 }
  const xs = Object.values(world.cast).filter(p => !p.hidden && p.x > 0 && p.x < W).map(p => p.x)
  const mean = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 800
  const sp = world.cast[beat.s]
  const z = c === 'close' ? 1.3 : typeof c === 'number' ? c : 1.12
  const x = sp && !sp.hidden ? sp.x * 0.55 + mean * 0.45 : mean
  const half = 800 / z
  return { x: Math.min(W - half, Math.max(half, x)), z }
}
const layerStyle = (cam, f) => {
  const z = 1 + (cam.z - 1) * f, sx = (cam.x - 800) * f
  return { transform: `translate(800px, 540px) scale(${z}) translate(${-800 - sx}px, -540px)` }
}

// ---------- characters ----------
const POSE = {
  idle: { r: [-6, -8], l: [6, 8] },
  point: { r: [-84, -6], l: [6, 8] },
  wave: { r: [-150, -30], l: [6, 8] },
  think: { r: [-14, -168], l: [8, 10] },
  facepalm: { r: [-150, -42], l: [6, 8] },
  shrug: { r: [-22, -82], l: [22, 82] },
  read: { r: [-20, -142], l: [6, 8] },
  phone: { r: [-20, -138], l: [6, 8] },
  box: { r: [-30, -2], l: [-18, -4] },
  sad: { r: [2, -2], l: [-2, 2] },
}
const HANDS_FULL = new Set(['box', 'watermelon'])
const EXPR = { surprised: 'surprised', jump: 'surprised', laugh: 'happy', sad: 'sad', think: 'think', facepalm: 'sad', read: 'think' }

function Arm({ side, pose, fill, skin, foreRef, children }) {
  const sx = side === 'r' ? 34 : -34
  const [u, f] = pose
  return (
    <g className="th-ua" style={{ transform: `rotate(${u}deg)`, transformOrigin: `${sx}px -200px` }}>
      <rect x={sx - 9} y={-208} width={18} height={62} rx={9} fill={fill} />
      <g ref={foreRef} className="th-fa" style={{ transform: `rotate(${f}deg)`, transformOrigin: `${sx}px -152px` }}>
        <rect x={sx - 8} y={-160} width={16} height={54} rx={8} fill={fill} />
        <circle cx={sx} cy={-104} r={10} fill={skin} />
        {children}
      </g>
    </g>
  )
}

function Hair({ look, part }) {
  const h = look.hair
  if (look.hairStyle === 'bob') return part === 'back'
    ? <path d="M-50 -258 C-62 -334 68 -338 58 -258 L60 -212 Q46 -204 36 -216 L-28 -216 Q-44 -204 -56 -212 Z" fill={h} />
    : <path d="M-44 -258 C-52 -326 62 -330 52 -262 C44 -290 22 -298 6 -290 C-10 -298 -32 -290 -44 -258 Z" fill={h} />
  if (look.hairStyle === 'ponytail') return part === 'back'
    ? <g className="th-pony"><path d="M-36 -296 C-92 -296 -98 -222 -72 -194 C-64 -232 -60 -262 -32 -276 Z" fill={h} /><circle cx={-40} cy={-288} r={7} fill="#e8574a" /></g>
    : <path d="M-44 -258 C-50 -328 60 -332 52 -262 C40 -294 14 -302 -6 -294 C-24 -290 -38 -278 -44 -258 Z" fill={h} />
  if (look.hairStyle === 'side') return part === 'back' ? null : (
    <g fill={h}>
      <path d="M-46 -256 C-54 -306 -20 -320 10 -318 C42 -316 58 -296 52 -262 C46 -282 30 -292 12 -292 L2 -302 C-16 -294 -38 -282 -46 -256 Z" />
      <rect x={-46} y={-270} width={9} height={24} rx={4} />
    </g>
  )
  return part === 'back' ? null : (
    <g fill={h}>
      <path d="M-46 -260 C-54 -322 58 -334 52 -266 C50 -284 40 -292 30 -294 C10 -304 -18 -300 -32 -290 C-40 -284 -44 -276 -46 -260 Z" />
      <path d="M-6 -312 q14 -16 32 -4 q-14 0 -24 10 Z" />
    </g>
  )
}

function Top({ look }) {
  const t = look.top, d = shade(t, -0.18)
  return (
    <g>
      <path d="M-44 -112 C-48 -160 -46 -198 -32 -208 Q0 -218 32 -208 C46 -198 48 -160 44 -112 Q0 -100 -44 -112 Z" fill={t} />
      {look.topStyle === 'sweater' && <><ellipse cx={2} cy={-207} rx={17} ry={6} fill={d} /><path d="M-42 -118 Q0 -106 42 -118" stroke={d} strokeWidth={6} fill="none" strokeLinecap="round" /></>}
      {look.topStyle === 'cardigan' && <><path d="M-12 -210 L2 -168 L16 -210 Z" fill="#f2ede2" /><path d="M2 -168 L2 -108" stroke={d} strokeWidth={3} />{[-156, -138, -120].map(y => <circle key={y} cx={9} cy={y} r={3} fill={d} />)}</>}
      {look.topStyle === 'tshirt' && <><path d="M-12 -210 Q2 -196 16 -210" stroke={d} strokeWidth={4} fill="none" /><circle cx={8} cy={-160} r={13} fill="#fff" opacity={0.55} /><circle cx={8} cy={-160} r={6} fill={d} opacity={0.5} /></>}
      {look.topStyle === 'hoodie' && <><path d="M-26 -214 Q2 -196 30 -214 Q30 -200 2 -194 Q-26 -200 -26 -214 Z" fill={d} /><path d="M-8 -196 v20 M12 -196 v20" stroke="#f4f1ea" strokeWidth={3} strokeLinecap="round" /><path d="M-24 -150 h52 l6 30 h-64 Z" fill={d} opacity={0.6} /></>}
    </g>
  )
}

function HandProp({ type }) {
  if (type === 'phone') return <g><rect x={25} y={-128} width={20} height={34} rx={4} fill="#2d3340" /><rect x={27.5} y={-124} width={15} height={25} rx={2} fill="#9fd3f5" /><circle cx={35} cy={-104} r={9} fill="none" /></g>
  if (type === 'note') return <g transform="rotate(-8 46 -116)"><rect x={30} y={-136} width={40} height={30} rx={3} fill="#fffdf6" stroke="#e0d5bf" strokeWidth={1.5} /><path d="M36 -126 h26 M36 -119 h22 M36 -112 h14" stroke="#9aa6b8" strokeWidth={2} strokeLinecap="round" /></g>
  if (type === 'basket') return <Basket x={34} y={-104} s={0.9} hanging />
  return null
}
function BodyProp({ type }) {
  if (type === 'box') return <CardBox x={38} y={-112} s={0.8} held />
  if (type === 'watermelon') return <Melon x={38} y={-152} r={40} />
  return null
}

export function Character({ c, st, talking, action, actKey, idx, facingAuto, reduced }) {
  const { look } = c
  const prevX = useRef(st.x)
  const [walk, setWalk] = useState(null)
  const body = useRef(), head = useRef(), fore = useRef()
  const dx = st.x - prevX.current
  const dur = walk?.dur ?? (dx ? walkDur(dx) : 0.6)
  useEffect(() => {
    const d = st.x - prevX.current
    prevX.current = st.x
    if (!d) return
    const w = { dir: Math.sign(d), dur: walkDur(d) }
    setWalk(w)
    const t = setTimeout(() => setWalk(null), w.dur * 1000)
    return () => clearTimeout(t)
  }, [st.x])

  const moving = walk || dx
  const facing = moving ? (walk?.dir ?? Math.sign(dx)) : (st.facing ?? facingAuto ?? 1)
  const full = HANDS_FULL.has(st.hold)
  let pose = 'idle'
  if (full) pose = 'box'
  else if (action && POSE[action] && !moving) pose = action
  else if (st.hold === 'phone') pose = 'phone'
  else if (st.hold === 'note') pose = 'read'
  const P = POSE[pose]
  const expr = (action && EXPR[action]) || ''

  useEffect(() => {
    if (!action || reduced) return
    const anims = []
    const A = (el, kf, o) => { if (el) anims.push(el.animate(kf, { duration: 600, easing: 'cubic-bezier(.3,.7,.3,1)', ...o })) }
    const ty = v => ({ transform: `translateY(${v}px)` })
    const rot = v => ({ transform: `rotate(${v}deg)` })
    if (action === 'surprised') A(body.current, [ty(0), { ...ty(-22), offset: 0.35 }, ty(0)], { duration: 520 })
    if (action === 'jump') A(body.current, [ty(0), ty(-30), ty(0), ty(-18), ty(0)], { duration: 900 })
    if (action === 'nod') A(head.current, [rot(0), rot(9), rot(0), rot(7), rot(0)], { duration: 950, delay: 150 })
    if (action === 'laugh') { A(body.current, [ty(0), ty(-6), ty(0), ty(-6), ty(0), ty(-4), ty(0)], { duration: 1000 }); A(head.current, [rot(0), rot(-7), rot(3), rot(-5), rot(0)], { duration: 1000 }) }
    if (action === 'shrug') A(head.current, [rot(0), { ...rot(-9), offset: 0.35 }, { ...rot(-9), offset: 0.7 }, rot(0)], { duration: 1400 })
    if (action === 'wave' && !full) A(fore.current, [-30, -6, -52, -6, -52, -30].map(rot), { duration: 1500, delay: 380, easing: 'ease-in-out' })
    return () => anims.forEach(a => a.cancel())
  }, [actKey])

  const skin = look.skin, skinD = shade(skin, -0.12)
  const brow = look.hairStyle === 'side' ? '#8d8780' : shade(look.hair, 0.05)
  const cls = ['th-ch', talking && 'talking', moving && 'walking', full && 'full', expr && `expr-${expr}`, st.hidden && 'hidden'].filter(Boolean).join(' ')
  return (
    <g className={cls} style={{ transform: `translate(${st.x}px, ${GROUND}px) scale(${look.height || 1})`, transition: `transform ${dur}s cubic-bezier(.45,.05,.4,1), opacity .5s`, '--i': idx }}>
      <ellipse cx={0} cy={0} rx={58} ry={10} fill="rgba(40,30,25,.16)" />
      <g className="th-flip" style={{ transform: `scaleX(${facing})` }}>
        <g ref={body}>
          <g className="th-bob">
            <g className="th-leg th-leg-l"><rect x={-27} y={-120} width={22} height={114} rx={10} fill={look.bottom} /><ellipse cx={-12} cy={-7} rx={19} ry={9} fill={look.shoes} /></g>
            <g className="th-leg th-leg-r"><rect x={5} y={-120} width={22} height={114} rx={10} fill={shade(look.bottom, -0.1)} /><ellipse cx={20} cy={-7} rx={19} ry={9} fill={shade(look.shoes, -0.06)} /></g>
            <g className="th-arm-l"><Arm side="l" pose={P.l} fill={shade(look.top, -0.14)} skin={skinD} /></g>
            <Top look={look} />
            <rect x={-8} y={-226} width={18} height={24} rx={6} fill={skinD} />
            <g ref={head} className="th-headact">
              <g className="th-headpose">
                <g className="th-headtalk">
                  <Hair look={look} part="back" />
                  <circle cx={-41} cy={-262} r={9} fill={skinD} />
                  <circle cx={4} cy={-266} r={46} fill={skin} />
                  <Hair look={look} part="front" />
                  <g className="th-eyes" style={{ animationDelay: `${(idx * 1.7) % 4}s` }}>
                    <g className="th-eyes-open"><ellipse cx={-10} cy={-264} rx={5.2} ry={6.6} fill="#2b2228" /><ellipse cx={24} cy={-264} rx={5.2} ry={6.6} fill="#2b2228" /><circle cx={-8.5} cy={-266.5} r={1.8} fill="#fff" /><circle cx={25.5} cy={-266.5} r={1.8} fill="#fff" /></g>
                    <g className="th-eyes-happy" stroke="#2b2228" strokeWidth={3.5} fill="none" strokeLinecap="round"><path d="M-16 -262 q6 -8 12 0" /><path d="M18 -262 q6 -8 12 0" /></g>
                  </g>
                  <g className="th-brows" stroke={brow} strokeWidth={3.6} fill="none" strokeLinecap="round"><path className="th-brow-l" d="M-18 -283 q8 -5 16 0" /><path className="th-brow-r" d="M16 -283 q8 -5 16 0" /></g>
                  {look.glasses && <g stroke="#3b3436" strokeWidth={3} fill="rgba(255,255,255,.18)"><circle cx={-10} cy={-264} r={13} /><circle cx={24} cy={-264} r={13} /><path d="M3 -266 q4 -3 8 0 M-23 -267 L-40 -271" fill="none" /></g>}
                  <ellipse cx={-22} cy={-246} rx={8} ry={4.5} fill="#f2978a" opacity={0.42} />
                  <ellipse cx={36} cy={-246} rx={7} ry={4.5} fill="#f2978a" opacity={0.42} />
                  <path d="M10 -257 q5 6 -2 8" stroke={skinD} strokeWidth={2.6} fill="none" strokeLinecap="round" />
                  <path className="th-m-smile" d="M0 -240 q8 7 16 0" stroke="#6b3434" strokeWidth={3.5} fill="none" strokeLinecap="round" />
                  <ellipse className="th-m-o" cx={8} cy={-238} rx={5} ry={6} fill="#6b3434" />
                  <g className="th-m-talk"><ellipse cx={8} cy={-238} rx={8.5} ry={6.5} fill="#6b3434" /><ellipse cx={8} cy={-235} rx={5} ry={2.6} fill="#e0787a" /></g>
                </g>
              </g>
            </g>
            <BodyProp type={st.hold} />
            <g className="th-arm-r"><Arm side="r" pose={P.r} fill={look.top} skin={skin} foreRef={fore}><HandProp type={st.hold} /></Arm></g>
          </g>
        </g>
      </g>
    </g>
  )
}

// ---------- props ----------
function CardBox({ x, y, s = 1, open, held }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {open && <><path d="M-66 -96 L-96 -128 L-34 -118 L-6 -96 Z" fill="#c4904f" /><path d="M66 -96 L98 -126 L36 -120 L6 -96 Z" fill="#b98345" /></>}
      <rect x={-66} y={-100} width={132} height={100} rx={6} fill="#d6a66d" />
      {!open && <rect x={-66} y={-100} width={132} height={16} rx={4} fill="#c79358" />}
      {!open && <rect x={-9} y={-100} width={18} height={100} fill="#ecd2a6" opacity={0.75} />}
      {open && <><rect x={-56} y={-104} width={112} height={16} rx={5} fill="#f6f1e6" />{[-38, -14, 10, 34].map(d => <path key={d} d={`M${d - 10} -98 q10 -16 20 0 Z`} fill="#fff8ea" stroke="#e8dcc3" strokeWidth={1.5} />)}</>}
      <rect x={20} y={-62} width={36} height={24} rx={3} fill="#fffaf0" opacity={0.85} transform="rotate(-4 38 -50)" />
      <path d="M26 -54 h22 M26 -47 h14" stroke="#8b95a8" strokeWidth={2} opacity={0.5} />
      <ellipse cx={-30} cy={-36} rx={22} ry={14} fill="#b9813f" opacity={0.45} />
      <ellipse cx={28} cy={-18} rx={14} ry={9} fill="#b9813f" opacity={0.35} />
      {!held && <ellipse cx={0} cy={2} rx={74} ry={8} fill="rgba(40,30,25,.14)" />}
    </g>
  )
}
function Melon({ x, y, r = 40, ground }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {ground && <ellipse cx={0} cy={r * 0.7} rx={r * 1.1} ry={7} fill="rgba(40,30,25,.15)" />}
      <ellipse cx={0} cy={0} rx={r * 1.05} ry={r * (ground ? 0.78 : 1)} fill="#3f9a57" />
      {[-0.55, 0, 0.55].map(k => <path key={k} d={`M${k * r} ${-r * 0.9} Q${k * r + r * 0.25} 0 ${k * r} ${r * 0.9}`} stroke="#2c7a43" strokeWidth={6} fill="none" opacity={0.8} />)}
      <ellipse cx={-r * 0.35} cy={-r * 0.45} rx={r * 0.25} ry={r * 0.12} fill="#fff" opacity={0.25} />
    </g>
  )
}
function Basket({ x, y, s = 1, hanging }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {!hanging && <ellipse cx={0} cy={2} rx={40} ry={7} fill="rgba(40,30,25,.15)" />}
      <path d={hanging ? 'M-22 4 Q0 -32 22 4' : 'M-26 -38 Q0 -80 26 -38'} stroke="#a8713e" strokeWidth={5} fill="none" />
      <g transform={hanging ? 'translate(0 40)' : ''}>
        <path d="M-34 -38 L34 -38 L27 0 L-27 0 Z" fill="#d39a5b" />
        <path d="M-32 -26 H32 M-30 -13 H30" stroke="#b7803f" strokeWidth={3} />
        <path d="M-24 -38 L-18 -48 L-6 -38 Z M4 -38 L14 -50 L22 -38 Z" fill="#e65b4f" />
      </g>
    </g>
  )
}
function FloorProp({ p, u }) {
  if (p.type === 'box') return <CardBox x={p.x} y={GROUND} s={1} open={p.open} />
  if (p.type === 'watermelon') return <Melon x={p.x} y={GROUND - 26} r={34} ground />
  if (p.type === 'basket') return <Basket x={p.x} y={GROUND} s={1.1} />
  if (p.type === 'blanket') return (
    <g><path d={`M${p.x - 190} ${GROUND + 4} L${p.x + 170} ${GROUND + 4} L${p.x + 210} ${GROUND + 44} L${p.x - 220} ${GROUND + 44} Z`} fill={`url(#${u}check)`} />
      <path d={`M${p.x - 220} ${GROUND + 44} L${p.x + 210} ${GROUND + 44}`} stroke="#c9453b" strokeWidth={4} /></g>
  )
  return null
}

// ---------- weather & sky ----------
function Rain({ on, splashes }) {
  const drops = useMemo(() => {
    const r = seeded(7)
    return Array.from({ length: 90 }, () => ({ x: r() * 1800, y: r() * 860, len: 28 + r() * 26, d: 0.5 + r() * 0.35, delay: -r() * 1.2, o: 0.35 + r() * 0.4 }))
  }, [])
  const sp = useMemo(() => {
    const r = seeded(3)
    return Array.from({ length: 22 }, () => ({ x: r() * 1600, y: 820 + r() * 70, delay: -r() * 1 }))
  }, [])
  return (
    <g className={`th-rain ${on ? 'on' : ''}`} pointerEvents="none">
      {drops.map((d, k) => <line key={k} x1={d.x} y1={d.y} x2={d.x - 9} y2={d.y + d.len} stroke="#e8f1f8" strokeWidth={2.4} strokeLinecap="round" opacity={d.o} style={{ animationDuration: `${d.d}s`, animationDelay: `${d.delay}s`, '--y': d.y }} />)}
      {splashes && sp.map((s, k) => <ellipse key={k} className="th-splash" cx={s.x} cy={s.y} rx={14} ry={3.5} fill="none" stroke="#eef5fa" strokeWidth={2} style={{ animationDelay: `${s.delay}s` }} />)}
    </g>
  )
}
function Cloud({ x, y, s, dark, k }) {
  return (
    <g className="th-cloud" style={{ animationDelay: `${-k * 5}s` }}>
      <g transform={`translate(${x} ${y}) scale(${s})`} className="th-cloud-fill" style={{ fill: dark ? '#9aa6b3' : '#ffffff' }}>
        <ellipse cx={0} cy={0} rx={96} ry={32} /><circle cx={-34} cy={-18} r={36} /><circle cx={22} cy={-30} r={46} /><circle cx={62} cy={-8} r={28} />
      </g>
    </g>
  )
}
function Sky({ u, env, sun = [1310, 170] }) {
  const w = env.weather || 'clear'
  const rb = ['#ef6f6c', '#f4a259', '#f6d55c', '#7cc68d', '#6aa9e0', '#9c82d6']
  return (
    <g>
      <rect x={-500} y={-300} width={2600} height={1400} fill={`url(#${u}sky)`} />
      <rect x={-500} y={-300} width={2600} height={1400} fill={`url(#${u}skygrey)`} className="th-fade" style={{ opacity: w === 'rain' ? 1 : w === 'cloudy' ? 0.45 : 0 }} />
      <g className="th-fade" style={{ opacity: w === 'rain' ? 0 : w === 'cloudy' ? 0.55 : 1 }}>
        <circle cx={sun[0]} cy={sun[1]} r={150} fill={`url(#${u}sunglow)`} />
        <circle cx={sun[0]} cy={sun[1]} r={58} fill="#ffd66b" />
      </g>
      <g className="th-fade" style={{ opacity: env.rainbow ? 0.75 : 0 }}>
        {rb.map((c, k) => { const r = 600 - k * 15; return <path key={c} d={`M${1120 - r} 860 A${r} ${r} 0 0 1 ${1120 + r} 860`} stroke={c} strokeWidth={16} fill="none" /> })}
      </g>
      {[[180, 150, 1], [640, 90, 0.75], [1080, 230, 1.1], [1520, 120, 0.9]].map(([x, y, s], k) => <Cloud key={k} k={k} x={x} y={y} s={s} dark={w === 'rain'} />)}
      <g className="th-fade" style={{ opacity: w === 'rain' ? 1 : 0 }}>
        {[[100, 60, 1.6], [520, 30, 1.9], [980, 70, 1.7], [1420, 40, 1.8]].map(([x, y, s], k) => <Cloud key={k} k={k + 4} x={x} y={y} s={s} dark />)}
      </g>
    </g>
  )
}

// ---------- backgrounds: { under: [[factor, el]], over: [[factor, el]], rainBehind } ----------
const HALL = {
  cream: { wall: '#f4e5d1', wain: '#e7d0b4', trim: '#fbf4ea', door: '#8fb1c7', doorD: '#6f93ab', floor: '#d6bd9d', line: '#c9ad8a' },
  mint: { wall: '#deebe3', wain: '#c6dccf', trim: '#f5faf7', door: '#e2a57d', doorD: '#c48460', floor: '#d0c4b1', line: '#c0b39e' },
}
function Door({ d, open, C }) {
  const { x, label } = d
  return (
    <g>
      <rect x={x - 96} y={452} width={192} height={348} rx={6} fill={C.trim} />
      <rect x={x - 82} y={466} width={164} height={334} fill={open ? '#ffe2ad' : C.door} rx={3} />
      {open ? (
        <><rect x={x - 82} y={466} width={164} height={334} fill="url(#th-doorlight)" opacity={0.6} />
          <path d={`M${x - 82} 466 L${x - 40} 482 L${x - 40} 788 L${x - 82} 800 Z`} fill={C.doorD} /></>
      ) : (
        <><rect x={x - 62} y={490} width={124} height={120} rx={5} fill="none" stroke={C.doorD} strokeWidth={4} opacity={0.5} />
          <rect x={x - 62} y={634} width={124} height={140} rx={5} fill="none" stroke={C.doorD} strokeWidth={4} opacity={0.5} />
          <circle cx={x + 58} cy={640} r={8} fill="#e9d9a8" stroke="#bfa96a" strokeWidth={2} /></>
      )}
      <rect x={x - 34} y={414} width={68} height={28} rx={6} fill="#fffaf2" stroke={C.line} strokeWidth={2} />
      <text x={x} y={434} textAnchor="middle" fontSize={18} fontWeight={700} fill="#5b4a3a" fontFamily="ui-sans-serif, system-ui">{label}</text>
    </g>
  )
}
function Lamp({ x }) {
  return <g><circle cx={x} cy={70} r={190} fill="url(#th-glow)" /><path d={`M${x - 34} 56 Q${x} 92 ${x + 34} 56 Z`} fill="#fff7e2" /><rect x={x - 40} y={44} width={80} height={14} rx={6} fill="#efe4d0" /></g>
}
function hall(env, u) {
  const C = HALL[env.wall] || HALL.cream
  const under = [
    [0.9, (
      <g>
        <rect x={-500} y={-300} width={2600} height={1200} fill={C.wall} />
        <rect x={-500} y={-300} width={2600} height={350} fill={C.trim} />
        <rect x={-500} y={44} width={2600} height={8} fill={C.line} opacity={0.5} />
        <rect x={-500} y={600} width={2600} height={200} fill={C.wain} />
        <rect x={-500} y={594} width={2600} height={10} rx={3} fill={C.trim} />
        {env.window != null && (
          <g>
            <rect x={env.window - 116} y={244} width={232} height={232} rx={8} fill={C.trim} />
            <rect x={env.window - 102} y={258} width={204} height={204} fill={`url(#${u}winsky)`} />
            <path d={`M${env.window - 102} 462 v-50 h30 v-30 h26 v44 h22 v-70 h34 v56 h24 v-30 h28 v80 Z`} fill="#b3cddb" />
            <rect x={env.window - 3} y={258} width={6} height={204} fill={C.trim} /><rect x={env.window - 102} y={357} width={204} height={6} fill={C.trim} />
            {[[-60, 290], [40, 320], [-20, 400], [70, 410]].map(([dx, y], k) => <ellipse key={k} cx={env.window + dx} cy={y} rx={3} ry={4.5} fill="#fff" opacity={0.7} />)}
          </g>
        )}
        {env.lift && (
          <g>
            <rect x={1420} y={460} width={230} height={340} rx={6} fill="#b9c4c9" />
            <rect x={1436} y={476} width={198} height={324} fill="#d4dde1" /><rect x={1533} y={476} width={4} height={324} fill="#a7b3b9" />
            <rect x={1500} y={420} width={70} height={30} rx={6} fill="#2f3a40" /><text x={1535} y={441} textAnchor="middle" fontSize={18} fontWeight={700} fill="#ffb347" fontFamily="ui-monospace, monospace">8</text>
            <rect x={1388} y={620} width={20} height={44} rx={6} fill="#c8d0d4" /><circle cx={1398} cy={642} r={5} fill="#ffb347" />
          </g>
        )}
        {(env.doors || []).map(d => <Door key={d.label} d={d} open={d.open || env.open === d.label} C={C} />)}
        {[200, 800, 1400].map(x => <Lamp key={x} x={x} />)}
      </g>
    )],
    [1, (
      <g>
        <rect x={-500} y={784} width={2600} height={16} fill={C.trim} />
        <rect x={-500} y={800} width={2600} height={400} fill={C.floor} />
        {Array.from({ length: 14 }, (_, k) => <path key={k} d={`M${-400 + k * 180} 800 L${-520 + k * 200} 1000`} stroke={C.line} strokeWidth={2} opacity={0.5} />)}
        <path d="M-500 860 H2100" stroke={C.line} strokeWidth={2} opacity={0.4} />
        {(env.doors || []).map(d => <rect key={d.label} x={d.x - 72} y={804} width={144} height={20} rx={8} fill="#b87a60" opacity={0.75} />)}
      </g>
    )],
  ]
  const px = env.wall === 'mint' ? 70 : 1560
  const over = [[1.35, (
    <g>
      <path d={`M${px - 60} 820 L${px + 60} 820 L${px + 48} 930 L${px - 48} 930 Z`} fill="#d97c5b" />
      {[[-40, -30, -30], [30, -40, 25], [0, -70, 0], [-60, -10, -55], [60, -14, 50]].map(([dx, dy, r], k) => (
        <ellipse key={k} cx={px + dx} cy={790 + dy} rx={26} ry={70} fill={k % 2 ? '#4f9a68' : '#5fae76'} transform={`rotate(${r} ${px + dx} ${790 + dy + 50})`} />
      ))}
    </g>
  )]]
  return { under, over }
}

function home() {
  const under = [
    [0.85, (
      <g>
        <rect x={-500} y={-300} width={2600} height={1200} fill="#f1d2b2" />
        <rect x={-500} y={560} width={2600} height={240} fill="#e9c39f" />
        <g>
          <rect x={1104} y={196} width={300} height={330} rx={8} fill="#fbeee0" />
          <rect x={1120} y={212} width={268} height={298} fill="url(#th-night)" />
          <circle cx={1320} cy={280} r={28} fill="#fdf1c7" /><circle cx={1332} cy={272} r={24} fill="#2a3a63" />
          {[[1160, 250], [1210, 300], [1260, 236], [1180, 380], [1360, 360], [1240, 420]].map(([x, y], k) => <circle key={k} className="th-twinkle" style={{ animationDelay: `${k * 0.6}s` }} cx={x} cy={y} r={2.4} fill="#fff" />)}
          <path d="M1120 510 v-60 h40 v-40 h30 v60 h26 v-90 h40 v70 h30 v-40 h34 v60 h20 v40 Z" fill="#1d2945" />
          {[[1135, 470], [1200, 440], [1260, 470], [1300, 450], [1340, 480]].map(([x, y], k) => <rect key={k} x={x} y={y} width={6} height={8} fill="#ffd27a" opacity={0.8} />)}
          <rect x={1252} y={212} width={4} height={298} fill="#fbeee0" />
          <path d="M1090 186 h330 v24 h-330 Z" fill="#c9785d" />
          <path d="M1092 208 C1120 300 1100 420 1120 540 L1086 540 Z" fill="#d98b6a" /><path d="M1418 208 C1390 300 1410 420 1390 540 L1424 540 Z" fill="#d98b6a" />
        </g>
        <g transform="translate(330 330)">
          <rect x={-70} y={-80} width={140} height={160} rx={6} fill="#fbeee0" stroke="#c9a27c" strokeWidth={6} />
          <rect x={-34} y={-34} width={68} height={68} fill="#d9473b" transform="rotate(45)" />
          <text x={0} y={14} textAnchor="middle" fontSize={44} fill="#ffe4a3" fontFamily="var(--zh)">福</text>
        </g>
        <g><rect x={-40} y={440} width={220} height={14} rx={5} fill="#b07a52" /><path d="M20 440 q-10 -60 30 -80 q10 40 -10 80 Z M60 440 q0 -50 40 -60 q0 40 -20 60 Z" fill="#6aa877" /><rect x={10} y={410} width={56} height={30} rx={6} fill="#e9a07c" /></g>
        <line x1={800} y1={-300} x2={800} y2={200} stroke="#7a5a44" strokeWidth={3} />
        <circle cx={800} cy={260} r={330} fill="url(#th-warm)" className="th-lamp" />
        <path d="M730 250 Q800 170 870 250 Z" fill="#f6b25e" /><ellipse cx={800} cy={250} rx={70} ry={10} fill="#ffe1a0" />
      </g>
    )],
    [1, (
      <g>
        <rect x={-500} y={790} width={2600} height={400} fill="#c4956c" />
        {Array.from({ length: 6 }, (_, k) => <path key={k} d={`M-500 ${820 + k * 22} H2100`} stroke="#b0835d" strokeWidth={2} opacity={0.5} />)}
      </g>
    )],
  ]
  const over = [[1, (
    <g>
      <ellipse cx={800} cy={706} rx={330} ry={44} fill="#a8683f" />
      <path d="M470 700 Q800 760 1130 700 L1150 920 L450 920 Z" fill="#fbeee0" />
      <path d="M470 700 Q800 760 1130 700" stroke="#e8cfb1" strokeWidth={6} fill="none" />
      {[520, 610, 700, 790, 880, 970, 1060].map(x => <circle key={x} cx={x} cy={770 + Math.abs(x - 800) / 12} r={6} fill="#e39b7c" opacity={0.6} />)}
      <ellipse cx={800} cy={690} rx={120} ry={22} fill="#fff" stroke="#d9e3ea" strokeWidth={3} />
      {[[-70, 0], [-35, -6], [0, -8], [35, -6], [70, 0], [-50, 8], [-15, 6], [20, 6], [55, 8]].map(([dx, dy], k) => (
        <path key={k} d={`M${800 + dx - 16} ${684 + dy} q16 -22 32 0 Z`} fill="#fff8ea" stroke="#e8dcc3" strokeWidth={1.5} />
      ))}
      <g className="th-steam" stroke="#fff" strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.6}>
        <path d="M770 650 q-12 -20 0 -40 q12 -20 0 -40" /><path d="M810 645 q-12 -20 0 -40 q12 -20 0 -40" /><path d="M846 652 q-12 -20 0 -40 q12 -20 0 -40" />
      </g>
      {[620, 980].map(x => <g key={x}><ellipse cx={x} cy={698} rx={36} ry={10} fill="#5e8fb8" /><path d={`M${x - 36} 698 q36 34 72 0 Z`} fill="#7aa7cd" /><path d={`M${x + 10} 690 L${x + 60} 668 M${x + 16} 694 L${x + 66} 674`} stroke="#8a5a3b" strokeWidth={3} strokeLinecap="round" /></g>)}
    </g>
  )]]
  return { under, over }
}

function Tree({ x, s = 1, c1 = '#5fa86d', c2 = '#74bb7f' }) {
  return (
    <g transform={`translate(${x} 800) scale(${s})`}>
      <path d="M-24 0 C-18 -100 -30 -200 -10 -330 L14 -330 C24 -200 18 -100 30 0 Z" fill="#8a6345" />
      <path d="M2 -250 L70 -320 M0 -200 L-60 -270" stroke="#8a6345" strokeWidth={14} strokeLinecap="round" />
      {[[-140, -380, 110, c1], [10, -450, 140, c1], [150, -380, 115, c1], [-40, -320, 100, c2], [80, -310, 95, c2], [-60, -470, 80, c2]].map(([dx, dy, r, c], k) => <circle key={k} cx={dx} cy={dy} r={r} fill={c} />)}
    </g>
  )
}
function Tufts({ xs }) {
  return xs.map((x, k) => (
    <g key={k} transform={`translate(${x} 905)`}>
      <path d="M-30 0 Q-24 -50 -12 -70 Q-14 -30 -4 0 Z M-6 0 Q0 -60 10 -86 Q10 -40 12 0 Z M8 0 Q24 -46 40 -60 Q28 -30 30 0 Z" fill={k % 2 ? '#5d9e5a' : '#6db065'} />
      {k % 2 === 0 && <><circle cx={-16} cy={-60} r={8} fill="#f6d55c" /><circle cx={30} cy={-50} r={7} fill="#f4a6b7" /></>}
    </g>
  ))
}
function park(env, u) {
  const under = [
    [0, <Sky u={u} env={env} />],
    [0.3, (
      <g>
        <path d="M-500 600 C-200 520 0 560 200 540 C420 500 560 580 800 560 C1050 530 1200 480 1400 520 C1600 560 1800 500 2100 540 L2100 900 L-500 900 Z" fill="#b6dbb0" />
        <path d="M-500 660 C-100 600 300 650 700 620 C1100 590 1500 650 2100 610 L2100 900 L-500 900 Z" fill="#9fcf9a" />
      </g>
    )],
    [0.65, (
      <g>
        {[-260, -60, 160, 380, 600, 1240, 1460, 1680, 1880].map((x, k) => <Tree key={x} x={x} s={0.42 + (k % 3) * 0.05} c1="#7fbf86" c2="#8fca93" />)}
        {[480, 1120].map(x => <g key={x}><rect x={x - 3} y={560} width={6} height={240} fill="#5c6670" /><circle cx={x} cy={556} r={12} fill="#fff4d6" stroke="#5c6670" strokeWidth={4} /></g>)}
      </g>
    )],
    [1, (
      <g>
        <rect x={-500} y={770} width={2600} height={400} fill={`url(#${u}grass)`} />
        <path d="M-500 900 C200 830 600 812 900 808 C1300 800 1700 790 2100 795 L2100 822 C1600 826 1200 838 900 850 C600 866 300 900 -500 980 Z" fill="#efe3c6" opacity={0.75} />
        <Tree x={env.tree ?? 1290} s={1} />
      </g>
    )],
  ]
  const over = [[1.35, <g><Tufts xs={[-40, 200, 460, 1160, 1420, 1660]} /></g>]]
  return { under, over }
}

function pavilion(env, u) {
  const red = '#b2433a', redD = '#8f362d'
  const under = [
    [0, <Sky u={u} env={env} sun={[1250, 190]} />],
    [0.3, (
      <g>
        <path d="M-500 560 C-200 470 100 520 300 500 C500 470 700 530 900 520 C1150 500 1350 450 1600 500 C1800 530 2000 490 2100 510 L2100 620 L-500 620 Z" fill="#b9d6c6" />
        <g fill="#9dbfae"><rect x={364} y={430} width={32} height={80} /><path d="M350 440 h60 l-10 -14 h-40 Z M354 410 h52 l-9 -14 h-34 Z M358 380 h44 l-8 -12 h-28 Z" /><rect x={378} y={350} width={4} height={20} /></g>
        <rect x={-500} y={600} width={2600} height={400} fill={`url(#${u}lake)`} />
        {[[200, 660], [700, 690], [1150, 650], [1500, 700], [400, 740], [1000, 760]].map(([x, y], k) => <path key={k} className="th-shimmer" style={{ animationDelay: `${k * 0.7}s` }} d={`M${x - 40} ${y} h80`} stroke="#fff" strokeWidth={3} strokeLinecap="round" opacity={0.5} />)}
      </g>
    )],
    [0.6, (
      <g>
        <path d="M60 -200 C80 0 120 200 150 640" stroke="#7a5b43" strokeWidth={22} fill="none" />
        {Array.from({ length: 9 }, (_, k) => <path key={k} className="th-willow" style={{ animationDelay: `${-k * 0.5}s` }} d={`M${60 + k * 28} ${-60 + k * 30} q${10 + k * 3} 200 ${-6 + k * 2} ${380 - k * 10}`} stroke={k % 2 ? '#79b37c' : '#8cc28c'} strokeWidth={9} fill="none" strokeLinecap="round" />)}
        {[[560, 720], [1240, 700], [1560, 740], [880, 770]].map(([x, y], k) => <g key={k}><ellipse cx={x} cy={y} rx={46} ry={13} fill="#6aa86e" /><path d={`M${x} ${y} l20 -6 v12 Z`} fill="#a9cfe0" /></g>)}
        <g transform="translate(1250 690)"><path d="M0 0 C-10 -30 10 -46 0 -60 C-10 -46 -18 -30 0 0 Z" fill="#f4a6b7" /></g>
      </g>
    )],
    [1, (
      <g>
        <rect x={-500} y={796} width={2600} height={400} fill="#cfc6b8" />
        <rect x={-500} y={790} width={2600} height={12} fill="#b8ad9c" />
        {Array.from({ length: 12 }, (_, k) => <path key={k} d={`M${-300 + k * 200} 802 L${-360 + k * 220} 1000`} stroke="#b8ad9c" strokeWidth={2} />)}
        {[420, 1180].map(x => <rect key={x} x={x - 16} y={290} width={32} height={500} fill={redD} />)}
        <rect x={230} y={690} width={1140} height={14} rx={4} fill={red} />
        <rect x={230} y={740} width={1140} height={10} rx={3} fill={redD} />
        {Array.from({ length: 20 }, (_, k) => <rect key={k} x={250 + k * 56} y={704} width={8} height={86} fill={redD} />)}
      </g>
    )],
  ]
  const over = [
    [1, (
      <g>
        {[230, 1370].map(x => <g key={x}><rect x={x - 24} y={280} width={48} height={520} fill={red} /><rect x={x - 32} y={770} width={64} height={30} rx={4} fill="#9b9183" /></g>)}
        <rect x={180} y={286} width={1240} height={30} fill={redD} />
        <path d="M120 240 Q240 274 340 274 L1260 274 Q1360 274 1480 240 L1480 256 Q1360 294 1260 294 L340 294 Q240 294 120 256 Z" fill={red} />
        <path d="M30 196 Q180 262 340 262 L1260 262 Q1420 262 1570 196 Q1420 222 1300 164 Q1050 42 800 30 Q550 42 300 164 Q180 222 30 196 Z" fill="#4d5b5e" />
        <clipPath id={`${u}roof`}><path d="M30 196 Q180 262 340 262 L1260 262 Q1420 262 1570 196 Q1420 222 1300 164 Q1050 42 800 30 Q550 42 300 164 Q180 222 30 196 Z" /></clipPath>
        <g clipPath={`url(#${u}roof)`}>
          {Array.from({ length: 22 }, (_, k) => { const x = 240 + k * 54; return <path key={k} d={`M${x} 262 Q${x + (x - 800) * 0.12} 150 ${800 + (x - 800) * 0.55} 50`} stroke="#3e4a4d" strokeWidth={4} fill="none" opacity={0.6} /> })}
        </g>
        <path d="M560 46 Q800 18 1040 46" stroke="#3e4a4d" strokeWidth={14} strokeLinecap="round" fill="none" />
        <circle cx={800} cy={14} r={16} fill="#d9a441" />
        {[520, 1080].map((x, k) => (
          <g key={x} className="th-lantern" style={{ transformOrigin: `${x}px 294px`, animationDelay: `${-k * 1.3}s` }}>
            <line x1={x} y1={294} x2={x} y2={330} stroke="#5a3b2e" strokeWidth={3} />
            <ellipse cx={x} cy={370} rx={34} ry={42} fill="#e0473b" /><path d={`M${x - 14} 330 Q${x - 26} 370 ${x - 14} 410 M${x + 14} 330 Q${x + 26} 370 ${x + 14} 410`} stroke="#b8352b" strokeWidth={3} fill="none" />
            <rect x={x - 16} y={326} width={32} height={8} rx={2} fill="#d9a441" /><rect x={x - 16} y={406} width={32} height={8} rx={2} fill="#d9a441" />
            <path d={`M${x} 414 v26`} stroke="#d9a441" strokeWidth={4} />
          </g>
        ))}
      </g>
    )],
    [1.35, <g><Tufts xs={[-60, 1680]} /></g>],
  ]
  return { under, over, rainBehind: true }
}

const BGS = { hall, home, park, pavilion }

// ---------- stage ----------
function facingFor(id, world, speaker) {
  const me = world.cast[id]
  const others = Object.entries(world.cast).filter(([k, p]) => k !== id && !p.hidden)
  let target = null
  if (speaker && speaker !== id && world.cast[speaker] && !world.cast[speaker].hidden) target = world.cast[speaker].x
  else if (others.length) target = others.sort((a, b) => Math.abs(a[1].x - me.x) - Math.abs(b[1].x - me.x))[0][1].x
  else target = 800
  return target >= me.x ? 1 : -1
}

export function Stage({ ep, world, cam, speaker, talking, actions = {}, actKey = 0, reduced }) {
  const u = 'th' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const env = world.env
  const bg = (BGS[world.bg] || hall)(env, u)
  const rainOn = env.weather === 'rain'
  const ids = ep.cast.filter(c => world.cast[c.id])
  return (
    <svg className="th-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="th-glow"><stop offset="0" stopColor="#fff6dc" stopOpacity=".75" /><stop offset="1" stopColor="#fff6dc" stopOpacity="0" /></radialGradient>
        <radialGradient id="th-warm"><stop offset="0" stopColor="#ffd98c" stopOpacity=".55" /><stop offset="1" stopColor="#ffd98c" stopOpacity="0" /></radialGradient>
        <linearGradient id="th-doorlight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff3d6" /><stop offset="1" stopColor="#f2b46a" /></linearGradient>
        <linearGradient id="th-night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#24345a" /><stop offset="1" stopColor="#56679a" /></linearGradient>
        <linearGradient id={`${u}winsky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe0f0" /><stop offset="1" stopColor="#eef6f3" /></linearGradient>
        <linearGradient id={`${u}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#93d0ee" /><stop offset=".7" stopColor="#e6f4ef" /></linearGradient>
        <linearGradient id={`${u}skygrey`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7d8b9b" /><stop offset=".7" stopColor="#bcc5ca" /></linearGradient>
        <radialGradient id={`${u}sunglow`}><stop offset="0" stopColor="#fff1b8" stopOpacity=".9" /><stop offset="1" stopColor="#fff1b8" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${u}grass`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a9d48f" /><stop offset="1" stopColor="#86bd73" /></linearGradient>
        <linearGradient id={`${u}lake`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe0e2" /><stop offset="1" stopColor="#8cc2c9" /></linearGradient>
        <pattern id={`${u}check`} width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#fff4ec" /><rect width="20" height="20" fill="#e8665a" /><rect x="20" y="20" width="20" height="20" fill="#e8665a" /></pattern>
      </defs>
      {bg.under.map(([f, el], k) => <g key={k} className="th-layer" style={layerStyle(cam, f)}>{el}</g>)}
      {bg.rainBehind && <Rain on={rainOn} />}
      <g className="th-layer" style={layerStyle(cam, 1)}>
        {world.props.map((p, k) => <FloorProp key={`${p.type}${k}`} p={p} u={u} />)}
        {ids.map((c, k) => (
          <Character key={c.id} c={c} st={world.cast[c.id]} idx={k} reduced={reduced}
            talking={talking && speaker === c.id} action={actions[c.id]} actKey={`${actKey}-${actions[c.id] || ''}`}
            facingAuto={facingFor(c.id, world, speaker)} />
        ))}
      </g>
      {bg.over.map(([f, el], k) => <g key={k} className="th-layer" style={layerStyle(cam, f)}>{el}</g>)}
      {!bg.rainBehind && <Rain on={rainOn} splashes />}
      <rect className="th-fade" x={0} y={0} width={W} height={H} fill="#2f3d52" style={{ opacity: rainOn ? 0.16 : 0 }} pointerEvents="none" />
    </svg>
  )
}
