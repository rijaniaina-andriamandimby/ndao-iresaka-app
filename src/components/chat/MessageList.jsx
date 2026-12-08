import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, Ban, Check, CheckCheck, Hand, Loader2, Pencil, Phone, PhoneMissed, Trash2 } from 'lucide-react'
import { formatDay, formatFull, formatTime, sameDay } from '../../lib/format'
import { callLogKind } from '../../lib/chat'
import Avatar from '../Avatar'
import MessageAttachments from './Attachments'

const CLUSTER_MS = 5 * 60 * 1000
const joined = (a, b) => a && b && a.type !== 'system' && b.type !== 'system' && a.sender_id === b.sender_id
  && sameDay(a.created_at, b.created_at) && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < CLUSTER_MS

// Statut d'un de mes messages : Envoyé / Vu (1-1) / Vu par … (groupe)
function Status({ m, members, userId, group }) {
  const seen = members.filter((o) => o.user_id !== userId && o.last_read_at && Date.parse(o.last_read_at) >= Date.parse(m.created_at))
  if (!seen.length) return <span className="status"><Check size={13} /> Envoyé</span>
  if (!group) return <span className="status seen"><CheckCheck size={13} /> Vu</span>
  const names = seen.map((s) => (s.profile?.display_name || s.profile?.username || '').split(' ')[0])
  return <span className="status seen"><CheckCheck size={13} /> Vu par {names.length <= 2 ? names.join(', ') : `${names.length} personnes`}</span>
}

function CallLogIcon({ content }) {
  const k = callLogKind(content)
  if (!k) return null
  const Icon = k === 'ok' ? Phone : PhoneMissed
  return <Icon size={13} className="inline-icon" aria-hidden="true" />
}

export default function MessageList({ messages, loading, userId, memberMap, members, group, hasMore, loadingMore, loadMore, isNew,
  onEdit, onDelete, onOpenImage, focusId, onFocused, atLatest, missed, goLatest }) {
  const ref = useRef(null)
  const stick = useRef(true)
  const prepending = useRef(false)
  const prevHeight = useRef(0)
  const focused = useRef(null)
  const focusTimer = useRef()
  const [showDown, setShowDown] = useState(false)
  const [highlight, setHighlight] = useState(null)
  const [activeId, setActiveId] = useState(null)   // tap sur mobile : affiche les actions

  const lastMineId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]
      if (m.sender_id === userId && m.type !== 'system' && !m.deleted_at) return m.id
    }
    return null
  }, [messages, userId])

  // Scroll : bas pour les nouveaux messages, position conservée quand on charge l'historique
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (prepending.current) { el.scrollTop = el.scrollHeight - prevHeight.current; prepending.current = false }
    else if (stick.current || (atLatest && messages.at(-1)?.sender_id === userId)) el.scrollTop = el.scrollHeight
  }, [messages, userId, atLatest])

  // Saut vers un message (résultat de recherche) + surbrillance temporaire
  useEffect(() => {
    if (!focusId) { focused.current = null; return }
    if (loading || focused.current === focusId) return
    const el = ref.current?.querySelector(`[data-mid="${focusId}"]`)
    if (!el) return
    focused.current = focusId
    stick.current = false
    el.scrollIntoView({ block: 'center' })
    setHighlight(focusId)
    focusTimer.current = setTimeout(() => { setHighlight(null); onFocused?.() }, 2200)
  }, [focusId, messages, loading, onFocused])
  useEffect(() => () => clearTimeout(focusTimer.current), [])

  async function onScroll() {
    const el = ref.current
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    stick.current = dist < 120 && atLatest
    setShowDown(dist > 400 || !atLatest)
    if (el.scrollTop < 60 && hasMore && !loadingMore) {
      prevHeight.current = el.scrollHeight; prepending.current = true
      if (!(await loadMore())) prepending.current = false
    }
  }

  async function toBottom() {
    stick.current = true
    if (!atLatest) await goLatest()
    requestAnimationFrame(() => ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' }))
  }

  if (loading) return (
    <div className="messages" aria-busy="true">
      {[['theirs', 'w40'], ['theirs', 'w60'], ['mine', 'w50'], ['mine', 'w30'], ['theirs', 'w50']].map(([side, w], i) => (
        <div key={i} className={`row ${side} start`}><div className={`skel bubble-skel ${w}`} /></div>
      ))}
    </div>
  )
  if (messages.length === 0) return <div className="messages"><p className="no-messages">Aucun message. Dites bonjour <Hand size={16} className="inline-icon" aria-hidden="true" /></p></div>

  return (
    <div className="messages-wrap">
      <div className="messages" ref={ref} onScroll={onScroll}>
        {loadingMore && <div className="more"><Loader2 size={18} className="spin" /></div>}
        {messages.map((m, i) => {
          const prev = messages[i - 1], next = messages[i + 1]
          const day = (!prev || !sameDay(prev.created_at, m.created_at)) && <div className="day" key={`d${m.id}`}>{formatDay(m.created_at)}</div>
          if (m.type === 'system') return [day, <div key={m.id} data-mid={m.id} className={`system ${isNew(m.id) ? 'new' : ''}`}><CallLogIcon content={m.content} />{m.content}</div>]

          const mine = m.sender_id === userId
          const start = !joined(prev, m), end = !joined(m, next)
          const sender = m.sender ?? memberMap[m.sender_id]
          const name = sender?.display_name || sender?.username || 'Ancien membre'
          const deleted = !!m.deleted_at
          const media = !deleted && m.attachments?.length > 0
          const mediaOnly = media && !m.content && m.attachments.every((a) => a.kind === 'image')
          const canEdit = !media || !!m.content
          return [day, (
            <div key={m.id} data-mid={m.id}
              className={`row ${mine ? 'mine' : 'theirs'} ${start ? 'start' : ''} ${end ? 'end' : ''} ${isNew(m.id) ? 'new' : ''} ${activeId === m.id ? 'active' : ''} ${highlight === m.id ? 'focus' : ''}`}>
              {!mine && <div className="row-avatar">{end && <Avatar url={sender?.avatar_url} name={name} size={28} />}</div>}
              <div className="bubble-col">
                {!mine && group && start && <span className="sender">{name}</span>}
                <div className="bubble-line" onClick={() => mine && setActiveId((id) => (id === m.id ? null : m.id))}>
                  {mine && !deleted && (
                    <div className="actions" onClick={(e) => e.stopPropagation()}>
                      {canEdit && <button className="mini-btn" title="Modifier" aria-label="Modifier le message" onClick={() => onEdit(m)}><Pencil size={14} /></button>}
                      <button className="mini-btn" title="Supprimer" aria-label="Supprimer le message" onClick={() => onDelete(m)}><Trash2 size={14} /></button>
                    </div>
                  )}
                  <div className={`bubble ${deleted ? 'deleted' : ''} ${media ? 'has-media' : ''} ${mediaOnly ? 'media-only' : ''}`} title={formatFull(m.created_at)}>
                    {deleted ? <><Ban size={14} /> Message supprimé</>
                      : media ? <>
                        <MessageAttachments attachments={m.attachments} onOpenImage={onOpenImage} />
                        {m.content && <div className="caption">{m.content}{m.edited_at && <span className="edited"> · modifié</span>}</div>}
                      </> : <>{m.content}{m.edited_at && <span className="edited"> · modifié</span>}</>}
                  </div>
                </div>
                {(end || m.id === lastMineId) && (
                  <span className="meta">{formatTime(m.created_at)}{m.id === lastMineId && <Status m={m} members={members} userId={userId} group={group} />}</span>
                )}
              </div>
            </div>
          )]
        })}
      </div>
      {showDown && (
        <button className="to-bottom" onClick={toBottom} aria-label="Aller aux derniers messages">
          <ArrowDown size={18} />{missed > 0 && <span className="badge">{missed}</span>}
        </button>
      )}
    </div>
  )
}
