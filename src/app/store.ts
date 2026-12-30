// Archivio dei record cifrati.
//
// `Backend` è la parte che sa dove stanno i byte (per ora il browser, poi Supabase).
// `Studio` sta sopra: tiene la chiave principale in memoria, cifra e decifra,
// e mantiene una copia in chiaro SOLO in memoria mentre l'app è sbloccata.

import {
  changePassphrase,
  createAccount,
  decryptRecord,
  encryptRecord,
  resetWithRecovery,
  rotateRecoveryCode,
  unlockWithPassphrase,
  unlockWithRecovery,
  type Sealed,
  type Vault,
} from "../crypto.js";
import type { Acceptance } from "./legal.js";
import { merge3, sameValue } from "./merge.js";
import type { Entity } from "./model.js";

export type Kind = "person" | "meeting" | "package" | "structure" | "payment" | "setting" | "share_key";

export interface StoredRecord extends Sealed {
  id: string;
  kind: Kind;
  updatedAt: string;
  /** Versione del record: cresce a ogni modifica. La decide chi conserva i dati, non l'app. */
  rev?: number;
}

/** Il record nel frattempo è cambiato (o sparito): un altro dispositivo ha salvato prima. */
export class ConflictError extends Error {
  constructor() {
    super("Un altro dispositivo ha salvato prima di questo.");
  }
}

const revOf = (r: { rev?: number } | undefined) => r?.rev ?? 1;

export interface Meta {
  professionalId: string;
  vault: Vault;
  /** Ultima accettazione di condizioni, informativa e accordo sul trattamento dei dati. */
  acceptance?: Acceptance;
}

export interface Backend {
  /** `fresh`: ignora le copie in memoria. Serve prima di riscrivere la chiave avvolta. */
  getMeta(fresh?: boolean): Promise<Meta | null>;
  setMeta(m: Meta): Promise<void>;
  list(): Promise<StoredRecord[]>;
  /** Solo id e versione: serve a capire cosa è cambiato senza riscaricare tutto. */
  versions(): Promise<{ id: string; rev: number }[]>;
  read(id: string): Promise<StoredRecord | null>;
  /**
   * Scrive e restituisce la nuova versione. `expected` è la versione su cui si è lavorato, o null per un
   * record nuovo: se non coincide più lancia ConflictError e non scrive nulla.
   */
  put(r: StoredRecord, expected: number | null): Promise<number>;
  del(id: string): Promise<void>;
  /** Cancella tutto, impostazioni comprese. */
  wipe(): Promise<void>;
  /** Con un account, l'identità del professionista è quella dell'account. */
  readonly fixedProfessionalId?: string;
}

/** Controlla la versione attesa e restituisce la prossima. */
function nextRev(current: StoredRecord | undefined, expected: number | null): number {
  if (expected === null ? current !== undefined : !current || revOf(current) !== expected) throw new ConflictError();
  return (expected ?? 0) + 1;
}

/** Per i test e per le prove: niente persistenza. */
export class MemoryBackend implements Backend {
  meta: Meta | null = null;
  rows = new Map<string, StoredRecord>();
  async getMeta() {
    return this.meta;
  }
  async setMeta(m: Meta) {
    this.meta = m;
  }
  async list() {
    return [...this.rows.values()];
  }
  async versions() {
    return [...this.rows.values()].map((r) => ({ id: r.id, rev: revOf(r) }));
  }
  async read(id: string) {
    return this.rows.get(id) ?? null;
  }
  async put(r: StoredRecord, expected: number | null) {
    const rev = nextRev(this.rows.get(r.id), expected);
    this.rows.set(r.id, { ...r, rev });
    return rev;
  }
  async del(id: string) {
    this.rows.delete(id);
  }
  async wipe() {
    this.meta = null;
    this.rows.clear();
  }
}

/** Il browser lascia scrivere in localStorage? In certi contesti (anteprime, navigazione privata) no. */
export function storageWorks(): boolean {
  try {
    const k = "studio:probe";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/**
 * Dati nel browser (localStorage). Solo per la fase locale: i record sono comunque cifrati.
 * Se localStorage non è disponibile si lavora in memoria: tutto si perde alla chiusura.
 */
export class LocalBackend implements Backend {
  readonly persistent: boolean;
  private mem = new MemoryBackend();
  constructor(private ns = "studio") {
    this.persistent = storageWorks();
  }
  private k(s: string) {
    return `${this.ns}:${s}`;
  }
  async getMeta() {
    if (!this.persistent) return this.mem.getMeta();
    const raw = localStorage.getItem(this.k("meta"));
    return raw ? (JSON.parse(raw) as Meta) : null;
  }
  async setMeta(m: Meta) {
    if (!this.persistent) return this.mem.setMeta(m);
    localStorage.setItem(this.k("meta"), JSON.stringify(m));
  }
  private all(): Record<string, StoredRecord> {
    const raw = localStorage.getItem(this.k("records"));
    return raw ? (JSON.parse(raw) as Record<string, StoredRecord>) : {};
  }
  async list() {
    return this.persistent ? Object.values(this.all()) : this.mem.list();
  }
  async versions() {
    return (await this.list()).map((r) => ({ id: r.id, rev: revOf(r) }));
  }
  async read(id: string) {
    return this.persistent ? (this.all()[id] ?? null) : this.mem.read(id);
  }
  async put(r: StoredRecord, expected: number | null) {
    if (!this.persistent) return this.mem.put(r, expected);
    const all = this.all();
    const rev = nextRev(all[r.id], expected);
    all[r.id] = { ...r, rev };
    localStorage.setItem(this.k("records"), JSON.stringify(all));
    return rev;
  }
  async del(id: string) {
    if (!this.persistent) return this.mem.del(id);
    const all = this.all();
    delete all[id];
    localStorage.setItem(this.k("records"), JSON.stringify(all));
  }
  async wipe() {
    if (!this.persistent) return this.mem.wipe();
    localStorage.removeItem(this.k("meta"));
    localStorage.removeItem(this.k("records"));
  }
}

export class StudioError extends Error {}

type Listener = () => void;

export class Studio {
  private cache = new Map<string, { kind: Kind; value: unknown; rev: number }>();
  /** Scritture in corso o appena finite: un aggiornamento partito prima non deve sovrascriverle. */
  private writes = 0;
  /** Falso mentre c'è un modulo aperto: i dati sotto il modulo non devono cambiare. Lo imposta l'interfaccia. */
  canRefresh: () => boolean = () => true;
  private listeners = new Set<Listener>();

  private constructor(
    private backend: Backend,
    readonly professionalId: string,
    private master: CryptoKey,
  ) {}

  static async exists(backend: Backend): Promise<boolean> {
    return (await backend.getMeta()) !== null;
  }

  /** Primo avvio. Restituisce anche il codice di recupero, da mostrare una volta sola. */
  static async create(
    backend: Backend,
    passphrase: string,
    iterations?: number,
    acceptance?: Acceptance,
  ): Promise<{ studio: Studio; recoveryCode: string }> {
    if (await backend.getMeta()) throw new StudioError("Esiste già un archivio su questo dispositivo.");
    const acc = await createAccount(passphrase, iterations);
    const professionalId = backend.fixedProfessionalId ?? globalThis.crypto.randomUUID();
    await backend.setMeta({ professionalId, vault: acc.vault, ...(acceptance ? { acceptance } : {}) });
    return { studio: new Studio(backend, professionalId, acc.master), recoveryCode: acc.recoveryCode };
  }

  static async unlock(backend: Backend, secret: { passphrase: string } | { recoveryCode: string }): Promise<Studio> {
    const meta = await backend.getMeta();
    if (!meta) throw new StudioError("Nessun archivio su questo dispositivo.");
    const master =
      "passphrase" in secret
        ? await unlockWithPassphrase(meta.vault, secret.passphrase)
        : await unlockWithRecovery(meta.vault, secret.recoveryCode);
    const s = new Studio(backend, meta.professionalId, master);
    await s.load();
    return s;
  }

  private async load() {
    this.cache.clear();
    for (const r of await this.backend.list()) this.cache.set(r.id, await this.open(r));
  }

  private async open(r: StoredRecord) {
    const value = await decryptRecord(this.master, { professionalId: this.professionalId, recordId: r.id, kind: r.kind }, r);
    return { kind: r.kind, value, rev: revOf(r) };
  }

  /**
   * Prende le modifiche fatte da altri dispositivi. Restituisce vero se qualcosa è cambiato.
   * Con `force` procede anche con un modulo aperto: solo per operazioni che non partono da dati già a schermo.
   */
  async refresh(force = false): Promise<boolean> {
    const allowed = () => force || this.canRefresh();
    if (!allowed()) return false;
    const writes = this.writes;
    const remote = new Map((await this.backend.versions()).map((v) => [v.id, v.rev]));
    const changed = [...remote].filter(([id, rev]) => this.cache.get(id)?.rev !== rev).map(([id]) => id);
    const gone = [...this.cache.keys()].filter((id) => !remote.has(id));
    if (!changed.length && !gone.length) return false;
    const rows = changed.length > 20 ? (await this.backend.list()).filter((r) => changed.includes(r.id)) : (await Promise.all(changed.map((id) => this.backend.read(id)))).filter((r) => r !== null);
    const opened = await Promise.all(rows.map(async (r) => [r.id, await this.open(r)] as const));
    // Nel frattempo si è salvato qualcosa o si è aperto un modulo: si riprova al prossimo giro.
    if (writes !== this.writes || !allowed()) return false;
    for (const id of gone) this.cache.delete(id);
    for (const [id, e] of opened) this.cache.set(id, e);
    this.emit();
    return true;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  list<T>(kind: Kind): Entity<T>[] {
    const out: Entity<T>[] = [];
    for (const [id, e] of this.cache) if (e.kind === kind) out.push({ id, value: e.value as T });
    return out;
  }

  get<T>(id: string): Entity<T> | null {
    const e = this.cache.get(id);
    return e ? { id, value: e.value as T } : null;
  }

  /** Crea (id assente) o aggiorna. La copia in memoria cambia solo dopo che la scrittura è andata a buon fine. */
  async save<T>(kind: Kind, value: T, id?: string): Promise<Entity<T>> {
    const recordId = id ?? globalThis.crypto.randomUUID();
    const existing = this.cache.get(recordId);
    if (existing && existing.kind !== kind) throw new StudioError("Il tipo di un record non può cambiare.");
    this.writes++;
    try {
      let next: unknown = value;
      let expected = existing?.rev ?? null;
      for (let attempt = 0; ; attempt++) {
        const sealed = await encryptRecord(this.master, { professionalId: this.professionalId, recordId, kind }, next);
        try {
          const rev = await this.backend.put({ id: recordId, kind, ...sealed, updatedAt: new Date().toISOString() }, expected);
          this.cache.set(recordId, { kind, value: next, rev });
          this.emit();
          return { id: recordId, value: next as T };
        } catch (e) {
          if (!(e instanceof ConflictError) || !existing || attempt >= 4) throw e;
        }
        // Un altro dispositivo ha salvato prima: si riparte dalla sua versione, unendo le due modifiche.
        const row = await this.backend.read(recordId);
        if (!row) throw new StudioError("Questo elemento è stato eliminato da un altro dispositivo. Se ti serve, copia quello che hai scritto prima di chiudere.");
        const theirs = await this.open(row);
        const merged = merge3(existing.value, value, theirs.value);
        if (!merged.ok)
          throw new StudioError("Un altro dispositivo ha appena modificato gli stessi dati. Non ho salvato, per non cancellare quelle modifiche: copia quello che hai scritto, chiudi e riapri.");
        if (sameValue(merged.value, theirs.value)) {
          this.cache.set(recordId, theirs);
          this.emit();
          return { id: recordId, value: theirs.value as T };
        }
        next = merged.value;
        expected = theirs.rev;
      }
    } finally {
      this.writes++;
    }
  }

  async remove(...ids: string[]): Promise<void> {
    this.writes++;
    try {
      for (const id of ids) await this.backend.del(id);
      for (const id of ids) this.cache.delete(id);
      this.emit();
    } finally {
      this.writes++;
    }
  }

  // ---- Accettazione dei testi legali ---------------------------------------

  async acceptance(): Promise<Acceptance | null> {
    return (await this.backend.getMeta())?.acceptance ?? null;
  }

  async accept(a: Acceptance): Promise<void> {
    const meta = await this.backend.getMeta(true);
    if (!meta) throw new StudioError("Archivio non trovato.");
    await this.backend.setMeta({ ...meta, acceptance: a });
  }

  // ---- Diritti: passphrase, esportazione, cancellazione ---------------------

  /** Nuova passphrase. I record non si toccano: cambia solo l'avvolgimento della chiave principale. */
  async changePassphrase(oldPass: string, newPass: string): Promise<void> {
    const meta = await this.backend.getMeta(true);
    if (!meta) throw new StudioError("Archivio non trovato.");
    const vault = await changePassphrase(meta.vault, oldPass, newPass);
    await this.backend.setMeta({ ...meta, vault });
  }

  /** Nuovo codice di recupero: il vecchio smette di funzionare. Richiede la passphrase. */
  async newRecoveryCode(passphrase: string): Promise<string> {
    const meta = await this.backend.getMeta(true);
    if (!meta) throw new StudioError("Archivio non trovato.");
    const r = await rotateRecoveryCode(meta.vault, passphrase);
    await this.backend.setMeta({ ...meta, vault: r.vault });
    return r.recoveryCode;
  }

  /** Passphrase persa: nuova passphrase e nuovo codice, in una sola scrittura. Restituisce il codice nuovo. */
  async resetPassphrase(recoveryCode: string, newPass: string): Promise<string> {
    const meta = await this.backend.getMeta(true);
    if (!meta) throw new StudioError("Archivio non trovato.");
    const r = await resetWithRecovery(meta.vault, recoveryCode, newPass);
    await this.backend.setMeta({ ...meta, vault: r.vault });
    return r.recoveryCode;
  }

  /** Tutti i dati in chiaro, per chi li vuole portare altrove. */
  exportPlain(now: Date = new Date()): ExportFile {
    const records: ExportFile["records"] = [];
    for (const [id, e] of this.cache) records.push({ id, kind: e.kind, value: e.value });
    return { format: "studio-export", version: 1, exportedAt: now.toISOString(), records };
  }

  /** Copia cifrata, così com'è conservata: si riapre solo con passphrase o codice. */
  async exportEncrypted(now: Date = new Date()): Promise<EncryptedExportFile> {
    const meta = await this.backend.getMeta();
    if (!meta) throw new StudioError("Archivio non trovato.");
    return {
      format: "studio-export-encrypted",
      version: 1,
      exportedAt: now.toISOString(),
      professionalId: meta.professionalId,
      vault: meta.vault,
      records: await this.backend.list(),
    };
  }

  /** Cancella l'archivio da questo dispositivo: record, chiavi e impostazioni. Non si torna indietro. */
  async eraseEverything(): Promise<void> {
    await this.backend.wipe();
    this.cache.clear();
    this.emit();
  }
}

export interface ExportFile {
  format: "studio-export";
  version: 1;
  exportedAt: string;
  records: { id: string; kind: Kind; value: unknown }[];
}

export interface EncryptedExportFile {
  format: "studio-export-encrypted";
  version: 1;
  exportedAt: string;
  professionalId: string;
  vault: Vault;
  records: StoredRecord[];
}
