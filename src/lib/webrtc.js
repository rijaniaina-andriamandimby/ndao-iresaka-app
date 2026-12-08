// Connexion pair-à-pair (WebRTC) pour un appel 1-1. Indépendant de Supabase : la signalisation est injectée
// (onSignal pour envoyer, handleSignal pour recevoir), ce qui permet de la tester seule dans un navigateur.
//
//   const peer = createPeer({ iceServers, localStream, onSignal, onRemoteStream, onState })
//   appelant : await peer.makeOffer()          appelé : peer.handleSignal('offer', payload) répond automatiquement
export function createPeer({ iceServers, localStream, onSignal, onRemoteStream, onState }) {
  const pc = new RTCPeerConnection({ iceServers })
  const remote = new MediaStream()
  const pendingCandidates = []          // candidats reçus avant l'offre / la réponse
  let queue = Promise.resolve()         // les signaux sont traités un par un, dans l'ordre

  localStream?.getTracks().forEach((t) => pc.addTrack(t, localStream))

  pc.ontrack = (e) => {
    if (!remote.getTracks().includes(e.track)) remote.addTrack(e.track)
    onRemoteStream?.(remote)
  }
  pc.onicecandidate = (e) => { if (e.candidate) onSignal?.('candidate', e.candidate.toJSON()) }
  pc.onconnectionstatechange = () => onState?.(pc.connectionState)

  async function flushCandidates() {
    while (pendingCandidates.length) await pc.addIceCandidate(pendingCandidates.shift()).catch(() => {})
  }

  async function process(kind, payload) {
    if (pc.signalingState === 'closed') return
    if (kind === 'offer') {
      await pc.setRemoteDescription(payload)
      await flushCandidates()
      await pc.setLocalDescription(await pc.createAnswer())
      onSignal?.('answer', pc.localDescription.toJSON())
    } else if (kind === 'answer') {
      if (pc.signalingState !== 'have-local-offer') return        // doublon ou réponse tardive
      await pc.setRemoteDescription(payload)
      await flushCandidates()
    } else if (kind === 'candidate') {
      if (pc.remoteDescription) await pc.addIceCandidate(payload).catch(() => {})
      else pendingCandidates.push(payload)
    }
  }

  const setEnabled = (kind, enabled) =>
    localStream?.[kind === 'audio' ? 'getAudioTracks' : 'getVideoTracks']().forEach((t) => { t.enabled = enabled })

  return {
    pc,
    remoteStream: remote,
    async makeOffer() {
      await pc.setLocalDescription(await pc.createOffer())
      onSignal?.('offer', pc.localDescription.toJSON())
    },
    handleSignal(kind, payload) {
      queue = queue.then(() => process(kind, payload))
      return queue
    },
    setMicEnabled: (on) => setEnabled('audio', on),
    setCameraEnabled: (on) => setEnabled('video', on),
    close() { try { pc.close() } catch { /* déjà fermée */ } },
  }
}

// Capture micro (+ caméra) avec des messages d'erreur lisibles (en français)
export async function getCallMedia(kind) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Les appels nécessitent une connexion sécurisée (HTTPS). Ouvrez l'application via son adresse https:// ou localhost.")
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: kind === 'video' ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    })
  } catch (e) {
    const cam = kind === 'video' ? ' et la caméra' : ''
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw new Error(`Autorisez l'accès au micro${cam} dans votre navigateur pour passer un appel.`)
    if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') throw new Error(`Aucun micro${cam} détecté sur cet appareil.`)
    if (e.name === 'NotReadableError') throw new Error(`Le micro${cam} est déjà utilisé par une autre application.`)
    throw new Error("Impossible d'accéder au micro. Réessayez.")
  }
}
