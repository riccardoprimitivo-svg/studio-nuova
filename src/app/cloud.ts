// Collegamento a Supabase: accesso del professionista e archivio dei record cifrati.
// Parla con le interfacce REST del progetto, senza librerie. Sul server arrivano solo dati già cifrati.

import type { Vault } from "../crypto.js";
import type { Acceptance } from "./legal.js";
import { ConflictError, storageWorks, type Backend, type Meta, type StoredRecord } from "./store.js";

export interface CloudConfig {
  url: string;
  publishableKey: string;
}

/** La configurazione sta in config.js; se manca o è vuota l'app lavora in locale. */
export function cloudConfig(g: { STUDIO_CONFIG?: Partial<CloudConfig> } = globalThis as never): CloudConfig | null {
  const c = g.STUDIO_CONFIG;
  return c?.url && c.publishableKey ? { url: c.url.replace(/\/$/, ""), publishableKey: c.publishableKey } : null;
}

export class CloudError extends Error {
  constructor(
    readonly code: "credentials" | "exists" | "weak" | "network" | "unconfirmed" | "rate" | "denied" | "inactive" | "other",
    message: string,
  ) {
    super(message);
  }
}

interface Session {
  accessToken: string;
  refreshToken: string;
  /** Secondi dall'epoca. */
  expiresAt: number;
  userId: string;
  email: string;
}

type Fetch = typeof fetch;

export class Auth {
  private session: Session | null = null;
  private mem = new Map<string, string>();
  private persistent = storageWorks();
  constructor(
    private cfg: CloudConfig,
    private fetchFn: Fetch = (...a) => fetch(...a),
    private now: () => number = () => Math.floor(Date.now() / 1000),
  ) {
    const raw = this.read("session");
    if (raw) {
      try {
        this.session = JSON.parse(raw) as Session;
      } catch {
        this.session = null;
      }
    }
  }

  private read(k: string) {
    return this.persistent ? localStorage.getItem(`studio-auth:${k}`) : (this.mem.get(k) ?? null);
  }
  private write(k: string, v: string | null) {
    if (this.persistent) v === null ? localStorage.removeItem(`studio-auth:${k}`) : localStorage.setItem(`studio-auth:${k}`, v);
    else v === null ? this.mem.delete(k) : this.mem.set(k, v);
  }

  get userId(): string | null {
    return this.session?.userId ?? null;
  }
  get email(): string | null {
    return this.session?.email ?? null;
  }
  get signedIn(): boolean {
    return this.session !== null;
  }
  /** Il link dell'email ha già aperto l'account su questo browser, ma la password non è ancora stata scelta. */
  get awaitingPassword(): "signup" | "recovery" | null {
    const [type, id] = (this.read("password-da-scegliere") ?? "").split(":");
    return this.session && id === this.session.userId && (type === "signup" || type === "recovery") ? type : null;
  }
  get publishableKey(): string {
    return this.cfg.publishableKey;
  }
  get url(): string {
    return this.cfg.url;
  }

  private async post(path: string, body: unknown, token?: string, method = "POST"): Promise<{ ok: boolean; status: number; data: any }> {
    try {
      const res = await this.fetchFn(`${this.cfg.url}${path}`, {
        method,
        headers: { "content-type": "application/json", apikey: this.cfg.publishableKey, ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
      });
      return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
    } catch {
      throw new CloudError("network", "Non riesco a collegarmi. Controlla la connessione e riprova.");
    }
  }

  private fromTokenResponse(d: any): Session {
    return {
      accessToken: d.access_token,
      refreshToken: d.refresh_token,
      expiresAt: d.expires_at ?? this.now() + (d.expires_in ?? 3600),
      userId: d.user.id,
      email: d.user.email,
    };
  }
  private keep(s: Session) {
    this.session = s;
    this.write("session", JSON.stringify(s));
  }

  private explain(r: { status: number; data: any }): CloudError {
    const code = String(r.data?.error_code ?? r.data?.code ?? "");
    if (r.status === 429 || code === "over_request_rate_limit" || code === "over_email_send_rate_limit") return new CloudError("rate", "Troppi tentativi ravvicinati. Aspetta qualche minuto e riprova.");
    if (code === "email_not_confirmed") return new CloudError("unconfirmed", "Devi ancora confermare l'email: apri il messaggio che ti ho mandato.");
    if (code === "invalid_credentials") return new CloudError("credentials", "Email o password non corrette.");
    if (code === "user_already_exists" || code === "email_exists") return new CloudError("exists", "Con questa email esiste già un account. Prova ad accedere.");
    if (code === "weak_password") return new CloudError("weak", "La password è troppo debole: usane una più lunga.");
    if (code === "email_address_invalid" || code === "validation_failed") return new CloudError("other", "Controlla l'indirizzo email.");
    return new CloudError("other", "Qualcosa non ha funzionato. Riprova tra poco.");
  }

  async signIn(email: string, password: string): Promise<void> {
    const r = await this.post("/auth/v1/token?grant_type=password", { email: email.trim(), password });
    if (!r.ok) throw this.explain(r);
    this.keep(this.fromTokenResponse(r.data));
    this.write("password-da-scegliere", null);
  }

  /** Manda l'email di conferma. La password si sceglie dopo, aprendo il link: qui non serve. */
  async signUp(email: string): Promise<void> {
    const r = await this.post("/functions/v1/account", { action: "signup", email: email.trim() });
    if (!r.ok) throw this.explain(r);
  }

  /** Legge il link delle nostre email: #conferma=signup.TOKEN oppure #conferma=recovery.TOKEN. */
  static readMailLink(hash: string): { type: "signup" | "recovery"; token: string } | null {
    const m = /^#conferma=(signup|recovery)\.([A-Za-z0-9_%-]+)$/.exec(hash);
    return m ? { type: m[1] as "signup" | "recovery", token: decodeURIComponent(m[2]!) } : null;
  }

  /** Entra con il codice monouso del link. */
  async openMailLink(link: { type: "signup" | "recovery"; token: string }): Promise<void> {
    const r = await this.post("/auth/v1/verify", { type: link.type, token_hash: link.token });
    if (r.status === 429) throw this.explain(r);
    if (!r.ok || !r.data?.access_token) throw new CloudError("credentials", "Il link è scaduto o è già stato usato. Chiedine uno nuovo.");
    const s = this.fromTokenResponse(r.data);
    this.keep(s);
    this.write("password-da-scegliere", `${link.type}:${s.userId}`);
  }

  /** Legge ciò che Supabase aggiunge all'indirizzo quando si apre il link di un'email (conferma, recupero). */
  static readHash(hash: string): { type?: string; accessToken?: string; refreshToken?: string; expiresIn?: number; error?: string } {
    const q = new URLSearchParams(hash.replace(/^#/, ""));
    const out: ReturnType<typeof Auth.readHash> = {};
    const type = q.get("type");
    if (type) out.type = type;
    const at = q.get("access_token");
    if (at) out.accessToken = at;
    const rt = q.get("refresh_token");
    if (rt) out.refreshToken = rt;
    const ex = Number(q.get("expires_in"));
    if (ex > 0) out.expiresIn = ex;
    const er = q.get("error_code") ?? q.get("error");
    if (er) out.error = er;
    return out;
  }

  /** Entra con il token arrivato da un link email. */
  async adopt(t: { accessToken: string; refreshToken: string; expiresIn?: number }): Promise<void> {
    const r = await this.post("/auth/v1/user", undefined, t.accessToken, "GET");
    if (!r.ok || !r.data?.id) throw new CloudError("credentials", "Il link non è valido o è scaduto. Chiedine uno nuovo.");
    this.keep({ accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: this.now() + (t.expiresIn ?? 3600), userId: r.data.id, email: r.data.email });
  }

  /** Risponde sempre allo stesso modo: non rivela se l'email è registrata. */
  async requestReset(email: string): Promise<void> {
    const r = await this.post("/functions/v1/account", { action: "recover", email: email.trim() });
    if (!r.ok) throw this.explain(r);
  }

  async changePassword(newPassword: string): Promise<void> {
    const token = await this.accessToken();
    if (!token) throw new CloudError("denied", "La sessione è scaduta: accedi di nuovo.");
    const r = await this.post("/auth/v1/user", { password: newPassword }, token, "PUT");
    // Se la nuova password è uguale alla vecchia il risultato voluto c'è già: si prosegue.
    if (!r.ok && String(r.data?.error_code ?? r.data?.code ?? "") !== "same_password") throw this.explain(r);
    this.write("password-da-scegliere", null);
  }

  async signOut(): Promise<void> {
    const token = this.session?.accessToken;
    this.session = null;
    this.write("session", null);
    this.write("password-da-scegliere", null);
    if (token) await this.post("/auth/v1/logout", {}, token).catch(() => {});
  }

  /** Token valido per le chiamate; lo rinnova poco prima della scadenza. */
  async accessToken(): Promise<string | null> {
    const s = this.session;
    if (!s) return null;
    if (s.expiresAt - 60 > this.now()) return s.accessToken;
    const r = await this.post("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refreshToken });
    if (!r.ok) {
      if (r.status === 400 || r.status === 401) {
        this.session = null;
        this.write("session", null);
      }
      return null;
    }
    const next = this.fromTokenResponse(r.data);
    this.keep(next);
    return next.accessToken;
  }
}

const PAGE = 500;

/** I record cifrati e la chiave avvolta stanno su Supabase; ognuno vede solo le proprie righe. */
export class SupabaseBackend implements Backend {
  readonly persistent = true;
  readonly fixedProfessionalId: string;
  private meta: Meta | null | undefined;
  constructor(
    private auth: Auth,
    private fetchFn: Fetch = (...a) => fetch(...a),
  ) {
    const id = auth.userId;
    if (!id) throw new CloudError("denied", "Accedi per continuare.");
    this.fixedProfessionalId = id;
  }

  private async rest(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}): Promise<any> {
    const token = await this.auth.accessToken();
    if (!token) throw new CloudError("denied", "La sessione è scaduta: accedi di nuovo.");
    let res: Response;
    try {
      res = await this.fetchFn(`${this.auth.url}/rest/v1/${path}`, {
        method: init.method ?? "GET",
        headers: {
          apikey: this.auth.publishableKey,
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          ...(init.prefer ? { prefer: init.prefer } : {}),
        },
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      });
    } catch {
      throw new CloudError("network", "Non riesco a collegarmi. Le modifiche non sono state salvate.");
    }
    if (!res.ok) {
      // Scadenza o sospensione: il database rifiuta le scritture, ma letture ed esportazione restano aperte.
      const err: any = await res.json().catch(() => null);
      if (/row-level security/i.test(String(err?.message ?? "")))
        throw new CloudError("inactive", "Il tuo accesso è scaduto o sospeso: puoi leggere e scaricare i dati, ma non modificarli. Scrivimi per rinnovarlo.");
      if (res.status === 401 || res.status === 403) throw new CloudError("denied", "La sessione è scaduta: accedi di nuovo.");
      throw new CloudError("other", "Il salvataggio non è riuscito. Riprova.");
    }
    return res.status === 204 ? null : res.json().catch(() => null);
  }

  async getMeta(fresh = false): Promise<Meta | null> {
    if (!fresh && this.meta !== undefined) return this.meta;
    const id = this.fixedProfessionalId;
    const pro = await this.rest(`professionals?id=eq.${id}&select=acceptance`);
    const vault = await this.rest(`vaults?professional_id=eq.${id}&select=kdf,by_passphrase,by_recovery`);
    if (!Array.isArray(vault) || !vault[0]) {
      this.meta = null;
      return null;
    }
    const v = vault[0];
    const acceptance = pro?.[0]?.acceptance as Acceptance | null | undefined;
    this.meta = {
      professionalId: id,
      vault: { version: 1, kdf: v.kdf, byPassphrase: v.by_passphrase, byRecovery: v.by_recovery } as Vault,
      ...(acceptance ? { acceptance } : {}),
    };
    return this.meta;
  }

  async setMeta(m: Meta): Promise<void> {
    if (m.professionalId !== this.fixedProfessionalId) throw new CloudError("denied", "Archivio di un altro account.");
    const a = m.acceptance;
    await this.rest("professionals?on_conflict=id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: {
        id: m.professionalId,
        ...(a
          ? {
              terms_version: a.termsVersion,
              terms_accepted_at: a.at,
              privacy_version: a.privacyVersion,
              privacy_accepted_at: a.at,
              dpa_version: a.dpaVersion,
              dpa_accepted_at: a.at,
              acceptance: a,
            }
          : {}),
      },
    });
    await this.rest("vaults?on_conflict=professional_id", {
      method: "POST",
      prefer: "resolution=merge-duplicates,return=minimal",
      body: { professional_id: m.professionalId, kdf: m.vault.kdf, by_passphrase: m.vault.byPassphrase, by_recovery: m.vault.byRecovery, updated_at: new Date().toISOString() },
    });
    this.meta = m;
  }

  /** Il server restituisce al massimo 1000 righe per volta, senza avvisare: si va a pagine. */
  private async pages(select: string): Promise<any[]> {
    const out: any[] = [];
    for (let after = ""; ; ) {
      const rows = (await this.rest(
        `records?professional_id=eq.${this.fixedProfessionalId}&deleted_at=is.null&select=${select}${after ? `&id=gt.${after}` : ""}&order=id&limit=${PAGE}`,
      )) as any[] | null;
      // Una risposta illeggibile non va scambiata per un archivio vuoto.
      if (!Array.isArray(rows)) throw new CloudError("other", "Non riesco a leggere i dati. Riprova.");
      out.push(...rows);
      if (rows.length < PAGE) return out;
      after = rows[rows.length - 1].id;
    }
  }

  private toRecord(r: any): StoredRecord {
    return { id: r.id, kind: r.kind, iv: r.iv, ct: r.ct, updatedAt: r.updated_at, rev: r.rev };
  }

  async list(): Promise<StoredRecord[]> {
    return (await this.pages("id,kind,iv,ct,updated_at,rev")).map((r) => this.toRecord(r));
  }

  async versions(): Promise<{ id: string; rev: number }[]> {
    return this.pages("id,rev");
  }

  async read(id: string): Promise<StoredRecord | null> {
    const rows = await this.rest(`records?id=eq.${id}&professional_id=eq.${this.fixedProfessionalId}&deleted_at=is.null&select=id,kind,iv,ct,updated_at,rev`);
    if (!Array.isArray(rows)) throw new CloudError("other", "Non riesco a leggere i dati. Riprova.");
    return rows[0] ? this.toRecord(rows[0]) : null;
  }

  /** La versione la controlla il database nella stessa istruzione che scrive: due salvataggi insieme non si sovrascrivono. */
  async put(r: StoredRecord, expected: number | null): Promise<number> {
    const rows =
      expected === null
        ? await this.rest("records?select=rev", {
            method: "POST",
            prefer: "return=representation",
            body: { id: r.id, professional_id: this.fixedProfessionalId, kind: r.kind, iv: r.iv, ct: r.ct },
          })
        : await this.rest(`records?id=eq.${r.id}&professional_id=eq.${this.fixedProfessionalId}&rev=eq.${expected}&select=rev`, {
            method: "PATCH",
            prefer: "return=representation",
            body: { iv: r.iv, ct: r.ct },
          });
    if (!Array.isArray(rows)) throw new CloudError("other", "Il salvataggio non è riuscito. Riprova.");
    if (!rows[0]) throw new ConflictError();
    return rows[0].rev;
  }

  async del(id: string): Promise<void> {
    await this.rest(`records?id=eq.${id}&professional_id=eq.${this.fixedProfessionalId}`, { method: "DELETE", prefer: "return=minimal" });
  }

  /** Cancella tutto ciò che riguarda questo professionista (record, chiave, condivisioni a cascata). */
  async wipe(): Promise<void> {
    await this.rest(`professionals?id=eq.${this.fixedProfessionalId}`, { method: "DELETE", prefer: "return=minimal" });
    this.meta = null;
  }
}
