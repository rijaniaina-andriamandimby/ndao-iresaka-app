import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users, X } from 'lucide-react'
import { chatApi } from '../../lib/chatApi'
import { useChat } from '../../context/ChatContext'
import { useToast } from '../../context/ToastContext'
import Modal from '../Modal'
import Button from '../Button'
import Field from '../Field'
import UserPicker from '../UserPicker'

export default function NewConversationModal({ mode, onClose }) {
  const navigate = useNavigate()
  const { reload } = useChat()
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const [selected, setSelected] = useState([])
  const [busy, setBusy] = useState(false)

  async function open(id) { await reload(); navigate(`/c/${id}`); onClose() }

  async function startDirect(u) {
    setBusy(true)
    try { await open(await chatApi.startDirect(u.id)) }
    catch (e) { toast(e.message, { type: 'error' }); setBusy(false) }
  }
  async function createGroup() {
    setBusy(true)
    try { await open(await chatApi.createGroup(title, selected.map((u) => u.id))) }
    catch (e) { toast(e.message, { type: 'error' }); setBusy(false) }
  }
  const toggle = (u) => setSelected((s) => (s.some((x) => x.id === u.id) ? s.filter((x) => x.id !== u.id) : [...s, u]))

  if (mode === 'direct') return (
    <Modal title="Nouveau message" onClose={onClose}>
      <fieldset disabled={busy} className="plain"><UserPicker onPick={startDirect} /></fieldset>
    </Modal>
  )
  return (
    <Modal title="Nouveau groupe" onClose={onClose}
      footer={<><Button onClick={onClose} disabled={busy}>Annuler</Button>
        <Button variant="primary" icon={Users} loading={busy} disabled={!title.trim() || selected.length < 1} onClick={createGroup}>Créer le groupe</Button></>}>
      <Field label="Nom du groupe" icon={Users} maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Projet de fin d'année" />
      {selected.length > 0 && (
        <div className="chips" aria-label="Membres sélectionnés">
          {selected.map((u) => <span className="chip" key={u.id}>{u.display_name || u.username}
            <button onClick={() => toggle(u)} aria-label={`Retirer ${u.username}`}><X size={12} /></button></span>)}
        </div>
      )}
      <UserPicker multiple selected={selected} onToggle={toggle} />
    </Modal>
  )
}
