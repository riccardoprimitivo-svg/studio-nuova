// Lo stesso archivio aperto su due dispositivi.
import test from "node:test";
import assert from "node:assert/strict";
import { merge3 } from "../dist/app/merge.js";
import { Studio, MemoryBackend, StudioError } from "../dist/app/store.js";
import { addPerson, deletePerson, saveMeeting, updatePerson, meetingsOf } from "../dist/app/people.js";
import { addNotice, saveProfile, setWorkData, profileValue } from "../dist/app/work.js";
import { Sharing } from "../dist/app/sharing.js";
import { LocalPortalServer, MemoryKV } from "../dist/app/portal-server.js";

const PASS = "una frase lunga e segreta";
async function two() {
  const backend = new MemoryBackend();
  const { studio: a } = await Studio.create(backend, PASS, 1000);
  const open = () => Studio.unlock(backend, { passphrase: PASS });
  return { backend, a, open };
}
const person = { name: "Marta", email: "marta@esempio.it", phone: "", goal: "", remember: "" };
const meeting = { at: "2026-12-01T10:00", attendance: "present", privateNote: "", sharedReport: "", packageId: null };

test("campi diversi: si uniscono", async () => {
  const { a, open } = await two();
  const p = await addPerson(a, person);
  const b = await open();
  await updatePerson(a, p.id, { ...person, goal: "Respiro" });
  await setWorkData(b, p.id, { city: "Roma", subjects: "", structureId: null, rate: 40, driveUrl: "" });
  await a.refresh();
  for (const s of [a, b]) {
    assert.equal(s.get(p.id).value.goal, "Respiro");
    assert.equal(s.get(p.id).value.rate, 40);
  }
});

test("lo stesso campo: non si salva, non si perde la prima modifica, e dopo la riapertura si può riscrivere", async () => {
  const { a, open } = await two();
  const p = await addPerson(a, person);
  const b = await open();
  await updatePerson(a, p.id, { ...person, remember: "dal telefono" });
  const again = () => updatePerson(b, p.id, { ...person, goal: "Canto", remember: "dal computer" });
  await assert.rejects(again, (e) => e instanceof StudioError && /altro dispositivo/.test(e.message));
  await assert.rejects(again, StudioError, "premere di nuovo Salva non deve sovrascrivere");
  await a.refresh();
  assert.equal(a.get(p.id).value.remember, "dal telefono");
  await b.refresh();
  assert.equal(b.get(p.id).value.remember, "dal telefono");
  await again();
  assert.equal(b.get(p.id).value.remember, "dal computer");
});

test("avvisi aggiunti da due dispositivi: restano tutti e due", async () => {
  const { a, open } = await two();
  const p = await addPerson(a, person);
  const b = await open();
  await addNotice(a, p.id, "Uno");
  await addNotice(b, p.id, "Due");
  assert.deepEqual(b.get(p.id).value.notices.map((n) => n.text).sort(), ["Due", "Uno"]);
});

test("eliminato altrove: chi salva lo sa; l'aggiornamento lo toglie", async () => {
  const { a, open, backend } = await two();
  const p = await addPerson(a, person);
  const b = await open();
  await deletePerson(a, p.id);
  await assert.rejects(() => updatePerson(b, p.id, { ...person, goal: "x" }), /eliminato da un altro dispositivo/);
  assert.equal(backend.rows.size, 0, "non deve ricomparire");
  assert.equal(await b.refresh(), true);
  assert.equal(b.get(p.id), null);
});

test("eliminare una persona porta via anche gli incontri aggiunti altrove; niente doppioni di persone e profilo", async () => {
  const { a, open, backend } = await two();
  const p = await addPerson(a, person);
  const b = await open();
  await saveMeeting(a, p.id, meeting);
  assert.equal(meetingsOf(b, p.id).length, 0);
  await deletePerson(b, p.id);
  assert.equal(backend.rows.size, 0);

  await addPerson(a, person);
  await assert.rejects(() => addPerson(b, person), /è già tra le persone/);
  const profile = { displayName: "Riccardo", bio: "", email: "", phone: "", shareEmail: false, sharePhone: false };
  await saveProfile(a, profile);
  await saveProfile(b, { ...profile, bio: "Voce" });
  assert.equal(b.list("setting").length, 1);
  await a.refresh();
  assert.equal(profileValue(a).bio, "Voce");
});

test("con un modulo aperto i dati sotto non cambiano, nemmeno se l'aggiornamento era già partito", async () => {
  const { a, open } = await two();
  const p = await addPerson(a, person);
  const b = await open();
  await updatePerson(a, p.id, { ...person, goal: "Nuovo" });
  let free = true;
  b.canRefresh = () => free;
  const running = b.refresh();
  free = false;
  assert.equal(await running, false);
  assert.equal(await b.refresh(), false);
  assert.equal(b.get(p.id).value.goal, "");
  free = true;
  assert.equal(await b.refresh(), true);
  assert.equal(b.get(p.id).value.goal, "Nuovo");
  assert.equal(await b.refresh(), false, "senza novità non ridisegna");
});

test("portale: due dispositivi pubblicano a turno e insieme, e resta il contenuto completo", async () => {
  const { a, open } = await two();
  const p = await addPerson(a, person);
  const server = new LocalPortalServer(new MemoryKV());
  const sa = new Sharing(a, server, "https://studio.example/");
  await sa.enable(p.id);
  const b = await open();
  const sb = new Sharing(b, server, "https://studio.example/");
  await addNotice(a, p.id, "Uno");
  await addNotice(b, p.id, "Due");
  await Promise.all([sa.sync(), sb.sync()]);
  await sa.sync();
  await sb.sync();
  const id = sa.of(p.id).value.shareId;
  assert.equal(await server.currentRev(id), sa.of(p.id).value.rev);
  const before = await server.currentRev(id);
  await sa.sync();
  await sb.sync();
  assert.equal(await server.currentRev(id), before, "a riposo nessuno ripubblica");
});

test("merge: rimosso da una parte e modificato dall'altra è un conflitto", () => {
  const base = { l: [{ id: "1", t: "a" }] };
  assert.equal(merge3(base, { l: [] }, { l: [{ id: "1", t: "b" }] }).ok, false);
  assert.deepEqual(merge3(base, { l: [] }, { l: [{ id: "1", t: "a" }, { id: "2", t: "c" }] }), { ok: true, value: { l: [{ id: "2", t: "c" }] } });
  assert.deepEqual(merge3({ a: 1 }, { a: 1, b: 2 }, { a: 3 }), { ok: true, value: { a: 3, b: 2 } });
  assert.deepEqual(merge3({ a: 1, n: 5 }, { a: 1 }, { a: 2, n: 5 }), { ok: true, value: { a: 2 } });
});
