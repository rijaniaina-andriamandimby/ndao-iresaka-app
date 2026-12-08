import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Info, MessageCircleOff, Phone, Trash2, UploadCloud, Video } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useChat } from '../../context/ChatContext'
import { usePresence } from '../../context/PresenceContext'
import { useToast } from '../../context/ToastContext'
import { useCall } from '../../context/CallContext'
import { useMessages } from '../../hooks/useMessages'
import { useMembers } from '../../hooks/useMembers'
import { useTyping } from '../../hooks/useTyping'
import { chatApi } from '../../lib/chatApi'
import { convAvatar, convName, isGroup } from '../../lib/chat'
import { formatLastSeen } from '../../lib/format'
import Avatar from '../Avatar'
import { ConfirmDialog } from '../Modal'
import MessageList from './MessageList'
import Composer from './Composer'
import InfoPanel from './InfoPanel'
import Lightbox from './Lightbox'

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

function typingText(names) {
  if (names.length === 1) return `${names[0]} écrit…`
  if (names.length === 2) return `${names[0]} et ${names[1]} écrivent…`
  return 'Plusieurs personnes écrivent…'
}

function ChatThread({ conv }) {
  const { user, profile } = useAuth()
  const { toast } = useToast()
  const { isOnline, lastSeen } = usePresence()
  const { startCall, call } = useCall()
  const { infoOpen, setInfoOpen } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const focusId = params.get('m')
  const { messages, loading, error, hasMore, loadingMore, loadMore, atLatest, missed, goLatest, send, sendFiles, edit, remove, isNew } = useMessages(conv.id, focusId)
  const { members, reload: reloadMembers } = useMembers(conv.id)
  const typing = useTyping(conv.id, { id: user.id, name: (profile.display_name || profile.username).split(' ')[0] })
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [viewer, setViewer] = useState(null)       // { images, index }
  const [dragging, setDragging] = useState(false)
  const composerRef = useRef(null)
  const depth = useRef(0)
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

  useEffect(() => { if (last?.type === 'system') reloadMembers() }, [last?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (last && last.sender_id !== user.id) typing.clear(last.sender_id) }, [last?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e) => { toast(e.message, { type: 'error' }); throw e }
  const handleSend = (text) => send(text).catch(fail)
  const handleSendFiles = (items, caption) => sendFiles(items, caption).catch(fail)
  const handleEdit = (id, text) => edit(id, text).then(() => setEditing(null)).catch(fail)
  const handleDelete = async () => {
    try { await remove(deleting); if (editing?.id === deleting.id) setEditing(null) }
    catch (e) { toast(e.message, { type: 'error' }) }
  }

  // Glisser-déposer de fichiers sur la conversation
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files')
  const dnd = {
    onDragEnter: (e) => { if (hasFiles(e)) { e.preventDefault(); depth.current++; setDragging(true) } },
    onDragOver: (e) => { if (hasFiles(e)) e.preventDefault() },
    onDragLeave: (e) => { if (hasFiles(e) && --depth.current <= 0) { depth.current = 0; setDragging(false) } },
    onDrop: (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth.current = 0; setDragging(false); if (!editing) composerRef.current?.addFiles(e.dataTransfer.files) },
  }

  const other = members.filter((m) => m.user_id !== user.id)
  const onlineCount = other.filter((m) => isOnline(m.user_id)).length
  const direct = !group && isOnline(conv.other_user_id)
  const subtitle = group
    ? `${members.length || ''} membres${onlineCount ? ` · ${onlineCount} en ligne` : ''}`.trim()
    : direct ? 'En ligne' : formatLastSeen(lastSeen(conv.other_user_id, conv.other_last_seen_at)) || `@${conv.other_username}`

  return (
    <>
      <section className="thread" {...dnd}>
        <header className="thread-head">
          <Link className="round-btn only-mobile" to="/" aria-label="Retour"><ArrowLeft size={18} /></Link>
          <Avatar url={convAvatar(conv)} name={convName(conv)} size={42} group={group} online={direct} />
          <div className="thread-title">
            <strong>{convName(conv)}</strong>
            <small className={direct ? 'online-text' : ''}>{subtitle}</small>
          </div>
          {!group && (
            <>
              <button className="round-btn" onClick={() => startCall(conv, 'audio')} disabled={!!call} aria-label="Appel vocal" title="Appel vocal"><Phone size={18} /></button>
              <button className="round-btn" onClick={() => startCall(conv, 'video')} disabled={!!call} aria-label="Appel vidéo" title="Appel vidéo"><Video size={18} /></button>
            </>
          )}
          <button className={`round-btn ${infoOpen ? 'on' : ''}`} onClick={() => setInfoOpen(!infoOpen)} aria-pressed={infoOpen} aria-label="Informations"><Info size={18} /></button>
        </header>
        {error && <p className="list-error">{error}</p>}
        <MessageList messages={messages} loading={loading} userId={user.id} memberMap={memberMap} members={members} group={group}
          hasMore={hasMore} loadingMore={loadingMore} loadMore={loadMore} isNew={isNew}
          onEdit={setEditing} onDelete={setDeleting} onOpenImage={(images, index) => setViewer({ images, index })}
          focusId={focusId} onFocused={() => setParams({}, { replace: true })}
          atLatest={atLatest} missed={missed} goLatest={goLatest} />
        <div className="typing-slot" aria-live="polite">
          {typing.names.length > 0 && <div className="typing"><span className="dots"><i /><i /><i /></span>{typingText(typing.names)}</div>}
        </div>
        <Composer ref={composerRef} onSend={handleSend} onSendFiles={handleSendFiles} editing={editing}
          onSaveEdit={handleEdit} onCancelEdit={() => setEditing(null)} onTyping={typing.notify} />
        {dragging && <div className="drop-overlay"><UploadCloud size={40} /><strong>Déposez vos fichiers ici</strong><span>Images, documents, audio · 25 Mo max</span></div>}
      </section>

      {infoOpen && <InfoPanel conv={conv} members={members} reloadMembers={reloadMembers} onClose={() => setInfoOpen(false)} />}
      {viewer && <Lightbox images={viewer.images} start={viewer.index} onClose={() => setViewer(null)} />}
      {deleting && (
        <ConfirmDialog danger icon={Trash2} title="Supprimer le message ?" confirmLabel="Supprimer"
          message={deleting.attachments?.length ? "Le message et ses fichiers seront supprimés pour tous les participants. Cette action est définitive."
            : 'Le message sera supprimé pour tous les participants. Cette action est définitive.'}
          onClose={() => setDeleting(null)} onConfirm={handleDelete} />
      )}
    </>
  )
}
