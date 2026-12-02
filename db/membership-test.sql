-- Iscrizioni, inviti, scadenze e console dell'operatore. Termina con errore al primo controllo non superato.
\set ON_ERROR_STOP on
\set OP  '00000000-0000-0000-0000-0000000000a0'
\set T1  '33333333-3333-3333-3333-333333333331'
\set T2  '33333333-3333-3333-3333-333333333332'
\set T3  '33333333-3333-3333-3333-333333333333'
\set LAT '44444444-4444-4444-4444-444444444441'
\set OLD '44444444-4444-4444-4444-444444444442'
\set SUS '44444444-4444-4444-4444-444444444443'

create function pg_temp.expect(label text, ok boolean) returns void language plpgsql as $$
begin
  if not ok then raise exception 'NON SUPERATO: %', label; end if;
  raise notice 'ok: %', label;
end $$;
create function pg_temp.fails(label text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then raise notice 'ok: % (rifiutato: %)', label, sqlerrm; return; end;
  raise exception 'NON SUPERATO: % (doveva essere rifiutato)', label;
end $$;

insert into auth.users (id, email, email_confirmed_at) values
  (:'OP',  'riccardo@esempio.it', now()),
  (:'T1',  'collega1@esempio.it', now()),
  (:'T2',  'collega2@esempio.it', now()),
  (:'T3',  'estraneo@esempio.it', now()),
  (:'LAT', 'inGrazia@esempio.it', now()),
  (:'OLD', 'scaduto@esempio.it', now()),
  (:'SUS', 'sospeso@esempio.it', now());
insert into public.operators (user_id) values (:'OP');
insert into public.memberships (user_id, plan) values (:'OP', 'founder');
insert into public.professionals (id) values (:'LAT'), (:'OLD'), (:'SUS');
insert into public.memberships (user_id, plan, valid_until, suspended) values
  (:'LAT', 'tester', now() - interval '3 days', false),
  (:'OLD', 'tester', now() - interval '20 days', false),
  (:'SUS', 'paid',   now() + interval '60 days', true);
insert into public.records (id, professional_id, kind, iv, ct) values
  ('99999999-0000-0000-0000-000000000001', :'OLD', 'person', 'AAAAAAAAAAAA', 'dato-del-collega-scaduto'),
  ('99999999-0000-0000-0000-000000000002', :'SUS', 'person', 'AAAAAAAAAAAA', 'dato-del-collega-sospeso');

set role authenticated;

-- ---- Chi non ha un invito non scrive nulla
select set_config('request.jwt.claim.sub', :'T3', false);
select pg_temp.expect('senza iscrizione lo stato è "none"', (public.my_membership()->>'status') = 'none');
select pg_temp.fails('senza iscrizione non si crea il profilo', format($$insert into public.professionals (id) values (%L)$$, :'T3'));
select pg_temp.fails('senza iscrizione non si crea un vault',
  format($$insert into public.vaults (professional_id, kdf, by_passphrase, by_recovery) values (%L, '{}', '{}', '{}')$$, :'T3'));
select pg_temp.fails('senza iscrizione non si scrivono record',
  format($$insert into public.records (id, professional_id, kind, iv, ct) values (gen_random_uuid(), %L, 'person', 'AAAAAAAAAAAA', 'x')$$, :'T3'));
select pg_temp.fails('un account qualunque non entra nella console', 'select public.operator_list_members()');
select pg_temp.fails('un account qualunque non crea inviti', $$select public.operator_create_invite('x', null, 'tester', now() + interval '10 days')$$);
select pg_temp.fails('un account qualunque non si dà un piano', format($$select public.operator_set_member(%L, 'founder', null, false)$$, :'T3'));
select pg_temp.fails('le tabelle delle iscrizioni sono chiuse', 'select * from public.memberships');
select pg_temp.fails('gli inviti non si leggono direttamente', 'select * from public.invites');
select pg_temp.fails('gli operatori non si leggono direttamente', 'select * from public.operators');

-- ---- L'operatore crea inviti
select set_config('request.jwt.claim.sub', :'OP', false);
select pg_temp.expect('l''operatore vede il proprio stato', (public.my_membership()->>'status') = 'active' and (public.my_membership()->>'operator')::boolean);
create temp table codes (label text, code text);
grant all on codes to authenticated;
insert into codes select 'per T1', public.operator_create_invite('Collega 1', 'Collega1@esempio.it', 'tester', now() + interval '30 days')->>'code';
insert into codes select 'libero', public.operator_create_invite('Aperto', null, 'paid', now() + interval '365 days', 30, 2)->>'code';
insert into codes select 'scaduto', public.operator_create_invite('Vecchio', null, 'tester', now() + interval '30 days', 1, 1)->>'code';
select pg_temp.expect('il codice ha il formato XXXX-XXXX-XXXX-XXXX', (select bool_and(code ~ '^[0-9A-F]{4}(-[0-9A-F]{4}){3}$') from codes));
select pg_temp.expect('il codice in chiaro non è nel database', (select count(*) from public.operator_list_invites() j, jsonb_array_elements(j) e where e::text ~ '[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}') = 0);
select pg_temp.fails('un invito non può finire nel passato', $$select public.operator_create_invite('x', null, 'tester', now() - interval '1 day')$$);
select pg_temp.fails('piano sconosciuto', $$select public.operator_create_invite('x', null, 'gratis', now() + interval '1 day')$$);
select pg_temp.fails('email non valida', $$select public.operator_create_invite('x', 'senza-chiocciola', 'tester', now() + interval '1 day')$$);
select pg_temp.fails('serve un nome', $$select public.operator_create_invite('  ', null, 'tester', now() + interval '1 day')$$);
select pg_temp.expect('l''elenco inviti ne mostra tre', jsonb_array_length(public.operator_list_invites()) = 3);

-- ---- Riscatto
select set_config('request.jwt.claim.sub', :'T3', false);
select pg_temp.expect('un codice di un''altra email non funziona', (public.redeem_invite((select code from codes where label = 'per T1'))->>'ok')::boolean = false);
select pg_temp.expect('un codice inventato non funziona', (public.redeem_invite('0000-0000-0000-0000')->>'ok')::boolean = false);

select set_config('request.jwt.claim.sub', :'T1', false);
select pg_temp.expect('l''email giusta riscatta (maiuscole e trattini non contano)',
  (public.redeem_invite(lower(replace((select code from codes where label = 'per T1'), '-', ' ')))->>'ok')::boolean);
select pg_temp.expect('dopo il riscatto lo stato è attivo con piano tester', public.my_membership()->>'status' = 'active' and public.my_membership()->>'plan' = 'tester');
select pg_temp.expect('un secondo riscatto è rifiutato', public.redeem_invite((select code from codes where label = 'libero'))->>'reason' = 'already');
insert into public.professionals (id) values (:'T1');
insert into public.vaults (professional_id, kdf, by_passphrase, by_recovery) values (:'T1', '{}', '{}', '{}');
insert into public.records (id, professional_id, kind, iv, ct) values ('99999999-0000-0000-0000-0000000000a1', :'T1', 'person', 'AAAAAAAAAAAA', 'dato-di-T1');
select pg_temp.expect('dopo l''invito T1 scrive i propri dati', (select count(*) from public.records) = 1);

select set_config('request.jwt.claim.sub', :'T2', false);
select pg_temp.expect('un invito a più usi funziona per T2', (public.redeem_invite((select code from codes where label = 'libero'))->>'ok')::boolean);
select pg_temp.expect('T2 non vede i dati di T1', (select count(*) from public.records where ct = 'dato-di-T1') = 0);

select set_config('request.jwt.claim.sub', :'T3', false);
select pg_temp.expect('T3 con l''invito a due usi (secondo uso)', (public.redeem_invite((select code from codes where label = 'libero'))->>'ok')::boolean);

-- l'invito a due usi è finito; un quarto account non entra
reset role;
insert into auth.users (id, email, email_confirmed_at) values ('55555555-5555-5555-5555-555555555555', 'quarto@esempio.it', now());
set role authenticated;
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
select pg_temp.expect('un invito finito non si usa più', (public.redeem_invite((select code from codes where label = 'libero'))->>'ok')::boolean = false);

-- troppi tentativi sbagliati
do $$ begin for i in 1..8 loop perform public.redeem_invite('sbagliato' || i); end loop; end $$;
select pg_temp.expect('dopo molti errori si viene fermati', public.redeem_invite((select code from codes where label = 'scaduto'))->>'reason' = 'rate');

-- invito revocato / scaduto
select set_config('request.jwt.claim.sub', :'OP', false);
select public.operator_revoke_invite((select (e->>'id')::uuid from public.operator_list_invites() j, jsonb_array_elements(j) e where e->>'label' = 'Vecchio'));
reset role;
update public.invites set revoked_at = null, expires_at = now() - interval '1 hour' where label = 'Vecchio';
insert into auth.users (id, email, email_confirmed_at) values ('66666666-6666-6666-6666-666666666666', 'sesto@esempio.it', now());
set role authenticated;
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);
select pg_temp.expect('un invito scaduto non funziona', (public.redeem_invite((select code from codes where label = 'scaduto'))->>'ok')::boolean = false);

-- ---- Scadenze: lettura sempre, scrittura solo se attivo o in tolleranza
select set_config('request.jwt.claim.sub', :'LAT', false);
select pg_temp.expect('scaduto da 3 giorni: stato "grace"', public.my_membership()->>'status' = 'grace');
insert into public.records (id, professional_id, kind, iv, ct) values (gen_random_uuid(), :'LAT', 'person', 'AAAAAAAAAAAA', 'scrive-in-tolleranza');
select pg_temp.expect('in tolleranza si scrive ancora', (select count(*) from public.records) = 1);

select set_config('request.jwt.claim.sub', :'OLD', false);
select pg_temp.expect('scaduto da 20 giorni: stato "expired"', public.my_membership()->>'status' = 'expired');
select pg_temp.expect('da scaduto si leggono i propri dati', (select count(*) from public.records) = 1);
select pg_temp.fails('da scaduto non si inserisce',
  format($$insert into public.records (id, professional_id, kind, iv, ct) values (gen_random_uuid(), %L, 'person', 'AAAAAAAAAAAA', 'x')$$, :'OLD'));
select pg_temp.fails('da scaduto non si modifica', format($$update public.records set ct = 'modificato' where professional_id = %L$$, :'OLD'));
select pg_temp.fails('da scaduto non si cambia il vault', format($$insert into public.vaults (professional_id, kdf, by_passphrase, by_recovery) values (%L, '{}', '{}', '{}')$$, :'OLD'));
with d as (delete from public.records where professional_id = :'OLD' returning 1)
  select pg_temp.expect('da scaduto si possono cancellare i propri dati', (select count(*) from d) = 1);

select set_config('request.jwt.claim.sub', :'SUS', false);
select pg_temp.expect('sospeso: stato "suspended"', public.my_membership()->>'status' = 'suspended');
select pg_temp.expect('sospeso: i dati si leggono ancora', (select count(*) from public.records) = 1);
select pg_temp.fails('sospeso: non si modifica', format($$update public.records set ct = 'modificato' where professional_id = %L$$, :'SUS'));

-- ---- Console dell'operatore: proroga, passaggio a pagamento, sospensione
select set_config('request.jwt.claim.sub', :'OP', false);
select public.operator_set_member(:'OLD', 'paid', now() + interval '365 days', false, 'ha pagato', 'ordine-123');
select pg_temp.fails('un piano a tempo ha bisogno della data', format($$select public.operator_set_member(%L, 'tester', null, false)$$, :'OLD'));
select pg_temp.fails('account inesistente', $$select public.operator_set_member('77777777-7777-7777-7777-777777777777', 'tester', now() + interval '5 days', false)$$);
select pg_temp.expect('l''elenco membri mostra tutti gli account con stato e conteggi',
  (select count(*) from jsonb_array_elements(public.operator_list_members())) >= 8
  and (select e->>'status' from jsonb_array_elements(public.operator_list_members()) e where e->>'email' = 'scaduto@esempio.it') = 'active'
  and (select (e->>'records')::int from jsonb_array_elements(public.operator_list_members()) e where e->>'email' = 'collega1@esempio.it') = 1);
select pg_temp.expect('l''elenco non contiene contenuti cifrati', public.operator_list_members()::text !~ 'dato-di-T1');
select set_config('request.jwt.claim.sub', :'OLD', false);
select pg_temp.expect('dopo la proroga il collega scrive di nuovo', public.my_membership()->>'status' = 'active');
insert into public.records (id, professional_id, kind, iv, ct) values (gen_random_uuid(), :'OLD', 'person', 'AAAAAAAAAAAA', 'torna-a-scrivere');

-- ---- Chi non è autenticato non raggiunge nulla
reset role;
set role anon;
select pg_temp.fails('anon non chiama my_membership', 'select public.my_membership()');
select pg_temp.fails('anon non usa gli inviti', $$select public.redeem_invite('x')$$);
select pg_temp.fails('anon non entra nella console', 'select public.operator_list_members()');
reset role;
