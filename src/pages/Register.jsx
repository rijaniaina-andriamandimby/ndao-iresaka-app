import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AtSign, Mail, MailCheck, User, UserPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import PasswordInput from '../components/PasswordInput'
import Button from '../components/Button'
import Message from '../components/Message'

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
    if (!data.session) setSent(true)   // confirmation email activée : pas encore de session
  }

  if (sent) return (
    <AuthLayout icon={MailCheck} title="Vérifiez votre boîte mail" subtitle={`Un lien de confirmation a été envoyé à ${form.email}.`}
      footer={<Link to="/login">Retour à la connexion</Link>} />
  )

  return (
    <AuthLayout title="Créer un compte" footer={<>Déjà inscrit ? <Link to="/login">Se connecter</Link><br />By signing up you accept our <Link to="/terms">Terms of Use</Link> and <Link to="/privacy">Privacy Policy</Link>.</>}>
      <form onSubmit={onSubmit}>
        <Field label="Nom affiché" icon={User} required maxLength={60} value={form.displayName} onChange={set('displayName')} />
        <Field label="Nom d'utilisateur" icon={AtSign} required autoComplete="username" value={form.username} onChange={set('username')} />
        <Field label="Email" icon={Mail} type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        <PasswordInput label="Mot de passe" required autoComplete="new-password" value={form.password} onChange={set('password')} />
        <PasswordInput label="Confirmer le mot de passe" required autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
        {error && <Message>{error}</Message>}
        <Button variant="primary" icon={UserPlus} loading={busy}>{busy ? 'Création…' : 'Créer mon compte'}</Button>
      </form>
    </AuthLayout>
  )
}
