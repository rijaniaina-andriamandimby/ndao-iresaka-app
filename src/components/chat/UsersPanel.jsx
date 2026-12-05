import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Users } from 'lucide-react'
import { chatApi } from '../../lib/chatApi'
import { formatLastSeen } from '../../lib/format'
import { useChat } from '../../context/ChatContext'
import { usePresence } from '../../context/PresenceContext'
import { useToast } from '../../context/ToastContext'
import { useUsers } from '../../hooks/useUsers'
import Avatar from '../Avatar'

// Annuaire : tous les utilisateurs inscrits, les personnes en ligne en premier. Un clic ouvre (ou crée) la discussion 1-1.
export default function UsersPanel({ query }) {
  const { users, total, loading, error, truncated } = useUsers(query)
  const { isOnline, lastSeen } = usePresence()
  const { reload } = useChat()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [opening, setOpening] = useState(null)

  // tri stable : en ligne d'abord, l'ordre alphabétique est conservé à l'intérieur de chaque groupe
  const sorted = useMemo(() => [...users].sort((a, b) => Number(isOnline(b.id)) - Number(isOnline(a.id))), [users, isOnline])
  const onlineCount = sorted.filter((u) => isOnline(u.id)).length

  async function open(u) {
    setOpening(u.id)
    try {
      const id = await chatApi.startDirect(u.id)
      await reload()
      navigate(`/c/${id}`)
    } catch (e) { toast(e.message, { type: 'error' }) }
    setOpening(null)
  }

  if (error) return <p className="list-error">{error}</p>
  if (loading && users.length === 0) return [0, 1, 2, 3, 4].map((i) => (
    <div className="conv" key={i}><div className="skel circle" /><div className="conv-body"><div className="skel line w60" /><div className="skel line w90" /></div></div>
  ))
  if (users.length === 0) return (
    <div className="empty">
      <span className="hero-icon"><Users size={26} /></span>
      <strong>{query.trim() ? 'Aucun utilisateur trouvé' : "Aucun autre utilisateur inscrit pour l'instant"}</strong>
    </div>
  )

  return (
    <>
      <h3 className="list-title">
        {query.trim() ? `${total} résultat${total > 1 ? 's' : ''}` : `${total} utilisateur${total > 1 ? 's' : ''} inscrit${total > 1 ? 's' : ''}`}
        {onlineCount > 0 && ` · ${onlineCount} en ligne`}
      </h3>
      {sorted.map((u) => {
        const online = isOnline(u.id)
        const status = online ? 'En ligne' : formatLastSeen(lastSeen(u.id, u.last_seen_at))
        return (
          <button key={u.id} className="conv result" onClick={() => open(u)} disabled={!!opening} aria-label={`Discuter avec ${u.display_name || u.username}`}>
            <Avatar url={u.avatar_url} name={u.display_name || u.username} size={46} online={online} />
            <div className="conv-body">
              <div className="conv-top"><span className="conv-name">{u.display_name || u.username}</span>{opening === u.id && <Loader2 size={14} className="spin" />}</div>
              <div className="conv-bottom"><span className={`conv-preview ${online ? 'online-text' : ''}`}>@{u.username}{status && ` · ${status}`}</span></div>
            </div>
          </button>
        )
      })}
      {truncated && <p className="hint">Utilisez la recherche pour trouver les autres utilisateurs.</p>}
    </>
  )
}
