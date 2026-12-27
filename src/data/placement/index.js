// Placement test item banks, one per track (see docs/PLACEMENT_SPEC.md).
import everyday from './everyday'
import food from './food'
import travel from './travel'
import business from './business'
import social from './social'
import culture from './culture'

export const PLACEMENT = Object.fromEntries(
  [everyday, food, travel, business, social, culture].map(b => [b.track, b.items.map((it, i) => ({ ...it, id: `${b.track}-${i}`, mix: b.mix }))])
)
