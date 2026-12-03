export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <main className="auth">
      <section className="auth-card">
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
        {footer && <p className="auth-footer">{footer}</p>}
      </section>
    </main>
  )
}
