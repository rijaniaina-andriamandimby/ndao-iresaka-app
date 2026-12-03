import { useLayoutEffect, useRef } from 'react'
import { Ban, Loader2, Pencil, Trash2 } from 'lucide-react'
import { formatDay, formatFull, formatTime, sameDay } from '../../lib/format'
import Avatar from '../Avatar'

const CLUSTER_MS = 5 * 60 * 1000
const joined = (a, b) => a && b && a.type !== 'system' && b.type !== 'system' && a.sender_id === b.sender_id
  && sameDay(a.created_at, b.created_at) && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < CLUSTER_MS

export default function MessageList({ messages, loading, userId, memberMap, group, hasMore, loadingMore, loadMore, isNew, onEdit, onDelete }) {
  const ref = useRef(null)
  const stick = useRef(true)
  const prepending = useRef(false)
  const prevHeight = useRef(0)

  // Garde le scroll en bas pour les nouveaux messages, et la position lors du chargement de l'historique
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (prepending.current) { el.scrollTop = el.scrollHeight - prevHeight.current; prepending.current = false }
    else if (stick.current || messages.at(-1)?.sender_id === userId) el.scrollTop = el.scrollHeight
  }, [messages, userId])

  async function onScroll() {
    const el = ref.current
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    if (el.scrollTop < 60 && hasMore && !loadingMore) {
      prevHeight.current = el.scrollHeight; prepending.current = true
      if (!(await loadMore())) prepending.current = false
    }
  }

  if (loading) return (
    <div className="messages" aria-busy="true">
      {[['theirs', 'w40'], ['theirs', 'w60'], ['mine', 'w50'], ['mine', 'w30'], ['theirs', 'w50']].map(([side, w], i) => (
        <div key={i} className={`row ${side} start`}><div className={`skel bubble-skel ${w}`} /></div>
      ))}
    </div>
  )
  if (messages.length === 0) return <div className="messages"><p className="no-messages">Aucun message. Dites bonjour 👋</p></div>

  return (
    <div className="messages" ref={ref} onScroll={onScroll}>
      {loadingMore && <div className="more"><Loader2 size={18} className="spin" /></div>}
      {messages.map((m, i) => {
        const prev = messages[i - 1], next = messages[i + 1]
        const newDay = !prev || !sameDay(prev.created_at, m.created_at)
        const day = newDay && <div className="day" key={`d${m.id}`}>{formatDay(m.created_at)}</div>
        if (m.type === 'system') return [day, <div key={m.id} className={`system ${isNew(m.id) ? 'new' : ''}`}>{m.content}</div>]

        const mine = m.sender_id === userId
        const start = !joined(prev, m), end = !joined(m, next)
        const sender = m.sender ?? memberMap[m.sender_id]
        const name = sender?.display_name || sender?.username || 'Ancien membre'
        const deleted = !!m.deleted_at
        return [day, (
          <div key={m.id} className={`row ${mine ? 'mine' : 'theirs'} ${start ? 'start' : ''} ${end ? 'end' : ''} ${isNew(m.id) ? 'new' : ''}`}>
            {!mine && <div className="row-avatar">{end && <Avatar url={sender?.avatar_url} name={name} size={28} />}</div>}
            <div className="bubble-col">
              {!mine && group && start && <span className="sender">{name}</span>}
              <div className="bubble-line">
                {mine && !deleted && (
                  <div className="actions">
                    <button className="mini-btn" title="Modifier" aria-label="Modifier le message" onClick={() => onEdit(m)}><Pencil size={14} /></button>
                    <button className="mini-btn" title="Supprimer" aria-label="Supprimer le message" onClick={() => onDelete(m)}><Trash2 size={14} /></button>
                  </div>
                )}
                <div className={`bubble ${deleted ? 'deleted' : ''}`} title={formatFull(m.created_at)}>
                  {deleted ? <><Ban size={14} /> Message supprimé</> : <>{m.content}{m.edited_at && <span className="edited"> · modifié</span>}</>}
                </div>
              </div>
              {end && <span className="meta">{formatTime(m.created_at)}</span>}
            </div>
          </div>
        )]
      })}
    </div>
  )
}
