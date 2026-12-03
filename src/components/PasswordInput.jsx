import { useState } from 'react'
import { Eye, EyeOff, Lock } from 'lucide-react'
import Field from './Field'

// Champ mot de passe avec bouton afficher / masquer
export default function PasswordInput(props) {
  const [show, setShow] = useState(false)
  return (
    <Field
      {...props}
      icon={Lock}
      type={show ? 'text' : 'password'}
      trailing={
        <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={show}>
          <span key={String(show)} className="swap">{show ? <EyeOff size={18} /> : <Eye size={18} />}</span>
        </button>
      }
    />
  )
}
