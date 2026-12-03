import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'

export default function Register() {
  const { signUp } = useAuth()
  const [form, setForm] = useState({ displayName: '', username: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(form.username)) return setError("Nom d'utilisateur : 3 à 30 caractères (lettres, chiffres, _).")
    if (form.password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')
    if (form.password !== form.confirm) return setError('Les mots de passe ne correspondent pas.')
    setBusy(true)
    const { data, error } = await signUp(form)
    setBusy(false)
    if (error) return setError(error.message)
    // Si la confirmation email est activée, il n'y a pas encore de session
    if (!data.session) setSent(true)
  }

  if (sent) return (
    <AuthLayout title="Vérifiez votre boîte mail" subtitle={`Un lien de confirmation a été envoyé à ${form.email}.`}
      footer={<Link to="/login">Retour à la connexion</Link>} />
  )

  return (
    <AuthLayout title="Créer un compte" footer={<>Déjà inscrit ? <Link to="/login">Se connecter</Link></>}>
      <form onSubmit={onSubmit}>
        <label>Nom affiché<input required maxLength={60} value={form.displayName} onChange={set('displayName')} /></label>
        <label>Nom d'utilisateur<input required value={form.username} onChange={set('username')} autoComplete="username" /></label>
        <label>Email<input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></label>
        <label>Mot de passe<input type="password" required autoComplete="new-password" value={form.password} onChange={set('password')} /></label>
        <label>Confirmer le mot de passe<input type="password" required autoComplete="new-password" value={form.confirm} onChange={set('confirm')} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Création…' : 'Créer mon compte'}</button>
      </form>
    </AuthLayout>
  )
}
