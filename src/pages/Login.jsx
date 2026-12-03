import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LogIn, Mail } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import PasswordInput from '../components/PasswordInput'
import Button from '../components/Button'
import Message from '../components/Message'
import { GoogleIcon, GithubIcon } from '../components/BrandIcons'

export default function Login() {
  const { signIn, signInWithOAuth } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [oauth, setOauth] = useState('')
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

  async function onOAuth(provider) {
    setOauth(provider); setError('')
    const { error } = await signInWithOAuth(provider)
    if (error) { setError(error.message); setOauth('') }
  }

  return (
    <AuthLayout title="Se connecter" subtitle="Retrouvez vos discussions."
      footer={<>Pas encore de compte ? <Link to="/register">Créer un compte</Link></>}>
      <form onSubmit={onSubmit}>
        <Field label="Email" icon={Mail} type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        <PasswordInput label="Mot de passe" required autoComplete="current-password" value={form.password} onChange={set('password')} />
        {error && <Message>{error}</Message>}
        <Button variant="primary" icon={LogIn} loading={busy} disabled={!!oauth}>{busy ? 'Connexion…' : 'Se connecter'}</Button>
        <Link className="small link-right" to="/forgot-password">Mot de passe oublié ?</Link>
      </form>
      <div className="divider"><span>ou</span></div>
      <div className="oauth">
        <Button type="button" icon={GoogleIcon} loading={oauth === 'google'} disabled={busy || !!oauth} onClick={() => onOAuth('google')}>Continuer avec Google</Button>
        <Button type="button" icon={GithubIcon} loading={oauth === 'github'} disabled={busy || !!oauth} onClick={() => onOAuth('github')}>Continuer avec GitHub</Button>
      </div>
    </AuthLayout>
  )
}
