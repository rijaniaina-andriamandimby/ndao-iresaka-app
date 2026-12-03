import { useEffect, useRef, useState } from 'react'
import { Loader2, Pencil, SendHorizontal, X } from 'lucide-react'

const MAX = 4000

export default function Composer({ onSend, editing, onSaveEdit, onCancelEdit }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)

  useEffect(() => { if (editing) { setText(editing.content); ref.current?.focus() } else setText('') }, [editing])
  useEffect(() => {   // hauteur auto du champ
    const el = ref.current
    el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [text])

  async function submit() {
    const value = text.trim()
    if (!value || busy) return
    if (editing && value === editing.content) return onCancelEdit()
    setBusy(true)
    try { editing ? await onSaveEdit(editing.id, value) : await onSend(value); setText('') }
    catch { /* l'erreur est affichée par le parent ; on garde le texte */ }
    finally { setBusy(false); ref.current?.focus() }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
    if (e.key === 'Escape' && editing) onCancelEdit()
  }

  return (
    <div className="composer">
      {editing && (
        <div className="edit-banner">
          <Pencil size={14} /><span>Modification du message</span>
          <button className="mini-btn" onClick={onCancelEdit} aria-label="Annuler la modification"><X size={14} /></button>
        </div>
      )}
      <div className="composer-box">
        <textarea ref={ref} rows={1} value={text} maxLength={MAX} placeholder="Aa" aria-label="Votre message"
          onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
        <button className="send" onClick={submit} disabled={!text.trim() || busy} aria-label={editing ? 'Enregistrer' : 'Envoyer'}>
          {busy ? <Loader2 size={18} className="spin" /> : <SendHorizontal size={18} />}
        </button>
      </div>
    </div>
  )
}
