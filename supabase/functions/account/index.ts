// Email dell'account di chi insegna: conferma dell'indirizzo e scelta di una nuova password.
// Il servizio di posta incluso in Supabase consegna solo a chi fa parte del progetto: qui il link
// lo prepara Supabase Auth e l'email, in italiano, parte da Brevo.
//
// La password non passa mai di qui: si sceglie nell'app dopo aver aperto il link. Così chi scrive
// l'email di un'altra persona non può lasciare una propria password su quell'indirizzo.
// La risposta è sempre la stessa: non rivela se un'email è registrata.
import postgres from "npm:postgres@3";

const BREVO_KEY = Deno.env.get("BREVO_API_KEY") ?? "";
const MAIL_FROM = Deno.env.get("MAIL_FROM") ?? "studio@vocestudio.it";
const MAIL_NAME = Deno.env.get("MAIL_FROM_NAME") ?? "Studio.";
const APP_URL = (Deno.env.get("APP_URL") ?? "https://studio-nuova.vercel.app").replace(/\/$/, "");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PER_EMAIL_HOUR = 4;
const PER_IP_HOUR = 15;
const TOTAL_DAY = 200; // il piano gratuito di Brevo ne spedisce 300 al giorno, codici del portale compresi

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });
const enc = new TextEncoder();
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const fail = (code: string, status: number) => json({ error_code: code }, status);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let salt = "";
async function print(kind: string, value: string): Promise<string> {
  if (salt.length < 32) {
    const [row] = await sql`select decrypted_secret from vault.decrypted_secrets where name = 'portal_pepper'`;
    salt = row?.decrypted_secret ?? "";
    if (salt.length < 32) throw new Error("chiave delle impronte mancante");
  }
  const key = await crypto.subtle.importKey("raw", enc.encode(salt), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`account-${kind}:${value}`)));
  return btoa(String.fromCharCode(...sig));
}

/** Registra la richiesta e dice se si può spedire. */
async function allowed(email: string, ip: string): Promise<"ok" | "rate"> {
  const e = await print("email", email);
  const i = await print("ip", ip);
  return await sql.begin(async (tx) => {
    // Una richiesta alla volta: il conteggio resta giusto anche se ne arrivano molte insieme.
    await tx`select pg_advisory_xact_lock(7310021)`;
    await tx`delete from private.account_mails where at < now() - interval '1 day'`;
    const [c] = await tx`select
      count(*) filter (where email_hash = ${e} and at > now() - interval '1 hour')::int as per_email,
      count(*) filter (where ip_hash = ${i} and at > now() - interval '1 hour')::int as per_ip,
      count(*)::int as total from private.account_mails`;
    if (c.per_email >= PER_EMAIL_HOUR || c.per_ip >= PER_IP_HOUR || c.total >= TOTAL_DAY) return "rate";
    await tx`insert into private.account_mails (email_hash, ip_hash) values (${e}, ${i})`;
    return "ok";
  });
}

/** Chiede a Supabase Auth un link monouso. null = per questa email non si può (già registrata, o sconosciuta). */
async function linkToken(type: "signup" | "recovery", email: string): Promise<string | null> {
  // Password provvisoria, casuale e mai mostrata: Supabase la pretende per creare l'account.
  const temp = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(36)))) + "aA1!";
  const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" },
    body: JSON.stringify(type === "signup" ? { type, email, password: temp } : { type, email }),
  });
  const d = await r.json().catch(() => ({}));
  if (r.ok) {
    const token = d.hashed_token ?? d.properties?.hashed_token;
    if (typeof token !== "string") throw new Error("link senza token");
    return token;
  }
  const code = String(d.error_code ?? "");
  if (code === "email_exists" || code === "user_already_exists" || code === "user_not_found") return null;
  throw new Error(`link ${r.status} ${code}`);
}

async function send(to: string, subject: string, text: string) {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": BREVO_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { email: MAIL_FROM, name: MAIL_NAME }, to: [{ email: to }], subject, textContent: text }),
  });
  if (!r.ok) throw new Error(`mail ${r.status}`);
}
const open = (type: string, token: string) => `${APP_URL}/#conferma=${type}.${encodeURIComponent(token)}`;
const FOOT = "\n\nIl link si usa una volta sola e scade presto: se non funziona, chiedine un altro dall'app.\nSe non l'hai chiesto tu, ignora questo messaggio.\n\nStudio.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return fail("invalid", 405);
  const b = await req.json().catch(() => null);
  const email = String(b?.email ?? "").trim().toLowerCase();
  const action = b?.action;
  if (action !== "signup" && action !== "recover") return fail("invalid", 400);
  if (!EMAIL.test(email) || email.length > 254) return fail("email_address_invalid", 400);
  try {
    if (!BREVO_KEY || !SERVICE) return fail("unavailable", 503);
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim() || "sconosciuto";
    if ((await allowed(email, ip)) === "rate") return fail("over_email_send_rate_limit", 429);
    if (action === "signup") {
      const token = await linkToken("signup", email);
      if (token) await send(email, "Conferma la tua email per Studio.", `Ciao,\n\nper creare il tuo account apri questo link e scegli la password:\n${open("signup", token)}${FOOT}`);
      else await send(email, "Hai già un account su Studio.", `Ciao,\n\nqualcuno ha chiesto di creare un account con questa email, ma ne esiste già uno. Per entrare vai qui:\n${APP_URL}\n\nSe non ricordi la password, scegli "Password dimenticata".\nSe non l'hai chiesto tu, ignora questo messaggio.\n\nStudio.`);
    } else {
      const token = await linkToken("recovery", email);
      if (token) await send(email, "Scegli una nuova password per Studio.", `Ciao,\n\nper scegliere una nuova password apri questo link:\n${open("recovery", token)}\n\nLa passphrase che cifra i tuoi dati non cambia.${FOOT}`);
    }
    return json({ sent: true });
  } catch (e) {
    console.error("account error", e instanceof Error ? e.message.replace(/\S+@\S+/g, "[email]") : "errore");
    return fail("unavailable", 503);
  }
});
