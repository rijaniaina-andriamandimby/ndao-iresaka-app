import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'

// Bouton avec icône + état de chargement (spinner)
export default function Button({ icon: Icon, loading = false, variant = 'default', className = '', children, disabled, ...rest }) {
  return (
    <button className={`btn ${variant} ${className}`} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading ? <Loader2 size={18} className="spin" aria-hidden="true" /> : Icon && <Icon size={18} aria-hidden="true" />}
      <span>{children}</span>
    </button>
  )
}

export function LinkButton({ icon: Icon, to, variant = 'default', children }) {
  return (
    <Link className={`btn ${variant}`} to={to}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      <span>{children}</span>
    </Link>
  )
}
