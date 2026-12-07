import LegalLinks from './LegalLinks'
import { APP_AUTHOR, APP_NAME, APP_VERSION, APP_YEAR } from '../lib/app'

export default function AuthLayout({ title, subtitle, icon: Icon, children, footer }) {
  return (
    <main className="auth with-footer">
      <section className="auth-card">
        <img className="brand-logo" src="/logo.png" alt={APP_NAME} width="774" height="239" />
        {Icon && <span className="hero-icon"><Icon size={28} aria-hidden="true" /></span>}
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
        {footer && <p className="auth-footer">{footer}</p>}
      </section>
      <small className="app-credit"><LegalLinks /> · {APP_VERSION} · © {APP_YEAR} {APP_AUTHOR}</small>
    </main>
  )
}
