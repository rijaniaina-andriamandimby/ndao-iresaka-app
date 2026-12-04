import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Recherche globale dans le contenu des messages (et noms de fichiers)
export function useMessageSearch(query) {
  const q = query.trim()
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (q.length < 2) { setResults([]); setLoading(false); return }
    setLoading(true)
    let cancelled = false
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('search_messages', { p_query: q, p_limit: 30 })
      if (!cancelled) { setResults(data ?? []); setLoading(false) }
    }, 350)
    return () => { cancelled = true; clearTimeout(t) }
  }, [q])
  return { results, loading }
}
