// Accesso all'account (email e password). È una cosa diversa dalla passphrase:
// la password apre l'account, la passphrase apre i dati cifrati.

import { CloudError, type Auth } from "./cloud.js";
import { h } from "./dom.js";
import { openDocument } from "./legal-view.js";

/** L'informativa va data quando si raccoglie l'email: sta accanto al modulo, si legge e non si "accetta". */
function privacyLine(text: string): HTMLElement {
  return h("p", { class: "small" }, text, " ", h("button", { type: "button", class: "link", onclick: () => openDocument("privacy") }, "Leggi l'informativa sulla privacy"), ".");
}

function frame(...children: Node[]): HTMLElement {
  return h(
    "main",
    { class: "lock" },
    h("div", { class: "logo logo-big" }, "Studio", h("span", null, ".")),
    h("div", { class: "lock-card" }, ...children),
  );
}

export function showAccount(root: HTMLElement, auth: Auth, onIn: () => void, mode: "in" | "new" = "in", notice?: string, invited = false): void {
  const creating = mode === "new";
  const email = h("input", { type: "email", id: "email", autocomplete: "email", required: true, inputmode: "email" });
  const pass = h("input", { type: "password", id: "account-pass", autocomplete: "current-password", required: true });
  const err = h("p", { class: "form-error", role: "alert" });
  err.hidden = true;
  const note = h("p", { class: "lead", role: "status" });
  note.hidden = true;
  const go = h("button", { type: "submit", class: "btn btn-primary btn-wide" }, creating ? "Mandami il link" : "Accedi");

  const form = h(
    "form",
    {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        err.hidden = true;
        note.hidden = true;
        go.disabled = true;
        const label = go.textContent;
        go.textContent = "Un momento…";
        try {
          if (creating) {
            await auth.signUp(email.value);
            note.textContent = "Ti ho mandato un'email: apri il link su questo dispositivo e scegli la password. Se non la vedi, controlla anche lo spam.";
            note.hidden = false;
            go.disabled = false;
            go.textContent = "Mandami un altro link";
            return;
          } else await auth.signIn(email.value, pass.value);
          onIn();
        } catch (ex) {
          err.textContent = ex instanceof CloudError ? ex.message : "Qualcosa non ha funzionato. Riprova.";
          err.hidden = false;
          go.disabled = false;
          go.textContent = label;
        }
      },
    },
    h("h1", { class: "lock-title" }, creating ? "Crea il tuo account" : "Accedi"),
    h(
      "p",
      { class: "lead" },
      creating
        ? `${invited ? "Hai un invito: crea l'account con l'email a cui l'hai ricevuto. " : ""}Ti mando un link: aprendolo confermi l'indirizzo e scegli la password. Subito dopo sceglierai una passphrase diversa, che cifra i dati.`
        : "Con l'email e la password dell'account. La passphrase dei dati la chiedo dopo.",
    ),
    h("label", { class: "field" }, h("span", { class: "field-label" }, "Email"), email),
    creating ? null : h("label", { class: "field" }, h("span", { class: "field-label" }, "Password"), pass),
    creating ? privacyLine("Uso la tua email per creare l'account e per i messaggi necessari al servizio.") : null,
    err,
    note,
    go,
    h(
      "p",
      { class: "small" },
      h(
        "a",
        {
          href: "#",
          onclick: (e: Event) => {
            e.preventDefault();
            showAccount(root, auth, onIn, creating ? "in" : "new", undefined, invited);
          },
        },
        creating ? "Ho già un account" : "Non ho ancora un account",
      ),
      creating ? null : " · ",
      creating
        ? null
        : h(
            "a",
            {
              href: "#",
              onclick: (e: Event) => {
                e.preventDefault();
                showReset(root, auth, onIn);
              },
            },
            "Password dimenticata",
          ),
    ),
  );
  if (notice) {
    err.textContent = notice;
    err.hidden = false;
  }
  root.replaceChildren(frame(form));
  email.focus();
}

export function showReset(root: HTMLElement, auth: Auth, onIn: () => void, notice?: string): void {
  const email = h("input", { type: "email", id: "email", autocomplete: "email", required: true, inputmode: "email" });
  const err = h("p", { class: "form-error", role: "alert" });
  err.hidden = true;
  const note = h("p", { class: "lead", role: "status" });
  note.hidden = true;
  const go = h("button", { type: "submit", class: "btn btn-primary btn-wide" }, "Mandami il link");
  const form = h(
    "form",
    {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        err.hidden = true;
        go.disabled = true;
        try {
          await auth.requestReset(email.value);
          note.textContent = "Se l'indirizzo è registrato, ti ho mandato un'email con il link per scegliere una nuova password. Controlla anche lo spam.";
          note.hidden = false;
        } catch (ex) {
          err.textContent = ex instanceof CloudError ? ex.message : "Qualcosa non ha funzionato. Riprova.";
          err.hidden = false;
        }
        go.disabled = false;
      },
    },
    h("h1", { class: "lock-title" }, "Nuova password"),
    h("p", { class: "lead" }, "Scrivi l'email dell'account. La passphrase dei dati non cambia e non si recupera da qui: se l'hai persa serve il codice di recupero."),
    h("label", { class: "field" }, h("span", { class: "field-label" }, "Email"), email),
    err,
    note,
    go,
    h("p", { class: "small" }, h("a", { href: "#", onclick: (e: Event) => { e.preventDefault(); showAccount(root, auth, onIn); } }, "Torna all'accesso")),
  );
  if (notice) {
    err.textContent = notice;
    err.hidden = false;
  }
  root.replaceChildren(frame(form));
  email.focus();
}

/** Dopo aver aperto il link dell'email: scelta della nuova password. */
export function showNewPassword(root: HTMLElement, auth: Auth, onDone: () => void, first = false): void {
  const pass = h("input", { type: "password", id: "account-pass", autocomplete: "new-password", required: true, minlength: 10 });
  const pass2 = h("input", { type: "password", id: "account-pass2", autocomplete: "new-password", required: true });
  const err = h("p", { class: "form-error", role: "alert" });
  err.hidden = true;
  const go = h("button", { type: "submit", class: "btn btn-primary btn-wide" }, first ? "Salva e continua" : "Salva la nuova password");
  const form = h(
    "form",
    {
      onsubmit: async (e: Event) => {
        e.preventDefault();
        err.hidden = true;
        if (pass.value !== pass2.value) {
          err.textContent = "Le due password non coincidono.";
          err.hidden = false;
          return;
        }
        go.disabled = true;
        try {
          await auth.changePassword(pass.value);
          onDone();
        } catch (ex) {
          err.textContent = ex instanceof CloudError ? ex.message : "Qualcosa non ha funzionato. Riprova.";
          err.hidden = false;
          go.disabled = false;
        }
      },
    },
    h("h1", { class: "lock-title" }, first ? "Scegli la password" : "Scegli la nuova password"),
    h("p", { class: "lead" }, first ? "Email confermata. Questa password apre l'account; nel prossimo passo sceglierai la passphrase che cifra i dati." : "Vale per l'accesso all'account. I tuoi dati restano cifrati con la passphrase di sempre."),
    h("label", { class: "field" }, h("span", { class: "field-label" }, first ? "Password" : "Nuova password"), pass, h("span", { class: "field-hint" }, "Almeno 10 caratteri.")),
    h("label", { class: "field" }, h("span", { class: "field-label" }, "Ripeti la password"), pass2),
    err,
    go,
  );
  root.replaceChildren(frame(form));
  pass.focus();
}
