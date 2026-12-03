import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import Avatar from '../components/Avatar'

const MAX_SIZE = 2 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

export default function Profile() {
  const { user, profile, refreshProfile, signOut } = useAuth()
  const fileRef = useRef(null)
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState({ type: '', text: '' })
  const [busy, setBusy] = useState(false)

  if (!profile) return <div className="splash">Chargement…</div>
  const values = form ?? { display_name: profile.display_name, username: profile.username, about: profile.about }
  const set = (k) => (e) => setForm({ ...values, [k]: e.target.value })

  async function onSave(e) {
    e.preventDefault()
    setBusy(true); setMsg({ type: '', text: '' })
    const { error } = await supabase.from('profiles')
      .update({ display_name: values.display_name.trim(), username: values.username.toLowerCase(), about: values.about })
      .eq('id', user.id)
    setBusy(false)
    if (error) {
      setMsg({ type: 'error', text: error.code === '23505' ? "Ce nom d'utilisateur est déjà pris."
        : error.code === '23514' ? "Nom d'utilisateur invalide (3-30 caractères : a-z, 0-9, _)." : error.message })
    } else {
      setMsg({ type: 'ok', text: 'Profil enregistré.' }); setForm(null); refreshProfile()
    }
  }

  async function onAvatar(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!TYPES.includes(file.type)) return setMsg({ type: 'error', text: 'Format accepté : JPG, PNG ou WebP.' })
    if (file.size > MAX_SIZE) return setMsg({ type: 'error', text: 'Image trop lourde (2 Mo maximum).' })
    setBusy(true); setMsg({ type: '', text: '' })

    const ext = file.type.split('/')[1]
    const path = `${user.id}/avatar-${Date.now()}.${ext}`   // 1er dossier = id utilisateur (exigé par la RLS)
    const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type })
    if (upErr) { setBusy(false); return setMsg({ type: 'error', text: upErr.message }) }

    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const { error } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', user.id)
    if (error) { setBusy(false); return setMsg({ type: 'error', text: error.message }) }

    // Nettoyage des anciennes photos
    const { data: files } = await supabase.storage.from('avatars').list(user.id)
    const old = (files ?? []).filter(f => `${user.id}/${f.name}` !== path).map(f => `${user.id}/${f.name}`)
    if (old.length) await supabase.storage.from('avatars').remove(old)

    setBusy(false); fileRef.current.value = ''
    setMsg({ type: 'ok', text: 'Photo de profil mise à jour.' }); refreshProfile()
  }

  return (
    <main className="auth">
      <section className="auth-card">
        <Link className="small" to="/">← Retour aux discussions</Link>
        <h1>Mon profil</h1>
        <div className="avatar-row">
          <Avatar url={profile.avatar_url} name={profile.display_name || profile.username} />
          <div>
            <input ref={fileRef} type="file" accept={TYPES.join(',')} hidden onChange={onAvatar} />
            <button type="button" className="btn" disabled={busy} onClick={() => fileRef.current.click()}>Changer la photo</button>
            <p className="muted small">JPG, PNG ou WebP · 2 Mo max</p>
          </div>
        </div>
        <form onSubmit={onSave}>
          <label>Nom affiché<input required maxLength={60} value={values.display_name} onChange={set('display_name')} /></label>
          <label>Nom d'utilisateur<input required value={values.username} onChange={set('username')} /></label>
          <label>Email<input value={user.email ?? ''} disabled /></label>
          <label>À propos<textarea maxLength={140} rows={2} value={values.about} onChange={set('about')} /></label>
          {msg.text && <p className={msg.type === 'error' ? 'error' : 'success'} role="status">{msg.text}</p>}
          <button className="btn primary" disabled={busy}>Enregistrer les modifications</button>
        </form>
        <button className="btn danger" onClick={signOut}>Se déconnecter</button>
      </section>
    </main>
  )
}
