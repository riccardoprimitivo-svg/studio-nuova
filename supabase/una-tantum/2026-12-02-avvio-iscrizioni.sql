-- Da eseguire UNA volta, subito dopo la migrazione 20261202100000_iscrizioni_e_piani.sql.
-- Non è una migrazione perché dipende dai dati del progetto online.
--
-- 1. Chi ha già un account confermato (oggi solo info@opificiovocale.it) diventa "fondatore",
--    senza scadenza: continua a lavorare come prima.
-- 2. Lo stesso account diventa operatore: vede la sezione Iscritti e crea gli inviti.
-- Si può rieseguire senza danni.

insert into public.memberships (user_id, plan, valid_until, note)
select u.id, 'founder', null, 'account esistente prima delle iscrizioni'
from auth.users u
where u.email_confirmed_at is not null
on conflict (user_id) do nothing;

insert into public.operators (user_id)
select u.id from auth.users u where lower(u.email) = 'info@opificiovocale.it'
on conflict (user_id) do nothing;
