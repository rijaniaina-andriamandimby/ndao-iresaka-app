import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { chatApi } from '../lib/chatApi'
import { convAvatar, convName } from '../lib/chat'
import { createPeer, getCallMedia } from '../lib/webrtc'
import { getIceServers } from '../lib/ice'
import { startRingtone, stopRingtone } from '../lib/ringtone'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const CallContext = createContext(null)
export const useCall = () => useContext(CallContext)

const RING_TIMEOUT_MS = 45_000        // sonnerie maximale
const RECONNECT_GRACE_MS = 12_000     // coupure réseau tolérée avant d'abandonner
const TERMINAL = ['declined', 'missed', 'cancelled', 'ended', 'failed']

// Texte affiché brièvement à la fin d'un appel (null = on ferme sans rien afficher)
function endText(status, direction) {
  if (status === 'ended') return 'Appel terminé'
  if (status === 'failed') return 'La connexion a échoué'
  if (status === 'declined') return direction === 'out' ? 'Appel refusé' : null
  if (status === 'missed') return direction === 'out' ? 'Pas de réponse' : 'Appel manqué'
  if (status === 'cancelled') return direction === 'out' ? null : 'Appel manqué'
  return null
}

export function CallProvider({ children }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [call, setCallState] = useState(null)      // { id, kind, direction, phase, peer, startedAt, endedText }
  const [remote, setRemote] = useState(null)       // { stream, video }
  const [localStream, setLocalStream] = useState(null)
  const [flags, setFlags] = useState({ muted: false, cameraOff: false, reconnecting: false })
  const callRef = useRef(null)
  const s = useRef({ id: null, peer: null, stream: null, sigChannel: null, seen: new Set(), timers: {}, notif: null })
  const h = useRef({})                              // dernières versions des gestionnaires (évite les closures périmées)

  const setCall = useCallback((c) => { callRef.current = c; setCallState(c) }, [])
  const patch = useCallback((p) => setCall({ ...callRef.current, ...p }), [setCall])

  // Libère tout : minuteries, sonnerie, connexion, micro / caméra, canal de signalisation
  const teardown = useCallback(() => {
    const st = s.current
    clearTimeout(st.timers.ring); clearTimeout(st.timers.reconnect)
    stopRingtone()
    st.notif?.close?.(); st.notif = null
    st.peer?.close(); st.peer = null
    st.stream?.getTracks().forEach((t) => t.stop()); st.stream = null
    if (st.sigChannel) { supabase.removeChannel(st.sigChannel); st.sigChannel = null }
    st.id = null; st.seen = new Set()
    setLocalStream(null); setRemote(null)
    setFlags({ muted: false, cameraOff: false, reconnecting: false })
  }, [])

  // Fin d'appel côté écran : message court puis fermeture
  const finish = useCallback((status) => {
    const c = callRef.current
    teardown()
    if (!c) return
    const text = endText(status, c.direction)
    if (!text) { setCall(null); return }
    setCall({ ...c, phase: 'ended', endedText: text })
    setTimeout(() => { if (callRef.current?.id === c.id && callRef.current.phase === 'ended') setCall(null) }, 2500)
  }, [teardown, setCall])

  const endRemote = (id, reason) => chatApi.endCall(id, reason).catch(() => {})

  const hangup = useCallback((reason = 'hangup') => {
    const c = callRef.current
    if (!c || c.phase === 'ended') return
    const status = c.phase === 'ringing' ? (c.direction === 'in' ? 'declined' : 'cancelled') : reason === 'failed' ? 'failed' : 'ended'
    endRemote(c.id, reason)
    finish(status)
  }, [finish])

  // Connexion pair-à-pair + échange des signaux (offre / réponse / candidats) via la base
  const openSession = useCallback(async (id, role, stream) => {
    const st = s.current
    const peer = createPeer({
      iceServers: getIceServers(),
      localStream: stream,
      onSignal: (kind, payload) => chatApi.sendSignal(id, kind, payload).catch(() => {}),
      onRemoteStream: (rs) => setRemote({ stream: rs, video: rs.getVideoTracks().length > 0 }),
      onState: (state) => {
        if (st.id !== id) return
        if (state === 'connected') {
          clearTimeout(st.timers.reconnect)
          stopRingtone()
          setFlags((f) => ({ ...f, reconnecting: false }))
          if (callRef.current?.phase !== 'active') patch({ phase: 'active', startedAt: Date.now() })
        } else if (state === 'disconnected') {
          setFlags((f) => ({ ...f, reconnecting: true }))
          clearTimeout(st.timers.reconnect)
          st.timers.reconnect = setTimeout(() => hangup('failed'), RECONNECT_GRACE_MS)
        } else if (state === 'failed') hangup('failed')
      },
    })
    st.peer = peer

    const process = (row) => {
      if (st.id !== id || row.sender_id === user.id || st.seen.has(row.id)) return
      st.seen.add(row.id)
      peer.handleSignal(row.kind, row.payload).catch((e) => console.warn('[call] signal ignoré', e))
    }
    await new Promise((resolve) => {
      st.sigChannel = supabase.channel(`call-signals:${id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `call_id=eq.${id}` }, (p) => process(p.new))
        .subscribe((status) => { if (['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT'].includes(status)) resolve() })
    })
    // rattrapage : signaux envoyés avant l'abonnement (l'offre notamment)
    const { data } = await supabase.from('call_signals').select('id, sender_id, kind, payload').eq('call_id', id).order('id')
    data?.forEach(process)
    if (role === 'out') await peer.makeOffer()
  }, [user.id, patch, hangup])

  // ---- Appel sortant ----
  const startCall = useCallback(async (conv, kind) => {
    if (callRef.current) { toast('Vous êtes déjà en appel', { type: 'error' }); return }
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {})
    let stream
    try { stream = await getCallMedia(kind) } catch (e) { toast(e.message, { type: 'error' }); return }
    let id
    try { id = await chatApi.startCall(conv.id, kind) }
    catch (e) { stream.getTracks().forEach((t) => t.stop()); toast(e.message, { type: 'error' }); return }

    const st = s.current
    st.id = id; st.stream = stream; setLocalStream(stream)
    setCall({ id, kind, direction: 'out', phase: 'ringing', conversationId: conv.id,
      peer: { id: conv.other_user_id, name: convName(conv), avatar: convAvatar(conv) } })
    startRingtone('outgoing')
    st.timers.ring = setTimeout(() => { endRemote(id, 'timeout'); finish('missed') }, RING_TIMEOUT_MS)
    try { await openSession(id, 'out', stream) }
    catch (e) { console.warn('[call]', e); toast("Impossible d'établir l'appel", { type: 'error' }); hangup('failed') }
  }, [toast, setCall, openSession, finish, hangup])

  // ---- Appel entrant ----
  const onIncoming = useCallback(async (row) => {
    if (callRef.current || row.status !== 'ringing') return          // déjà en appel (le serveur l'interdit aussi)
    const [{ data: prof }, { data: fresh }] = await Promise.all([
      supabase.from('profiles').select('id, display_name, username, avatar_url').eq('id', row.caller_id).maybeSingle(),
      supabase.from('calls').select('status').eq('id', row.id).maybeSingle(),
    ])
    if (callRef.current || fresh?.status !== 'ringing') return       // annulé pendant le chargement
    const name = prof?.display_name || prof?.username || 'Appel entrant'
    const st = s.current
    st.id = row.id
    setCall({ id: row.id, kind: row.kind, direction: 'in', phase: 'ringing', conversationId: row.conversation_id,
      peer: { id: row.caller_id, name, avatar: prof?.avatar_url } })
    startRingtone('incoming')
    st.timers.ring = setTimeout(() => { endRemote(row.id, 'timeout'); finish('missed') }, RING_TIMEOUT_MS)
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try {
        st.notif = new Notification(`Appel ${row.kind === 'video' ? 'vidéo' : 'vocal'} entrant`, { body: name, tag: 'call', icon: '/icon-192.png', requireInteraction: true })
        st.notif.onclick = () => window.focus()
      } catch { /* notifications indisponibles */ }
    }
  }, [setCall, finish])

  const accept = useCallback(async () => {
    const c = callRef.current
    const st = s.current
    if (!c || c.direction !== 'in' || c.phase !== 'ringing') return
    stopRingtone(); clearTimeout(st.timers.ring); st.notif?.close?.()
    let stream
    try { stream = await getCallMedia(c.kind) }
    catch (e) { toast(e.message, { type: 'error' }); endRemote(c.id, 'hangup'); finish('declined'); return }
    if (callRef.current?.id !== c.id) { stream.getTracks().forEach((t) => t.stop()); return }   // l'appelant a raccroché entre-temps
    try { await chatApi.answerCall(c.id) }
    catch (e) { stream.getTracks().forEach((t) => t.stop()); toast(e.message, { type: 'error' }); finish('missed'); return }
    st.stream = stream; setLocalStream(stream)
    patch({ phase: 'connecting' })
    try { await openSession(c.id, 'in', stream) }
    catch (e) { console.warn('[call]', e); hangup('failed') }
  }, [toast, finish, patch, openSession, hangup])

  // Changement d'état de l'appel en cours (décroché, raccroché, refusé...)
  const onRow = useCallback((row) => {
    const c = callRef.current
    if (!c || row.id !== c.id) return
    if (TERMINAL.includes(row.status)) { finish(row.status); return }
    if (row.status === 'accepted' && c.direction === 'out' && c.phase === 'ringing') {
      stopRingtone(); clearTimeout(s.current.timers.ring)
      patch({ phase: 'connecting' })
    }
  }, [finish, patch])

  // Au démarrage : récupère un appel entrant en cours de sonnerie, et clôt les appels laissés ouverts (page rechargée / fermée)
  const scan = useCallback(async () => {
    const { data } = await supabase.from('calls').select('*').in('status', ['ringing', 'accepted']).order('created_at')
    for (const row of data ?? []) {
      if (callRef.current?.id === row.id) continue
      const age = Date.now() - new Date(row.created_at).getTime()
      if (row.status === 'ringing' && row.callee_id === user.id && age < RING_TIMEOUT_MS) await onIncoming(row)
      else endRemote(row.id, row.status === 'accepted' ? 'failed' : age >= RING_TIMEOUT_MS ? 'timeout' : 'hangup')
    }
  }, [user.id, onIncoming])

  h.current = { onIncoming, onRow, scan }

  useEffect(() => {
    let ch
    const t = setTimeout(() => {   // évite le double montage de StrictMode
      const f = (col) => `${col}=eq.${user.id}`
      ch = supabase.channel(`calls:${user.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls', filter: f('callee_id') }, (p) => h.current.onIncoming(p.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: f('callee_id') }, (p) => h.current.onRow(p.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: f('caller_id') }, (p) => h.current.onRow(p.new))
        .subscribe((status) => { if (status === 'SUBSCRIBED') h.current.scan() })
    }, 0)
    return () => { clearTimeout(t); if (ch) supabase.removeChannel(ch) }
  }, [user.id])

  // Libère micro / caméra si la page est quittée
  useEffect(() => () => teardown(), [teardown])

  const toggleMute = useCallback(() => {
    setFlags((f) => { s.current.peer?.setMicEnabled(f.muted); return { ...f, muted: !f.muted } })
  }, [])
  const toggleCamera = useCallback(() => {
    setFlags((f) => { s.current.peer?.setCameraEnabled(f.cameraOff); return { ...f, cameraOff: !f.cameraOff } })
  }, [])

  const value = useMemo(() => ({
    call, remote, localStream, flags, startCall, accept, hangup, toggleMute, toggleCamera,
    incoming: call?.direction === 'in' && call.phase === 'ringing',
  }), [call, remote, localStream, flags, startCall, accept, hangup, toggleMute, toggleCamera])

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>
}
