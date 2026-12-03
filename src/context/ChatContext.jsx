import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useMatch, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { chatApi } from '../lib/chatApi'
import { uid } from '../lib/format'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const ChatContext = createContext(null)
export const useChat = () => useContext(ChatContext)

export function ChatProvider({ children }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const activeId = useMatch('/c/:conversationId')?.params.conversationId
  const [conversations, setConversations] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef()

  const load = useCallback(async () => {
    try { setConversations(await chatApi.list()); setError('') }
    catch (e) { setError(e.message) }
    setLoaded(true)
  }, [])
  const refresh = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(load, 200) }, [load])

  // Liste mise à jour en temps réel (nouveaux messages, ajout à un groupe, lu / archivé...)
  useEffect(() => {
    load()
    const ch = supabase.channel(`chat-list:${user.id}:${uid()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversation_members' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, refresh)
      .subscribe()
    const onFocus = () => load()   // filet de sécurité (ex. retrait d'un groupe : DELETE non filtrable)
    window.addEventListener('focus', onFocus)
    return () => { clearTimeout(timer.current); supabase.removeChannel(ch); window.removeEventListener('focus', onFocus) }
  }, [user.id, load, refresh])

  const toggleArchive = useCallback(async (conv) => {
    const next = !conv.is_archived
    try {
      await chatApi.setArchived(conv.id, next)
      await load()
      if (next && activeId === conv.id) navigate('/')
      toast(next ? 'Discussion archivée' : 'Discussion désarchivée',
        next ? { action: { label: 'Annuler', onClick: () => chatApi.setArchived(conv.id, false).then(load) } } : {})
    } catch (e) { toast(e.message, { type: 'error' }) }
  }, [activeId, load, navigate, toast])

  const value = useMemo(() => ({ conversations, loaded, error, reload: load, refresh, toggleArchive, activeId }),
    [conversations, loaded, error, load, refresh, toggleArchive, activeId])
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}
