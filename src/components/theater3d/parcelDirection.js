// Direction for "The Parcel for 802 · 3D": one entry per line of src/data/episodes/parcel.js (same order).
// Import-free: scripts/gen-visemes.mjs loads it for the Azure speaking styles.
//   style / degree   mstts:express-as for the line (degree 0.01–2)
//   shot             camera shot (see SHOTS in director.js)
//   expr             { castId: [expression, weight] } — VRM happy | angry | sad | relaxed | surprised
//   act              { castId: gesture } — rest | point | shrug | think | surprised | wave | read | laugh | facepalm | jump | nod | lean | sit | hold
//   pos              { castId: [x, z, yawDeg] } where the character stands for the line (walks there first if it moved)
//   hold             { castId: 'box' | 'note' | null }
//   set              scene key (hall18 | hall8 | home); box state: 'floor' | 'held' | 'open'
//   exit             { castId: [x, z] } walk-off after the line
//   look             { castId: 'box' | 'note' } gaze override (default: speaker and listener look at each other)
export const SCENES = {
  hall18: { wall: 'cream', doors: [{ x: -1.8, label: '1802', open: true, side: 'back' }, { x: 3.6, label: '1803', side: 'back' }, { x: -4.6, label: '1801', side: 'front' }], window: 1.4 },
  hall8: { wall: 'mint', doors: [{ x: -1.6, label: '801', side: 'back' }, { x: 1.6, label: '802', side: 'back', opens: true, hinge: 'right' }], lift: -4.4 },
  home: { home: true },
}

export const LINES = [
  // ---- 18th floor: the box ----
  { set: 'hall18', style: 'fearful', degree: 0.35, shot: 'establish18', expr: { xiaoyu: ['surprised', 0.8] }, act: { xiaoyu: 'surprised' }, look: { xiaoyu: 'box' },
    pos: { xiaoyu: [-1.75, 0.75, 70] }, box: { at: [-0.55, 0.62], state: 'floor' } },
  { style: 'sad', degree: 0.7, shot: 'lowBox', expr: { xiaoyu: ['sad', 0.55] }, act: { xiaoyu: 'lean' }, pos: { xiaoyu: [-1.05, 0.95, 75] } },
  { style: 'serious', degree: 0.8, shot: 'insertLabel', expr: { xiaoyu: ['relaxed', 0.2] }, act: { xiaoyu: 'point' } },
  { style: 'cheerful', degree: 0.8, shot: 'mcuXiaoyu18', expr: { xiaoyu: ['happy', 0.45] }, act: { xiaoyu: 'shrug' }, look: { xiaoyu: 'ahead' }, after: { hold: { xiaoyu: 'box' } }, exit: { xiaoyu: [5.5, 1.1] } },
  // ---- 8th floor: door 802 ----
  { set: 'hall8', style: 'cheerful', degree: 1.1, shot: 'establish8', expr: { xiaoyu: ['happy', 0.6] }, act: { xiaoyu: 'hold' },
    enter: { xiaoyu: [-4.4, 0.55] }, pos: { xiaoyu: [0.35, 1.15, 60], zhou: [1.6, 0.6, -65] }, hold: { xiaoyu: 'box' }, door802: true, box: { state: 'held' } },
  { style: 'calm', degree: 1, shot: 'otsZhou', expr: { zhou: ['surprised', 0.35] }, act: { zhou: 'nod' } },
  { style: 'gentle', degree: 1.2, shot: 'otsXiaoyu', expr: { xiaoyu: ['relaxed', 0.6] }, act: { xiaoyu: 'hold' } },
  { style: 'serious', degree: 0.7, shot: 'cuZhou', expr: { zhou: ['surprised', 0.45] }, act: { zhou: 'shrug' } },
  { style: 'cheerful', degree: 0.7, shot: 'twoSide', expr: { xiaoyu: ['happy', 0.4] }, act: { xiaoyu: 'point' }, hold: { xiaoyu: null }, box: { at: [1.0, 0.95], state: 'floor' } },
  { style: 'cheerful', degree: 1.3, shot: 'boxOpen', expr: { zhou: ['surprised', 0.9] }, act: { zhou: 'surprised' }, look: { zhou: 'box' }, pos: { zhou: [1.45, 0.62, -70] }, hold: { zhou: 'note' }, box: { state: 'open' } },
  // ---- the note ----
  { style: 'calm', degree: 1, shot: 'cuZhouNote', expr: { zhou: ['relaxed', 0.3] }, act: { zhou: 'read' }, look: { zhou: 'note' } },
  { style: 'cheerful', degree: 1.7, shot: 'mcuXiaoyu8', expr: { xiaoyu: ['happy', 1], zhou: ['surprised', 0.6] }, act: { xiaoyu: 'jump' } },
  { style: 'cheerful', degree: 1.5, shot: 'cuZhou', expr: { zhou: ['happy', 0.95], xiaoyu: ['happy', 0.5] }, act: { zhou: 'laugh' }, hold: { zhou: null } },
  { style: 'embarrassed', degree: 1.3, shot: 'otsXiaoyu', expr: { xiaoyu: ['sad', 0.5], zhou: ['relaxed', 0.4] }, act: { xiaoyu: 'facepalm' } },
  { style: 'calm', degree: 1, shot: 'twoWide8', expr: { zhou: ['relaxed', 0.85], xiaoyu: ['relaxed', 0.4] }, act: { zhou: 'nod' } },
  { style: 'affectionate', degree: 1.3, shot: 'otsZhouWave', expr: { xiaoyu: ['happy', 0.85] }, act: { xiaoyu: 'wave' } },
  { style: 'cheerful', degree: 1.3, shot: 'cuZhou', expr: { zhou: ['happy', 0.85], xiaoyu: ['happy', 0.9] }, act: { zhou: 'nod' }, react: { xiaoyu: 'jump' } },
  // ---- dinner ----
  { set: 'home', style: 'cheerful', degree: 1.5, shot: 'homeWide', expr: { zhou: ['happy', 1], xiaoyu: ['happy', 0.6] }, act: { zhou: 'laugh', xiaoyu: 'sit' },
    pos: { xiaoyu: [-0.8, 1.0, 90], zhou: [0.8, 1.0, -90] }, seated: true, hold: { xiaoyu: null, zhou: null } },
  { style: 'cheerful', degree: 1.3, shot: 'homeXiaoyu', expr: { xiaoyu: ['happy', 0.9], zhou: ['happy', 0.8] }, act: { xiaoyu: 'laugh' }, react: { zhou: 'laugh' } },
]

// Speakers' Azure voices (same casting as the 2D episode: roles f2 / molder in src/lib/voices.js).
export const ROLE_OF = { xiaoyu: 'f2', zhou: 'molder' }
