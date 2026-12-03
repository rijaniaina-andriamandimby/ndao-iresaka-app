import { Loader2, Users } from 'lucide-react'

export default function Avatar({ url, name = '?', size = 96, loading = false, group = false }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
  return (
    <div className="avatar-wrap" style={{ width: size, height: size }}>
      {url
        ? <img key={url} className="avatar" src={url} alt={`Photo de ${name}`} width={size} height={size} />
        : <div className={`avatar avatar-fallback ${group ? 'group' : ''}`} style={{ fontSize: size / 2.6 }} aria-label={name}>
            {group ? <Users size={size / 2} aria-hidden="true" /> : initials}
          </div>}
      {loading && <div className="avatar-loading"><Loader2 size={size / 3} className="spin" aria-label="Envoi en cours" /></div>}
    </div>
  )
}
