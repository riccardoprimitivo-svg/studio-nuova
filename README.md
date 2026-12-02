# Studio. — la nuova app

Gestionale per chi insegna: persone, incontri, percorsi, compensi. I dati di lavoro sono cifrati sul dispositivo
e sul server arrivano solo blocchi illeggibili. Online su Vercel + Supabase; senza `web/config.js` compilato
lavora solo nel browser.

## Come si apre in locale
    npm start        # compila e apre http://localhost:5173

## Cosa c'è
- `src/app/` — l'app. `store.ts` (archivio cifrato con `Backend` sostituibile), `cloud.ts` (account e record su Supabase),
  `model.ts`/`people.ts`/`work.ts`/`admin.ts` (regole e conteggi), una schermata per file (`persone.ts`, `agenda.ts`, …).
- `src/app/membership.ts` e `membership-view.ts` — iscrizioni: invito, piano, scadenza, sezione Iscritti.
- `src/crypto.ts`, `src/share.ts`, `src/portal-auth.ts` — cifratura, chiavi di condivisione, impronte dell'email del portale.
- `supabase/migrations/` — **unica fonte** dello schema, nell'ordine in cui è stato applicato online.
  Ogni modifica al database è una nuova migrazione, applicata online con lo stesso nome.
- `supabase/functions/portal/` — funzione del portale della persona (codici via email, pacchetti cifrati).
- `supabase/una-tantum/` — script da eseguire a mano una volta sola (non sono migrazioni).
- `db/` — test di sicurezza del database. `test/` — test dell'app. `web/` — pagine e stili.

## Iscrizioni e piani
- Chiunque può creare un account, ma **senza invito non può scrivere nulla**: lo impone il database (RLS), non l'app.
- L'invito è un codice personale (opzionalmente legato a un'email) creato da chi gestisce il servizio dalla sezione **Iscritti**
  e consegnato come link (`…/#invito=CODICE`): il codice sta dopo il `#`, quindi non arriva ai server.
- Piani: `founder` (senza scadenza), `tester` (periodo di prova), `paid` (a pagamento, per ora registrato a mano).
- Alla scadenza + 7 giorni di tolleranza, o con una sospensione, l'archivio resta **leggibile, scaricabile e cancellabile**,
  ma non modificabile; il portale delle persone continua a mostrare l'ultimo pacchetto pubblicato.
- Chi gestisce vede solo email, piano, scadenze, ultimo accesso e il numero di elementi salvati: mai contenuti.

## Come si prova
    tsc -p . && node --test "test/*.test.mjs"   # 86 test: cifratura, regole, account, iscrizioni, portale
    bash db/run-rls-test.sh                      # isolamento tra professionisti, inviti, scadenze, console operatore

Il test del database gira su un Postgres temporaneo con uno schema `auth` simulato, non su Supabase vero.

## Limiti noti
- Derivazione della chiave con PBKDF2 (600.000 iterazioni); Argon2id sarebbe meglio.
- Provato in Chrome (desktop e telefono simulato). Non provato su Safari/iPhone reali. Serve HTTPS o localhost (WebCrypto).
- Con due dispositivi che modificano lo stesso record vince l'ultimo salvataggio: da rivedere prima di aprire a chi lavora da più dispositivi.
- Alla chiusura la chiave sparisce: la passphrase va reinserita a ogni apertura.
- Il server vede: tipo di record, date, numero e dimensione dei record, email dell'account del professionista.
- Il portale NON usa Supabase Auth per le persone: la loro email resterebbe in chiaro. La funzione `portal` salva solo l'impronta.
- Se si perdono passphrase e chiave di recupero, i dati non sono recuperabili.
