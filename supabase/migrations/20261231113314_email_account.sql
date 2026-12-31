-- Email dell'account (conferma dell'indirizzo, nuova password) spedite dalla funzione "account".
-- Qui sta solo il conteggio per i limiti di invio: impronte di email e indirizzo di rete, mai in chiaro.
create table private.account_mails (
  id         bigint generated always as identity primary key,
  email_hash text not null,
  ip_hash    text not null,
  at         timestamptz not null default now()
);
create index account_mails_at_idx on private.account_mails (at);
alter table private.account_mails enable row level security;
revoke all on private.account_mails from public, anon, authenticated;
