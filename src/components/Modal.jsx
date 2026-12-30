import { useEffect } from 'react'

export default function Modal({ children, onClose, accent }) {
  useEffect(() => {
    const h = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" style={{ '--accent': accent }} onClick={e => e.stopPropagation()}>
        <button className="icon-btn modal-x" aria-label="Close" onClick={onClose}>✕</button>
        {children}
      </div>
    </div>
  )
}
