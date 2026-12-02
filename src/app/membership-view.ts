// Schermate legate alle iscrizioni: l'invito, gli avvisi di scadenza e la sezione Iscritti (solo per chi gestisce).

import { CloudError } from "./cloud.js";
import { copyText, field, h, longDate, openSheet, toast } from "./dom.js";
import { LEGAL_CONFIG } from "./legal.js";
import {
  accessNote,
  dayLong,
  endOfDay,
  inviteLink,
  inviteMessage,
  PLAN_LABEL,
  STATUS_LABEL,
  type InviteRow,
  type MemberRow,
  type MembershipApi,
  type Mine,
  type Plan,
} from "./membership.js";
import { emptyBox, pageHead } from "./ui.js";

// ---- Per chi non ha ancora un invito ---------------------------------------------

export function showJoin(
  root: HTMLElement,
  api: MembershipApi,
  opts: { code?: string | null; message?: string; below?: () => Node; onDone: () => void },
): void {
  const code = h("input", { type: "text", id: "invite", autocomplete: "off", autocapitalize: "characters", spellcheck: false, required: true, placeholder: "XXXX-XXXX-XXXX-XXXX", value: opts.code ?? "" });
  const err = h("p", { class: "form-error", role: "alert" });
  err.hidden = !opts.message;
  if (opts.message) err.textContent = opts.message;
  const go = h("button", { type: "submit", class: "btn btn-primary btn-wide" }, "Usa l'invito");
  const form = h(
    "form",
    {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        err.hidden = true;
        go.disabled = true;
        go.textContent = "Un momento…";
        try {
          const r = await api.redeem(code.value);
          if (r.ok || (!r.ok && r.reason === "already")) return opts.onDone();
          err.textContent =
            r.reason === "rate"
              ? "Troppi tentativi. Riprova tra un'ora."
              : "Questo codice non funziona. Controlla di averlo copiato per intero e di aver creato l'account con l'email a cui è stato inviato.";
        } catch (ex) {
          err.textContent = ex instanceof CloudError ? ex.message : "Qualcosa non ha funzionato. Riprova.";
        }
        err.hidden = false;
        go.disabled = false;
        go.textContent = "Usa l'invito";
      },
    },
    h("h1", { class: "lock-title" }, "Serve un invito"),
    h(
      "p",
      { class: "lead" },
      `Studio. è in prova e si entra con un invito personale. Se l'hai ricevuto, incolla qui il codice (oppure riapri il link che ti è arrivato). Se non ce l'hai ancora, scrivimi a ${LEGAL_CONFIG.contactEmail}.`,
    ),
    field("Codice d'invito", code),
    err,
    go,
  );
  root.replaceChildren(h("main", { class: "lock" }, h("div", { class: "logo logo-big" }, "Studio", h("span", null, ".")), h("div", { class: "lock-card" }, form), opts.below ? opts.below() : null));
  code.focus();
}

export function showAccessError(root: HTMLElement, message: string, retry: () => void, below?: () => Node): void {
  root.replaceChildren(
    h(
      "main",
      { class: "lock" },
      h("div", { class: "logo logo-big" }, "Studio", h("span", null, ".")),
      h("div", { class: "lock-card" }, h("p", { class: "form-error", role: "alert" }, message), h("button", { class: "btn btn-primary btn-wide", onclick: retry }, "Riprova")),
      below ? below() : null,
    ),
  );
}

// ---- Avvisi dentro l'app -----------------------------------------------------------

/** Striscia in cima alle pagine, solo quando c'è qualcosa da fare. */
export function accessBanner(m: Mine, now = new Date()): HTMLElement | null {
  const n = accessNote(m, now);
  if (!n.banner) return null;
  return h("div", { class: `access-note access-${n.tone}`, role: "status" }, h("strong", null, n.title), h("span", null, ` — ${n.text}`));
}

/** Scheda "Il tuo accesso" nelle Impostazioni. */
export function accessCard(m: Mine, now = new Date()): HTMLElement {
  const n = accessNote(m, now);
  return h("div", { class: "card" }, h("h2", null, "Il tuo accesso"), h("p", null, h("strong", null, n.title)), h("p", { class: "muted small" }, n.text));
}

// ---- Sezione Iscritti (solo per chi gestisce il servizio) ------------------------------

const ERROR = (ex: unknown) => (ex instanceof Error ? ex.message : "Qualcosa non ha funzionato.");

export function renderMembers(api: MembershipApi, now = new Date()): HTMLElement {
  const body = h("div", { class: "stack" }, h("p", { class: "muted" }, "Un momento…"));
  const reload = async () => {
    try {
      const [members, invites] = await Promise.all([api.members(), api.invites()]);
      body.replaceChildren(...sections(api, members, invites, now, reload));
    } catch (ex) {
      body.replaceChildren(h("p", { class: "form-error", role: "alert" }, ERROR(ex)));
    }
  };
  void reload();
  const add = h("button", { class: "btn btn-primary", onclick: () => openInviteForm(api, now, reload) }, "Nuovo invito");
  return h("section", { class: "page" }, pageHead("Iscritti", "Chi usa Studio., con quale piano e fino a quando. Vedi solo conteggi: i contenuti sono cifrati e non li legge nessuno.", add), body);
}

function sections(api: MembershipApi, members: MemberRow[], invites: InviteRow[], now: Date, reload: () => Promise<void>): Node[] {
  const enrolled = members.filter((m) => m.status !== "none");
  const waiting = members.filter((m) => m.status === "none");
  const active = enrolled.filter((m) => m.status === "active" || m.status === "grace").length;
  const dueSoon = enrolled.filter((m) => m.plan !== "founder" && m.status !== "suspended" && m.validUntil && new Date(m.validUntil).getTime() - now.getTime() < 14 * 86_400_000);

  const out: Node[] = [h("div", { class: "card card-sand" }, h("p", null, `${enrolled.length} iscritti, ${active} attivi.${dueSoon.length ? ` ${dueSoon.length} in scadenza entro 14 giorni o già scaduti.` : ""}`))];

  out.push(
    h(
      "div",
      { class: "card" },
      h("h2", null, "Iscritti"),
      enrolled.length
        ? h(
            "ul",
            { class: "plain-list" },
            ...enrolled.map((m) =>
              h(
                "li",
                null,
                h(
                  "span",
                  { class: "stack-text" },
                  h("strong", null, m.email),
                  h("span", { class: "small muted" }, [`${m.plan ? PLAN_LABEL[m.plan] : ""} · ${STATUS_LABEL[m.status]}${m.validUntil ? ` · fino al ${dayLong(m.validUntil)}` : ""}`, m.lastSignIn ? `ultimo accesso ${longDate(m.lastSignIn)}` : "mai entrato", m.hasArchive ? `${m.records} elementi salvati` : "archivio non ancora creato", m.note ?? ""].filter(Boolean).join(" · ")),
                ),
                h("button", { class: "btn btn-quiet btn-sm", onclick: () => openMemberForm(api, m, now, reload) }, "Gestisci"),
              ),
            ),
          )
        : emptyBox("Nessun iscritto.", "Crea un invito per il primo collega."),
    ),
  );

  if (waiting.length)
    out.push(
      h(
        "div",
        { class: "card" },
        h("h2", null, "Account senza invito"),
        h("p", { class: "muted small" }, "Hanno creato un account ma non possono ancora usare l'app. Puoi iscriverli da qui oppure mandare un invito."),
        h(
          "ul",
          { class: "plain-list" },
          ...waiting.map((m) =>
            h("li", null, h("span", { class: "stack-text" }, h("strong", null, m.email), h("span", { class: "small muted" }, `creato il ${longDate(m.createdAt)}${m.confirmed ? "" : " · email non confermata"}`)), h("button", { class: "btn btn-quiet btn-sm", onclick: () => openMemberForm(api, m, now, reload) }, "Iscrivi")),
          ),
        ),
      ),
    );

  out.push(
    h(
      "div",
      { class: "card" },
      h("h2", null, "Inviti"),
      invites.length
        ? h(
            "ul",
            { class: "plain-list" },
            ...invites.map((i) => {
              const state = i.revokedAt ? "revocato" : new Date(i.expiresAt) <= now ? "scaduto" : i.uses >= i.maxUses ? "usato" : "in attesa";
              return h(
                "li",
                null,
                h("span", { class: "stack-text" }, h("strong", null, i.label), h("span", { class: "small muted" }, `${PLAN_LABEL[i.plan]} fino al ${dayLong(i.validUntil)} · ${state} (${i.uses}/${i.maxUses})${i.email ? ` · ${i.email}` : ""}`)),
                state === "in attesa" ? h("button", { class: "btn btn-quiet btn-sm", onclick: async () => { try { await api.revokeInvite(i.id); await reload(); } catch (ex) { toast(ERROR(ex)); } } }, "Revoca") : null,
              );
            }),
          )
        : h("p", { class: "muted" }, "Nessun invito creato."),
      h("p", { class: "small muted" }, "Il codice si vede una sola volta, alla creazione: di un invito già creato non si può rileggere. Se lo perdi, revocalo e creane un altro."),
    ),
  );
  return out;
}

const TESTER_END = "2026-12-31";

function dateInput(value: string): HTMLInputElement {
  return h("input", { type: "date", required: true, value });
}
const plusDays = (now: Date, n: number): string => {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function openInviteForm(api: MembershipApi, now: Date, reload: () => Promise<void>): void {
  const label = h("input", { type: "text", required: true, maxlength: 120, autocomplete: "off" });
  const email = h("input", { type: "email", autocomplete: "off", inputmode: "email" });
  const plan = h("select", null, h("option", { value: "tester" }, "Tester (periodo di prova)"), h("option", { value: "paid" }, "A pagamento"));
  const until = dateInput(new Date(`${TESTER_END}T12:00`) > now ? TESTER_END : plusDays(now, 60));
  const days = h("input", { type: "number", min: 1, max: 180, value: 30 });
  plan.addEventListener("change", () => (until.value = plan.value === "paid" ? plusDays(now, 365) : new Date(`${TESTER_END}T12:00`) > now ? TESTER_END : plusDays(now, 60)));
  openSheet({
    title: "Nuovo invito",
    submitLabel: "Crea l'invito",
    body: [
      field("Chi è", label, "Un nome per riconoscere l'invito."),
      field("Email (facoltativa)", email, "Se la scrivi, solo chi ha questa email può usare l'invito."),
      field("Piano", plan),
      field("Accesso fino al", until, "Dopo questa data (più 7 giorni di tolleranza) si può leggere e scaricare tutto, ma non modificare."),
      field("L'invito si può usare per", days, "giorni"),
    ],
    onSubmit: async () => {
      const validUntil = endOfDay(until.value);
      const kind = plan.value as "tester" | "paid";
      const r = await api.createInvite({ label: label.value, email: email.value, plan: kind, validUntil, inviteDays: Number(days.value) || 30 });
      // Il foglio di creazione si chiude subito dopo; quello con il codice resta aperto sopra.
      showCreated({ code: r.code, label: label.value, plan: kind, until: validUntil });
      void reload();
    },
  });
}

function showCreated(c: { code: string; label: string; plan: "tester" | "paid"; until: string }): void {
  const link = inviteLink(new URL(".", location.href).href, c.code);
  const msg = inviteMessage(link, c.label, c.plan, c.until);
  const text = h("textarea", { rows: 8, readonly: true, spellcheck: false }, msg);
  openSheet({
    title: "Invito pronto",
    submitLabel: "Copia il messaggio",
    body: [
      h("p", { class: "lead" }, `Il codice è ${c.code}. Compare solo adesso: copia il messaggio e mandalo come preferisci.`),
      text,
    ],
    onSubmit: async () => {
      if (!(await copyText(msg))) {
        text.select();
        throw new Error("Non riesco a copiare da solo: il testo è selezionato, copialo a mano.");
      }
      toast("Messaggio copiato.");
    },
  });
}

function openMemberForm(api: MembershipApi, m: MemberRow, now: Date, reload: () => Promise<void>): void {
  const plan = h("select", null, ...(["tester", "paid", "founder"] as Plan[]).map((p) => h("option", { value: p, selected: (m.plan ?? "tester") === p }, PLAN_LABEL[p])));
  const until = dateInput(m.validUntil ? m.validUntil.slice(0, 10) : new Date(`${TESTER_END}T12:00`) > now ? TESTER_END : plusDays(now, 60));
  const suspended = h("input", { type: "checkbox", checked: m.suspended });
  const note = h("input", { type: "text", maxlength: 500, value: m.note ?? "" });
  const payment = h("input", { type: "text", maxlength: 200, value: m.paymentRef ?? "" });
  openSheet({
    title: m.email,
    submitLabel: "Salva",
    body: [
      field("Piano", plan),
      field("Accesso fino al", until, "Non serve per il fondatore."),
      h("label", { class: "check" }, suspended, h("span", null, "Sospeso (legge e scarica, non modifica)")),
      field("Nota", note, "Solo per te."),
      field("Riferimento del pagamento", payment, "Ordine o fattura, a mano finché non c'è un sistema di pagamento."),
    ],
    onSubmit: async () => {
      await api.setMember({ userId: m.userId, plan: plan.value as Plan, validUntil: plan.value === "founder" ? null : endOfDay(until.value), suspended: suspended.checked, note: note.value, paymentRef: payment.value });
      toast("Salvato.");
      await reload();
    },
  });
}
