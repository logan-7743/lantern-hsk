// Lightweight canvas confetti burst.
export function confetti(colors = ['#e8833a', '#e04f3c', '#2d8fd5', '#16a085', '#d6468a', '#f5c542']) {
  const c = document.createElement('canvas')
  c.className = 'confetti'
  const dpr = window.devicePixelRatio || 1
  c.width = innerWidth * dpr; c.height = innerHeight * dpr
  document.body.appendChild(c)
  const g = c.getContext('2d'); g.scale(dpr, dpr)
  const parts = Array.from({ length: 160 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
    color: colors[Math.floor(Math.random() * colors.length)],
  }))
  const start = performance.now()
  function frame(now) {
    const t = now - start
    g.clearRect(0, 0, innerWidth, innerHeight)
    for (const p of parts) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr
      g.save(); g.translate(p.x, p.y); g.rotate(p.r)
      g.globalAlpha = Math.max(0, 1 - t / 2200)
      g.fillStyle = p.color; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.cos(p.r * 2))
      g.restore()
    }
    if (t < 2200) requestAnimationFrame(frame); else c.remove()
  }
  requestAnimationFrame(frame)
}
