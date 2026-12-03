import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound, LinkIcon, Save } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'
import Button from '../components/Button'
import Message from '../components/Message'
import Splash from '../components/Splash'

// Le lien reçu par email ouvre une session de récupération ; on vérifie qu'elle existe.
export default function ResetPassword() {
  const { session, loading, updatePassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <Splash />
  if (!session) return (
    <AuthLayout icon={LinkIcon} title="Lien invalide ou expiré" subtitle="Demandez un nouveau lien de réinitialisation."
      footer={<Link to="/forgot-password">Mot de passe oublié</Link>} />
  )

  async function onSubmit(e) {
    e.preventDefault()
    setError('')
    if (password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')
    if (password !== confirm) return setError('Les mots de passe ne correspondent pas.')
    setBusy(true)
    const { error } = await updatePassword(password)
    setBusy(false)
    if (error) setError(error.message); else navigate('/', { replace: true })
  }

  return (
    <AuthLayout icon={KeyRound} title="Nouveau mot de passe">
      <form onSubmit={onSubmit}>
        <PasswordInput label="Nouveau mot de passe" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <PasswordInput label="Confirmer" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <Message>{error}</Message>}
        <Button variant="primary" icon={Save} loading={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
      </form>
    </AuthLayout>
  )
}
