// Theater episodes (animated dialogues). Each file is import-free so scripts/gen-audio.mjs can load it too.
import parcel from './parcel'
import picnic from './picnic'

export const EPISODES = [parcel, picnic]
export const EPISODE_BY_ID = Object.fromEntries(EPISODES.map(e => [e.id, e]))
export default EPISODES
