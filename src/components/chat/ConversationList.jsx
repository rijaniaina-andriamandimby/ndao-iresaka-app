import { useMemo, useState } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import { Archive, ArchiveRestore, Loader2, LogOut, MessageSquarePlus, Search, SquarePen, UserRound, Users, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useChat } from '../../context/ChatContext'
import { usePresence } from '../../context/PresenceContext'
import { useMessageSearch } from '../../hooks/useMessageSearch'
import { convAvatar, convName, isGroup, previewText } from '../../lib/chat'
import { formatListTime, normalize } from '../../lib/format'
import Avatar from '../Avatar'

// Extrait de message avec le terme recherché en surbrillance
function Snippet({ text, q }) {
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return <>{text.slice(0, 90)}</>
  const start = Math.max(0, i - 28)
  return <>{start > 0 && '…'}{text.slice(start, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length, i + q.length + 60)}</>
}

export default function ConversationList({ onNew }) {
  const { user, profile, signOut } = useAuth()
  const { conversations, loaded, error, toggleArchive } = useChat()
  const { isOnline } = usePresence()
  const navigate = useNavigate()
  const [tab, setTab] = useState('inbox')
  const [query, setQuery] = useState('')
  const q = query.trim()
  const search = useMessageSearch(q)

  const archivedCount = conversations.filter((c) => c.is_archived).length
  const items = useMemo(() => {
    const n = normalize(q)
    return conversations.filter((c) => c.is_archived === (tab === 'archived'))
      .filter((c) => !n || normalize(convName(c)).includes(n) || normalize(previewText(c, user.id)).includes(n))
  }, [conversations, tab, q, user.id])
  const searching = q.length >= 2

  return (
    <aside className="sidebar">
      <div className="side-head">
        <h2>Discussions</h2>
        <div className="side-actions">
          <button className="round-btn" title="Nouveau groupe" aria-label="Nouveau groupe" onClick={() => onNew('group')}><Users size={18} /></button>
          <button className="round-btn" title="Nouveau message" aria-label="Nouveau message" onClick={() => onNew('direct')}><SquarePen size={18} /></button>
        </div>
      </div>
      <div className="search">
        <Search size={18} aria-hidden="true" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher discussions et messages" aria-label="Rechercher des discussions et des messages" />
        {query && <button className="search-clear" onClick={() => setQuery('')} aria-label="Effacer la recherche"><X size={14} /></button>}
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'inbox'} className={`tab ${tab === 'inbox' ? 'active' : ''}`} onClick={() => setTab('inbox')}>Discussions</button>
        <button role="tab" aria-selected={tab === 'archived'} className={`tab ${tab === 'archived' ? 'active' : ''}`} onClick={() => setTab('archived')}>
          Archivées{archivedCount > 0 && ` (${archivedCount})`}
        </button>
      </div>

      <nav className="conv-list" aria-label="Liste des discussions">
        {!loaded && [0, 1, 2, 3, 4].map((i) => (
          <div className="conv" key={i}><div className="skel circle" /><div className="conv-body"><div className="skel line w60" /><div className="skel line w90" /></div></div>
        ))}
        {error && <p className="list-error">{error}</p>}
        {loaded && items.length === 0 && !searching && (
          <div className="empty">
            <span className="hero-icon"><MessageSquarePlus size={26} /></span>
            <strong>{q ? 'Aucun résultat' : tab === 'archived' ? 'Aucune discussion archivée' : 'Aucune discussion'}</strong>
            {!q && tab === 'inbox' && <button className="btn primary" onClick={() => onNew('direct')}><SquarePen size={16} /> Nouveau message</button>}
          </div>
        )}
        {searching && items.length > 0 && <h3 className="list-title">Discussions</h3>}
        {items.map((c) => (
          <NavLink key={c.id} to={`/c/${c.id}`} className={({ isActive }) => `conv ${isActive ? 'active' : ''} ${c.unread_count > 0 ? 'unread' : ''}`}>
            <Avatar url={convAvatar(c)} name={convName(c)} size={52} group={isGroup(c)} online={!isGroup(c) && isOnline(c.other_user_id)} />
            <div className="conv-body">
              <div className="conv-top"><span className="conv-name">{convName(c)}</span><span className="conv-time">{c.last_message_id ? formatListTime(c.last_message_created_at) : ''}</span></div>
              <div className="conv-bottom"><span className="conv-preview">{previewText(c, user.id)}</span>{c.unread_count > 0 && <span className="badge" aria-label={`${c.unread_count} non lus`}>{c.unread_count > 99 ? '99+' : c.unread_count}</span>}</div>
            </div>
            <button className="conv-action" title={c.is_archived ? 'Désarchiver' : 'Archiver'} aria-label={c.is_archived ? 'Désarchiver' : 'Archiver'}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleArchive(c) }}>
              {c.is_archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            </button>
          </NavLink>
        ))}

        {searching && (
          <>
            <h3 className="list-title">Messages {search.loading && <Loader2 size={14} className="spin" />}</h3>
            {!search.loading && search.results.length === 0 && <p className="hint">Aucun message ne contient « {q} ».</p>}
            {search.results.map((r) => (
              <button key={r.message_id} className="conv result" onClick={() => navigate(`/c/${r.conversation_id}?m=${r.message_id}`)}>
                <Avatar url={convAvatar(r)} name={convName(r)} size={44} group={isGroup(r)} />
                <div className="conv-body">
                  <div className="conv-top"><span className="conv-name">{convName(r)}</span><span className="conv-time">{formatListTime(r.created_at)}</span></div>
                  <div className="conv-preview wrap">
                    {r.sender_id === user.id ? 'Vous' : (r.sender_name || '').split(' ')[0]} :{' '}
                    {r.content ? <Snippet text={r.content} q={q} /> : <>📎 <Snippet text={r.attachment_name || ''} q={q} /></>}
                  </div>
                </div>
              </button>
            ))}
          </>
        )}
      </nav>

      <div className="me-bar">
        <Avatar url={profile.avatar_url} name={profile.display_name || profile.username} size={40} online />
        <div className="me-info"><strong>{profile.display_name}</strong><small>@{profile.username}</small></div>
        <Link className="round-btn" to="/profile" title="Mon profil" aria-label="Mon profil"><UserRound size={18} /></Link>
        <button className="round-btn" title="Se déconnecter" aria-label="Se déconnecter" onClick={signOut}><LogOut size={18} /></button>
      </div>
    </aside>
  )
}
