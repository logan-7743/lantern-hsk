import { useEffect } from 'react'

// Keeps --kb at the height of the on-screen keyboard, and the focused text box in view above it.
export function useKeyboardSpace(on = true) {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv || !on) return
    const root = document.documentElement
    let was = 0
    const upd = () => {
      const h = window.innerHeight - vv.height - vv.offsetTop, kb = h > 60 ? Math.round(h) : 0
      root.style.setProperty('--kb', `${kb}px`)
      if (kb > was) document.activeElement?.closest?.('[data-keep-in-view]')?.scrollIntoView({ block: 'nearest' })
      was = kb
    }
    vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd); upd()
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); root.style.removeProperty('--kb') }
  }, [on])
}
