import { useCallback, useEffect, useRef, useState } from 'react'

export const MAX_VOICE_MS = 5 * 60 * 1000
const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']

const downsample = (arr, n) => {
  if (arr.length === 0) return Array(n).fill(0.1)
  return Array.from({ length: n }, (_, i) => {
    const a = Math.floor((i * arr.length) / n), b = Math.max(a + 1, Math.floor(((i + 1) * arr.length) / n))
    const slice = arr.slice(a, b)
    return Math.round(Math.max(...slice) * 100) / 100
  })
}

// Enregistreur de notes vocales (MediaRecorder + niveau sonore en direct)
export function useVoiceRecorder() {
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [levels, setLevels] = useState([])
  const r = useRef({})

  const cleanup = useCallback(() => {
    const s = r.current
    clearInterval(s.timer)
    s.stream?.getTracks().forEach((t) => t.stop())
    s.ctx?.close?.().catch(() => {})
    r.current = {}
    setRecording(false); setElapsed(0); setLevels([])
  }, [])

  useEffect(() => () => { try { r.current.mr?.state === 'recording' && r.current.mr.stop() } catch { /* noop */ } cleanup() }, [cleanup])

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
      throw new Error("L'enregistrement audio n'est pas pris en charge par ce navigateur (HTTPS requis).")
    let stream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'Accès au micro refusé. Autorisez-le dans votre navigateur.' : "Micro introuvable.") }

    const mimeType = MIMES.find((m) => MediaRecorder.isTypeSupported(m))
    const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    const chunks = [], peaks = []
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data)

    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const analyser = ctx.createAnalyser(); analyser.fftSize = 256
    ctx.createMediaStreamSource(stream).connect(analyser)
    const buf = new Uint8Array(analyser.fftSize)
    const startedAt = Date.now()
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += ((v - 128) / 128) ** 2
      const level = Math.min(1, Math.sqrt(sum / buf.length) * 3.2)
      peaks.push(level)
      setLevels((l) => [...l.slice(-39), level])
      setElapsed(Date.now() - startedAt)
    }, 100)

    r.current = { mr, stream, ctx, timer, chunks, peaks, startedAt, mimeType: mr.mimeType || mimeType || 'audio/webm' }
    mr.start(250)
    setRecording(true)
  }, [])

  // Termine et renvoie { blob, duration_ms, waveform, ext } (null si trop court)
  const stop = useCallback(() => new Promise((resolve) => {
    const s = r.current
    if (!s.mr) return resolve(null)
    s.mr.onstop = () => {
      const duration_ms = Date.now() - s.startedAt
      const type = (s.mimeType || 'audio/webm').split(';')[0]
      const blob = new Blob(s.chunks, { type })
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
      const waveform = downsample(s.peaks, 40)
      cleanup()
      resolve(duration_ms < 700 ? null : { blob, duration_ms, waveform, ext })
    }
    s.mr.stop()
  }), [cleanup])

  const cancel = useCallback(() => {
    const s = r.current
    if (s.mr && s.mr.state !== 'inactive') { s.mr.onstop = null; s.mr.stop() }
    cleanup()
  }, [cleanup])

  return { recording, elapsed, levels, start, stop, cancel }
}
