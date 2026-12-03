// Helpers d'affichage d'une ligne retournée par list_my_conversations()
export const isGroup = (c) => c.type === 'group'
export const convName = (c) => (isGroup(c) ? c.title : c.other_display_name || c.other_username || 'Utilisateur')
export const convAvatar = (c) => (isGroup(c) ? c.avatar_url : c.other_avatar_url)

export function previewText(c, myId) {
  if (!c.last_message_id) return 'Nouvelle discussion'
  if (c.last_message_deleted) return 'Message supprimé'
  if (c.last_message_type === 'system') return c.last_message_content
  const mine = c.last_message_sender_id === myId
  const prefix = mine ? 'Vous : ' : isGroup(c) ? `${(c.last_message_sender_name || '').split(' ')[0]} : ` : ''
  return prefix + c.last_message_content
}
