import test from "node:test";
import assert from "node:assert/strict";
import { Auth, SupabaseBackend, CloudError } from "../dist/app/cloud.js";
import {
  MembershipApi, accessNote, daysUntil, endOfDay, inviteLink, inviteMessage, readInviteFromHash, readOnlyStatus,
  rememberInvite, recalledInvite, forgetInvite,
} from "../dist/app/membership.js";

globalThis.localStorage ??= (() => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
})();

const cfg = { url: "https://x.supabase.co", publishableKey: "pub" };
const UID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const NOW = new Date("2026-12-02T10:00:00Z");

async function signedIn(handler) {
  const calls = [];
  const fetchFn = async (url, init) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (u.pathname === "/auth/v1/token") return { ok: true, status: 200, json: async () => ({ access_token: "A1", refresh_token: "R1", expires_in: 3600, user: { id: UID, email: "a@b.it" } }) };
    calls.push({ path: u.pathname, headers: init.headers, body });
    const r = handler(u.pathname, body, init);
    return { ok: r.status < 400, status: r.status, json: async () => r.data };
  };
  const auth = new Auth(cfg, fetchFn);
  localStorage.removeItem("studio-auth:session");
  await auth.signIn("a@b.it", "x");
  return { auth, fetchFn, calls };
}

test("lo stato dell'iscrizione si legge dalla funzione del database, con la sessione", async () => {
  const { auth, fetchFn, calls } = await signedIn(() => ({ status: 200, data: { status: "active", plan: "tester", validUntil: "2026-12-31T22:59:59Z", operator: false } }));
  const m = await new MembershipApi(auth, fetchFn).mine();
  assert.equal(m.status, "active");
  assert.equal(calls[0].path, "/rest/v1/rpc/my_membership");
  assert.equal(calls[0].headers.authorization, "Bearer A1");
  assert.equal(calls[0].headers.apikey, "pub");
});

test("il riscatto manda solo il codice; le risposte negative non svelano il motivo", async () => {
  const { auth, fetchFn, calls } = await signedIn((p, b) => ({ status: 200, data: b.p_code === "GIUSTO" ? { ok: true } : { ok: false, reason: "invalid" } }));
  const api = new MembershipApi(auth, fetchFn);
  assert.deepEqual(await api.redeem("GIUSTO"), { ok: true });
  assert.deepEqual(await api.redeem("SBAGLIATO"), { ok: false, reason: "invalid" });
  assert.deepEqual(Object.keys(calls[0].body), ["p_code"]);
});

test("gli errori di rete e di sessione hanno messaggi chiari; i messaggi scritti nel database si leggono", async () => {
  const net = await signedIn(() => ({ status: 200, data: {} }));
  const down = async () => { throw new Error("offline"); };
  await assert.rejects(() => new MembershipApi(net.auth, down).mine(), (e) => e instanceof CloudError && e.code === "network");

  const expired = await signedIn(() => ({ status: 401, data: { message: "JWT expired" } }));
  await assert.rejects(() => new MembershipApi(expired.auth, expired.fetchFn).mine(), (e) => e instanceof CloudError && e.code === "denied");

  const denied = await signedIn(() => ({ status: 403, data: { code: "42501", message: "operazione non consentita" } }));
  await assert.rejects(() => new MembershipApi(denied.auth, denied.fetchFn).members(), (e) => e instanceof CloudError && e.message === "Operazione non consentita.");

  const mine = await signedIn(() => ({ status: 400, data: { code: "P0001", message: "serve un nome per riconoscere l'invito" } }));
  await assert.rejects(() => new MembershipApi(mine.auth, mine.fetchFn).createInvite({ label: " ", email: "", plan: "tester", validUntil: "2026-12-31T22:59:59Z" }), (e) => e.message === "serve un nome per riconoscere l'invito");

  const other = await signedIn(() => ({ status: 500, data: { message: "dettagli interni da non mostrare" } }));
  await assert.rejects(() => new MembershipApi(other.auth, other.fetchFn).mine(), (e) => !e.message.includes("interni"));
});

test("la console manda i parametri giusti: email vuota diventa assente, il fondatore non ha scadenza", async () => {
  const { auth, fetchFn, calls } = await signedIn(() => ({ status: 200, data: { id: "i", code: "AAAA-BBBB-CCCC-DDDD" } }));
  const api = new MembershipApi(auth, fetchFn);
  await api.createInvite({ label: "Marta", email: "  ", plan: "paid", validUntil: "2027-12-01T22:59:59Z" });
  assert.deepEqual(calls[0].body, { p_label: "Marta", p_email: null, p_plan: "paid", p_valid_until: "2027-12-01T22:59:59Z", p_invite_days: 30, p_max_uses: 1 });
  await api.setMember({ userId: UID, plan: "founder", validUntil: "2030-01-01T00:00:00Z", suspended: false, note: " ", paymentRef: "" });
  assert.equal(calls[1].body.p_valid_until, null);
  assert.equal(calls[1].body.p_note, null);
  await api.revokeInvite("i");
  assert.equal(calls[2].path, "/rest/v1/rpc/operator_revoke_invite");
});

test("se il database rifiuta la scrittura per scadenza, l'app lo dice invece di far credere che la sessione sia scaduta", async () => {
  const { auth, fetchFn } = await signedIn((p) => ({ status: 403, data: { code: "42501", message: 'new row violates row-level security policy for table "records"' } }));
  const backend = new SupabaseBackend(auth, fetchFn);
  await assert.rejects(
    () => backend.put({ id: "11111111-1111-1111-1111-111111111111", kind: "person", iv: "AAAAAAAAAAAA", ct: "x", updatedAt: "" }, null),
    (e) => e instanceof CloudError && e.code === "inactive" && /leggere e scaricare/.test(e.message),
  );
});

test("link d'invito: il codice sta dopo il # e si rilegge anche scritto male", () => {
  const link = inviteLink("https://studio-nuova.vercel.app/", "AB12-CD34-EF56-0789");
  assert.equal(link, "https://studio-nuova.vercel.app/#invito=AB12-CD34-EF56-0789");
  assert.equal(readInviteFromHash(new URL(link).hash), "AB12-CD34-EF56-0789");
  assert.equal(readInviteFromHash("#invito=ab12cd34ef560789"), "AB12-CD34-EF56-0789");
  assert.equal(readInviteFromHash("#invito=corto"), null);
  assert.equal(readInviteFromHash("#access_token=abc&type=recovery"), null);
  assert.equal(readInviteFromHash(""), null);
});

test("il codice resta ricordato tra link ed email di conferma, poi si dimentica", () => {
  forgetInvite();
  assert.equal(recalledInvite(), null);
  rememberInvite("AB12-CD34-EF56-0789");
  assert.equal(recalledInvite(), "AB12-CD34-EF56-0789");
  forgetInvite();
  assert.equal(recalledInvite(), null);
});

test("testi di accesso: prova lontana, in scadenza, tolleranza, scaduto, sospeso, fondatore, abbonamento", () => {
  const until = (days) => new Date(NOW.getTime() + days * 86_400_000).toISOString();
  const grace = (days) => new Date(NOW.getTime() + (days + 7) * 86_400_000).toISOString();

  const far = accessNote({ status: "active", plan: "tester", validUntil: until(40), operator: false }, NOW);
  assert.equal(far.banner, false);
  assert.match(far.title, /Periodo di prova fino al/);

  const soon = accessNote({ status: "active", plan: "tester", validUntil: until(5), operator: false }, NOW);
  assert.equal(soon.banner, true);
  assert.match(soon.text, /leggere e scaricare/);
  assert.match(soon.text, /studio@opificiovocale\.it/);

  const g = accessNote({ status: "grace", plan: "tester", validUntil: until(-3), graceUntil: grace(-3), operator: false }, NOW);
  assert.equal(g.tone, "late");
  assert.match(g.text, /senza interruzioni/);

  const e = accessNote({ status: "expired", plan: "paid", validUntil: until(-30), operator: false }, NOW);
  assert.match(e.text, /i dati restano com'erano/);

  const s = accessNote({ status: "suspended", plan: "paid", validUntil: until(100), operator: false }, NOW);
  assert.equal(s.banner, true);

  const f = accessNote({ status: "active", plan: "founder", validUntil: null, operator: true }, NOW);
  assert.equal(f.banner, false);

  const p = accessNote({ status: "active", plan: "paid", validUntil: until(10), operator: false }, NOW);
  assert.equal(p.banner, true);
  assert.match(p.title, /Abbonamento attivo/);
});

test("sola lettura: solo scaduto e sospeso, non la tolleranza", () => {
  assert.equal(readOnlyStatus("expired"), true);
  assert.equal(readOnlyStatus("suspended"), true);
  assert.equal(readOnlyStatus("grace"), false);
  assert.equal(readOnlyStatus("active"), false);
  assert.equal(readOnlyStatus("none"), false);
});

test("fine giornata e giorni mancanti", () => {
  assert.equal(new Date(endOfDay("2026-12-31")).getHours(), 23);
  assert.equal(daysUntil("2026-12-12T10:00:00Z", NOW), 10);
  assert.equal(daysUntil("2026-11-30T10:00:00Z", NOW), -2);
});

test("il messaggio d'invito contiene il link, la scadenza e l'avviso che è personale", () => {
  const m = inviteMessage("https://studio-nuova.vercel.app/#invito=AB12", "Marta", "tester", "2026-12-31T22:59:59Z");
  assert.match(m, /Ciao Marta/);
  assert.match(m, /#invito=AB12/);
  assert.match(m, /31 dicembre 2026/);
  assert.match(m, /personale/);
});
