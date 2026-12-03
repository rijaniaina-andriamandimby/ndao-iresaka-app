export default function Avatar({ url, name = '?', size = 96 }) {
  const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?'
  return url
    ? <img className="avatar" src={url} alt={`Photo de ${name}`} width={size} height={size} />
    : <div className="avatar avatar-fallback" style={{ width: size, height: size, fontSize: size / 2.6 }} aria-label={`Initiales de ${name}`}>{initials}</div>
}
