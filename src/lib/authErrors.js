// Erreurs renvoyées par Supabase dans l'URL de retour (OAuth refusé, lien email expiré...)
// ex. /?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired
// ou, selon le flux, dans le fragment : /#error=access_denied&error_description=...
export function readAuthUrlError(href) {
  let url
  try { url = new URL(href) } catch { return null }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''))
  const get = (k) => url.searchParams.get(k) ?? hash.get(k)
  const code = get('error_code') || get('error')
  if (!code) return null
  return { code, description: get('error_description') || '' }
}

// Message lisible en français pour l'utilisateur
export function authErrorMessage(err) {
  if (!err) return ''
  switch (err.code) {
    case 'access_denied': return 'Connexion annulée ou refusée par Google.'
    case 'otp_expired': return 'Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau.'
    case 'signup_disabled': return "Les inscriptions sont désactivées pour le moment."
    case 'provider_disabled': return "Ce mode de connexion n'est pas activé."
    case 'bad_oauth_callback':
    case 'bad_oauth_state': return 'La connexion Google a échoué. Réessayez depuis cette page.'
    case 'user_banned': return 'Ce compte est suspendu.'
    case 'Failed_to_fetch': return 'Erreur de connexion'
    default: return err.description || 'La connexion a échoué. Réessayez.'
  }
}
