import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router-dom'
import { ArrowLeft, Info, MessageCircleOff, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useChat } from '../../context/ChatContext'
import { useToast } from '../../context/ToastContext'
import { useMessages } from '../../hooks/useMessages'
import { useMembers } from '../../hooks/useMembers'
import { chatApi } from '../../lib/chatApi'
import { convAvatar, convName, isGroup } from '../../lib/chat'
import Avatar from '../Avatar'
import { ConfirmDialog } from '../Modal'
import MessageList from './MessageList'
import Composer from './Composer'
import InfoPanel from './InfoPanel'

export default function ChatWindow() {
  const { conversationId } = useParams()
  const { conversations, loaded } = useChat()
  const conv = conversations.find((c) => c.id === conversationId)
  if (!loaded) return <section className="thread"><div className="messages" aria-busy="true" /></section>
  if (!conv) return (
    <section className="thread empty-chat">
      <div><span className="hero-icon"><MessageCircleOff size={28} /></span>
        <h3>Discussion introuvable</h3><p>Elle n'existe plus ou vous n'en faites plus partie.</p>
        <Link className="btn primary" to="/">Retour aux discussions</Link></div>
    </section>
  )
  return <ChatThread key={conv.id} conv={conv} />
}

function ChatThread({ conv }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const { infoOpen, setInfoOpen } = useOutletContext()
  const { messages, loading, error, hasMore, loadingMore, loadMore, send, edit, remove, isNew } = useMessages(conv.id)
  const { members, reload: reloadMembers } = useMembers(conv.id)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const group = isGroup(conv)
  const memberMap = useMemo(() => Object.fromEntries(members.map((m) => [m.user_id, m.profile])), [members])
  const last = messages.at(-1)

  // Marque la discussion comme lue (ouverture, nouveaux messages, retour sur l'onglet)
  useEffect(() => {
    if (loading) return
    const mark = () => document.visibilityState === 'visible' && chatApi.markRead(conv.id).catch(() => {})
    const t = setTimeout(mark, 300)
    window.addEventListener('focus', mark)
    return () => { clearTimeout(t); window.removeEventListener('focus', mark) }
  }, [conv.id, last?.id, loading])

  // Un message système (ajout / départ...) change la liste des membres
  useEffect(() => { if (last?.type === 'system') reloadMembers() }, [last?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e) => { toast(e.message, { type: 'error' }); throw e }
  const handleSend = (text) => send(text).catch(fail)
  const handleEdit = (id, text) => edit(id, text).then(() => setEditing(null)).catch(fail)
  const handleDelete = async () => {
    try { await remove(deleting.id); if (editing?.id === deleting.id) setEditing(null) }
    catch (e) { toast(e.message, { type: 'error' }) }
  }

  return (
    <>
      <section className="thread">
        <header className="thread-head">
          <Link className="round-btn only-mobile" to="/" aria-label="Retour"><ArrowLeft size={18} /></Link>
          <Avatar url={convAvatar(conv)} name={convName(conv)} size={42} group={group} />
          <div className="thread-title">
            <strong>{convName(conv)}</strong>
            <small>{group ? `${members.length || ''} membres`.trim() : `@${conv.other_username}`}</small>
          </div>
          <button className={`round-btn ${infoOpen ? 'on' : ''}`} onClick={() => setInfoOpen(!infoOpen)} aria-pressed={infoOpen} aria-label="Informations"><Info size={18} /></button>
        </header>
        {error && <p className="list-error">{error}</p>}
        <MessageList messages={messages} loading={loading} userId={user.id} memberMap={memberMap} group={group}
          hasMore={hasMore} loadingMore={loadingMore} loadMore={loadMore} isNew={isNew}
          onEdit={setEditing} onDelete={setDeleting} />
        <Composer onSend={handleSend} editing={editing} onSaveEdit={handleEdit} onCancelEdit={() => setEditing(null)} />
      </section>

      {infoOpen && <InfoPanel conv={conv} members={members} reloadMembers={reloadMembers} onClose={() => setInfoOpen(false)} />}
      {deleting && (
        <ConfirmDialog danger icon={Trash2} title="Supprimer le message ?" confirmLabel="Supprimer"
          message="Le message sera supprimé pour tous les participants. Cette action est définitive."
          onClose={() => setDeleting(null)} onConfirm={handleDelete} />
      )}
    </>
  )
}
