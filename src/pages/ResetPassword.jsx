import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import AuthLayout from '../components/AuthLayout'

// Le lien reçu par email ouvre une session de récupération ; on vérifie qu'elle existe.
export default function ResetPassword() {
  const { session, loading, updatePassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (loading) return <div className="splash">Chargement…</div>
  if (!session) return (
    <AuthLayout title="Lien invalide ou expiré" subtitle="Demandez un nouveau lien de réinitialisation."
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
    <AuthLayout title="Nouveau mot de passe">
      <form onSubmit={onSubmit}>
        <label>Nouveau mot de passe<input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <label>Confirmer<input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
      </form>
    </AuthLayout>
  )
}
