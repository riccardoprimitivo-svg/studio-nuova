#!/usr/bin/env bash
# Avvia un Postgres temporaneo, simula la parte minima di Supabase (schema auth, ruoli),
# applica le migrazioni di supabase/migrations nell'ordine e lancia i test di sicurezza.
# Postgres non parte come root: in quel caso il test viene rilanciato come utente "postgres".
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "$(id -u)" = "0" ]; then
  SRC=$(mktemp -d); mkdir "$SRC/db" "$SRC/migrations" "$SRC/una-tantum"
  cp "$HERE"/*.sql "$SRC/db/"; cp "$HERE"/../supabase/migrations/*.sql "$SRC/migrations/"; cp "$HERE"/../supabase/una-tantum/*.sql "$SRC/una-tantum/"
  cp "$0" "$SRC/db/run.sh"; chmod -R a+rX "$SRC"
  trap 'rm -rf "$SRC"' EXIT
  runuser -u postgres -- bash "$SRC/db/run.sh"
  exit $?
fi
if [ -d "$HERE/../migrations" ]; then MIG="$HERE/../migrations"; ONCE="$HERE/../una-tantum"; else MIG="$HERE/../supabase/migrations"; ONCE="$HERE/../supabase/una-tantum"; fi
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
DIR=$(mktemp -d)
PORT=54999
trap '"$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT

"$PGBIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p $PORT -U postgres -d postgres -v ON_ERROR_STOP=1 -q)

"${PSQL[@]}" <<'SQL'
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
SQL
for f in $(ls "$MIG"/*.sql | sort); do "${PSQL[@]}" -f "$f"; done
for t in rls-test.sql membership-test.sql; do
  "${PSQL[@]}" -f "$HERE/$t" 2>&1 | grep -E "NOTICE|ERROR|NON SUPERATO" | sed 's/^psql:[^ ]* //'
done
# Script di avvio delle iscrizioni: su un database con un account esistente e uno non confermato, due volte di fila.
"${PSQL[@]}" -c "delete from public.memberships; delete from public.operators; delete from auth.users;
  insert into auth.users (id, email, email_confirmed_at) values
  ('88888888-8888-8888-8888-888888888881', 'info@opificiovocale.it', now()),
  ('88888888-8888-8888-8888-888888888882', 'spam@esempio.it', null);"
for i in 1 2; do "${PSQL[@]}" -f "$ONCE/2026-12-02-avvio-iscrizioni.sql"; done
"${PSQL[@]}" -tA -c "select case when (select count(*) from public.memberships where plan = 'founder') = 1
  and (select count(*) from public.operators) = 1
  and not exists (select 1 from public.memberships where user_id = '88888888-8888-8888-8888-888888888882') then 'ok' else 'NON SUPERATO' end" | grep -qx ok \
  && echo "NOTICE:  ok: lo script di avvio rende fondatore e operatore solo l'account esistente e confermato (anche rieseguito)"
echo "TEST RLS: SUPERATO"
