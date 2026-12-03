import { Navigate, Outlet } from 'react-router-dom'
import { RefreshCw, LogOut, UserX } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Splash from './Splash'
import Button from './Button'
import Message from './Message'

// Pages réservées aux utilisateurs connectés. Attend aussi le chargement du profil
// et affiche une erreur claire (au lieu d'un chargement infini) s'il est introuvable.
export function ProtectedRoute() {
  const { user, loading, profile, profileLoading, profileError, retryProfile, signOut } = useAuth()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  if (profileLoading) return <Splash text="Chargement de votre profil…" />
  if (!profile) return (
    <main className="auth">
      <section className="auth-card">
        <span className="hero-icon"><UserX size={28} aria-hidden="true" /></span>
        <h1>Profil indisponible</h1>
        <p className="muted">Nous n'avons pas pu charger votre profil.</p>
        <Message>{profileError}</Message>
        <Button variant="primary" icon={RefreshCw} onClick={retryProfile}>Réessayer</Button>
        <Button icon={LogOut} onClick={signOut}>Se déconnecter</Button>
      </section>
    </main>
  )
  return <Outlet />
}

// Pages d'authentification : redirige si déjà connecté
export function PublicOnlyRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  return user ? <Navigate to="/" replace /> : <Outlet />
}
