import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

// Plein écran affiché pendant la déconnexion (fondu à l'entrée et à la sortie)
export default function SignOutOverlay({ open }) {
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) { setMounted(true); return }
    const t = setTimeout(() => setMounted(false), 300)
    return () => clearTimeout(t)
  }, [open])
  if (!mounted) return null
  return (
    <div className={`overlay ${open ? '' : 'out'}`} role="status" aria-live="polite">
      <div className="overlay-box">
        <Loader2 size={28} className="spin" aria-hidden="true" />
        <span>Déconnexion en cours…</span>
      </div>
    </div>
  )
}
