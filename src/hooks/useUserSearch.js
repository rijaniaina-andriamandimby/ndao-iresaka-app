import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

// Recherche d'utilisateurs par nom ou @pseudo (avec délai anti-rafale)
export function useUserSearch(query) {
  const { user } = useAuth()
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const q = query.trim().replace(/[%,()*\\]/g, '')
  const tooShort = q.length < 2

  useEffect(() => {
    if (tooShort) { setResults([]); setLoading(false); return }
    setLoading(true)
    let cancelled = false
    const t = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id, username, display_name, avatar_url, about')
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`).neq('id', user.id).limit(20)
      if (!cancelled) { setResults(data ?? []); setLoading(false) }
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [q, tooShort, user.id])

  return { results, loading, tooShort }
}
