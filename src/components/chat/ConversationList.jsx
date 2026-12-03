import { useMemo, useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { Archive, ArchiveRestore, LogOut, MessageSquarePlus, Search, SquarePen, UserRound, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useChat } from '../../context/ChatContext'
import { convAvatar, convName, isGroup, previewText } from '../../lib/chat'
import { formatListTime, normalize } from '../../lib/format'
import Avatar from '../Avatar'

export default function ConversationList({ onNew }) {
  const { user, profile, signOut } = useAuth()
  const { conversations, loaded, error, toggleArchive } = useChat()
  const [tab, setTab] = useState('inbox')
  const [query, setQuery] = useState('')

  const archivedCount = conversations.filter((c) => c.is_archived).length
  const items = useMemo(() => {
    const q = normalize(query.trim())
    return conversations.filter((c) => c.is_archived === (tab === 'archived'))
      .filter((c) => !q || normalize(convName(c)).includes(q) || normalize(previewText(c, user.id)).includes(q))
  }, [conversations, tab, query, user.id])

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
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher dans les discussions" aria-label="Rechercher dans les discussions" />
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
        {loaded && items.length === 0 && (
          <div className="empty">
            <span className="hero-icon"><MessageSquarePlus size={26} /></span>
            <strong>{query ? 'Aucun résultat' : tab === 'archived' ? 'Aucune discussion archivée' : 'Aucune discussion'}</strong>
            {!query && tab === 'inbox' && <button className="btn primary" onClick={() => onNew('direct')}><SquarePen size={16} /> Nouveau message</button>}
          </div>
        )}
        {items.map((c) => (
          <NavLink key={c.id} to={`/c/${c.id}`} className={({ isActive }) => `conv ${isActive ? 'active' : ''} ${c.unread_count > 0 ? 'unread' : ''}`}>
            <Avatar url={convAvatar(c)} name={convName(c)} size={52} group={isGroup(c)} />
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
      </nav>

      <div className="me-bar">
        <Avatar url={profile.avatar_url} name={profile.display_name || profile.username} size={40} />
        <div className="me-info"><strong>{profile.display_name}</strong><small>@{profile.username}</small></div>
        <Link className="round-btn" to="/profile" title="Mon profil" aria-label="Mon profil"><UserRound size={18} /></Link>
        <button className="round-btn" title="Se déconnecter" aria-label="Se déconnecter" onClick={signOut}><LogOut size={18} /></button>
      </div>
    </aside>
  )
}
