import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { uid } from '../lib/format'

// Membres d'une conversation (avec leur profil) + rafraîchissement temps réel
export function useMembers(conversationId) {
  const [members, setMembers] = useState([])
  const load = useCallback(async () => {
    const { data } = await supabase.from('conversation_members')
      .select('user_id, role, joined_at, last_read_at, profile:profiles(id, username, display_name, avatar_url, about)')
      .eq('conversation_id', conversationId).order('joined_at')
    if (data) setMembers(data)
  }, [conversationId])

  useEffect(() => {
    load()
    const ch = supabase.channel(`members:${conversationId}:${uid()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversation_members', filter: `conversation_id=eq.${conversationId}` }, load)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [conversationId, load])

  return { members, reload: load }
}
