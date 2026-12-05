import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { uid } from '../lib/format'

const COLUMNS = 'id, username, display_name, avatar_url, about, last_seen_at'

// Liste des utilisateurs inscrits (sans soi-même), triée par nom, avec filtre optionnel par nom ou @pseudo.
// Sans recherche : les `limit` premiers sont chargés directement. Un nouvel inscrit apparaît en temps réel.
export function useUsers(query = '', { limit = 50 } = {}) {
  const { user } = useAuth()
  const [users, setUsers] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)             // incrémenté pour forcer un rechargement
  const q = query.trim().replace(/[%,()*\\]/g, '')   // caractères spéciaux du filtre PostgREST

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const t = setTimeout(async () => {
      let req = supabase.from('profiles').select(COLUMNS, { count: 'exact' }).neq('id', user.id)
      if (q) req = req.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
      const { data, count, error } = await req.order('display_name').order('username').limit(limit)
      if (cancelled) return
      if (error) setError(error.message)
      else { setUsers(data ?? []); setTotal(count ?? data?.length ?? 0); setError('') }
      setLoading(false)
    }, q ? 250 : 0)
    return () => { cancelled = true; clearTimeout(t) }
  }, [q, limit, user.id, tick])

  // Nouveau compte créé -> rechargement (INSERT seulement : les UPDATE de last_seen_at toutes les minutes seraient trop bruyants).
  // Nécessite que `profiles` soit dans la publication supabase_realtime (migration module 4) ; sinon, rechargement au retour sur l'onglet.
  useEffect(() => {
    let timer
    const reload = () => { clearTimeout(timer); timer = setTimeout(() => setTick((n) => n + 1), 300) }
    const ch = supabase.channel(`profiles-new:${uid()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, reload)
      .subscribe()
    window.addEventListener('focus', reload)
    return () => { clearTimeout(timer); supabase.removeChannel(ch); window.removeEventListener('focus', reload) }
  }, [])

  return { users, total, loading, error, truncated: total > users.length }
}
