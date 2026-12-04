import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { FileText, ImagePlus, Loader2, Mic, Paperclip, Pencil, SendHorizontal, Trash2, X } from 'lucide-react'
import { useToast } from '../../context/ToastContext'
import { useVoiceRecorder, MAX_VOICE_MS } from '../../hooks/useVoiceRecorder'
import { FILE_ACCEPT, MAX_FILES, formatSize, validateFile } from '../../lib/files'
import { formatDuration } from '../../lib/format'

const MAX = 4000

const Composer = forwardRef(function Composer({ onSend, onSendFiles, editing, onSaveEdit, onCancelEdit, onTyping }, apiRef) {
  const { toast } = useToast()
  const [text, setText] = useState('')
  const [items, setItems] = useState([])     // pièces jointes en attente d'envoi
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const fileRef = useRef(null)
  const imgRef = useRef(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  const rec = useVoiceRecorder()

  const addFiles = useCallback((list) => {
    const errors = [], ok = []
    for (const f of [...list]) {
      const err = validateFile(f, f.name || 'image')
      if (err) errors.push(err)
      else ok.push({ id: crypto.randomUUID(), file: f, name: f.name || 'image.png', preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : null })
    }
    setItems((prev) => {
      const merged = [...prev, ...ok]
      if (merged.length > MAX_FILES) { errors.push(`Maximum ${MAX_FILES} fichiers par message.`); merged.slice(MAX_FILES).forEach((i) => i.preview && URL.revokeObjectURL(i.preview)); return merged.slice(0, MAX_FILES) }
      return merged
    })
    if (errors.length) toast(errors[0], { type: 'error' })
  }, [toast])
  useImperativeHandle(apiRef, () => ({ addFiles }), [addFiles])

  const removeItem = (id) => setItems((l) => { l.find((i) => i.id === id)?.preview && URL.revokeObjectURL(l.find((i) => i.id === id).preview); return l.filter((i) => i.id !== id) })
  const clearItems = () => { itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)); setItems([]) }
  useEffect(() => () => itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview)), [])

  useEffect(() => { if (editing) { setText(editing.content); ref.current?.focus() } else setText('') }, [editing])
  useEffect(() => {   // hauteur automatique du champ
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 140)}px`
  }, [text, rec.recording])

  async function submit() {
    const value = text.trim()
    if (busy) return
    if (editing) {
      if (!value) return
      if (value === editing.content) return onCancelEdit()
      setBusy(true)
      try { await onSaveEdit(editing.id, value); setText('') } catch { /* toast affiché par le parent */ } finally { setBusy(false) }
      return
    }
    if (items.length) {
      setBusy(true)
      try { await onSendFiles(items.map((i) => ({ file: i.file, name: i.name })), value); clearItems(); setText('') }
      catch { /* on garde la sélection pour réessayer */ } finally { setBusy(false) }
      return
    }
    if (!value) return
    setBusy(true)
    try { await onSend(value); setText('') } catch { /* garde le texte */ } finally { setBusy(false); ref.current?.focus() }
  }

  async function startRec() {
    try { await rec.start() } catch (e) { toast(e.message, { type: 'error' }) }
  }
  async function sendRec() {
    const r = await rec.stop()
    if (!r) return toast('Message vocal trop court.', { type: 'error' })
    setBusy(true)
    try { await onSendFiles([{ file: r.blob, name: `Message vocal.${r.ext}`, duration_ms: r.duration_ms, waveform: r.waveform }], '') }
    catch { /* toast affiché par le parent */ } finally { setBusy(false) }
  }
  useEffect(() => { if (rec.recording && rec.elapsed >= MAX_VOICE_MS) sendRec() }, [rec.elapsed]) // eslint-disable-line react-hooks/exhaustive-deps

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
    if (e.key === 'Escape' && editing) onCancelEdit()
  }
  function onPaste(e) {
    if (editing || !e.clipboardData.files.length) return
    e.preventDefault(); addFiles(e.clipboardData.files)
  }

  const showMic = !editing && !text.trim() && items.length === 0
  const canSend = (text.trim() || items.length > 0) && !busy

  return (
    <div className="composer">
      {editing && (
        <div className="edit-banner">
          <Pencil size={14} /><span>Modification du message</span>
          <button className="mini-btn" onClick={onCancelEdit} aria-label="Annuler la modification"><X size={14} /></button>
        </div>
      )}
      {items.length > 0 && (
        <div className="tray" aria-label="Pièces jointes à envoyer">
          {items.map((i) => (
            <div className={`tray-item ${i.preview ? 'img' : 'doc'}`} key={i.id}>
              {i.preview ? <img src={i.preview} alt={i.name} /> : <><FileText size={20} /><span><strong>{i.name}</strong><small>{formatSize(i.file.size)}</small></span></>}
              {busy ? <span className="tray-busy"><Loader2 size={16} className="spin" /></span>
                : <button className="tray-x" onClick={() => removeItem(i.id)} aria-label={`Retirer ${i.name}`}><X size={12} /></button>}
            </div>
          ))}
        </div>
      )}

      {rec.recording ? (
        <div className="composer-box recording" role="status" aria-label="Enregistrement en cours">
          <button className="round-btn danger" onClick={rec.cancel} aria-label="Annuler l'enregistrement"><Trash2 size={18} /></button>
          <span className="rec-dot" /><span className="rec-time">{formatDuration(rec.elapsed)}</span>
          <div className="rec-bars">{rec.levels.map((l, i) => <span key={i} style={{ height: `${Math.max(8, l * 100)}%` }} />)}</div>
          <button className="send" onClick={sendRec} aria-label="Envoyer le message vocal"><SendHorizontal size={18} /></button>
        </div>
      ) : (
        <div className="composer-box">
          {!editing && <>
            <button className="round-btn flat" onClick={() => fileRef.current.click()} disabled={busy} aria-label="Joindre un fichier" title="Joindre un fichier"><Paperclip size={18} /></button>
            <button className="round-btn flat" onClick={() => imgRef.current.click()} disabled={busy} aria-label="Joindre des images" title="Joindre des images"><ImagePlus size={18} /></button>
          </>}
          <textarea ref={ref} rows={1} value={text} maxLength={MAX} placeholder="Aa" aria-label="Votre message"
            onChange={(e) => { setText(e.target.value); onTyping?.() }} onKeyDown={onKeyDown} onPaste={onPaste} />
          {showMic
            ? <button className="send mic" onClick={startRec} aria-label="Enregistrer un message vocal" title="Message vocal"><Mic size={18} /></button>
            : <button className="send" onClick={submit} disabled={!canSend} aria-label={editing ? 'Enregistrer' : 'Envoyer'}>
                {busy ? <Loader2 size={18} className="spin" /> : <SendHorizontal size={18} />}
              </button>}
        </div>
      )}
      <input ref={fileRef} type="file" multiple hidden accept={FILE_ACCEPT} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
      <input ref={imgRef} type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
    </div>
  )
})

export default Composer
