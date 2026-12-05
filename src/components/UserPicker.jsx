import { useState } from 'react'
import { Check, Loader2, Search } from 'lucide-react'
import { useUsers } from '../hooks/useUsers'
import { usePresence } from '../context/PresenceContext'
import Avatar from './Avatar'

// Liste des utilisateurs + recherche (simple : onPick ; multiple : selected / onToggle).
// Les utilisateurs sont affichés dès l'ouverture, sans avoir à taper quoi que ce soit.
export default function UserPicker({ multiple = false, selected = [], onToggle, onPick, excludeIds = [] }) {
  const [q, setQ] = useState('')
  const { isOnline } = usePresence()
  const { users, loading, error, truncated } = useUsers(q)
  const list = users.filter((u) => !excludeIds.includes(u.id))

  return (
    <div className="picker">
      <div className="search">
        <Search size={18} aria-hidden="true" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par nom ou @pseudo" aria-label="Rechercher un utilisateur" />
      </div>
      <ul className="user-list">
        {loading && list.length === 0 && <li className="hint"><Loader2 size={16} className="spin" /> Chargement…</li>}
        {error && <li className="hint error-text">{error}</li>}
        {!loading && !error && list.length === 0 && <li className="hint">Aucun utilisateur trouvé.</li>}
        {list.map((u) => {
          const on = selected.some((s) => s.id === u.id)
          return (
            <li key={u.id}>
              <button type="button" className={`user-row ${on ? 'selected' : ''}`} onClick={() => (multiple ? onToggle(u) : onPick(u))}>
                <Avatar url={u.avatar_url} name={u.display_name || u.username} size={40} online={isOnline(u.id)} />
                <span className="user-info"><strong>{u.display_name || u.username}</strong><small>@{u.username}</small></span>
                {multiple && <span className="check">{on && <Check size={14} />}</span>}
              </button>
            </li>
          )
        })}
        {truncated && <li className="hint">Seuls les premiers utilisateurs sont affichés : utilisez la recherche pour affiner.</li>}
      </ul>
    </div>
  )
}
