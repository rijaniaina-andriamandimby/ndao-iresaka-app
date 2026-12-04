import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Download, Loader2, X } from 'lucide-react'
import { downloadFile, useSignedUrl } from '../../lib/storage'
import { useToast } from '../../context/ToastContext'

// Visionneuse plein écran : flèches clavier / boutons, Échap pour fermer
export default function Lightbox({ images, start = 0, onClose }) {
  const [i, setI] = useState(start)
  const { toast } = useToast()
  const a = images[i]
  const { url } = useSignedUrl(a.storage_path)
  const go = useCallback((d) => setI((n) => (n + d + images.length) % images.length), [images.length])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [go, onClose])

  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Visionneuse d'images" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <header className="lb-bar">
        <span>{a.file_name}{images.length > 1 && ` · ${i + 1}/${images.length}`}</span>
        <div>
          <button className="lb-btn" aria-label="Télécharger" onClick={() => downloadFile(a.storage_path, a.file_name).catch((e) => toast(e.message, { type: 'error' }))}><Download size={20} /></button>
          <button className="lb-btn" aria-label="Fermer" onClick={onClose}><X size={20} /></button>
        </div>
      </header>
      {images.length > 1 && <button className="lb-btn lb-nav prev" aria-label="Précédente" onClick={() => go(-1)}><ChevronLeft size={26} /></button>}
      <div className="lb-stage" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        {url ? <img key={a.id} src={url} alt={a.file_name} /> : <Loader2 size={32} className="spin" />}
      </div>
      {images.length > 1 && <button className="lb-btn lb-nav next" aria-label="Suivante" onClick={() => go(1)}><ChevronRight size={26} /></button>}
    </div>, document.body)
}
