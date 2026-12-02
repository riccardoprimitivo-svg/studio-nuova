-- Serve a limitare i codici richiesti in un'ora e a ripulire quelli vecchi.
alter table private.portal_otps add column created_at timestamptz not null default now();
