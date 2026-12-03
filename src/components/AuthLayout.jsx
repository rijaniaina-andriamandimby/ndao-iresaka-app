import { MessageCircle } from 'lucide-react'

export default function AuthLayout({ title, subtitle, icon: Icon, children, footer }) {
  return (
    <main className="auth">
      <section className="auth-card">
        <div className="brand"><span className="brand-mark"><MessageCircle size={20} aria-hidden="true" /></span>ChatApp</div>
        {Icon && <span className="hero-icon"><Icon size={28} aria-hidden="true" /></span>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
        {footer && <p className="auth-footer">{footer}</p>}
      </section>
    </main>
  )
}
