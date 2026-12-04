import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

// Indicateur « écrit… » via Realtime Broadcast (aucune donnée stockée)
export function useTyping(conversationId, me) {
  const [typers, setTypers] = useState({})   // userId -> { name, until }
  const chRef = useRef(null)
  const last = useRef(0)

  useEffect(() => {
    let ch
    // setTimeout(0) : évite de créer/détruire le canal pendant le double rendu de React StrictMode
    const t = setTimeout(() => {
      ch = supabase.channel(`typing:${conversationId}`)
      ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.user_id === me.id) return
        setTypers((p) => ({ ...p, [payload.user_id]: { name: payload.name, until: Date.now() + 3500 } }))
      }).subscribe()
      chRef.current = ch
    }, 0)
    const iv = setInterval(() => setTypers((p) => {
      const now = Date.now()
      const next = Object.fromEntries(Object.entries(p).filter(([, v]) => v.until > now))
      return Object.keys(next).length === Object.keys(p).length ? p : next
    }), 1000)
    return () => { clearTimeout(t); clearInterval(iv); chRef.current = null; if (ch) supabase.removeChannel(ch) }
  }, [conversationId, me.id])

  const notify = useCallback(() => {
    const now = Date.now()
    if (now - last.current < 2000 || !chRef.current) return
    last.current = now
    chRef.current.send({ type: 'broadcast', event: 'typing', payload: { user_id: me.id, name: me.name } })
  }, [me.id, me.name])

  const clear = useCallback((userId) => setTypers((p) => {
    if (!p[userId]) return p
    const { [userId]: _, ...rest } = p
    return rest
  }), [])

  return { names: Object.values(typers).map((t) => t.name), notify, clear }
}
