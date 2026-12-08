-- =====================================================================
-- V2 : appels vocaux et vidéo 1-1 (WebRTC) - Ndao'Iresaka
-- Prérequis : modules 1 à 4. Idempotent (rejouable).
--
-- Principe : l'audio / la vidéo circulent en direct entre les deux navigateurs (WebRTC, jamais stockés).
-- Supabase ne sert que de "standard téléphonique" (signalisation) :
--   calls          : un appel (qui, à qui, vocal/vidéo, statut, durée)
--   call_signals   : messages techniques échangés pour établir la connexion (offre SDP, réponse, candidats ICE)
-- Les deux tables sont protégées par RLS (seuls l'appelant et l'appelé y accèdent) et ne s'écrivent que par RPC.
-- =====================================================================

create table if not exists public.calls (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id       uuid not null references public.profiles(id) on delete cascade,
  callee_id       uuid not null references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('audio', 'video')),
  status          text not null default 'ringing'
                  check (status in ('ringing', 'accepted', 'declined', 'missed', 'cancelled', 'ended', 'failed')),
  created_at      timestamptz not null default now(),
  answered_at     timestamptz,
  ended_at        timestamptz,
  constraint calls_not_self check (caller_id <> callee_id)
);
create index if not exists calls_callee_status_idx on public.calls (callee_id, status);
create index if not exists calls_caller_status_idx on public.calls (caller_id, status);
create index if not exists calls_conversation_idx  on public.calls (conversation_id, created_at desc);

create table if not exists public.call_signals (
  id         bigint generated always as identity primary key,
  call_id    uuid not null references public.calls(id) on delete cascade,
  sender_id  uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('offer', 'answer', 'candidate')),
  payload    jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_call_idx on public.call_signals (call_id, id);

-- Helper RLS (security definer : évite toute récursion de policies)
create or replace function public.is_call_party(p_call_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.calls c
                  where c.id = p_call_id and auth.uid() in (c.caller_id, c.callee_id));
$$;

-- RLS : lecture réservée aux deux participants ; aucune écriture directe -----------------
alter table public.calls        enable row level security;
alter table public.call_signals enable row level security;

drop policy if exists calls_select_parties on public.calls;
create policy calls_select_parties on public.calls for select to authenticated
  using (auth.uid() in (caller_id, callee_id));

drop policy if exists call_signals_select_parties on public.call_signals;
create policy call_signals_select_parties on public.call_signals for select to authenticated
  using (public.is_call_party(call_id));

revoke all on public.calls, public.call_signals from anon;
revoke insert, update, delete on public.calls, public.call_signals from authenticated;
grant select on public.calls, public.call_signals to authenticated;

-- Fin d'appel : un seul passage (idempotent), journalise un message système dans la discussion ---
-- Interne : non exécutable par les clients.
create or replace function public.finish_call(p_call_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.calls; label text; secs int; txt text;
begin
  update public.calls
     set status = p_status, ended_at = now()
   where id = p_call_id and status in ('ringing', 'accepted')
  returning * into c;
  if not found then return; end if;                       -- déjà terminé : rien à journaliser
  delete from public.call_signals where call_id = p_call_id;   -- les signaux contiennent des adresses IP : supprimés dès la fin de l'appel

  label := case c.kind when 'video' then 'vidéo' else 'vocal' end;
  secs  := greatest(0, floor(extract(epoch from (now() - coalesce(c.answered_at, now()))))::int);
  txt := case p_status
    when 'ended'     then 'Appel ' || label || ' · ' || (secs / 60) || ':' || lpad((secs % 60)::text, 2, '0')
    when 'declined'  then 'Appel ' || label || ' refusé'
    when 'failed'    then case when c.answered_at is null then 'Appel ' || label || ' échoué' else 'Appel ' || label || ' interrompu' end
    else                  'Appel ' || label || ' manqué'  -- missed / cancelled
  end;
  insert into public.messages (conversation_id, sender_id, type, content)
  values (c.conversation_id, c.caller_id, 'system', txt);
end $$;

-- Appels abandonnés (onglet fermé) : sonnerie > 60 s -> manqué ; appel accepté > 4 h -> terminé
create or replace function public.cleanup_stale_calls()
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.calls where status = 'ringing' and created_at < now() - interval '60 seconds' loop
    perform public.finish_call(r.id, 'missed');
  end loop;
  for r in select id from public.calls where status = 'accepted' and answered_at < now() - interval '4 hours' loop
    perform public.finish_call(r.id, 'ended');
  end loop;
end $$;

-- RPC : lancer un appel (discussion 1-1 uniquement) ------------------------------------------
create or replace function public.start_call(p_conversation_id uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); other uuid; cid uuid;
begin
  if me is null then raise exception 'Non authentifié' using errcode = '28000'; end if;
  if p_kind not in ('audio', 'video') then raise exception 'Type d''appel invalide'; end if;
  if not exists (select 1 from public.conversations where id = p_conversation_id and type = 'direct') then
    raise exception 'Les appels sont disponibles uniquement dans les discussions à deux'; end if;
  if not public.is_member(p_conversation_id) then raise exception 'Vous ne faites pas partie de cette discussion'; end if;
  select user_id into other from public.conversation_members
   where conversation_id = p_conversation_id and user_id <> me limit 1;
  if other is null then raise exception 'Destinataire introuvable'; end if;

  perform public.cleanup_stale_calls();
  if exists (select 1 from public.calls where status in ('ringing', 'accepted') and me in (caller_id, callee_id)) then
    raise exception 'Vous êtes déjà en appel'; end if;
  if exists (select 1 from public.calls where status in ('ringing', 'accepted') and other in (caller_id, callee_id)) then
    raise exception 'Votre contact est déjà en appel'; end if;

  insert into public.calls (conversation_id, caller_id, callee_id, kind)
  values (p_conversation_id, me, other, p_kind) returning id into cid;
  return cid;
end $$;

-- RPC : décrocher (appelé uniquement, appel encore en sonnerie) ------------------------------
create or replace function public.answer_call(p_call_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.calls set status = 'accepted', answered_at = now()
   where id = p_call_id and callee_id = auth.uid() and status = 'ringing'
     and created_at > now() - interval '90 seconds';
  if not found then raise exception 'Cet appel n''est plus disponible'; end if;
end $$;

-- RPC : raccrocher / refuser / abandonner -----------------------------------------------------
--  p_reason : 'hangup' (défaut), 'timeout' (personne n'a répondu), 'failed' (connexion impossible)
create or replace function public.end_call(p_call_id uuid, p_reason text default 'hangup')
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c public.calls; new_status text;
begin
  select * into c from public.calls where id = p_call_id and me in (caller_id, callee_id);
  if not found then raise exception 'Appel introuvable'; end if;
  if p_reason not in ('hangup', 'timeout', 'failed') then raise exception 'Motif invalide'; end if;
  if c.status = 'ringing' then
    new_status := case
      when p_reason = 'timeout' then 'missed'
      when p_reason = 'failed'  then 'failed'
      when me = c.caller_id     then 'cancelled'
      else 'declined' end;
  elsif c.status = 'accepted' then
    new_status := case when p_reason = 'failed' then 'failed' else 'ended' end;
  else
    return;                                                -- déjà terminé
  end if;
  perform public.finish_call(p_call_id, new_status);
end $$;

-- RPC : envoyer un message de signalisation (offre / réponse / candidat ICE) ----------------
create or replace function public.send_call_signal(p_call_id uuid, p_kind text, p_payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if p_kind not in ('offer', 'answer', 'candidate') then raise exception 'Signal invalide'; end if;
  if p_payload is null or length(p_payload::text) > 20000 then raise exception 'Signal trop volumineux'; end if;
  if not exists (select 1 from public.calls
                  where id = p_call_id and me in (caller_id, callee_id) and status in ('ringing', 'accepted')) then
    raise exception 'Cet appel n''est plus actif'; end if;
  if (select count(*) from public.call_signals where call_id = p_call_id and sender_id = me) >= 300 then
    raise exception 'Trop de signaux pour cet appel'; end if;
  insert into public.call_signals (call_id, sender_id, kind, payload) values (p_call_id, me, p_kind, p_payload);
end $$;

-- Droits d'exécution -----------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['start_call(uuid,text)', 'answer_call(uuid)', 'end_call(uuid,text)', 'send_call_signal(uuid,text,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- fonctions internes : jamais appelables depuis le navigateur
  revoke all on function public.finish_call(uuid, text) from public, anon, authenticated;
  revoke all on function public.cleanup_stale_calls()   from public, anon, authenticated;
  revoke all on function public.is_call_party(uuid)     from public, anon;
  grant execute on function public.is_call_party(uuid)  to authenticated;   -- utilisée par la policy RLS
end $$;

-- Realtime : l'appelé est averti d'un appel entrant, les deux reçoivent les signaux ---------------
do $$
declare t text;
begin
  foreach t in array array['calls', 'call_signals'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
