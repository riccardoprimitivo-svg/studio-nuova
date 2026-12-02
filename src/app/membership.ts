// Iscrizioni: chi può usare Studio., con quale piano e fino a quando.
//
// Sul server c'è solo l'account, il piano e le scadenze (vedi la migrazione "iscrizioni_e_piani").
// Qui sta il collegamento (chiamate alle funzioni del database) e le funzioni pure per i testi
// e le date, che si provano senza browser.

import { CloudError, type Auth } from "./cloud.js";
import { LEGAL_CONFIG } from "./legal.js";

export type Plan = "founder" | "tester" | "paid";
export type MemberStatus = "none" | "active" | "grace" | "expired" | "suspended";

export interface Mine {
  status: MemberStatus;
  plan?: Plan;
  validUntil?: string | null;
  graceUntil?: string | null;
  /** Vero per chi gestisce il servizio: vede la sezione Iscritti. */
  operator: boolean;
}

export interface MemberRow {
  userId: string;
  email: string;
  confirmed: boolean;
  createdAt: string;
  lastSignIn: string | null;
  plan: Plan | null;
  status: MemberStatus;
  validUntil: string | null;
  suspended: boolean;
  note: string | null;
  paymentRef: string | null;
  joinedAt: string;
  hasArchive: boolean;
  termsVersion: string | null;
  /** Solo il numero: il contenuto è cifrato e il server non lo legge. */
  records: number;
}

export interface InviteRow {
  id: string;
  label: string;
  email: string | null;
  plan: "tester" | "paid";
  validUntil: string;
  expiresAt: string;
  maxUses: number;
  uses: number;
  revokedAt: string | null;
  createdAt: string;
}

export type RedeemResult = { ok: true } | { ok: false; reason: "invalid" | "rate" | "already" | "auth" };

type Fetch = typeof fetch;

export class MembershipApi {
  constructor(
    private auth: Auth,
    private fetchFn: Fetch = (...a) => fetch(...a),
  ) {}

  private async rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const token = await this.auth.accessToken();
    if (!token) throw new CloudError("denied", "La sessione è scaduta: accedi di nuovo.");
    let res: Response;
    try {
      res = await this.fetchFn(`${this.auth.url}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { apikey: this.auth.publishableKey, authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(args),
      });
    } catch {
      throw new CloudError("network", "Non riesco a collegarmi. Controlla la connessione e riprova.");
    }
    const data: any = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401) throw new CloudError("denied", "La sessione è scaduta: accedi di nuovo.");
      if (res.status === 403 || data?.code === "42501") throw new CloudError("denied", "Operazione non consentita.");
      // I messaggi che scrivo io nelle funzioni del database (code P0001) sono pensati per essere letti.
      if (data?.code === "P0001" && typeof data.message === "string") throw new CloudError("other", data.message);
      throw new CloudError("other", "Qualcosa non ha funzionato. Riprova tra poco.");
    }
    return data as T;
  }

  mine(): Promise<Mine> {
    return this.rpc<Mine>("my_membership");
  }

  redeem(code: string): Promise<RedeemResult> {
    return this.rpc<RedeemResult>("redeem_invite", { p_code: code });
  }

  // ---- Solo per chi gestisce il servizio -------------------------------------

  members(): Promise<MemberRow[]> {
    return this.rpc<MemberRow[]>("operator_list_members");
  }

  invites(): Promise<InviteRow[]> {
    return this.rpc<InviteRow[]>("operator_list_invites");
  }

  createInvite(a: { label: string; email: string; plan: "tester" | "paid"; validUntil: string; inviteDays?: number; maxUses?: number }): Promise<{ id: string; code: string }> {
    return this.rpc("operator_create_invite", {
      p_label: a.label,
      p_email: a.email.trim() || null,
      p_plan: a.plan,
      p_valid_until: a.validUntil,
      p_invite_days: a.inviteDays ?? 30,
      p_max_uses: a.maxUses ?? 1,
    });
  }

  async revokeInvite(id: string): Promise<void> {
    await this.rpc("operator_revoke_invite", { p_id: id });
  }

  async setMember(a: { userId: string; plan: Plan; validUntil: string | null; suspended: boolean; note: string; paymentRef: string }): Promise<void> {
    await this.rpc("operator_set_member", {
      p_user: a.userId,
      p_plan: a.plan,
      p_valid_until: a.plan === "founder" ? null : a.validUntil,
      p_suspended: a.suspended,
      p_note: a.note.trim() || null,
      p_payment_ref: a.paymentRef.trim() || null,
    });
  }
}

// ---- Invito nel link --------------------------------------------------------

const INVITE_KEY = "studio-auth:invite";

/** Il link d'invito è l'indirizzo dell'app con il codice dopo il #, che non arriva mai al server. */
export function inviteLink(base: string, code: string): string {
  return `${base.replace(/#.*$/, "")}#invito=${encodeURIComponent(code)}`;
}

export function readInviteFromHash(hash: string): string | null {
  const v = new URLSearchParams(hash.replace(/^#/, "")).get("invito");
  const code = (v ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return code.length >= 8 && code.length <= 32 ? code.replace(/(.{4})(?=.)/g, "$1-") : null;
}

/** Il codice resta in memoria anche se tra il link e l'accesso passa l'email di conferma. */
export function rememberInvite(code: string, store: Pick<Storage, "setItem"> = localStorage): void {
  try {
    store.setItem(INVITE_KEY, code);
  } catch {
    /* anteprime senza archivio: il codice si può comunque incollare a mano */
  }
}
export function recalledInvite(store: Pick<Storage, "getItem"> = localStorage): string | null {
  try {
    return store.getItem(INVITE_KEY);
  } catch {
    return null;
  }
}
export function forgetInvite(store: Pick<Storage, "removeItem"> = localStorage): void {
  try {
    store.removeItem(INVITE_KEY);
  } catch {
    /* niente da fare */
  }
}

// ---- Testi e date ---------------------------------------------------------------

export const readOnlyStatus = (s: MemberStatus): boolean => s === "expired" || s === "suspended";

export const PLAN_LABEL: Record<Plan, string> = { founder: "Fondatore", tester: "Tester", paid: "A pagamento" };

export const STATUS_LABEL: Record<MemberStatus, string> = {
  none: "Senza invito",
  active: "Attivo",
  grace: "Scaduto da poco",
  expired: "Scaduto",
  suspended: "Sospeso",
};

const fmtLong = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });
export const dayLong = (iso: string): string => fmtLong.format(new Date(iso));

/** Fine di un giorno (ora locale) in formato ISO, per "valido fino al …". */
export function endOfDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 23, 59, 59).toISOString();
}

export function daysUntil(iso: string, now: Date): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000);
}

export interface AccessNote {
  tone: "ok" | "soon" | "late";
  title: string;
  text: string;
  /** Va mostrato in cima alle pagine? Solo quando serve fare qualcosa. */
  banner: boolean;
}

const contact = () => LEGAL_CONFIG.contactEmail;

/** Cosa dire a chi usa l'app, in base al suo stato. Parole semplici, una cosa da fare. */
export function accessNote(m: Mine, now: Date): AccessNote {
  const until = m.validUntil ? dayLong(m.validUntil) : "";
  const grace = m.graceUntil ? dayLong(m.graceUntil) : "";
  if (m.status === "suspended")
    return {
      tone: "late",
      banner: true,
      title: "Accesso sospeso",
      text: `Puoi leggere e scaricare i tuoi dati, ma non modificarli. Scrivimi a ${contact()} per capire come sbloccarlo.`,
    };
  if (m.status === "expired")
    return {
      tone: "late",
      banner: true,
      title: "Accesso scaduto",
      text: `Puoi leggere e scaricare i tuoi dati dalle Impostazioni, ma non modificarli. Per rinnovare scrivimi a ${contact()}: i dati restano com'erano.`,
    };
  if (m.status === "grace")
    return {
      tone: "late",
      banner: true,
      title: `Il tuo accesso è scaduto il ${until}`,
      text: `Hai tempo fino al ${grace} per rinnovare senza interruzioni. Scrivimi a ${contact()}.`,
    };
  if (m.plan === "founder") return { tone: "ok", banner: false, title: "Accesso fondatore", text: "Senza scadenza." };
  const left = m.validUntil ? daysUntil(m.validUntil, now) : 999;
  if (m.plan === "tester") {
    const soon = left <= 14;
    return {
      tone: soon ? "soon" : "ok",
      banner: soon,
      title: `Periodo di prova fino al ${until}`,
      text: soon
        ? `Finito il periodo potrai ancora leggere e scaricare i tuoi dati. Per continuare scrivimi a ${contact()}.`
        : "Grazie di provarlo: dimmi cosa non va e cosa manca.",
    };
  }
  const soon = left <= 14;
  return {
    tone: soon ? "soon" : "ok",
    banner: soon,
    title: `Abbonamento attivo fino al ${until}`,
    text: soon ? `Per rinnovare scrivimi a ${contact()}.` : "Grazie di usarlo.",
  };
}

/** Messaggio da incollare su WhatsApp o in una mail insieme al link. */
export function inviteMessage(link: string, label: string, plan: "tester" | "paid", validUntil: string): string {
  const who = label.trim();
  const period = plan === "tester" ? `il periodo di prova dura fino al ${dayLong(validUntil)}` : `l'accesso vale fino al ${dayLong(validUntil)}`;
  return [
    `Ciao${who ? ` ${who}` : ""}! Ecco il tuo invito per Studio.:`,
    link,
    "",
    `Crea l'account con questa stessa email, poi scegli una passphrase per i tuoi dati (${period}). Il link è personale: non inoltrarlo.`,
  ].join("\n");
}
