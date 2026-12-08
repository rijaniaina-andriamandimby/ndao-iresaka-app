import { supabase } from './supabase'

// Appel RPC : lève une Error avec le message (en français) renvoyé par Postgres
async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}

export const chatApi = {
  startDirect: (userId) => rpc('start_direct_conversation', { p_user_id: userId }),
  createGroup: (title, memberIds) => rpc('create_group', { p_title: title, p_member_ids: memberIds }),
  addMembers: (id, userIds) => rpc('add_group_members', { p_conversation_id: id, p_user_ids: userIds }),
  removeMember: (id, userId) => rpc('remove_group_member', { p_conversation_id: id, p_user_id: userId }),
  leaveGroup: (id) => rpc('leave_group', { p_conversation_id: id }),
  setRole: (id, userId, role) => rpc('set_member_role', { p_conversation_id: id, p_user_id: userId, p_role: role }),
  renameGroup: (id, title) => rpc('rename_group', { p_conversation_id: id, p_title: title }),
  setArchived: (id, archived) => rpc('set_conversation_archived', { p_conversation_id: id, p_archived: archived }),
  markRead: (id) => rpc('mark_conversation_read', { p_conversation_id: id }),
  list: () => rpc('list_my_conversations'),
  // Appels (V2)
  startCall: (conversationId, kind) => rpc('start_call', { p_conversation_id: conversationId, p_kind: kind }),
  answerCall: (id) => rpc('answer_call', { p_call_id: id }),
  endCall: (id, reason = 'hangup') => rpc('end_call', { p_call_id: id, p_reason: reason }),
  sendSignal: (id, kind, payload) => rpc('send_call_signal', { p_call_id: id, p_kind: kind, p_payload: payload }),
}
