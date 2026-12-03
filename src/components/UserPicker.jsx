import { useState } from 'react'
import { Check, Loader2, Search } from 'lucide-react'
import { useUserSearch } from '../hooks/useUserSearch'
import Avatar from './Avatar'

// Recherche + sélection d'utilisateurs (simple : onPick ; multiple : selected / onToggle)
export default function UserPicker({ multiple = false, selected = [], onToggle, onPick, excludeIds = [] }) {
  const [q, setQ] = useState('')
  const { results, loading, tooShort } = useUserSearch(q)
  const list = results.filter((u) => !excludeIds.includes(u.id))

  return (
    <div className="picker">
      <div className="search">
        <Search size={18} aria-hidden="true" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par nom ou @pseudo" aria-label="Rechercher un utilisateur" />
      </div>
      <ul className="user-list">
        {tooShort && <li className="hint">Tapez au moins 2 caractères.</li>}
        {!tooShort && loading && <li className="hint"><Loader2 size={16} className="spin" /> Recherche…</li>}
        {!tooShort && !loading && list.length === 0 && <li className="hint">Aucun utilisateur trouvé.</li>}
        {list.map((u) => {
          const on = selected.some((s) => s.id === u.id)
          return (
            <li key={u.id}>
              <button type="button" className={`user-row ${on ? 'selected' : ''}`} onClick={() => (multiple ? onToggle(u) : onPick(u))}>
                <Avatar url={u.avatar_url} name={u.display_name || u.username} size={40} />
                <span className="user-info"><strong>{u.display_name || u.username}</strong><small>@{u.username}</small></span>
                {multiple && <span className="check">{on && <Check size={14} />}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
