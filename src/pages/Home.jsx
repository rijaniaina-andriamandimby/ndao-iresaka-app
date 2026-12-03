import { LogOut, MessagesSquare, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Avatar from '../components/Avatar'
import Button, { LinkButton } from '../components/Button'

// Placeholder : sera remplacé par la liste des conversations au Module 2
export default function Home() {
  const { profile, signOut } = useAuth()
  return (
    <main className="auth">
      <section className="auth-card">
        <div className="avatar-row">
          <Avatar url={profile.avatar_url} name={profile.display_name || profile.username} size={56} />
          <div>
            <h1>Bonjour {profile.display_name}</h1>
            <p className="muted" style={{ margin: 0 }}>@{profile.username}</p>
          </div>
        </div>
        <div className="empty">
          <span className="hero-icon"><MessagesSquare size={26} aria-hidden="true" /></span>
          <strong>Aucune discussion pour l'instant</strong>
          <span>Vos conversations apparaîtront ici dès le prochain module.</span>
        </div>
        <div className="stack">
          <LinkButton to="/profile" icon={UserRound}>Mon profil</LinkButton>
          <Button variant="danger" icon={LogOut} onClick={signOut}>Se déconnecter</Button>
        </div>
      </section>
    </main>
  )
}
