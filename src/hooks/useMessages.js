import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { storageBucket } from '../lib/storage'
import { prepareFile, safeName } from '../lib/files'
import { uid } from '../lib/format'

const PAGE = 40
const SELECT = '*, sender:profiles(id, username, display_name, avatar_url), attachments(*)'
const byDate = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || (a.id < b.id ? -1 : 1)
const mergeRows = (...lists) => {
  const map = new Map()
  for (const l of lists) for (const r of l) map.set(r.id, { ...map.get(r.id), ...r })
  return [...map.values()].sort(byDate)
}

// Messages d'une conversation : historique paginé, temps réel, pièces jointes, saut vers un message
export function useMessages(conversationId, focusId) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [atLatest, setAtLatest] = useState(true)
  const [missed, setMissed] = useState(0)
  const [error, setError] = useState('')
  const fresh = useRef(new Set())
  const latestRef = useRef(true)
  const upsert = useCallback((row) => setMessages((prev) => mergeRows(prev, [row])), [])
  const setLatest = (v) => { latestRef.current = v; setAtLatest(v) }

  const fetchOne = useCallback(async (id) => {
    const { data } = await supabase.from('messages').select(SELECT).eq('id', id).maybeSingle()
    if (data) upsert(data)
  }, [upsert])

  const loadLatest = useCallback(async () => {
    const { data, error } = await supabase.from('messages').select(SELECT).eq('conversation_id', conversationId)
      .order('created_at', { ascending: false }).limit(PAGE)
    if (error) { setError(error.message); return }
    setMessages((prev) => mergeRows(data, latestRef.current ? prev : []))
    setHasMore(data.length === PAGE); setLatest(true); setMissed(0)
  }, [conversationId])

  // Charge une fenêtre de messages autour d'un message précis (résultat de recherche)
  const jumpTo = useCallback(async (id) => {
    const { data: target } = await supabase.from('messages').select(SELECT).eq('id', id).eq('conversation_id', conversationId).maybeSingle()
    if (!target) return false
    const [before, after] = await Promise.all([
      supabase.from('messages').select(SELECT).eq('conversation_id', conversationId).lt('created_at', target.created_at).order('created_at', { ascending: false }).limit(30),
      supabase.from('messages').select(SELECT).eq('conversation_id', conversationId).gt('created_at', target.created_at).order('created_at', { ascending: true }).limit(60),
    ])
    const afterRows = after.data ?? [], beforeRows = before.data ?? []
    setMessages(mergeRows(beforeRows, [target], afterRows))
    setHasMore(beforeRows.length === 30)
    setLatest(afterRows.length < 60); setMissed(0)
    return true
  }, [conversationId])

  useEffect(() => {
    let cancelled = false
    const filter = `conversation_id=eq.${conversationId}`
    const ch = supabase.channel(`messages:${conversationId}:${uid()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter }, (p) => {
        if (!latestRef.current) { setMissed((n) => n + 1); return }       // fenêtre historique : on ne mélange pas
        fresh.current.add(p.new.id)
        if (p.new.type === 'text' || p.new.type === 'system') upsert(p.new)
        else fetchOne(p.new.id)                                             // médias : récupérer aussi les attachments
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter }, (p) => upsert(p.new))
      .subscribe()

    ;(async () => {
      if (focusId && (await jumpTo(focusId))) { if (!cancelled) setLoading(false); return }
      await loadLatest()
      if (!cancelled) setLoading(false)
    })()
    return () => { cancelled = true; supabase.removeChannel(ch) }
  }, [conversationId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Un nouveau résultat de recherche dans la même conversation
  useEffect(() => {
    if (!focusId || loading) return
    if (!messages.some((m) => m.id === focusId)) jumpTo(focusId)
  }, [focusId]) // eslint-disable-line react-hooks/exhaustive-deps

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
    fresh.current.add(data.id)
    if (!latestRef.current) await loadLatest()
    upsert(data)
  }, [conversationId, upsert, loadLatest])

  // Téléverse les fichiers dans Storage puis crée le message via la RPC
  const sendFiles = useCallback(async (items, caption = '') => {
    const uploaded = []
    try {
      const metas = await Promise.all(items.map(async (item) => {
        const p = await prepareFile(item)
        const path = `${conversationId}/${crypto.randomUUID()}-${safeName(p.name)}`
        const { error } = await storageBucket().upload(path, p.blob, { contentType: p.type, cacheControl: '3600' })
        if (error) throw new Error(`Échec de l'envoi de « ${p.name} » : ${error.message}`)
        uploaded.push(path)
        return { path, file_name: p.name, width: p.width, height: p.height, duration_ms: item.duration_ms ?? null, waveform: item.waveform ?? null }
      }))
      const { data: id, error } = await supabase.rpc('send_attachment_message',
        { p_conversation_id: conversationId, p_caption: caption, p_attachments: metas })
      if (error) throw new Error(error.message)
      fresh.current.add(id)
      if (!latestRef.current) await loadLatest()
      await fetchOne(id)
    } catch (e) {
      if (uploaded.length) storageBucket().remove(uploaded).catch(() => {})   // nettoie les fichiers orphelins
      throw e
    }
  }, [conversationId, fetchOne, loadLatest])

  const edit = useCallback(async (id, content) => {
    const { data, error } = await supabase.from('messages').update({ content }).eq('id', id).select(SELECT).single()
    if (error) throw new Error(error.message)
    upsert(data)
  }, [upsert])

  // Suppression : fichiers Storage d'abord, puis suppression douce du message
  const remove = useCallback(async (message) => {
    const paths = (message.attachments ?? []).map((a) => a.storage_path)
    if (paths.length) await storageBucket().remove(paths).catch(() => {})
    const { data, error } = await supabase.from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', message.id).select(SELECT).single()
    if (error) throw new Error(error.message)
    upsert({ ...data, attachments: [] })
  }, [upsert])

  return {
    messages, loading, error, hasMore, loadingMore, loadMore, atLatest, missed, goLatest: loadLatest,
    send, sendFiles, edit, remove, isNew: (id) => fresh.current.has(id),
  }
}
