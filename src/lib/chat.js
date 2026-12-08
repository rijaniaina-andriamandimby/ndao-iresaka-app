// Helpers d'affichage d'une ligne retournée par list_my_conversations() / search_messages()
export const isGroup = (c) => c.type === 'group'
export const convName = (c) => (isGroup(c) ? c.title : c.other_display_name || c.other_username || 'Utilisateur')
export const convAvatar = (c) => (isGroup(c) ? c.avatar_url : c.other_avatar_url)

// Libellé par défaut d'un message média (l'icône correspondante est choisie par le composant : Camera / Mic / Paperclip)
const MEDIA_LABEL = { image: 'Photo', audio: 'Message vocal', file: 'Fichier' }

// Aperçu d'une discussion en 3 morceaux : préfixe (« Vous : »), type de média (pour l'icône) et texte
export function previewParts(c, myId) {
  if (!c.last_message_id) return { prefix: '', media: null, text: 'Nouvelle discussion' }
  if (c.last_message_deleted) return { prefix: '', media: null, text: 'Message supprimé' }
  if (c.last_message_type === 'system') return { prefix: '', media: null, text: c.last_message_content }
  const mine = c.last_message_sender_id === myId
  const prefix = mine ? 'Vous : ' : isGroup(c) ? `${(c.last_message_sender_name || '').split(' ')[0]} : ` : ''
  const media = MEDIA_LABEL[c.last_message_type] ? c.last_message_type : null
  return { prefix, media, text: media ? c.last_message_content || MEDIA_LABEL[media] : c.last_message_content }
}

// Version texte simple (filtrage de la liste, accessibilité)
export function previewText(c, myId) {
  const { prefix, text } = previewParts(c, myId)
  return prefix + text
}

// Messages système de journal d'appel (créés par la base : « Appel vocal · 2:05 », « Appel vidéo manqué »...)
// Renvoie 'ok' (appel abouti), 'missed' (manqué / refusé / échoué) ou null (message système ordinaire)
export function callLogKind(content = '') {
  const m = /^Appel (vocal|vidéo) (·|manqué|refusé|échoué|interrompu)/.exec(content)
  if (!m) return null
  return m[2] === '·' ? 'ok' : 'missed'
}
