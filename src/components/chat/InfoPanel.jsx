import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, ArchiveRestore, LogOut, Pencil, ShieldCheck, ShieldOff, UserMinus, UserPlus, X } from 'lucide-react'
import { chatApi } from '../../lib/chatApi'
import { convAvatar, convName, isGroup } from '../../lib/chat'
import { useAuth } from '../../context/AuthContext'
import { useChat } from '../../context/ChatContext'
import { usePresence } from '../../context/PresenceContext'
import { formatLastSeen } from '../../lib/format'
import { useToast } from '../../context/ToastContext'
import Avatar from '../Avatar'
import Button from '../Button'
import Field from '../Field'
import Modal, { ConfirmDialog } from '../Modal'
import UserPicker from '../UserPicker'

export default function InfoPanel({ conv, members, reloadMembers, onClose }) {
  const { user } = useAuth()
  const { reload, toggleArchive } = useChat()
  const { toast } = useToast()
  const navigate = useNavigate()
  const { isOnline, lastSeen } = usePresence()
  const [modal, setModal] = useState(null)   // 'add' | 'rename' | 'leave' | { remove: member }
  const [picked, setPicked] = useState([])
  const [title, setTitle] = useState(conv.title ?? '')
  const [busy, setBusy] = useState(false)

  const group = isGroup(conv)
  const me = members.find((m) => m.user_id === user.id)
  const isAdmin = me?.role === 'admin'
  const other = members.find((m) => m.user_id !== user.id)?.profile

  async function run(fn, okText) {
    setBusy(true)
    try { await fn(); await Promise.all([reload(), reloadMembers()]); okText && toast(okText); setModal(null); return true }
    catch (e) { toast(e.message, { type: 'error' }); return false }
    finally { setBusy(false) }
  }
  const togglePick = (u) => setPicked((s) => (s.some((x) => x.id === u.id) ? s.filter((x) => x.id !== u.id) : [...s, u]))

  return (
    <aside className="info" aria-label="Informations">
      <div className="info-head">
        <h2>Informations</h2>
        <button className="round-btn" onClick={onClose} aria-label="Fermer le panneau"><X size={18} /></button>
      </div>

      <div className="info-hero">
        <Avatar url={convAvatar(conv)} name={convName(conv)} size={88} group={group} online={!group && isOnline(conv.other_user_id)} />
        <h3>{convName(conv)}</h3>
        {group ? <p className="muted">{members.length} membre{members.length > 1 ? 's' : ''}</p>
          : <><p className="muted">@{conv.other_username}</p>
            <p className={`status-line ${isOnline(conv.other_user_id) ? 'on' : ''}`}>{isOnline(conv.other_user_id) ? 'En ligne' : formatLastSeen(lastSeen(conv.other_user_id, conv.other_last_seen_at))}</p>{other?.about && <p className="about">{other.about}</p>}</>}
        {group && isAdmin && <Button icon={Pencil} onClick={() => { setTitle(conv.title); setModal('rename') }}>Renommer</Button>}
      </div>

      <div className="info-actions">
        <Button icon={conv.is_archived ? ArchiveRestore : Archive} onClick={() => toggleArchive(conv)}>
          {conv.is_archived ? 'Désarchiver la discussion' : 'Archiver la discussion'}
        </Button>
      </div>

      {group && (
        <section className="members">
          <div className="members-head">
            <h4>Membres</h4>
            {isAdmin && <Button icon={UserPlus} onClick={() => { setPicked([]); setModal('add') }}>Ajouter</Button>}
          </div>
          <ul>
            {members.map((m) => {
              const p = m.profile, name = p?.display_name || p?.username || 'Utilisateur'
              return (
                <li className="member" key={m.user_id}>
                  <Avatar url={p?.avatar_url} name={name} size={40} online={isOnline(m.user_id)} />
                  <div className="user-info"><strong>{name}{m.user_id === user.id && ' (vous)'}</strong><small>@{p?.username}</small></div>
                  {m.role === 'admin' && <span className="pill">Admin</span>}
                  {isAdmin && m.user_id !== user.id && (
                    <div className="member-actions">
                      <button className="mini-btn" title={m.role === 'admin' ? 'Retirer admin' : 'Nommer admin'} aria-label={m.role === 'admin' ? 'Retirer les droits admin' : 'Nommer administrateur'}
                        onClick={() => run(() => chatApi.setRole(conv.id, m.user_id, m.role === 'admin' ? 'member' : 'admin'))}>
                        {m.role === 'admin' ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
                      </button>
                      <button className="mini-btn danger" title="Retirer du groupe" aria-label={`Retirer ${name}`} onClick={() => setModal({ remove: m })}><UserMinus size={15} /></button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <Button variant="danger" icon={LogOut} onClick={() => setModal('leave')}>Quitter le groupe</Button>
        </section>
      )}

      {modal === 'rename' && (
        <Modal title="Renommer le groupe" onClose={() => setModal(null)}
          footer={<><Button onClick={() => setModal(null)}>Annuler</Button>
            <Button variant="primary" loading={busy} disabled={!title.trim()} onClick={() => run(() => chatApi.renameGroup(conv.id, title), 'Groupe renommé')}>Enregistrer</Button></>}>
          <Field label="Nom du groupe" icon={Pencil} maxLength={60} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </Modal>
      )}
      {modal === 'add' && (
        <Modal title="Ajouter des membres" onClose={() => setModal(null)}
          footer={<><Button onClick={() => setModal(null)}>Annuler</Button>
            <Button variant="primary" icon={UserPlus} loading={busy} disabled={picked.length === 0}
              onClick={() => run(() => chatApi.addMembers(conv.id, picked.map((u) => u.id)), 'Membres ajoutés')}>Ajouter ({picked.length})</Button></>}>
          <UserPicker multiple selected={picked} onToggle={togglePick} excludeIds={members.map((m) => m.user_id)} />
        </Modal>
      )}
      {modal === 'leave' && (
        <ConfirmDialog danger icon={LogOut} title="Quitter le groupe ?" confirmLabel="Quitter"
          message="Vous ne verrez plus les messages de ce groupe. Un administrateur pourra vous y ajouter à nouveau."
          onClose={() => setModal(null)}
          onConfirm={async () => { if (await run(() => chatApi.leaveGroup(conv.id), 'Vous avez quitté le groupe')) navigate('/') }} />
      )}
      {modal?.remove && (
        <ConfirmDialog danger icon={UserMinus} title="Retirer ce membre ?" confirmLabel="Retirer"
          message={`${modal.remove.profile?.display_name || 'Ce membre'} ne fera plus partie du groupe.`}
          onClose={() => setModal(null)}
          onConfirm={() => run(() => chatApi.removeMember(conv.id, modal.remove.user_id))} />
      )}
    </aside>
  )
}
