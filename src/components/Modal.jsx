import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import Button from './Button'

export default function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="round-btn" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>, document.body)
}

export function ConfirmDialog({ title, message, confirmLabel = 'Confirmer', danger, icon, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  async function go() { setBusy(true); try { await onConfirm() } finally { setBusy(false); onClose() } }
  return (
    <Modal title={title} onClose={onClose}
      footer={<><Button onClick={onClose} disabled={busy}>Annuler</Button>
        <Button variant={danger ? 'danger' : 'primary'} icon={icon} loading={busy} onClick={go}>{confirmLabel}</Button></>}>
      <p style={{ margin: 0 }}>{message}</p>
    </Modal>
  )
}
