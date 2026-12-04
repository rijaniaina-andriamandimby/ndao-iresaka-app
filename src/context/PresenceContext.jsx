import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

const PresenceContext = createContext({ isOnline: () => false, lastSeen: (_id, fallback) => fallback })
export const usePresence = () => useContext(PresenceContext)

// Présence en ligne (Realtime Presence) + mise à jour de last_seen_at toutes les minutes
export function PresenceProvider({ children }) {
  const { user } = useAuth()
  const [online, setOnline] = useState(() => new Set())
  const [leftAt, setLeftAt] = useState({})

  useEffect(() => {
    let ch
    const t = setTimeout(() => {   // évite le double montage de StrictMode
      ch = supabase.channel('presence:app', { config: { presence: { key: user.id } } })
      ch.on('presence', { event: 'sync' }, () => setOnline(new Set(Object.keys(ch.presenceState()))))
        .on('presence', { event: 'leave' }, ({ key }) => setLeftAt((l) => ({ ...l, [key]: new Date().toISOString() })))
        .subscribe((status) => { if (status === 'SUBSCRIBED') ch.track({ at: Date.now() }) })
    }, 0)
    const touch = () => { if (document.visibilityState === 'visible') supabase.rpc('touch_last_seen').then(() => {}, () => {}) }
    touch()
    const iv = setInterval(touch, 60_000)
    document.addEventListener('visibilitychange', touch)
    return () => { clearTimeout(t); clearInterval(iv); document.removeEventListener('visibilitychange', touch); if (ch) supabase.removeChannel(ch) }
  }, [user.id])

  const value = useMemo(() => ({
    isOnline: (id) => !!id && online.has(id),
    onlineIds: online,
    // dernière connexion : la plus récente entre la valeur en base et la sortie observée en direct
    lastSeen: (id, fallback) => (leftAt[id] && (!fallback || leftAt[id] > fallback) ? leftAt[id] : fallback),
  }), [online, leftAt])

  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
}
