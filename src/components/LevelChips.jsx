import { ALL_WORDS } from '../data/index'

export const LEVELS = [...new Set(ALL_WORDS.map(w => w.level))].sort((a, b) => a - b)

// "All levels · HSK 3 · HSK 4 …". value: 'all' or a level. count(level) adds a number to each.
export default function LevelChips({ value, onChange, count }) {
  return (
    <div className="chips" role="group" aria-label="HSK level">
      {['all', ...LEVELS].map(l => (
        <button key={l} className={`chip ${value === l ? 'active' : ''}`} aria-pressed={value === l} onClick={() => onChange(l)}>
          {l === 'all' ? 'All levels' : `HSK ${l}`}{count ? ` · ${count(l)}` : ''}
        </button>
      ))}
    </div>
  )
}
