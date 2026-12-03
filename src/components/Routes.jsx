import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const Splash = () => <div className="splash" role="status">Chargement…</div>

// Pages réservées aux utilisateurs connectés
export function ProtectedRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

// Pages d'authentification : redirige si déjà connecté
export function PublicOnlyRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Splash />
  return user ? <Navigate to="/" replace /> : <Outlet />
}
