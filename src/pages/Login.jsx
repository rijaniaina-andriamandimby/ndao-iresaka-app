import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'

export default function Login() {
  const { signIn, signInWithOAuth } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error } = await signIn(form)
    if (error) setError(error.message === 'Invalid login credentials'
      ? 'Email ou mot de passe incorrect.'
      : error.message === 'Email not confirmed'
        ? 'Confirmez votre adresse email avant de vous connecter.' : error.message)
    setBusy(false)
  }

  return (
    <AuthLayout title="Se connecter" subtitle="Retrouvez vos discussions."
      footer={<>Pas encore de compte ? <Link to="/register">Créer un compte</Link></>}>
      <form onSubmit={onSubmit}>
        <label>Email<input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></label>
        <label>Mot de passe<input type="password" required autoComplete="current-password" value={form.password} onChange={set('password')} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <Link className="small" to="/forgot-password">Mot de passe oublié ?</Link>
      </form>
      <div className="divider"><span>ou</span></div>
      <div className="oauth">
        <button className="btn" onClick={() => signInWithOAuth('google')}>Continuer avec Google</button>
        <button className="btn" onClick={() => signInWithOAuth('github')}>Continuer avec GitHub</button>
      </div>
    </AuthLayout>
  )
}
