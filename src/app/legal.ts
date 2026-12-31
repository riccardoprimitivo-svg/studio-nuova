// Testi legali dell'app, in italiano semplice, con versione.
//
// Sono una bozza scritta per essere letta una volta da un legale prima di aprire ad altri
// professionisti. Quando un testo cambia si alza la versione: chi ha accettato la precedente
// viene invitato a rileggere e riaccettare prima di continuare.

export interface LegalConfig {
  /** Chi mette a disposizione il servizio. */
  operatorName: string;
  operatorPlace: string;
  /** Da compilare prima di aprire ad altri: restano visibili come segnaposto. */
  vatNumber: string;
  contactEmail: string;
  /** Dove stanno i dati, per chi vuole saperlo. */
  region: string;
}

export const LEGAL_CONFIG: LegalConfig = {
  operatorName: "Opificio Vocale di Primitivo Riccardo",
  operatorPlace: "Via delle Rimesse 59, 04010 Cori (LT)",
  vatNumber: "P. IVA 03174380596",
  contactEmail: "studio@vocestudio.it",
  region: "Unione europea",
};

/** Il prezzo non è pubblico (scelta di Riccardo, 31/12/2026): si comunica prima dell'acquisto. */
export const OFFER = {
  withdrawalDays: 14,
} as const;

export interface Supplier {
  name: string;
  where: string;
  does: string;
  sees: string;
  safeguards: string;
}

/** Chi tratta dati per far funzionare Studio. Se cambia, si alza la versione dell'accordo e si avvisa chi è iscritto. */
export const SUPPLIERS: Supplier[] = [
  {
    name: "Supabase",
    where: "Supabase Pte. Ltd. (Singapore), con assistenza di Supabase, Inc. (Stati Uniti). Il database è a Francoforte, in Germania",
    does: "account, database e funzioni del servizio",
    sees: "email dell'account, dati tecnici e contenuti cifrati, che non può leggere",
    safeguards: "accordo sul trattamento dei dati con le clausole contrattuali tipo della Commissione europea per ciò che esce dallo Spazio economico europeo",
  },
  {
    name: "Cloudflare",
    where: "Cloudflare, Inc. (Stati Uniti), con server in molti Paesi, anche in Italia",
    does: "pubblica le pagine dell'app",
    sees: "dati tecnici del collegamento, come l'indirizzo IP. Non riceve né le email né i contenuti",
    safeguards: "accordo sul trattamento dei dati compreso nel contratto; Data Privacy Framework tra Unione europea e Stati Uniti e clausole contrattuali tipo della Commissione europea",
  },
  {
    name: "Brevo",
    where: "Brevo SAS (Francia), con server in Francia e Belgio",
    does: "spedisce le email dell'account e i codici di accesso al portale",
    sees: "indirizzo email di chi riceve e testo del messaggio",
    safeguards: "accordo sul trattamento dei dati; clausole contrattuali tipo o Data Privacy Framework per i suoi fornitori fuori dallo Spazio economico europeo",
  },
];

export type DocKey = "terms" | "privacy" | "dpa";

export interface LegalSection {
  title: string;
  paragraphs: string[];
}

export interface LegalDoc {
  key: DocKey;
  title: string;
  /** Una riga, per chi non vuole leggere tutto. */
  summary: string;
  version: string;
  sections: LegalSection[];
}

export const VERSIONS: Record<DocKey, string> = {
  terms: "2026-12-31",
  privacy: "2026-12-31",
  dpa: "2026-12-31",
};

/** Dichiarazioni che chi si iscrive fa esplicitamente, oltre a leggere i testi. */
export const DECLARATIONS = {
  adultsOnly: "Seguo solo persone maggiorenni.",
  noHealthData: "Non scriverò in Studio. dati sanitari o altre informazioni molto riservate.",
} as const;

export function documents(cfg: LegalConfig = LEGAL_CONFIG): LegalDoc[] {
  const who = `${cfg.operatorName}, ${cfg.operatorPlace}`;
  return [
    {
      key: "terms",
      title: "Condizioni d'uso",
      summary: "Cosa è Studio., come funzionano prova e abbonamento, come si disdice, cosa puoi metterci e cosa succede se perdi la passphrase.",
      version: VERSIONS.terms,
      sections: [
        {
          title: "Cos'è Studio.",
          paragraphs: [
            `Studio. è un gestionale per chi insegna o accompagna persone: schede, incontri, percorsi, compensi. Lo mette a disposizione ${who}.`,
            "Lo usi per il tuo lavoro. Non è pensato per un uso personale o per altre attività.",
          ],
        },
        {
          title: "Chi può usarlo e per chi",
          paragraphs: [
            "Studio. è per professionisti maggiorenni. Le persone che inserisci devono essere maggiorenni: non usare Studio. per seguire minorenni.",
          ],
        },
        {
          title: "Prova gratuita e abbonamento",
          paragraphs: [
            "Con un invito di prova usi Studio. gratis fino alla data che trovi nelle Impostazioni. Alla fine non parte nessun pagamento: se non ti abboni, l'archivio resta leggibile e scaricabile, ma non modificabile.",
            "L'abbonamento è annuale. Per ora non è in vendita dal sito: il prezzo finale, comprese le imposte dovute, ti viene comunicato per iscritto prima dell'acquisto e puoi decidere con calma.",
            "Prima di pagare ricevi un riepilogo con prezzo, durata e modo di pagamento. L'abbonamento comincia solo dopo la tua conferma e il pagamento, e ricevi una conferma scritta da conservare.",
          ],
        },
        {
          title: "Durata, rinnovo e disdetta",
          paragraphs: [
            "L'abbonamento dura 12 mesi dal giorno in cui viene attivato. Non si rinnova da solo: prima della scadenza ti chiedo se vuoi continuare, e se non fai nulla finisce. Un eventuale cambio di prezzo vale solo dal rinnovo successivo e te lo comunico almeno 30 giorni prima.",
            `Puoi disdire in qualsiasi momento scrivendo a ${cfg.contactEmail}, senza spiegare il motivo e senza penali. Puoi usare Studio. fino alla fine del periodo già pagato.`,
            "Dopo la scadenza hai 7 giorni di tolleranza. Poi l'archivio resta leggibile, scaricabile e cancellabile, ma non modificabile.",
          ],
        },
        {
          title: "Ripensamento e rimborsi",
          paragraphs: [
            `Hai ${OFFER.withdrawalDays} giorni dall'attivazione dell'abbonamento per ripensarci, qualunque sia il motivo e anche se hai già usato Studio. Vale per chiunque, con o senza partita IVA. Basta scrivere a ${cfg.contactEmail} indicando il tuo nome e l'email dell'account: ti confermo di averlo ricevuto e ti rimborso l'intero importo entro 14 giorni, con lo stesso mezzo usato per pagare.`,
            "Dopo i 14 giorni, se disdici non è previsto il rimborso del periodo rimasto. Se invece sono io a chiudere il servizio, o se un problema serio non viene risolto in un tempo ragionevole, ti rimborso i mesi non goduti.",
            "Restano sempre validi i diritti che la legge ti riconosce, compresa la garanzia legale di conformità se acquisti come consumatore.",
          ],
        },
        {
          title: "Passare a un altro servizio",
          paragraphs: [
            `Puoi passare a un altro servizio, o tenere i dati per conto tuo, quando vuoi. Scrivi a ${cfg.contactEmail}: il preavviso non supera mai 2 mesi, il passaggio si completa entro 30 giorni e non costa nulla. Se è tecnicamente impossibile rispettare i 30 giorni te lo dico entro 14 giorni lavorativi, con il motivo e un nuovo termine non superiore a 7 mesi. Puoi chiedere una sola proroga, per il tempo che ti serve.`,
            "Puoi esportare tutto ciò che hai inserito: persone, incontri, percorsi, strutture, pagamenti, avvisi, materiali e impostazioni, in un file JSON leggibile da altri programmi. Durante il passaggio il servizio continua e i dati restano protetti. Dopo il passaggio hai almeno altri 30 giorni per recuperarli; poi vengono cancellati.",
            "Il contratto finisce quando il passaggio è completato o, se chiedi solo la cancellazione, alla fine del preavviso. Te lo confermo per iscritto.",
          ],
        },
        {
          title: "I dati sono tuoi",
          paragraphs: [
            "Le informazioni sulle persone che segui restano tue: sei tu il titolare del trattamento, cioè chi decide come usarle e risponde verso le persone. Il servizio le conserva per te e non le usa per altro.",
            "Per questo devi dare a ogni persona un'informativa sulla privacy. Studio. ne prepara un modello e lo mostra nel portale della persona; ricordati di controllare che ti rispecchi.",
          ],
        },
        {
          title: "Cosa non scrivere",
          paragraphs: [
            "Non inserire dati sanitari (diagnosi, terapie, referti), né altre informazioni molto riservate come orientamento sessuale, convinzioni religiose o politiche, origine etnica, condanne penali. Le note servono per il lavoro didattico.",
            "Identifica ogni persona solo con il nome che ha scelto, senza cognome. Meno dati si inseriscono, meno ce n'è da proteggere.",
            "Se una persona ti racconta qualcosa di questo tipo, non serve trascriverlo: basta annotare quello che ti serve per insegnare.",
          ],
        },
        {
          title: "Passphrase e codice di recupero",
          paragraphs: [
            "I dati sono cifrati sul tuo dispositivo, prima di essere salvati, con una chiave che si apre solo con la tua passphrase. Chi gestisce il servizio non può leggerli.",
            "Per lo stesso motivo non può nemmeno recuperarli: se perdi sia la passphrase sia il codice di recupero, i dati non si riaprono più. Conserva il codice in un posto sicuro.",
          ],
        },
        {
          title: "Portale della persona",
          paragraphs: [
            "Puoi dare a ogni persona un link personale per vedere il proprio percorso. Nel portale va ciò che hai scelto di condividere: le note private non ci arrivano mai.",
            "Puoi interrompere la condivisione in qualsiasi momento: il link smette di funzionare.",
          ],
        },
        {
          title: "Conti e fisco",
          paragraphs: [
            "Studio. tiene traccia di incontri, compensi e pagamenti per aiutarti a vedere il quadro. Non è un programma di contabilità né di fatturazione, e le sue cifre non sostituiscono fatture, ricevute o scritture contabili. Gli obblighi fiscali restano tuoi.",
          ],
        },
        {
          title: "I tuoi dati, sempre con te",
          paragraphs: [
            "Puoi scaricare tutti i tuoi dati e cancellare il tuo archivio quando vuoi, dalle Impostazioni, senza chiedere a nessuno.",
            `La cancellazione dell'archivio non elimina l'account. Per eliminare anche quello scrivi a ${cfg.contactEmail}.`,
            "Oggi il servizio non fa copie di sicurezza automatiche: scarica regolarmente una copia dalle Impostazioni e conservala al sicuro.",
          ],
        },
        {
          title: "Disponibilità e responsabilità",
          paragraphs: [
            "Il servizio è in fase di prova. Faccio il possibile perché funzioni sempre, ma può avere interruzioni o cambiare: ti avviso prima di modifiche importanti e ti lascio il tempo di scaricare i dati.",
            "Valgono la legge italiana e le norme a tutela dei consumatori e dei professionisti che non possono essere derogate.",
          ],
        },
      ],
    },
    {
      key: "privacy",
      title: "Informativa sulla privacy",
      summary: "Quali tuoi dati raccoglie Studio., a cosa servono, quanto restano e a chi scrivere.",
      version: VERSIONS.privacy,
      sections: [
        {
          title: "Chi tratta i dati",
          paragraphs: [
            `Per i dati del tuo account il titolare è ${who} (${cfg.vatNumber}). Contatti: ${cfg.contactEmail}.`,
            "Per le informazioni sulle persone che segui sei tu il titolare e il servizio agisce per tuo conto: vedi l'accordo sul trattamento dei dati.",
          ],
        },
        {
          title: "Quali dati e perché",
          paragraphs: [
            "Dati dell'account: indirizzo email, password (conservata in forma non leggibile), data di creazione e di accettazione di questi testi. Servono per farti accedere e per dimostrare cosa hai accettato. Senza email non è possibile creare l'account.",
            "Dati dell'iscrizione: piano, scadenza, eventuali note e riferimento del pagamento. Servono per gestire la prova o l'abbonamento e per gli obblighi fiscali.",
            "Contenuti di lavoro (persone, incontri, percorsi, pagamenti, impostazioni): arrivano al server solo cifrati. Chi gestisce il servizio non può leggerli.",
            "Dati tecnici (ultimo accesso, indirizzo IP, errori, numero e dimensione degli elementi salvati): servono a far funzionare il servizio e a tenerlo sicuro. Per limitare gli invii ripetuti di email, un'impronta non leggibile dell'indirizzo email e dell'IP resta registrata per circa un giorno.",
            "Chi gestisce il servizio vede email, piano, scadenza, note di gestione, ultimo accesso e numero di elementi salvati. Non vede i contenuti.",
          ],
        },
        {
          title: "Base giuridica",
          paragraphs: ["Eseguire il servizio che hai richiesto (contratto), tenerlo sicuro (interesse legittimo) e rispettare gli obblighi fiscali se ti abboni (obbligo di legge). Non ci sono pubblicità né profilazione."],
        },
        {
          title: "A chi arrivano",
          paragraphs: [
            ...SUPPLIERS.map((p) => `${p.name}: ${p.does}. Riceve ${p.sees}. ${p.where}.`),
            "Se ti abboni, il pagamento passa da PayPal, che tratta i tuoi dati per conto proprio secondo la sua informativa. I dati di fatturazione arrivano anche a chi segue la contabilità.",
            "Alcuni fornitori hanno sede fuori dallo Spazio economico europeo o possono trattare lì dati tecnici e di assistenza. Le garanzie usate per ciascuno sono nell'accordo sul trattamento dei dati.",
          ],
        },
        {
          title: "Per quanto tempo",
          paragraphs: [
            "I contenuti restano finché tieni l'archivio: se lo cancelli, vengono eliminati dal database. Email e dati dell'account restano finché tieni l'account.",
            "I dati di pagamento e fatturazione restano per 10 anni, come chiede la legge.",
          ],
        },
        {
          title: "I tuoi diritti",
          paragraphs: [
            "Puoi chiedere accesso, correzione, cancellazione e portabilità. Puoi anche chiedere di limitare un trattamento o opporti. Dalle Impostazioni scarichi e cancelli l'archivio; per eliminare l'account e per il resto scrivi ai contatti sopra.",
            "Puoi anche rivolgerti al Garante per la protezione dei dati personali.",
          ],
        },
      ],
    },
    {
      key: "dpa",
      title: "Accordo sul trattamento dei dati",
      summary: "Il contratto che l'articolo 28 del GDPR richiede tra chi usa il servizio e chi lo fornisce.",
      version: VERSIONS.dpa,
      sections: [
        {
          title: "Ruoli",
          paragraphs: [
            `Tu sei il titolare del trattamento dei dati delle persone che segui. ${who} è il responsabile del trattamento: conserva i dati per tuo conto e solo secondo le tue istruzioni.`,
          ],
        },
        {
          title: "Cosa viene trattato",
          paragraphs: [
            "Conservazione cifrata di schede, incontri, percorsi, pagamenti e impostazioni, e pubblicazione cifrata del pacchetto che mostri alla persona nel portale. Durata: finché tieni l'archivio.",
            "Per via della cifratura, il responsabile non ha accesso al contenuto. Del portale conserva solo l'impronta non leggibile dell'email della persona. L'indirizzo passa dal servizio quando attivi o aggiorni la condivisione e quando la persona chiede un codice, e arriva a Brevo per spedirlo.",
          ],
        },
        {
          title: "Impegni del responsabile",
          paragraphs: [
            "Tratta i dati solo secondo le tue istruzioni. Chi lavora sul servizio è tenuto alla riservatezza.",
            "Adotta misure di sicurezza adeguate: cifratura dei contenuti prima che lascino il dispositivo, accessi separati per professionista, codici di accesso monouso per le persone.",
            "Ti aiuta a rispondere alle richieste delle persone e ai controlli. Ti avvisa senza ingiustificato ritardo, di norma entro 48 ore da quando ne viene a conoscenza, se c'è una violazione dei dati.",
            "Alla fine ti restituisce i dati (esportazione dalle Impostazioni) e poi li cancella.",
          ],
        },
        {
          title: "Altri fornitori",
          paragraphs: [
            "Con questo accordo autorizzi l'uso dei fornitori elencati qui sotto.",
            ...SUPPLIERS.map((p) => `${p.name} — ${p.does}. Tratta: ${p.sees}. Dove: ${p.where}. Garanzie: ${p.safeguards}.`),
            "Se ne aggiungo o ne cambio uno, ti avviso per email almeno 15 giorni prima. Puoi opporti e chiudere il contratto senza penali: in quel caso ti rimborso i mesi non goduti.",
          ],
        },
        {
          title: "Controlli",
          paragraphs: ["Puoi chiedere informazioni per verificare che questi impegni siano rispettati. Rispondo per iscritto."],
        },
      ],
    },
  ];
}

/** Modello di informativa che il professionista dà alle persone: lo vedono nel portale. */
export function personNotice(teacherName: string, contact: string): LegalSection[] {
  const who = teacherName.trim() || "chi ti segue";
  const how = contact.trim() ? `Per esercitare i tuoi diritti scrivi a ${contact.trim()}.` : "Per esercitare i tuoi diritti rivolgiti a chi ti segue.";
  return [
    { title: "Chi tratta i tuoi dati", paragraphs: [`${who} è la persona che decide come usare le informazioni che ti riguardano, per seguirti nel tuo percorso.`] },
    { title: "Quali dati", paragraphs: ["Il nome che hai scelto (senza cognome), recapiti, obiettivo, incontri svolti, presenze, appunti di lavoro e importi del percorso."] },
    { title: "Perché", paragraphs: ["Per organizzare gli incontri, tenere traccia del percorso e gestire i pagamenti. Non servono ad altro e non sono venduti."] },
    { title: "Dove stanno", paragraphs: ["In un archivio cifrato con database a Francoforte, in Germania. Chi gestisce il servizio e i fornitori tecnici non possono leggerlo. Quando chiedi un codice di accesso, il tuo indirizzo email passa dal servizio che spedisce il messaggio."] },
    { title: "Quanto restano", paragraphs: ["Finché il percorso è attivo e per il tempo richiesto dagli obblighi di legge, poi vengono cancellati."] },
    { title: "I tuoi diritti", paragraphs: ["Puoi chiedere di vedere, correggere, portare altrove o cancellare i tuoi dati, e puoi rivolgerti al Garante per la protezione dei dati personali.", how] },
  ];
}

// ---- Accettazione ----------------------------------------------------------

export interface Acceptance {
  termsVersion: string;
  privacyVersion: string;
  dpaVersion: string;
  adultOnly: boolean;
  healthDataExcluded: boolean;
  /** ISO. */
  at: string;
}

export function currentAcceptance(now: Date): Acceptance {
  return {
    termsVersion: VERSIONS.terms,
    privacyVersion: VERSIONS.privacy,
    dpaVersion: VERSIONS.dpa,
    adultOnly: true,
    healthDataExcluded: true,
    at: now.toISOString(),
  };
}

/** Vero se non c'è accettazione, o se un testo è cambiato da allora, o se mancano le dichiarazioni. */
export function needsAcceptance(a: Acceptance | null | undefined): boolean {
  if (!a) return true;
  return (
    a.termsVersion !== VERSIONS.terms ||
    a.privacyVersion !== VERSIONS.privacy ||
    a.dpaVersion !== VERSIONS.dpa ||
    a.adultOnly !== true ||
    a.healthDataExcluded !== true
  );
}

/** Quali testi sono cambiati dall'ultima accettazione: serve a dirlo a chi deve rileggere. */
export function changedDocuments(a: Acceptance | null | undefined): DocKey[] {
  if (!a) return ["terms", "privacy", "dpa"];
  const out: DocKey[] = [];
  if (a.termsVersion !== VERSIONS.terms) out.push("terms");
  if (a.privacyVersion !== VERSIONS.privacy) out.push("privacy");
  if (a.dpaVersion !== VERSIONS.dpa) out.push("dpa");
  return out;
}

/** Segnaposto ancora da compilare prima di aprire ad altri. */
export function placeholdersLeft(cfg: LegalConfig = LEGAL_CONFIG): string[] {
  return Object.entries(cfg)
    .filter(([, v]) => /\[.*da compilare.*\]/.test(v))
    .map(([k]) => k);
}
