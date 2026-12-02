-- Iscrizioni: chi può usare Studio., con quale piano e fino a quando.
--
-- Qui non passa nessun dato di lavoro: solo l'account, il piano e le scadenze.
-- Regole di fondo:
--  * si entra solo con un invito (codice personale, legato all'email se chi invita la indica);
--  * alla scadenza (più 7 giorni di tolleranza) o con una sospensione si può ancora LEGGERE,
--    scaricare e cancellare tutto, ma non scrivere: i dati non restano mai in ostaggio;
--  * le cifre e i dati delle persone seguite restano cifrati: l'operatore vede solo conteggi.

-- ---- Tabelle ---------------------------------------------------------------

create table public.operators (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.memberships (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  plan        text not null check (plan in ('founder', 'tester', 'paid')),
  -- fine del periodo concesso; vuoto solo per il fondatore
  valid_until timestamptz,
  suspended   boolean not null default false,
  note        text check (note is null or length(note) <= 500),
  -- riferimento al pagamento (ordine, fattura): per ora a mano, poi dal fornitore dei pagamenti
  payment_ref text check (payment_ref is null or length(payment_ref) <= 200),
  invite_id   uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (plan = 'founder' or valid_until is not null)
);

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  -- del codice si conserva solo l'impronta: il codice in chiaro si vede una volta, alla creazione
  code_hash   text not null unique,
  label       text not null check (length(label) between 1 and 120),
  -- se indicata, solo chi ha questa email può usare l'invito
  email       text check (email is null or email = lower(email)),
  plan        text not null check (plan in ('tester', 'paid')),
  -- fine del periodo che l'invito concede
  valid_until timestamptz not null,
  -- fino a quando l'invito stesso si può usare
  expires_at  timestamptz not null,
  max_uses    integer not null default 1 check (max_uses between 1 and 50),
  uses        integer not null default 0,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);

create table private.invite_attempts (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index invite_attempts_user_idx on private.invite_attempts (user_id, at);

create function private.touch_membership() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger memberships_touch before update on public.memberships
  for each row execute function private.touch_membership();

-- ---- Funzioni di servizio (schema private, non raggiungibili da fuori) ------

-- Stato di un'iscrizione: active, grace (scaduta da meno di 7 giorni), expired, suspended.
create function private.membership_status(m public.memberships) returns text
language sql stable set search_path = '' as $$
  select case
    when m.suspended then 'suspended'
    when m.valid_until is null or now() <= m.valid_until then 'active'
    when now() <= m.valid_until + interval '7 days' then 'grace'
    else 'expired'
  end
$$;

-- Chi è collegato può scrivere? Sì con iscrizione attiva o in tolleranza.
create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.user_id = (select auth.uid())
      and private.membership_status(m) in ('active', 'grace')
  )
$$;

create function private.is_operator(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.operators o where o.user_id = uid)
$$;

create function private.require_operator() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null or not private.is_operator(uid) then
    raise exception 'operazione non consentita' using errcode = '42501';
  end if;
  return uid;
end $$;

-- ---- Scritture solo con iscrizione valida; lettura e cancellazione sempre --------

drop policy professionals_own on public.professionals;
drop policy vaults_own on public.vaults;
drop policy records_own on public.records;
drop policy portal_shares_own on public.portal_shares;

create policy professionals_read on public.professionals for select to authenticated
  using (id = (select auth.uid()));
create policy professionals_insert on public.professionals for insert to authenticated
  with check (id = (select auth.uid()) and (select private.is_active()));
create policy professionals_update on public.professionals for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()) and (select private.is_active()));
create policy professionals_delete on public.professionals for delete to authenticated
  using (id = (select auth.uid()));

create policy vaults_read on public.vaults for select to authenticated
  using (professional_id = (select auth.uid()));
create policy vaults_insert on public.vaults for insert to authenticated
  with check (professional_id = (select auth.uid()) and (select private.is_active()));
create policy vaults_update on public.vaults for update to authenticated
  using (professional_id = (select auth.uid())) with check (professional_id = (select auth.uid()) and (select private.is_active()));
create policy vaults_delete on public.vaults for delete to authenticated
  using (professional_id = (select auth.uid()));

create policy records_read on public.records for select to authenticated
  using (professional_id = (select auth.uid()));
create policy records_insert on public.records for insert to authenticated
  with check (professional_id = (select auth.uid()) and (select private.is_active()));
create policy records_update on public.records for update to authenticated
  using (professional_id = (select auth.uid())) with check (professional_id = (select auth.uid()) and (select private.is_active()));
create policy records_delete on public.records for delete to authenticated
  using (professional_id = (select auth.uid()));

create policy portal_shares_read on public.portal_shares for select to authenticated
  using (professional_id = (select auth.uid()));
create policy portal_shares_insert on public.portal_shares for insert to authenticated
  with check (professional_id = (select auth.uid()) and (select private.is_active()));
create policy portal_shares_update on public.portal_shares for update to authenticated
  using (professional_id = (select auth.uid())) with check (professional_id = (select auth.uid()) and (select private.is_active()));
create policy portal_shares_delete on public.portal_shares for delete to authenticated
  using (professional_id = (select auth.uid()));

-- ---- Permessi ------------------------------------------------------------------

alter table public.operators enable row level security;
alter table public.memberships enable row level security;
alter table public.invites enable row level security;
alter table private.invite_attempts enable row level security;
revoke all on public.operators, public.memberships, public.invites from anon, authenticated;
revoke all on private.invite_attempts from anon, authenticated;

-- Le policy chiamano private.is_active(): serve poter entrare nello schema, non altro.
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active() to authenticated;

-- ---- Cosa può chiamare chi è collegato ---------------------------------------------

-- Stato della mia iscrizione, per decidere cosa mostrare.
create function public.my_membership() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  m public.memberships;
  found_row boolean;
begin
  if uid is null then
    return jsonb_build_object('status', 'none', 'operator', false);
  end if;
  select * into m from public.memberships where user_id = uid;
  found_row := found;
  if not found_row then
    return jsonb_build_object('status', 'none', 'operator', private.is_operator(uid));
  end if;
  return jsonb_build_object(
    'status', private.membership_status(m),
    'plan', m.plan,
    'validUntil', m.valid_until,
    'graceUntil', case when m.valid_until is null then null else m.valid_until + interval '7 days' end,
    'operator', private.is_operator(uid)
  );
end $$;

-- Usa un invito. La risposta non dice perché non va: codice sbagliato, scaduto, di un'altra email, finito.
create function public.redeem_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  norm text;
  inv public.invites;
  found_row boolean;
  mail text;
  failures integer;
begin
  if uid is null then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if exists (select 1 from public.memberships where user_id = uid) then
    return jsonb_build_object('ok', false, 'reason', 'already');
  end if;

  delete from private.invite_attempts where at < now() - interval '1 day';
  select count(*) into failures from private.invite_attempts where user_id = uid and at > now() - interval '1 hour';
  if failures >= 8 then
    return jsonb_build_object('ok', false, 'reason', 'rate');
  end if;

  norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  select * into inv from public.invites where code_hash = encode(sha256(convert_to(norm, 'UTF8')), 'hex') for update;
  found_row := found;
  select lower(u.email) into mail from auth.users u where u.id = uid;

  if not found_row
     or inv.revoked_at is not null
     or inv.expires_at <= now()
     or inv.valid_until <= now()
     or inv.uses >= inv.max_uses
     or (inv.email is not null and inv.email is distinct from mail) then
    insert into private.invite_attempts (user_id) values (uid);
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  insert into public.memberships (user_id, plan, valid_until, invite_id) values (uid, inv.plan, inv.valid_until, inv.id);
  update public.invites set uses = uses + 1 where id = inv.id;
  return jsonb_build_object('ok', true);
end $$;

-- ---- Console dell'operatore (solo chi sta in public.operators) -----------------------

-- Elenco degli account: anche chi ha creato l'account ma non ha ancora un invito.
-- Mostra solo conteggi, mai contenuti.
create function public.operator_list_members() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_operator();
  return coalesce((
    select jsonb_agg(entry order by (entry->>'joinedAt') desc)
    from (
      select jsonb_build_object(
        'userId', u.id,
        'email', u.email,
        'confirmed', u.email_confirmed_at is not null,
        'createdAt', u.created_at,
        'lastSignIn', u.last_sign_in_at,
        'plan', m.plan,
        'status', case when m.user_id is null then 'none' else private.membership_status(m) end,
        'validUntil', m.valid_until,
        'suspended', coalesce(m.suspended, false),
        'note', m.note,
        'paymentRef', m.payment_ref,
        'joinedAt', coalesce(m.created_at, u.created_at),
        'hasArchive', exists (select 1 from public.vaults v where v.professional_id = u.id),
        'termsVersion', p.terms_version,
        'records', (select count(*) from public.records r where r.professional_id = u.id and r.deleted_at is null)
      ) as entry
      from auth.users u
      left join public.memberships m on m.user_id = u.id
      left join public.professionals p on p.id = u.id
      order by u.created_at desc
      limit 500
    ) t
  ), '[]'::jsonb);
end $$;

create function public.operator_list_invites() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_operator();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', i.id, 'label', i.label, 'email', i.email, 'plan', i.plan, 'validUntil', i.valid_until,
      'expiresAt', i.expires_at, 'maxUses', i.max_uses, 'uses', i.uses, 'revokedAt', i.revoked_at, 'createdAt', i.created_at
    ) order by i.created_at desc)
    from (select * from public.invites order by created_at desc limit 200) i
  ), '[]'::jsonb);
end $$;

-- Crea un invito e restituisce il codice: è l'unica volta in cui si vede.
create function public.operator_create_invite(
  p_label text,
  p_email text,
  p_plan text,
  p_valid_until timestamptz,
  p_invite_days integer default 30,
  p_max_uses integer default 1
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_operator();
  code text;
  mail text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  new_id uuid;
begin
  if p_plan not in ('tester', 'paid') then raise exception 'piano non valido'; end if;
  if p_valid_until is null or p_valid_until <= now() then raise exception 'la fine del periodo deve essere nel futuro'; end if;
  if p_invite_days is null or p_invite_days not between 1 and 180 then raise exception 'durata dell''invito non valida'; end if;
  if mail is not null and mail !~ '^\S+@\S+\.\S+$' then raise exception 'email non valida'; end if;
  if btrim(coalesce(p_label, '')) = '' then raise exception 'serve un nome per riconoscere l''invito'; end if;

  -- 16 caratteri esadecimali casuali, scritti a gruppi di quattro
  code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
  insert into public.invites (code_hash, label, email, plan, valid_until, expires_at, max_uses, created_by)
  values (
    encode(sha256(convert_to(code, 'UTF8')), 'hex'), btrim(p_label), mail, p_plan, p_valid_until,
    now() + make_interval(days => p_invite_days), coalesce(p_max_uses, 1), uid
  ) returning id into new_id;

  return jsonb_build_object('id', new_id, 'code', substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4) || '-' || substr(code, 13, 4));
end $$;

create function public.operator_revoke_invite(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_operator();
  update public.invites set revoked_at = now() where id = p_id and revoked_at is null;
end $$;

-- Cambia (o crea) l'iscrizione di un account: proroga, passaggio a pagamento, sospensione.
create function public.operator_set_member(
  p_user uuid,
  p_plan text,
  p_valid_until timestamptz,
  p_suspended boolean,
  p_note text default null,
  p_payment_ref text default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_operator();
  if p_plan not in ('founder', 'tester', 'paid') then raise exception 'piano non valido'; end if;
  if p_plan <> 'founder' and p_valid_until is null then raise exception 'serve una data di fine'; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'account non trovato'; end if;
  insert into public.memberships (user_id, plan, valid_until, suspended, note, payment_ref)
  values (p_user, p_plan, case when p_plan = 'founder' then null else p_valid_until end, coalesce(p_suspended, false), p_note, p_payment_ref)
  on conflict (user_id) do update set
    plan = excluded.plan,
    valid_until = excluded.valid_until,
    suspended = excluded.suspended,
    note = excluded.note,
    payment_ref = excluded.payment_ref;
end $$;

revoke execute on function
  public.my_membership(), public.redeem_invite(text),
  public.operator_list_members(), public.operator_list_invites(),
  public.operator_create_invite(text, text, text, timestamptz, integer, integer),
  public.operator_revoke_invite(uuid),
  public.operator_set_member(uuid, text, timestamptz, boolean, text, text)
  from public, anon;
grant execute on function
  public.my_membership(), public.redeem_invite(text),
  public.operator_list_members(), public.operator_list_invites(),
  public.operator_create_invite(text, text, text, timestamptz, integer, integer),
  public.operator_revoke_invite(uuid),
  public.operator_set_member(uuid, text, timestamptz, boolean, text, text)
  to authenticated;
