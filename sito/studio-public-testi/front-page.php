<?php defined('ABSPATH') || exit; ?>
<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#ffffff">
<meta name="description" content="Studio. è il gestionale per insegnanti, tutor, formatori e trainer: agenda, persone, presenze e percorsi, con note cifrate e un'area personale per chi impara.">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="https://vocestudio.it/">
<link rel="icon" type="image/svg+xml" href="<?php echo esc_url(get_template_directory_uri()); ?>/studio-icon.svg?v=20261101b">
<link rel="apple-touch-icon" sizes="180x180" href="<?php echo esc_url(get_template_directory_uri()); ?>/studio-icon-180.png?v=20261101b">

<meta property="og:type" content="website"><meta property="og:title" content="Studio. — Per chi insegna. Per chi impara.">
<meta property="og:description" content="Organizza incontri, persone, presenze e percorsi. Conta gli incontri svolti e rimanenti, condividi resoconti e materiali con chi impara.">
<meta property="og:url" content="https://vocestudio.it/">

<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="container top" role="banner">
 <a class="brand" href="https://vocestudio.it/" aria-label="Studio. — Pagina iniziale">Studio.</a>
 <nav class="nav" aria-label="Navigazione principale">
  <a href="#funzioni">Funzioni</a><a href="#area-allievo">Area personale</a><a href="#come-funziona">Come funziona</a><a href="#accesso">Accesso</a>
  <a class="button" href="https://studio-nuova.vercel.app/" data-app-link>Accedi a Studio. <span aria-hidden="true">↗</span></a>
 </nav>
</header>
<main>
<section class="container hero" aria-labelledby="title">
 <div class="eyebrow">Per insegnanti, tutor, formatori e trainer · In ogni disciplina</div>
 <h1 id="title">Organizza il lavoro.<br><em>Accompagna chi impara.</em></h1>
 <p class="lead">Un solo spazio per organizzare incontri individuali e di gruppo, registrare le presenze e seguire i percorsi delle persone adulte a cui insegni. Chi impara ritrova nell'area personale il prossimo incontro, i resoconti e i materiali che scegli di condividere. Dalla voce alla musica, dalle lingue all'arte.</p>
 <div class="actions">
  <a class="button" href="mailto:studio@vocestudio.it?subject=Richiesta%20accesso%20Studio.">Richiedi un invito <span aria-hidden="true">↗</span></a>
  <a class="button ghost" href="#area-allievo">Scopri l’area personale <span aria-hidden="true">↓</span></a>
 </div>
 <p class="fact">Fase tester gratuita · Accesso su invito</p>
 <div class="preview-shell" role="img" aria-label="Esempio illustrativo dell'interfaccia Studio: incontri del giorno, persone e attività da completare">
  <div class="preview-top"><div class="preview-dots"><i></i><i></i><i></i></div><span class="preview-note">Anteprima illustrativa dell'interfaccia</span></div>
  <div class="preview-main">
   <aside class="preview-side"><div class="brand">Studio.</div><div class="sep"></div><span class="active">Oggi</span><span>Agenda</span><span>Persone</span><span>Percorsi</span><span>Strutture</span></aside>
   <div class="preview-body"><div class="eyebrow">Il tuo spazio</div><h3>Ciao.</h3>
    <div class="preview-tiles">
     <div class="preview-card"><span class="eyebrow">Incontri di oggi</span><div class="lesson-line"><div><div class="time">16:30 · Incontro individuale</div><div class="micro">Studio online</div></div><span class="chip">Apri ↗</span></div><div class="lesson-line"><div><div class="time">18:00 · Incontro di gruppo</div><div class="micro">Corso di lingua</div></div><span class="chip">Apri ↗</span></div></div>
     <div class="preview-card soft"><span class="eyebrow">Da completare</span><div style="font:42px Georgia,serif;margin:14px 0 7px">02</div><p>Persone senza prossimo incontro</p><div style="margin-top:21px"><span class="chip">Continua →</span></div></div>
    </div>
   </div>
  </div>
 </div>
</section>
<section class="section" id="funzioni">
<div class="container">
 <div class="eyebrow">Pensato per la pratica quotidiana</div>
 <div class="section-intro"><h2>Il tuo registro. Il loro percorso.</h2><p>Un ambiente ordinato per lavorare ogni giorno, con informazioni riservate a te e contenuti da condividere con le persone che segui.</p></div>
 <div class="features">
  <article class="feature"><span class="number">01 / AGENDA</span><h3>Incontri e presenze</h3><p>Fissa incontri individuali e di gruppo e segna le presenze di ognuno. Se una persona viene di solito negli stessi orari, l'agenda te li propone e li confermi con un tocco.</p></article>
  <article class="feature"><span class="number">02 / PERSONE</span><h3>Schede personali</h3><p>Contatti, obiettivi, strutture, percorsi assegnati e informazioni da ricordare in una scheda semplice da consultare.</p></article>
  <article class="feature"><span class="number">03 / DIDATTICA</span><h3>Resoconti e appunti</h3><p>Conserva il percorso di ogni persona. Tieni separati gli appunti riservati da ciò che scegli di condividere.</p></article>
  <article class="feature"><span class="number">04 / MATERIALI</span><h3>Materiali e collegamenti</h3><p>Aggiungi alla scheda di ogni persona i collegamenti a dispense, brani, video o cartelle Drive. Li ritrova nella sua area personale.</p></article>
  <article class="feature"><span class="number">05 / AVVISI</span><h3>Una bacheca personale</h3><p>Scrivi un avviso a una persona: compare nella sua area personale. Lo togli quando non serve più.</p></article>
  <article class="feature"><span class="number">06 / ORGANIZZAZIONE</span><h3>Percorsi, senza doppioni</h3><p>Scegli quanti incontri comprende un percorso e il suo prezzo. Studio. conta quelli svolti, in programma, da fissare e da recuperare. Salva nel catalogo i percorsi che proponi più spesso.</p></article>
 </div>
</div>
</section>

<section class="section student-section" id="area-allievo" aria-labelledby="student-title">
 <div class="container student-grid">
  <div class="student-copy">
   <div class="eyebrow">Non solo un registro</div>
   <h2 id="student-title">Uno spazio anche per chi impara.</h2>
   <p class="student-lead">Ogni persona può avere una pagina personale, raggiungibile con accesso riservato. Il percorso non finisce quando termina la lezione.</p>
   <div class="student-benefits">
    <div><span class="number">01</span><p><strong>Incontri fatti e prossimo appuntamento.</strong> Data, ora e storico nello stesso posto.</p></div>
    <div><span class="number">02</span><p><strong>Avvisi e obiettivo.</strong> Indicazioni e resoconti che chi insegna decide di condividere.</p></div>
    <div><span class="number">03</span><p><strong>Materiali da ritrovare.</strong> Collegamenti a risorse ed esercizi per il proprio percorso.</p></div>
    <div><span class="number">04</span><p><strong>Chi ti accompagna.</strong> Nome, presentazione e, se chi insegna lo sceglie, email e telefono.</p></div>
   </div>
   <p class="student-privacy">Le note riservate restano a chi insegna. Ogni persona vede soltanto ciò che viene condiviso con lei.</p>
   <p class="student-privacy">Chi insegna copia il link personale e lo manda alla persona. Per entrare serve anche un codice, che arriva all’email indicata.</p>
   <a class="text-link" href="#domande">Hai già ricevuto il tuo link? Scopri come si entra <span aria-hidden="true">↓</span></a>
  </div>
  <div class="student-window" aria-label="Anteprima illustrativa dell'area personale">
   <div class="student-window-head"><span class="student-brand">Studio.</span><span class="student-demo">Anteprima illustrativa</span></div>
   <div class="student-window-body">
    <div class="eyebrow">Il mio percorso</div><h3>Ciao, Alex.</h3><p class="student-window-sub">Qui trovi quello che è stato condiviso con te.</p>
    <div class="student-highlight"><span class="eyebrow">Prossima lezione</span><div class="student-big">Martedì · 17:30</div><p>Lezione individuale · Online</p></div>
    <div class="student-demo-row"><div><span class="number">ULTIMA LEZIONE</span><strong>Riepilogo del percorso</strong><p>Materiali e indicazioni per continuare.</p></div><span aria-hidden="true">↗</span></div>
    <div class="student-demo-row"><div><span class="number">AVVISI</span><strong>Un avviso per te</strong><p>Pubblicata da chi ti segue.</p></div><span aria-hidden="true">↗</span></div>
    <div class="student-demo-row"><div><span class="number">MATERIALI</span><strong>Esercizi e risorse</strong><p>Tutto a portata di mano.</p></div><span aria-hidden="true">↗</span></div>
   </div>
  </div>
 </div>
</section>

<section class="section" id="come-funziona">
<div class="container">
 <div class="eyebrow">Il tuo spazio, il tuo ritmo</div><h2>Indipendente. Riservato. Semplice.</h2>
 <div class="steps" style="margin-top:45px">
  <div class="step"><div class="number">01 / CREA IL TUO SPAZIO</div><h3>Comincia dalle persone.</h3><p>Uno Studio per chi insegna. Puoi seguire le persone attraverso più scuole, strutture e percorsi senza moltiplicare le schede.</p></div>
  <div class="step"><div class="number">02 / LAVORA OGNI GIORNO</div><h3>Apri un incontro e continua.</h3><p>Segna le presenze, annota l'incontro e ritrova subito obiettivi, materiali e cronologia. Studio. tiene insieme i dettagli.</p></div>
  <div class="step"><div class="number">03 / CONDIVIDI CON CURA</div><h3>Decidi tu cosa mostrare.</h3><p>Resoconti, avvisi e materiali sono distinti dalle note private. Tutto è cifrato sul tuo dispositivo: chi gestisce Studio. non può leggere quello che scrivi.</p></div>
  <div class="step"><div class="number">04 / RESTA LIBERO</div><h3>Da telefono o da computer.</h3><p>Si usa nel browser, senza installare nulla. Puoi scaricare i tuoi dati quando vuoi. Nessun collegamento con Google Calendar.</p></div>
 </div>
 <div class="note-box">Studio. è attualmente in <strong>beta privata ad accesso riservato</strong>. Per ora è pensato per persone adulte, con incontri individuali e di gruppo: non ci sono appuntamenti che si ripetono da soli, promemoria automatici o fatture. Il sito non vende ancora abbonamenti e non raccoglie pagamenti.</div>
</div>
</section>
<section class="section studio-project" id="progetto" aria-labelledby="studio-project-title">
 <div class="container studio-project-grid">
  <div>
   <div class="eyebrow">Il progetto</div>
   <h2 id="studio-project-title">Nato dall'insegnamento della voce. Aperto a ogni disciplina.</h2>
  </div>
  <div class="studio-project-detail">
   <p><strong>Studio.</strong> è un progetto di <a href="https://opificiovocale.it/" target="_blank" rel="noopener noreferrer">Opificio Vocale</a>, ideato da <strong>Riccardo Primitivo Fiorucci</strong>. Nasce dall'esperienza quotidiana di chi insegna e lavora con la voce: uno spazio pensato a partire da esigenze che molte discipline condividono: lezioni, persone, presenze e percorsi.</p>
   <div class="studio-contact" id="contatti" aria-label="Contatti Studio.">
    <div class="eyebrow">Parliamone</div>
    <a href="mailto:studio@vocestudio.it">studio@vocestudio.it <span aria-hidden="true">↗</span></a>
    <a href="https://www.instagram.com/opificiovocale/" target="_blank" rel="noopener noreferrer">Instagram · @opificiovocale <span aria-hidden="true">↗</span></a>
   </div>
  </div>
 </div>
</section>

<section class="section faq-section" id="domande" aria-labelledby="faq-title">
 <div class="container">
  <div class="eyebrow">Domande frequenti</div><h2 id="faq-title">Le cose importanti, in chiaro.</h2>
  <div class="faq-grid">
   <details><summary>Che differenza c'è tra percorso e pacchetto?</summary><p>In Studio. sono la stessa cosa e si chiamano <strong>Percorso</strong>: un nome, un numero di incontri e, se vuoi, un prezzo. Se lavori senza un numero stabilito, puoi segnare gli incontri anche senza percorso e indicare una tariffa per incontro.</p></details>
   <details><summary>Posso vedere il profilo di chi mi insegna?</summary><p>Sì. Nell’area personale trovi il nome e la presentazione di chi ti segue. Email e telefono compaiono solo se sceglie di condividerli.</p></details>
   <details><summary>A chi è rivolto STUDIO?</summary><p>A chi insegna o accompagna persone adulte, con incontri individuali e di gruppo: voce, musica, lingue, arte e molte altre discipline. Non è pensato per attività sanitarie.</p></details>
   <details><summary>Come funziona il conteggio delle lezioni di un percorso?</summary><p>Un incontro collegato al percorso conta come svolto quando la data è passata. Se lo segni come <strong>Assente non retribuito</strong>, non viene scalato e risulta da recuperare. Gli incontri futuri sono contati a parte, come in programma.</p></details>
   <details><summary>Che cosa può vedere chi segue le lezioni?</summary><p>Percorso, prossimo incontro, incontri fatti con le presenze, obiettivo, avvisi, materiali e i resoconti che scrivi per la persona. Le note private, i compensi e i pagamenti non vengono mai mostrati. Chi partecipa a un gruppo non vede gli altri nomi.</p></details>
   <details><summary>Come entra chi segue le lezioni?</summary><p>Chi insegna manda il <strong>link personale</strong>. La persona lo apre, scrive la propria email e riceve un codice che vale 10 minuti. Il link è solo suo e si può disattivare in qualsiasi momento.</p></details>
   <details><summary>Posso già inserire dati reali?</summary><p>Sì, se hai ricevuto un invito e hai accettato le condizioni e l’accordo sul trattamento dei dati. Solo di persone maggiorenni e senza dati sanitari o altre informazioni molto riservate. A ogni persona va data un’informativa: Studio. ne prepara un modello.</p></details>
   <details><summary>Come vengono gestite le persone minorenni?</summary><p>Per ora non si possono seguire persone minorenni con Studio.: servono tutele e verifiche dedicate.</p></details>
   <details><summary>STUDIO funziona su telefono e tablet?</summary><p>Sì, nel browser di telefono, tablet e computer. Su telefono la barra in basso porta a Riepilogo, Agenda e Persone; le altre sezioni sono nel menu <strong>Altro</strong>. Gli stessi dati si ritrovano su tutti i tuoi dispositivi.</p></details>
   <details><summary>Quali dati rimangono privati?</summary><p>Note private, informazioni da ricordare, compensi, pagamenti e dati delle altre persone. Schede, incontri e note sono cifrati con una passphrase che conosci solo tu: se perdi sia la passphrase sia il codice di recupero, nessuno può riaprirli. Se condividi una cartella Drive, controlla anche i suoi permessi.</p></details>
   <details><summary>Quanto costa partecipare alla fase tester?</summary><p>La fase di prova è <strong>gratuita</strong> e non ti obbliga ad abbonarti. Alla fine non parte nessun pagamento. Durata, disdetta e rimborsi sono scritti nelle <a href="https://studio-nuova.vercel.app/testi#terms" style="text-decoration:underline;text-underline-offset:3px">condizioni d’uso</a>.</p></details>
   <details><summary>A chi chiedo aiuto?</summary><p>Scrivi a studio@vocestudio.it per qualsiasi dubbio, senza inviare dati personali delle persone che segui.</p></details>
  </div>
 </div>
</section>

<section class="section beta" id="accesso">
 <div class="container">
  <div class="eyebrow">Accesso anticipato · Beta privata</div><h2>Vuoi dare più spazio al tuo insegnamento?</h2>
  <p>Studio. è già online per professionistə invitatə alla <strong>fase tester gratuita</strong>, senza obbligo di acquisto. Per provarlo serve un invito: scrivimi due righe su cosa insegni.</p>
  <div class="actions">
   <a class="button" href="https://studio-nuova.vercel.app/" data-app-link>Hai già un invito? Accedi ↗</a>
   <a class="button ghost" href="mailto:studio@vocestudio.it?subject=Richiesta%20invito%20Studio.">Richiedi un invito ↗</a>
  </div>
 </div>
</section>
<section class="section" id="aggiornamenti" aria-labelledby="aggiornamenti-title">
<div class="container">
 <p class="eyebrow">Aggiornamenti · 31 dicembre 2026</p>
 <h2 id="aggiornamenti-title">Studio. ha una nuova versione.</h2>
 <div class="section-intro"><p>L’app è stata rifatta da capo: più semplice da usare e con i contenuti cifrati. Studio. rimane una beta privata, su invito.</p></div>
 <div class="features">
  <div class="feature"><span class="number">01 · CIFRATURA</span><h3>Le leggi solo tu</h3><p>Schede, incontri e note vengono cifrati sul tuo dispositivo prima di essere salvati. Chi gestisce Studio. non può leggerli.</p></div>
  <div class="feature"><span class="number">02 · PERCORSI</span><h3>Svolti e rimanenti</h3><p>Per ogni percorso vedi quanti incontri sono stati svolti, quanti sono in programma e quanti restano da fissare o recuperare.</p></div>
  <div class="feature"><span class="number">03 · FASE TESTER</span><h3>Accesso su invito</h3><p>La fase tester è gratuita e riservata alle persone invitate.</p></div>
 </div>
 <div class="actions"><a class="button ghost" href="https://studio-nuova.vercel.app/testi">Leggi condizioni e privacy ↗</a></div>
</div>
</section>
</main>
<footer><div class="container foot"><a href="https://vocestudio.it/" class="brand">Studio.</a><p><a href="https://opificiovocale.it/" target="_blank" rel="noopener noreferrer">Opificio Vocale</a> · Riccardo Primitivo Fiorucci · P. IVA 03174380596 <a class="foot-origin-logo" href="https://opificiovocale.it/" target="_blank" rel="noopener noreferrer" aria-label="Opificio Vocale"><img src="<?php echo esc_url(get_template_directory_uri()); ?>/opificio-vocale-logo-small.png" width="70" height="23" alt="Logo Opificio Vocale" loading="lazy" decoding="async"></a></p><div class="foot-right"><a href="#area-allievo">Area personale</a><a href="https://studio-nuova.vercel.app/testi#terms">Condizioni</a><a href="https://studio-nuova.vercel.app/testi#privacy">Privacy e dati</a><a href="mailto:studio@vocestudio.it">Email</a><a href="https://www.instagram.com/opificiovocale/" target="_blank" rel="noopener noreferrer">Instagram</a><a href="#title">Torna su ↑</a></div></div></footer>
<?php wp_footer(); ?>
</body></html>
