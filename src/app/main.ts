// Punto d'ingresso: schermata di apertura, poi guscio dell'app (barra, menu, percorsi).

import { showAccount, showNewPassword, showReset } from "./account-view.js";
import { renderAdmin } from "./amministrazione.js";
import { Auth, cloudConfig, CloudError, SupabaseBackend } from "./cloud.js";
import { renderAgenda } from "./agenda.js";
import { accessBanner, renderMembers, showAccessError, showJoin } from "./membership-view.js";
import { forgetInvite, MembershipApi, readInviteFromHash, readOnlyStatus, recalledInvite, rememberInvite, type Mine } from "./membership.js";
import { h, icon, toast } from "./dom.js";
import { renderSettings } from "./impostazioni.js";
import { needsAcceptance } from "./legal.js";
import { showAcceptance, showLock } from "./lock.js";
import { renderPaths } from "./percorsi.js";
import { renderPeopleList, renderPersonPage } from "./persone.js";
import { RemotePortalServer } from "./portal-remote.js";
import { LocalKV, LocalPortalServer, type PortalServer } from "./portal-server.js";
import { renderSummary } from "./riepilogo.js";
import { currentRoute, navigate, onRoute, resetRoute, routeLink, type ViewKey } from "./router.js";
import { Sharing } from "./sharing.js";
import { LocalBackend, type Backend, type Studio } from "./store.js";
import { renderStructures } from "./strutture.js";

const root = document.getElementById("app");
if (!root) throw new Error("manca #app");
const app: HTMLElement = root;

const BASE_NAV: { key: ViewKey; label: string }[] = [
  { key: "riepilogo", label: "Riepilogo" },
  { key: "agenda", label: "Agenda" },
  { key: "persone", label: "Persone" },
  { key: "percorsi", label: "Percorsi" },
  { key: "strutture", label: "Strutture" },
  { key: "amministrazione", label: "Amministrazione" },
  { key: "impostazioni", label: "Impostazioni" },
];

// Con config.js l'app usa l'account e salva online (sempre cifrato); senza, lavora solo su questo dispositivo.
const cfg = cloudConfig();
const auth = cfg ? new Auth(cfg) : null;
let backend: Backend = new LocalBackend();
let portalServer: PortalServer = new LocalPortalServer(new LocalKV());
let sharing: Sharing | null = null;
let members: MembershipApi | null = null;
let access: Mine | null = null;
let stopRefresh: (() => void) | null = null;

// Il link d'invito porta il codice dopo il #: lo conservo e tolgo l'indirizzo "sporco".
const invitedWith = readInviteFromHash(location.hash);
if (invitedWith) {
  rememberInvite(invitedWith);
  history.replaceState(null, "", location.pathname + location.search);
}

function accountFooter(): Node {
  return h(
    "p",
    { class: "small lock-account" },
    `Account: ${auth?.email ?? ""} · `,
    h(
      "button",
      {
        type: "button",
        class: "link",
        onclick: async () => {
          await auth?.signOut();
          start();
        },
      },
      "Esci",
    ),
  );
}

/** Se si arriva da un link email (conferma o recupero), lo gestisce e toglie i token dall'indirizzo. */
async function fromEmailLink(): Promise<"recovery" | "signup" | "in" | "used" | string | null> {
  if (!auth || !location.hash.includes("=")) return null;
  const mail = Auth.readMailLink(location.hash);
  if (mail) {
    history.replaceState(null, "", location.pathname + location.search);
    try {
      await auth.openMailLink(mail);
      return mail.type;
    } catch (e) {
      if (e instanceof CloudError && e.code === "credentials") return "used";
      return e instanceof Error ? e.message : "Il link non è valido.";
    }
  }
  const t = Auth.readHash(location.hash);
  if (!t.accessToken && !t.error) return null;
  history.replaceState(null, "", location.pathname + location.search);
  if (t.error) return "Il link è scaduto o è già stato usato. Chiedine uno nuovo.";
  if (!t.accessToken || !t.refreshToken) return null;
  try {
    await auth.adopt({ accessToken: t.accessToken, refreshToken: t.refreshToken, ...(t.expiresIn ? { expiresIn: t.expiresIn } : {}) });
    return t.type === "recovery" ? "recovery" : "in";
  } catch (e) {
    return e instanceof Error ? e.message : "Il link non è valido.";
  }
}

async function begin() {
  const r = await fromEmailLink();
  if ((r === "recovery" || r === "signup") && auth) {
    showNewPassword(app, auth, () => start(), r === "signup");
    return;
  }
  if (r === "used" && auth) {
    // Link aperto due volte: se su questo browser l'account è già aperto si riprende da dove si era.
    if (auth.awaitingPassword) start();
    else showReset(app, auth, () => start(), "Questo link è scaduto o è già stato usato. Scrivi qui la tua email e te ne mando uno nuovo.");
    return;
  }
  if (typeof r === "string" && r !== "in" && auth) {
    showAccount(app, auth, () => start(), "in", r);
    return;
  }
  start();
}

function start() {
  sharing?.halt();
  sharing = null;
  stopRefresh?.();
  stopRefresh = null;
  resetRoute();
  if (auth && cfg) {
    if (!auth.signedIn) {
      showAccount(app, auth, () => start(), recalledInvite() ? "new" : "in", undefined, !!recalledInvite());
      return;
    }
    const pending = auth.awaitingPassword;
    if (pending) {
      showNewPassword(app, auth, () => start(), pending === "signup");
      return;
    }
    backend = new SupabaseBackend(auth);
    portalServer = new RemotePortalServer({ url: cfg.url, publicKey: cfg.publishableKey, accessToken: () => auth.accessToken() });
    members = new MembershipApi(auth);
    void checkAccess(members);
    return;
  }
  openLock();
}

/** Prima di aprire l'archivio: serve un'iscrizione. Senza, si chiede l'invito (o si usa quello arrivato dal link). */
async function checkAccess(api: MembershipApi) {
  try {
    let mine = await api.mine();
    let message: string | undefined;
    const stored = mine.status === "none" ? recalledInvite() : null;
    if (stored) {
      const r = await api.redeem(stored);
      if (r.ok || r.reason === "already") {
        forgetInvite();
        mine = await api.mine();
      } else message = "L'invito del link non è valido per questo account. Controlla di aver usato l'email a cui è arrivato, oppure incolla un altro codice.";
    }
    if (mine.status === "none") {
      showJoin(app, api, { code: stored, ...(message ? { message } : {}), below: accountFooter, onDone: () => start() });
      return;
    }
    access = mine;
    openLock();
  } catch (e) {
    showAccessError(app, e instanceof Error ? e.message : "Non riesco a controllare l'accesso.", () => start(), accountFooter);
  }
}

function openLock() {
  showLock(
    app,
    backend,
    async (studio) => {
      if (needsAcceptance(await studio.acceptance())) showAcceptance(app, studio, () => openShell(studio));
      else openShell(studio);
    },
    auth ? accountFooter : undefined,
  );
}

async function openShell(studio: Studio) {
  const accepted = await studio.acceptance();
  const share = new Sharing(studio, portalServer, new URL(".", location.href).href);
  share.onError = () => toast("Non sono riuscito ad aggiornare il portale. Riproverò alla prossima modifica.");
  // Con l'accesso scaduto o sospeso non si pubblica nulla: le persone continuano a vedere l'ultimo pacchetto.
  const readOnly = !!access && readOnlyStatus(access.status);
  if (!readOnly) {
    share.start();
    void share.sync().catch(() => {});
  }
  sharing = share;
  const NAV = access?.operator ? [...BASE_NAV.slice(0, -1), { key: "iscritti" as ViewKey, label: "Iscritti" }, ...BASE_NAV.slice(-1)] : BASE_NAV;

  const view = h("div", { class: "view", id: "view" });
  let query = "";

  const navLink = (n: (typeof NAV)[number], mobile: boolean) =>
    routeLink({ view: n.key }, { class: "nav-item", "data-nav": n.key }, icon(n.key, mobile ? 24 : 20), h("span", null, n.label));

  const lock = h("button", { class: "btn btn-quiet btn-sm", "aria-label": "Blocca", onclick: () => start() }, icon("lucchetto", 16), h("span", null, "Blocca"));

  // Su telefono la barra in basso mostra le voci principali; il resto sta sotto "Altro".
  const mobileKeys: ViewKey[] = ["riepilogo", "agenda", "persone"];
  const moreSheet = h(
    "div",
    { class: "more", hidden: true },
    ...NAV.filter((n) => !mobileKeys.includes(n.key)).map((n) => navLink(n, true)),
    h("button", { class: "nav-item", onclick: () => start() }, icon("lucchetto", 24), h("span", null, "Blocca")),
  );
  const more = h(
    "button",
    {
      class: "nav-item",
      "aria-expanded": "false",
      onclick: () => {
        moreSheet.hidden = !moreSheet.hidden;
        more.setAttribute("aria-expanded", String(!moreSheet.hidden));
      },
    },
    icon("altro", 24),
    h("span", null, "Altro"),
  );

  app.replaceChildren(
    h(
      "div",
      { class: "shell" },
      h("header", { class: "topbar" }, routeLink({ view: "riepilogo" }, { class: "logo" }, "Studio", h("span", null, ".")), lock),
      h(
        "nav",
        { class: "sidebar", "aria-label": "Sezioni" },
        routeLink({ view: "riepilogo" }, { class: "logo logo-side" }, "Studio", h("span", null, ".")),
        h("div", { class: "nav" }, ...NAV.map((n) => navLink(n, false))),
      ),
      view,
      moreSheet,
      h("nav", { class: "tabbar", "aria-label": "Sezioni" }, ...NAV.filter((n) => mobileKeys.includes(n.key)).map((n) => navLink(n, true)), more),
    ),
  );

  const render = () => {
    const r = currentRoute();
    const section: ViewKey = r.view === "persona" ? "persone" : r.view;
    document.querySelectorAll("[data-nav]").forEach((el) => {
      const on = el.getAttribute("data-nav") === section;
      el.classList.toggle("active", on);
      if (on) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    });
    moreSheet.hidden = true;
    more.setAttribute("aria-expanded", "false");
    const scroll = window.scrollY;
    switch (r.view) {
      case "persona":
        view.replaceChildren(renderPersonPage(studio, r.id, () => navigate({ view: "persone" }), share));
        break;
      case "persone":
        view.replaceChildren(
          renderPeopleList(studio, query, (q) => {
            query = q;
            render();
            // Mantiene il cursore nel campo di ricerca mentre si scrive.
            const input = view.querySelector<HTMLInputElement>(".search-input");
            input?.focus();
            input?.setSelectionRange(q.length, q.length);
          }),
        );
        break;
      case "agenda":
        view.replaceChildren(renderAgenda(studio, render));
        break;
      case "percorsi":
        view.replaceChildren(renderPaths(studio));
        break;
      case "strutture":
        view.replaceChildren(renderStructures(studio));
        break;
      case "amministrazione":
        view.replaceChildren(renderAdmin(studio));
        break;
      case "iscritti":
        view.replaceChildren(members && access?.operator ? renderMembers(members) : renderSummary(studio));
        break;
      case "impostazioni":
        view.replaceChildren(
          renderSettings(studio, share, { onErased: () => start() }, accepted ? { at: accepted.at, terms: accepted.termsVersion } : null, access),
        );
        break;
      default:
        view.replaceChildren(renderSummary(studio));
    }
    const note = access ? accessBanner(access) : null;
    if (note) view.prepend(note);
    window.scrollTo(0, scroll);
  };
  stopRefresh = keepFresh(studio);
  studio.subscribe(render);
  onRoute(render);
  render();
}

/** Con più dispositivi: riprende le modifiche altrui quando si torna sull'app, ogni minuto e alla chiusura di un modulo. */
function keepFresh(studio: Studio): () => void {
  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
  };
  studio.canRefresh = () => !document.querySelector("dialog[open]") && !typing();
  // Senza rete si tace: lo dirà il primo salvataggio.
  const go = () => {
    if (document.visibilityState === "visible") void studio.refresh().catch(() => {});
  };
  const off = new AbortController();
  document.addEventListener("visibilitychange", go, { signal: off.signal });
  // Safari su iPhone può riaprire la pagina dalla memoria senza ricaricarla.
  window.addEventListener("pageshow", go, { signal: off.signal });
  window.addEventListener("online", go, { signal: off.signal });
  document.addEventListener("close", () => setTimeout(go, 0), { signal: off.signal, capture: true });
  const timer = setInterval(go, 60_000);
  return () => {
    off.abort();
    clearInterval(timer);
  };
}

// Un link incollato in una scheda dove Studio. è già aperto cambia solo la parte dopo il #: il browser non ricarica da solo.
window.addEventListener("hashchange", () => {
  if (Auth.readMailLink(location.hash) || readInviteFromHash(location.hash)) location.reload();
});

void begin();
