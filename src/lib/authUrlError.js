import { readAuthUrlError } from './authErrors'

// L'erreur est lue AU CHARGEMENT du module : ensuite <Navigate> (vers /login) supprime la query string.
let pending = typeof window !== 'undefined' ? readAuthUrlError(window.location.href) : null

// Renvoie l'erreur trouvée dans l'URL d'arrivée (une seule fois) puis nettoie l'adresse
export function takeAuthUrlError() {
  const err = pending
  pending = null
  if (err) window.history.replaceState(null, '', window.location.pathname)
  return err
}

// Dès qu'une session existe, l'erreur d'arrivée est périmée : on l'oublie pour ne pas
// l'afficher plus tard, par exemple après une déconnexion.
export function discardAuthUrlError() {
  pending = null
}
