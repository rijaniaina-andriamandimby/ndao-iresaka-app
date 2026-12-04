-- =====================================================================
-- MODULE 2.1 : correctif droits (GRANT) + list_my_conversations
-- Cause : le module 2 révoquait INSERT/UPDATE/DELETE mais ne donnait jamais
-- explicitement SELECT à `authenticated` (on supposait des droits par défaut
-- qui n'existent pas sur tous les projets Supabase).
-- Idempotent : peut être rejoué sans risque.
-- =====================================================================
grant select on public.conversations, public.conversation_members, public.messages to authenticated;

create or replace function public.list_my_conversations()
returns table (
  id uuid, type text, title text, avatar_url text, last_message_at timestamptz,
  is_archived boolean, unread_count bigint,
  other_user_id uuid, other_username text, other_display_name text, other_avatar_url text,
  last_message_id uuid, last_message_content text, last_message_type text, last_message_sender_id uuid,
  last_message_sender_name text, last_message_deleted boolean, last_message_created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.type, c.title, c.avatar_url, c.last_message_at, cm.is_archived,
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.created_at > cm.last_read_at
             and m.deleted_at is null and m.sender_id is distinct from auth.uid()),
         o.id, o.username, o.display_name, o.avatar_url,
         lm.id, lm.content, lm.type, lm.sender_id, sp.display_name, (lm.deleted_at is not null), lm.created_at
    from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id
    left join lateral (
      select p.id, p.username, p.display_name, p.avatar_url
        from public.conversation_members m2
        join public.profiles p on p.id = m2.user_id
       where c.type = 'direct' and m2.conversation_id = c.id and m2.user_id <> auth.uid()
       limit 1
    ) o on true
    left join lateral (
      select * from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1
    ) lm on true
    left join public.profiles sp on sp.id = lm.sender_id
   where auth.uid() is not null and cm.user_id = auth.uid()
   order by c.last_message_at desc;
$$;
revoke all on function public.list_my_conversations() from public, anon;
grant execute on function public.list_my_conversations() to authenticated;
