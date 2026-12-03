import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Avatar from '../components/Avatar'

// Placeholder : sera remplacé par la liste des conversations au Module 2
export default function Home() {
  const { profile, signOut } = useAuth()
  return (
    <main className="auth">
      <section className="auth-card">
        <div className="avatar-row">
          <Avatar url={profile?.avatar_url} name={profile?.display_name || '?'} size={56} />
          <div>
            <h1>Bonjour {profile?.display_name || ''}</h1>
            <p className="muted">@{profile?.username}</p>
          </div>
        </div>
        <p>Vos discussions apparaîtront ici (Module 2).</p>
        <Link className="btn" to="/profile">Mon profil</Link>
        <button className="btn danger" onClick={signOut}>Se déconnecter</button>
      </section>
    </main>
  )
}
