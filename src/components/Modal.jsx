import { useEffect } from 'react'

export default function Modal({ children, onClose, accent }) {
  useEffect(() => {
    const h = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ '--accent': accent }} onClick={e => e.stopPropagation()}>
        <button className="icon-btn modal-x" onClick={onClose}>✕</button>
        {children}
      </div>
    </div>
  )
}
