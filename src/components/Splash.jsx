import { Loader2 } from 'lucide-react'

export default function Splash({ text = 'Chargement…' }) {
  return (
    <div className="splash" role="status">
      <Loader2 size={30} className="spin" aria-hidden="true" />
      <span>{text}</span>
    </div>
  )
}
