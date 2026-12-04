import { useEffect, useRef, useState } from 'react'
import { Download, File as FileIcon, FileArchive, FileSpreadsheet, FileText, ImageOff, Pause, Play } from 'lucide-react'
import { downloadFile, useSignedUrl } from '../../lib/storage'
import { formatDuration } from '../../lib/format'
import { formatSize } from '../../lib/files'
import { useToast } from '../../context/ToastContext'

export function SignedImage({ a, className = '', style }) {
  const { url, error } = useSignedUrl(a.storage_path)
  const [loaded, setLoaded] = useState(false)
  if (error) return <div className={`img-fallback ${className}`} style={style}><ImageOff size={22} /></div>
  return (
    <div className={`img-wrap ${loaded ? 'loaded' : 'skel'} ${className}`} style={style}>
      {url && <img src={url} alt={a.file_name} loading="lazy" onLoad={() => setLoaded(true)} />}
    </div>
  )
}

function ImageGrid({ images, onOpen }) {
  const shown = images.slice(0, 4), extra = images.length - 4
  if (images.length === 1) {
    const a = images[0]
    const ratio = a.width && a.height ? { aspectRatio: `${a.width} / ${a.height}` } : { aspectRatio: '4 / 3' }
    return <button className="img-tile single" onClick={() => onOpen(images, 0)} aria-label={`Ouvrir ${a.file_name}`}><SignedImage a={a} style={ratio} /></button>
  }
  return (
    <div className={`img-grid n${shown.length}`}>
      {shown.map((a, i) => (
        <button key={a.id} className="img-tile" onClick={() => onOpen(images, i)} aria-label={`Ouvrir ${a.file_name}`}>
          <SignedImage a={a} />
          {extra > 0 && i === 3 && <span className="more-badge">+{extra}</span>}
        </button>
      ))}
    </div>
  )
}

function iconFor(a) {
  if (a.mime_type.includes('pdf') || a.mime_type.startsWith('text/') || a.mime_type.includes('word')) return FileText
  if (a.mime_type.includes('sheet') || a.mime_type.includes('excel') || a.mime_type.includes('csv')) return FileSpreadsheet
  if (a.mime_type.includes('zip')) return FileArchive
  return FileIcon
}

function FileCard({ a }) {
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const Icon = iconFor(a)
  async function dl() {
    setBusy(true)
    try { await downloadFile(a.storage_path, a.file_name) } catch (e) { toast(e.message, { type: 'error' }) }
    setBusy(false)
  }
  return (
    <button className="file-card" onClick={dl} disabled={busy} title="Télécharger">
      <span className="file-icon"><Icon size={22} /></span>
      <span className="file-info"><strong>{a.file_name}</strong><small>{formatSize(a.size_bytes)}</small></span>
      <Download size={18} className="file-dl" />
    </button>
  )
}

let currentAudio = null   // une seule note vocale lue à la fois
const FALLBACK_BARS = Array.from({ length: 32 }, (_, i) => 0.25 + 0.5 * Math.abs(Math.sin(i * 1.7)))

function VoicePlayer({ a }) {
  const { url } = useSignedUrl(a.storage_path)
  const ref = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const [rate, setRate] = useState(1)
  const bars = a.meta?.waveform?.length ? a.meta.waveform : FALLBACK_BARS
  const dur = a.duration_ms || 0
  const progress = dur ? Math.min(1, t / dur) : 0

  useEffect(() => () => { if (currentAudio === ref.current) currentAudio = null }, [])

  function toggle() {
    const el = ref.current
    if (!el || !url) return
    if (el.paused) { if (currentAudio && currentAudio !== el) currentAudio.pause(); currentAudio = el; el.play().catch(() => {}) }
    else el.pause()
  }
  function seek(e) {
    const el = ref.current
    if (!el || !dur) return
    const rect = e.currentTarget.getBoundingClientRect()
    el.currentTime = (Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * dur) / 1000
  }
  function nextRate() {
    const n = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1
    setRate(n); if (ref.current) ref.current.playbackRate = n
  }

  return (
    <div className="voice">
      <button className="voice-play" onClick={toggle} disabled={!url} aria-label={playing ? 'Pause' : 'Lire le message vocal'}>
        {playing ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <div className="wave" onClick={seek} role="slider" aria-label="Position de lecture" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        {bars.map((v, i) => <span key={i} className={i / bars.length < progress ? 'on' : ''} style={{ height: `${Math.max(12, v * 100)}%` }} />)}
      </div>
      <span className="vtime">{formatDuration(playing || t > 0 ? t : dur)}</span>
      <button className="rate" onClick={nextRate} aria-label="Vitesse de lecture">{rate}x</button>
      {url && <audio ref={ref} src={url} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setT(0) }}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime * 1000)} />}
    </div>
  )
}

export default function MessageAttachments({ attachments, onOpenImage }) {
  const list = [...attachments].sort((a, b) => a.position - b.position)
  const images = list.filter((a) => a.kind === 'image')
  return (
    <>
      {images.length > 0 && <ImageGrid images={images} onOpen={onOpenImage} />}
      {list.filter((a) => a.kind !== 'image').map((a) => (a.kind === 'audio' ? <VoicePlayer key={a.id} a={a} /> : <FileCard key={a.id} a={a} />))}
    </>
  )
}
