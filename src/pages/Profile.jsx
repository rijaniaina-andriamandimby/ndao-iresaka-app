import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, AtSign, Camera, LogOut, Mail, Save, User } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import Avatar from '../components/Avatar'
import Field from '../components/Field'
import Button from '../components/Button'
import Message from '../components/Message'
import LegalLinks from '../components/LegalLinks'
import { APP_AUTHOR, APP_VERSION, APP_YEAR } from '../lib/app'

const MAX_SIZE = 2 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

export default function Profile() {
  const { user, profile, refreshProfile, signOut } = useAuth()   // profile garanti par ProtectedRoute
  const fileRef = useRef(null)
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState({ type: '', text: '' })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const values = form ?? { display_name: profile.display_name, username: profile.username, about: profile.about }
  const set = (k) => (e) => setForm({ ...values, [k]: e.target.value })

  async function onSave(e) {
    e.preventDefault()
    setSaving(true); setMsg({ type: '', text: '' })
    const { error } = await supabase.from('profiles')
      .update({ display_name: values.display_name.trim(), username: values.username.toLowerCase(), about: values.about })
      .eq('id', user.id)
    setSaving(false)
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
    setUploading(true); setMsg({ type: '', text: '' })

    const fail = (text) => { setUploading(false); setMsg({ type: 'error', text }) }
    const ext = file.type.split('/')[1]
    const path = `${user.id}/avatar-${Date.now()}.${ext}`   // 1er dossier = id utilisateur (exigé par la RLS)
    const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type })
    if (upErr) return fail(upErr.message)

    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const { error } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', user.id)
    if (error) return fail(error.message)

    const { data: files } = await supabase.storage.from('avatars').list(user.id)   // nettoyage des anciennes photos
    const old = (files ?? []).filter((f) => `${user.id}/${f.name}` !== path).map((f) => `${user.id}/${f.name}`)
    if (old.length) await supabase.storage.from('avatars').remove(old)

    await refreshProfile()
    fileRef.current.value = ''
    setUploading(false)
    setMsg({ type: 'ok', text: 'Photo de profil mise à jour.' })
  }

  return (
    <main className="auth with-footer">
      <section className="auth-card">
        <Link className="small back" to="/"><ArrowLeft size={14} style={{ verticalAlign: '-2px' }} /> Retour aux discussions</Link>
        <h1>Mon profil</h1>
        <div className="avatar-row">
          <Avatar url={profile.avatar_url} name={profile.display_name || profile.username} loading={uploading} />
          <div>
            <input ref={fileRef} type="file" accept={TYPES.join(',')} hidden onChange={onAvatar} />
            <Button type="button" icon={Camera} loading={uploading} onClick={() => fileRef.current.click()}>
              {uploading ? 'Envoi…' : 'Changer la photo'}
            </Button>
            <p className="muted small" style={{ margin: '.4rem 0 0' }}>JPG, PNG ou WebP · 2 Mo max</p>
          </div>
        </div>
        <form onSubmit={onSave}>
          <Field label="Nom affiché" icon={User} required maxLength={60} value={values.display_name} onChange={set('display_name')} />
          <Field label="Nom d'utilisateur" icon={AtSign} required value={values.username} onChange={set('username')} />
          <Field label="Email" icon={Mail} value={user.email ?? ''} disabled readOnly />
          <Field label="À propos" as="textarea" maxLength={140} rows={2} value={values.about} onChange={set('about')} />
          {msg.text && <Message type={msg.type}>{msg.text}</Message>}
          <Button variant="primary" icon={Save} loading={saving} disabled={uploading}>{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</Button>
        </form>
        <Button variant="danger" icon={LogOut} onClick={signOut}>Se déconnecter</Button>
      </section>
      <small className="app-credit"><LegalLinks /> · {APP_VERSION} · © {APP_YEAR} {APP_AUTHOR}</small>
    </main>
  )
}
