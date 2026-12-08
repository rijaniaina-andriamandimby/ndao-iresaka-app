import { useEffect, useRef, useState } from 'react'
import { Loader2, Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react'
import { useCall } from '../../context/CallContext'
import { formatDuration } from '../../lib/format'
import Avatar from '../Avatar'

function Media({ stream, muted = false, className = '' }) {
  const ref = useRef(null)
  useEffect(() => { if (ref.current) ref.current.srcObject = stream ?? null }, [stream])
  return <video ref={ref} className={className} autoPlay playsInline muted={muted} />
}

function useElapsed(since) {
  const [, tick] = useState(0)
  useEffect(() => { if (!since) return; const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i) }, [since])
  return since ? formatDuration(Date.now() - since) : ''
}

export default function CallOverlay() {
  const { call, remote, localStream, flags, accept, hangup, toggleMute, toggleCamera } = useCall()
  const elapsed = useElapsed(call?.startedAt)
  if (!call) return null

  const video = call.kind === 'video'
  const { phase, direction } = call
  const ringingIn = direction === 'in' && phase === 'ringing'
  const showRemote = video && remote?.video && phase === 'active'
  const label = video ? 'vidéo' : 'vocal'
  const status =
    phase === 'ended' ? call.endedText
    : ringingIn ? `Appel ${label} entrant`
    : phase === 'ringing' ? 'Appel en cours…'
    : phase === 'connecting' ? 'Connexion…'
    : flags.reconnecting ? 'Reconnexion…' : elapsed

  return (
    <div className={`call-overlay ${showRemote ? 'has-video' : ''}`} role="dialog" aria-modal="true" aria-label={`Appel ${label} avec ${call.peer.name}`}>
      {/* La balise vidéo distante joue aussi le son des appels vocaux */}
      <Media stream={remote?.stream} className={`call-remote ${showRemote ? '' : 'hidden'}`} />

      {!showRemote && (
        <div className="call-center">
          <Avatar url={call.peer.avatar} name={call.peer.name} size={128} />
          <h2>{call.peer.name}</h2>
          <p className="call-status" aria-live="polite">{(phase === 'connecting' || (phase === 'ringing' && !ringingIn)) && <Loader2 size={16} className="spin" />} {status}</p>
        </div>
      )}
      {showRemote && <div className="call-top"><strong>{call.peer.name}</strong><span aria-live="polite">{status}</span></div>}

      {video && localStream && phase !== 'ended' && !ringingIn && (
        <Media stream={localStream} muted className={`call-local ${flags.cameraOff ? 'off' : ''}`} />
      )}

      {phase !== 'ended' && (
        <div className="call-controls">
          {ringingIn ? (
            <>
              <button className="call-btn end" onClick={() => hangup()} aria-label="Refuser l'appel"><PhoneOff size={26} /></button>
              <button className="call-btn accept" onClick={accept} aria-label="Répondre à l'appel">{video ? <Video size={26} /> : <Phone size={26} />}</button>
            </>
          ) : (
            <>
              <button className={`call-btn ${flags.muted ? 'off' : ''}`} onClick={toggleMute} aria-pressed={flags.muted} aria-label={flags.muted ? 'Réactiver le micro' : 'Couper le micro'}>
                {flags.muted ? <MicOff size={24} /> : <Mic size={24} />}
              </button>
              {video && (
                <button className={`call-btn ${flags.cameraOff ? 'off' : ''}`} onClick={toggleCamera} aria-pressed={flags.cameraOff} aria-label={flags.cameraOff ? 'Activer la caméra' : 'Couper la caméra'}>
                  {flags.cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
                </button>
              )}
              <button className="call-btn end" onClick={() => hangup()} aria-label="Raccrocher"><PhoneOff size={26} /></button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
