import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogIn, Mail } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import PasswordInput from '../components/PasswordInput'
import Button from '../components/Button'
import Message from '../components/Message'
import { GoogleIcon } from '../components/BrandIcons'
import { authErrorMessage } from '../lib/authErrors'
import { takeAuthUrlError } from '../lib/authUrlError'

export default function Login() {
  const { signIn, signInWithOAuth } = useAuth()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [oauth, setOauth] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  // Erreur renvoyée par Google / Supabase dans l'URL (accès refusé, lien expiré...) : on l'affiche puis on nettoie l'URL
  useEffect(() => {
    const err = takeAuthUrlError()
    if (err) setError(authErrorMessage(err))
  }, [])

  // Retour arrière depuis la page Google (cache du navigateur) : on réactive les boutons
  useEffect(() => {
    const onShow = (e) => { if (e.persisted) setOauth('') }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error } = await signIn(form)
    if (error) setError(error.message === 'Invalid login credentials'
      ? 'Email ou mot de passe incorrect.'
      : error.message === 'Email not confirmed'
        ? 'Confirmez votre adresse email avant de vous connecter.' : 'Veuillez vérifier votre connexion !')
    setBusy(false)
  }

  async function onOAuth() {
    setOauth('google'); setError('')
    const { error } = await signInWithOAuth()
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
        <Button type="button" icon={GoogleIcon} loading={oauth === 'google'} disabled={busy || !!oauth} onClick={onOAuth}>Continuer avec Google</Button>
      </div>
    </AuthLayout>
  )
}
