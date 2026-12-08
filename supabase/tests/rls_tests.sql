-- =====================================================================
-- TESTS AUTOMATISÉS RLS / DROITS : Ndao'Iresaka (modules 1 à 4 + V2 appels)
-- A coller EN ENTIER dans Supabase > SQL Editor > Run.
--
--  * Tout s'exécute dans UNE transaction annulée à la fin (ROLLBACK) : aucune donnée ne reste en base.
--  * Les 3 comptes de test (Alice, Bob, Chloé) sont créés puis supprimés par le ROLLBACK.
--  * Succès : dernière ligne « TOUS LES TESTS RLS SONT PASSES ».
--  * Échec  : une erreur « ECHEC [Tn] ... » s'affiche. Lancez alors `rollback;` pour fermer la transaction.
--
-- Prérequis : migrations 1, 1.1, 2, 2.1, 3, 4 et V2 (appels) appliquées.
-- Chaque test se place dans la peau d'un utilisateur : set local role authenticated + request.jwt.claims,
-- exactement ce que fait Supabase pour un appel venant du navigateur.
-- =====================================================================
begin;

-- ---------- 0. Comptes de test (créés en tant que propriétaire) -------------------------------------
insert into auth.users (id, aud, role, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'authenticated', 'authenticated', 'rls_alice@test.local', '{"username":"rls_alice","display_name":"Alice"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'authenticated', 'authenticated', 'rls_bob@test.local',   '{"username":"rls_bob","display_name":"Bob"}'),
  ('cccccccc-0000-0000-0000-00000000000c', 'authenticated', 'authenticated', 'rls_chloe@test.local', '{"username":"rls_chloe","display_name":"Chloe"}');

do $$ begin
  assert (select count(*) from public.profiles where username in ('rls_alice','rls_bob','rls_chloe')) = 3,
    'ECHEC [T0] le trigger handle_new_user n''a pas créé les 3 profils';
end $$;

-- =====================================================================
-- T1. PROFILS
-- =====================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;

do $$
declare n int; ok boolean;
begin
  -- Alice voit tous les profils (recherche de contacts / annuaire)
  assert (select count(*) from public.profiles) >= 3, 'ECHEC [T1.1] un utilisateur connecté doit voir les profils';

  -- Alice modifie son propre profil
  update public.profiles set about = 'ok' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  get diagnostics n = row_count;
  assert n = 1, 'ECHEC [T1.2] Alice doit pouvoir modifier son profil';

  -- ... mais pas celui de Bob
  update public.profiles set about = 'hack' where id = 'bbbbbbbb-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  assert n = 0, 'ECHEC [T1.3] Alice ne doit pas pouvoir modifier le profil de Bob';

  -- colonnes protégées (module 4) : last_seen_at, created_at, id
  ok := false;
  begin update public.profiles set last_seen_at = now() where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T1.4] last_seen_at ne doit pas être modifiable directement';

  ok := false;
  begin update public.profiles set created_at = now() - interval '10 years' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T1.5] created_at ne doit pas être modifiable';

  -- pas d'INSERT ni de DELETE direct
  ok := false;
  begin insert into public.profiles (id, username) values (gen_random_uuid(), 'intrus');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T1.6] INSERT direct sur profiles doit être refusé';

  ok := false;
  begin delete from public.profiles where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T1.7] DELETE direct sur profiles doit être refusé';

  -- format du username (contrainte)
  ok := false;
  begin update public.profiles set username = 'A B!' where id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  exception when check_violation then ok := true; end;
  assert ok, 'ECHEC [T1.8] username invalide doit être refusé';
end $$;
reset role;

-- Anonyme : aucun accès
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);
do $$
declare ok boolean := false;
begin
  begin perform count(*) from public.profiles;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T1.9] anon ne doit avoir aucun accès à profiles';
end $$;
reset role;

-- =====================================================================
-- T2. CONVERSATIONS 1-1 ET MESSAGES
-- =====================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare c1 uuid; c2 uuid; m uuid; n int; ok boolean;
begin
  c1 := public.start_direct_conversation('bbbbbbbb-0000-0000-0000-00000000000b');
  c2 := public.start_direct_conversation('bbbbbbbb-0000-0000-0000-00000000000b');
  assert c1 = c2, 'ECHEC [T2.1] start_direct_conversation doit être idempotent (pas de doublon)';
  perform set_config('test.conv', c1::text, true);

  -- on ne peut pas ouvrir une conversation avec soi-même
  ok := false;
  begin perform public.start_direct_conversation('aaaaaaaa-0000-0000-0000-00000000000a');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T2.2] conversation avec soi-même doit être refusée';

  insert into public.messages (conversation_id, content) values (c1, 'salut') returning id into m;
  perform set_config('test.msg', m::text, true);
  assert (select sender_id from public.messages where id = m) = 'aaaaaaaa-0000-0000-0000-00000000000a',
    'ECHEC [T2.3] sender_id doit valoir auth.uid()';

  -- usurpation d'expéditeur impossible (colonne non autorisée en INSERT)
  ok := false;
  begin insert into public.messages (conversation_id, content, sender_id) values (c1, 'x', 'bbbbbbbb-0000-0000-0000-00000000000b');
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T2.4] on ne doit pas pouvoir choisir sender_id';

  -- écritures directes interdites sur conversations / membres
  ok := false;
  begin update public.conversation_members set role = 'admin' where user_id = 'aaaaaaaa-0000-0000-0000-00000000000a';
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T2.5] UPDATE direct sur conversation_members doit être refusé';

  ok := false;
  begin update public.conversations set title = 'pirate' where id = c1;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T2.6] UPDATE direct sur conversations doit être refusé';

  ok := false;
  begin insert into public.conversation_members (conversation_id, user_id) values (c1, 'cccccccc-0000-0000-0000-00000000000c');
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T2.7] INSERT direct sur conversation_members doit être refusé';

  -- le type et le sender d'un message ne se modifient pas
  ok := false;
  begin update public.messages set type = 'system' where id = m;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T2.8] type de message non modifiable';
end $$;
reset role;

-- Chloé (non membre) : aucun accès à la conversation
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid; m uuid := current_setting('test.msg')::uuid; ok boolean; n int;
begin
  assert (select count(*) from public.messages where conversation_id = c1) = 0, 'ECHEC [T2.9] un non-membre ne doit voir aucun message';
  assert (select count(*) from public.conversations where id = c1) = 0, 'ECHEC [T2.10] un non-membre ne doit pas voir la conversation';
  assert (select count(*) from public.conversation_members where conversation_id = c1) = 0, 'ECHEC [T2.11] un non-membre ne doit pas voir les membres';

  ok := false;
  begin insert into public.messages (conversation_id, content) values (c1, 'intrus');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T2.12] un non-membre ne doit pas pouvoir écrire';

  update public.messages set content = 'pirate' where id = m;
  get diagnostics n = row_count;
  assert n = 0, 'ECHEC [T2.13] un non-membre ne doit pas pouvoir modifier un message';

  assert (select count(*) from public.search_messages('salut')) = 0, 'ECHEC [T2.14] la recherche ne doit pas fuiter hors de mes conversations';
end $$;
reset role;

-- Bob (membre, mais pas auteur) : lit mais ne modifie pas le message d'Alice
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid; m uuid := current_setting('test.msg')::uuid; n int;
begin
  assert (select count(*) from public.messages where id = m) = 1, 'ECHEC [T2.15] Bob doit lire le message d''Alice';
  assert (select count(*) from public.search_messages('salut')) = 1, 'ECHEC [T2.16] Bob doit retrouver le message par la recherche';
  assert public.start_direct_conversation('aaaaaaaa-0000-0000-0000-00000000000a') = c1, 'ECHEC [T2.17] la conversation 1-1 doit être la même des deux côtés';
  update public.messages set content = 'modifié par Bob' where id = m;
  get diagnostics n = row_count;
  assert n = 0, 'ECHEC [T2.18] Bob ne doit pas pouvoir modifier le message d''Alice';
end $$;
reset role;

-- Alice : édition puis suppression douce
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare m uuid := current_setting('test.msg')::uuid; ok boolean; r public.messages;
begin
  update public.messages set content = 'édité' where id = m returning * into r;
  assert r.content = 'édité' and r.edited_at is not null, 'ECHEC [T2.19] édition : contenu + edited_at attendus';

  ok := false;
  begin delete from public.messages where id = m;
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T2.20] DELETE direct sur messages doit être refusé (suppression douce uniquement)';

  update public.messages set deleted_at = now() where id = m returning * into r;
  assert r.deleted_at is not null and r.content = '', 'ECHEC [T2.21] suppression douce : contenu vidé attendu';

  ok := false;
  begin update public.messages set content = 'zombie' where id = m;
  exception when others then ok := true; end;
  -- l'UPDATE est soit bloqué par la policy (0 ligne), soit par le trigger : on vérifie surtout que le contenu reste vide
  assert (select content from public.messages where id = m) = '', 'ECHEC [T2.22] un message supprimé ne doit pas être ressuscité';
end $$;
reset role;

-- =====================================================================
-- T3. GROUPES
-- =====================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare g uuid; ok boolean;
begin
  g := public.create_group('Groupe de test', array['bbbbbbbb-0000-0000-0000-00000000000b']::uuid[]);
  perform set_config('test.group', g::text, true);

  ok := false;
  begin perform public.set_member_role(g, 'aaaaaaaa-0000-0000-0000-00000000000a', 'member');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T3.1] le dernier admin ne peut pas se rétrograder';

  ok := false;
  begin perform public.create_group('   ', array['bbbbbbbb-0000-0000-0000-00000000000b']::uuid[]);
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T3.2] un groupe sans nom doit être refusé';
end $$;
reset role;

-- Bob : simple membre -> pas d'action d'admin
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', true);
set local role authenticated;
do $$
declare g uuid := current_setting('test.group')::uuid; ok boolean;
begin
  ok := false;
  begin perform public.add_group_members(g, array['cccccccc-0000-0000-0000-00000000000c']::uuid[]);
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T3.3] un membre simple ne peut pas ajouter de membres';

  ok := false;
  begin perform public.set_member_role(g, 'bbbbbbbb-0000-0000-0000-00000000000b', 'admin');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T3.4] un membre simple ne peut pas se nommer admin';

  ok := false;
  begin perform public.rename_group(g, 'piraté');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T3.5] un membre simple ne peut pas renommer le groupe';

  ok := false;
  begin perform public.remove_group_member(g, 'aaaaaaaa-0000-0000-0000-00000000000a');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T3.6] un membre simple ne peut pas retirer l''admin';
end $$;
reset role;

-- Alice (admin) ajoute Chloé : Chloé voit alors le groupe
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$ begin perform public.add_group_members(current_setting('test.group')::uuid, array['cccccccc-0000-0000-0000-00000000000c']::uuid[]); end $$;
reset role;

select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
set local role authenticated;
do $$
declare g uuid := current_setting('test.group')::uuid;
begin
  assert (select count(*) from public.conversation_members where conversation_id = g) = 3, 'ECHEC [T3.7] Chloé doit voir les 3 membres après son ajout';
  assert exists (select 1 from public.list_my_conversations() where id = g), 'ECHEC [T3.8] le groupe doit apparaître dans list_my_conversations() de Chloé';
end $$;
reset role;

-- =====================================================================
-- T4. PIÈCES JOINTES ET STORAGE (bucket privé chat-files)
-- =====================================================================
-- Alice (membre de la conversation 1-1 avec Bob) téléverse un fichier
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid; mid uuid; ok boolean;
begin
  insert into storage.objects (bucket_id, name) values ('chat-files', c1::text || '/rls-test.txt');

  -- pièce jointe : impossible d'attacher un fichier d'une AUTRE conversation
  ok := false;
  begin perform public.send_attachment_message(current_setting('test.group')::uuid, '', jsonb_build_array(jsonb_build_object('path', c1::text || '/rls-test.txt', 'file_name', 'x.txt')));
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T4.1] on ne peut pas rattacher un fichier d''une autre conversation';

  mid := public.send_attachment_message(c1, 'voici', jsonb_build_array(jsonb_build_object('path', c1::text || '/rls-test.txt', 'file_name', 'rls-test.txt')));
  perform set_config('test.attmsg', mid::text, true);
  assert (select count(*) from public.attachments where message_id = mid) = 1, 'ECHEC [T4.2] la pièce jointe doit être créée';

  -- aucun INSERT direct sur attachments
  ok := false;
  begin insert into public.attachments (message_id, conversation_id, kind, storage_path, file_name, mime_type, size_bytes)
        values (mid, c1, 'file', c1::text || '/autre.txt', 'autre.txt', 'text/plain', 1);
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T4.3] INSERT direct sur attachments doit être refusé';
end $$;
reset role;

-- Chloé (non membre de la conversation 1-1) : ni lecture ni dépôt
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid; ok boolean;
begin
  assert (select count(*) from storage.objects where bucket_id = 'chat-files' and name like c1::text || '/%') = 0, 'ECHEC [T4.4] un non-membre ne doit pas voir les fichiers';
  assert (select count(*) from public.attachments where conversation_id = c1) = 0, 'ECHEC [T4.5] un non-membre ne doit pas voir les pièces jointes';

  ok := false;
  begin insert into storage.objects (bucket_id, name) values ('chat-files', c1::text || '/intrus.txt');
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T4.6] un non-membre ne doit pas pouvoir déposer un fichier';

  ok := false;
  begin perform public.send_attachment_message(c1, '', '[]'::jsonb);
  exception when others then ok := true; end;
  assert ok, 'ECHEC [T4.7] un non-membre ne doit pas pouvoir envoyer de pièce jointe';
end $$;
reset role;

-- Bob (membre) lit bien le fichier et la pièce jointe
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid;
begin
  assert (select count(*) from storage.objects where bucket_id = 'chat-files' and name = c1::text || '/rls-test.txt') = 1, 'ECHEC [T4.8] un membre doit voir le fichier';
  assert (select count(*) from public.attachments where conversation_id = c1) = 1, 'ECHEC [T4.9] un membre doit voir la pièce jointe';
end $$;
reset role;

-- =====================================================================
-- T5. ANONYME : aucune fonction ni table sensible
-- =====================================================================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);
do $$
declare ok boolean;
begin
  ok := false; begin perform * from public.messages limit 1;                exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T5.1] anon ne doit pas lire messages';
  ok := false; begin perform * from public.conversations limit 1;           exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T5.2] anon ne doit pas lire conversations';
  ok := false; begin perform * from public.attachments limit 1;             exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T5.3] anon ne doit pas lire attachments';
  ok := false; begin perform * from public.list_my_conversations();         exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T5.4] anon ne doit pas exécuter list_my_conversations()';
  ok := false; begin perform public.start_direct_conversation('bbbbbbbb-0000-0000-0000-00000000000b'); exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T5.5] anon ne doit pas exécuter start_direct_conversation()';
end $$;
reset role;

-- =====================================================================
-- T6. APPELS (V2) : droits, RPC, journal d'appel
-- Prérequis : migration 20261208000000_v2_calls.sql appliquée
-- =====================================================================
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid; call uuid; ok boolean;
begin
  call := public.start_call(c1, 'video');
  perform set_config('test.call', call::text, true);
  assert (select status from public.calls where id = call) = 'ringing', 'ECHEC [T6.1] un appel démarre en sonnerie';

  ok := false;
  begin perform public.start_call(c1, 'audio'); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.2] on ne peut pas lancer un second appel pendant le premier';

  ok := false;
  begin perform public.start_call(current_setting('test.group')::uuid, 'audio'); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.3] les appels sont refusés dans un groupe';

  ok := false;
  begin perform public.start_call(c1, 'hologramme'); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.4] type d''appel invalide refusé';

  ok := false;
  begin perform public.answer_call(call); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.5] l''appelant ne peut pas décrocher son propre appel';

  -- écritures directes interdites
  ok := false;
  begin update public.calls set status = 'ended' where id = call; exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.6] UPDATE direct sur calls refusé';
  ok := false;
  begin insert into public.calls (conversation_id, caller_id, callee_id, kind) values (c1, 'aaaaaaaa-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-00000000000b', 'audio');
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.7] INSERT direct sur calls refusé';
  ok := false;
  begin insert into public.call_signals (call_id, sender_id, kind, payload) values (call, 'aaaaaaaa-0000-0000-0000-00000000000a', 'offer', '{}');
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.8] INSERT direct sur call_signals refusé';

  -- signalisation : valide / invalide
  perform public.send_call_signal(call, 'offer', '{"type":"offer","sdp":"x"}'::jsonb);
  ok := false;
  begin perform public.send_call_signal(call, 'virus', '{}'::jsonb); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.9] type de signal invalide refusé';
  ok := false;
  begin perform public.send_call_signal(call, 'candidate', jsonb_build_object('x', repeat('a', 25000))); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.10] signal trop volumineux refusé';
end $$;
reset role;

-- Chloé (tierce) : aucun accès à l'appel d'Alice et Bob
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-00000000000c', true);
set local role authenticated;
do $$
declare call uuid := current_setting('test.call')::uuid; c1 uuid := current_setting('test.conv')::uuid; ok boolean;
begin
  assert (select count(*) from public.calls where id = call) = 0, 'ECHEC [T6.11] un tiers ne voit pas l''appel';
  assert (select count(*) from public.call_signals where call_id = call) = 0, 'ECHEC [T6.12] un tiers ne voit pas les signaux';
  ok := false; begin perform public.send_call_signal(call, 'candidate', '{}'::jsonb); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.13] un tiers ne peut pas injecter de signal';
  ok := false; begin perform public.end_call(call); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.14] un tiers ne peut pas raccrocher l''appel des autres';
  ok := false; begin perform public.answer_call(call); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.15] un tiers ne peut pas décrocher';
  ok := false; begin perform public.start_call(c1, 'audio'); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.16] un tiers ne peut pas appeler dans une conversation dont il n''est pas membre';
end $$;
reset role;

-- Bob (appelé) : voit, décroche, raccroche ; le journal est écrit une seule fois
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', true);
set local role authenticated;
do $$
declare call uuid := current_setting('test.call')::uuid; c1 uuid := current_setting('test.conv')::uuid; ok boolean;
begin
  assert (select count(*) from public.calls where id = call) = 1, 'ECHEC [T6.17] l''appelé voit l''appel';
  assert (select count(*) from public.call_signals where call_id = call) = 1, 'ECHEC [T6.18] l''appelé voit l''offre';
  ok := false; begin perform public.start_call(c1, 'audio'); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.19] l''appelé ne peut pas lancer un appel pendant qu''il sonne';

  perform public.answer_call(call);
  assert (select status from public.calls where id = call) = 'accepted' and (select answered_at from public.calls where id = call) is not null,
    'ECHEC [T6.20] décrocher passe l''appel en accepted avec answered_at';

  perform public.send_call_signal(call, 'answer', '{"type":"answer","sdp":"y"}'::jsonb);
  perform public.end_call(call);
  assert (select status from public.calls where id = call) = 'ended', 'ECHEC [T6.21] raccrocher termine l''appel';
  perform public.end_call(call);                       -- idempotent : pas de second message
  assert (select count(*) from public.messages where conversation_id = c1 and type = 'system' and content like 'Appel vidéo · %') = 1,
    'ECHEC [T6.22] le journal d''appel doit être écrit une seule fois';

  assert (select count(*) from public.call_signals where call_id = call) = 0, 'ECHEC [T6.22b] les signaux (adresses IP) doivent être supprimés à la fin de l''appel';

  ok := false; begin perform public.send_call_signal(call, 'candidate', '{}'::jsonb); exception when others then ok := true; end;
  assert ok, 'ECHEC [T6.23] plus de signalisation après la fin de l''appel';
end $$;
reset role;

-- Refus puis nouvel appel possible (libération du statut « occupé »)
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare c1 uuid := current_setting('test.conv')::uuid; call uuid;
begin
  call := public.start_call(c1, 'audio');
  perform set_config('test.call2', call::text, true);
end $$;
reset role;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', true);
set local role authenticated;
do $$
declare call uuid := current_setting('test.call2')::uuid; c1 uuid := current_setting('test.conv')::uuid;
begin
  perform public.end_call(call);                       -- l'appelé raccroche pendant la sonnerie = refus
  assert (select status from public.calls where id = call) = 'declined', 'ECHEC [T6.24] raccrocher pendant la sonnerie = refus';
  assert exists (select 1 from public.messages where conversation_id = c1 and content = 'Appel vocal refusé'), 'ECHEC [T6.25] journal « refusé »';
  perform public.start_call(c1, 'audio');              -- Bob peut maintenant appeler
end $$;
reset role;

-- Anonyme : aucun accès aux appels
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.jwt.claim.sub', '', true);
do $$
declare ok boolean;
begin
  ok := false; begin perform * from public.calls limit 1; exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.26] anon ne lit pas calls';
  ok := false; begin perform * from public.call_signals limit 1; exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.27] anon ne lit pas call_signals';
  ok := false; begin perform public.start_call(current_setting('test.conv')::uuid, 'audio'); exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.28] anon ne peut pas appeler start_call';
end $$;
reset role;

-- Fonctions internes : non appelables depuis le navigateur
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
set local role authenticated;
do $$
declare ok boolean;
begin
  ok := false; begin perform public.finish_call(gen_random_uuid(), 'ended'); exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.29] finish_call est interne (non exécutable par authenticated)';
  ok := false; begin perform public.cleanup_stale_calls(); exception when insufficient_privilege then ok := true; end;
  assert ok, 'ECHEC [T6.30] cleanup_stale_calls est interne';
end $$;
reset role;

select 'TOUS LES TESTS RLS SONT PASSES' as resultat;
rollback;
