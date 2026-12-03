import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'

export default function ForgotPassword() {
  const { sendPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error } = await sendPasswordReset(email)
    setBusy(false)
    if (error) setError(error.message); else setDone(true)
  }

  if (done) return (
    <AuthLayout title="Email envoyé" subtitle="Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé."
      footer={<Link to="/login">Retour à la connexion</Link>} />
  )
  return (
    <AuthLayout title="Mot de passe oublié" subtitle="Entrez votre email pour recevoir un lien de réinitialisation."
      footer={<Link to="/login">Retour à la connexion</Link>}>
      <form onSubmit={onSubmit}>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer le lien'}</button>
      </form>
    </AuthLayout>
  )
}
