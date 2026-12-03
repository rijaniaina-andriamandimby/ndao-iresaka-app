import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Mail, MailCheck, Send } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import Button from '../components/Button'
import Message from '../components/Message'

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

  const back = <Link className="back" to="/login"><ArrowLeft size={14} style={{ verticalAlign: '-2px' }} /> Retour à la connexion</Link>

  if (done) return (
    <AuthLayout icon={MailCheck} title="Email envoyé" subtitle="Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé."
      footer={back} />
  )
  return (
    <AuthLayout title="Mot de passe oublié" subtitle="Entrez votre email pour recevoir un lien de réinitialisation." footer={back}>
      <form onSubmit={onSubmit}>
        <Field label="Email" icon={Mail} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {error && <Message>{error}</Message>}
        <Button variant="primary" icon={Send} loading={busy}>{busy ? 'Envoi…' : 'Envoyer le lien'}</Button>
      </form>
    </AuthLayout>
  )
}
