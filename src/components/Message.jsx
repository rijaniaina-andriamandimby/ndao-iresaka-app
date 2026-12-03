import { AlertCircle, CheckCircle2 } from 'lucide-react'

export default function Message({ type = 'error', children }) {
  const Icon = type === 'error' ? AlertCircle : CheckCircle2
  return (
    <p className={`msg ${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" /><span>{children}</span>
    </p>
  )
}
