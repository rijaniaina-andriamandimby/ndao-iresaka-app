import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { uid } from '../lib/format'

const PAGE = 40
const SELECT = '*, sender:profiles(id, username, display_name, avatar_url)'
const byDate = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || (a.id < b.id ? -1 : 1)
const mergeRows = (...lists) => {
  const map = new Map()
  for (const l of lists) for (const r of l) map.set(r.id, { ...map.get(r.id), ...r })
  return [...map.values()].sort(byDate)
}

// Messages d'une conversation : historique paginé + temps réel (INSERT / UPDATE)
export function useMessages(conversationId) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const fresh = useRef(new Set())   // ids reçus pendant la session (pour l'animation d'entrée)
  const upsert = useCallback((row) => setMessages((prev) => mergeRows(prev, [row])), [])

  useEffect(() => {
    let cancelled = false
    const filter = `conversation_id=eq.${conversationId}`
    const ch = supabase.channel(`messages:${conversationId}:${uid()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter },
        (p) => { fresh.current.add(p.new.id); upsert(p.new) })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter }, (p) => upsert(p.new))
      .subscribe()

    supabase.from('messages').select(SELECT).eq('conversation_id', conversationId)
      .order('created_at', { ascending: false }).limit(PAGE)
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setError(error.message)
        else { setMessages((prev) => mergeRows(data, prev)); setHasMore(data.length === PAGE) }
        setLoading(false)
      })
    return () => { cancelled = true; supabase.removeChannel(ch) }
  }, [conversationId, upsert])

  // Charge les messages plus anciens ; retourne le nombre de lignes ajoutées
  const loadMore = useCallback(async () => {
    const oldest = messages[0]
    if (!oldest || loadingMore) return 0
    setLoadingMore(true)
    const { data, error } = await supabase.from('messages').select(SELECT).eq('conversation_id', conversationId)
      .lt('created_at', oldest.created_at).order('created_at', { ascending: false }).limit(PAGE)
    setLoadingMore(false)
    if (error) { setError(error.message); return 0 }
    setMessages((prev) => mergeRows(data, prev)); setHasMore(data.length === PAGE)
    return data.length
  }, [messages, loadingMore, conversationId])

  const send = useCallback(async (content) => {
    const { data, error } = await supabase.from('messages').insert({ conversation_id: conversationId, content }).select(SELECT).single()
    if (error) throw new Error(error.message)
    fresh.current.add(data.id); upsert(data)
  }, [conversationId, upsert])

  const edit = useCallback(async (id, content) => {
    const { data, error } = await supabase.from('messages').update({ content }).eq('id', id).select(SELECT).single()
    if (error) throw new Error(error.message)
    upsert(data)
  }, [upsert])

  const remove = useCallback(async (id) => {
    const { data, error } = await supabase.from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', id).select(SELECT).single()
    if (error) throw new Error(error.message)
    upsert(data)
  }, [upsert])

  return { messages, loading, error, hasMore, loadingMore, loadMore, send, edit, remove, isNew: (id) => fresh.current.has(id) }
}
