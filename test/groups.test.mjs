import test from "node:test";
import assert from "node:assert/strict";
import { Studio, MemoryBackend } from "../dist/app/store.js";
import { addPerson, addPackage, saveMeeting, deleteMeeting, deletePerson, activePackage, meetingsOf } from "../dist/app/people.js";
import { summary } from "../dist/app/admin.js";
import { appointments, deleteGroup, getGroup, groupMeetings, newGroupId, saveGroup } from "../dist/app/groups.js";
import { buildPackage } from "../dist/app/portal.js";
import { getBook, saveStructure, setWorkData } from "../dist/app/work.js";

const NOW = new Date("2026-11-24T12:00:00");
const mk = async (backend = new MemoryBackend()) => (await Studio.create(backend, "una frase lunga e segreta", 1000)).studio;
const input = (ids, extra = {}) => ({ title: "Coro del martedì", at: "2026-11-10T18:00", minutes: 90, fee: null, note: "", report: "", members: ids.map((personId) => ({ personId, attendance: "none" })), ...extra });
async function three(s) {
  const out = [];
  for (const name of ["Anna", "Bruno", "Carla"]) out.push(await addPerson(s, { name }));
  return out;
}

test("gruppo: ogni partecipante ha il suo incontro e il suo percorso avanza", async () => {
  const s = await mk();
  const [a, b, c] = await three(s);
  await addPackage(s, a.id, { title: "", total: 4, startedAt: "2026-11-01", price: 200 });
  await setWorkData(s, b.id, { city: "", subjects: "", structureId: null, rate: 30, driveUrl: "" });
  const g = newGroupId();
  await saveGroup(s, g, input([a.id, b.id]), NOW);
  assert.equal(getGroup(s, g).members.length, 2);
  assert.equal(activePackage(s, a.id, NOW).progress.done, 1);
  assert.equal(meetingsOf(s, c.id).length, 0);
  assert.equal(summary(getBook(s), NOW).registered, 80); // 50 dal percorso di Anna + 30 di tariffa
  assert.equal(appointments(s.list("meeting")).length, 1);
});

test("gruppo: con la quota a testa i percorsi non si toccano, anche se è gratuito", async () => {
  const s = await mk();
  const [a, b] = await three(s);
  await addPackage(s, a.id, { title: "", total: 4, startedAt: "2026-11-01", price: 200 });
  await setWorkData(s, b.id, { city: "", subjects: "", structureId: null, rate: 30, driveUrl: "" });
  const g = newGroupId();
  await saveGroup(s, g, input([a.id, b.id], { fee: 15 }), NOW);
  assert.equal(activePackage(s, a.id, NOW).progress.done, 0);
  assert.equal(summary(getBook(s), NOW).registered, 30);
  await saveGroup(s, g, input([a.id, b.id], { fee: 0 }), NOW);
  assert.equal(summary(getBook(s), NOW).registered, 0);
  await saveGroup(s, g, input([a.id, b.id]), NOW); // dalla quota al percorso
  assert.equal(activePackage(s, a.id, NOW).progress.done, 1);
});

test("gruppo in una struttura: la struttura paga una volta sola", async () => {
  for (const [mode, expected] of [["per_meeting", 40], ["per_hour", 60], ["per_month", 40]]) {
    const s = await mk();
    const [a, b, c] = await three(s);
    const st = await saveStructure(s, { name: "Scuola", mode, amount: 40, minutes: 60 });
    for (const p of [a, b]) await setWorkData(s, p.id, { city: "", subjects: "", structureId: st.id, rate: 0, driveUrl: "" });
    await setWorkData(s, c.id, { city: "", subjects: "", structureId: null, rate: 10, driveUrl: "" });
    const g = newGroupId();
    const i = input([a.id, b.id, c.id]);
    i.members[0].attendance = "absent_unpaid"; // basta che ne resti una
    await saveGroup(s, g, i, NOW);
    assert.equal(summary(getBook(s), NOW).registered, expected + 10, mode);
  }
});

test("gruppo: presenze e note personali restano di ognuno quando il gruppo cambia", async () => {
  const s = await mk();
  const [a, b, c] = await three(s);
  const g = newGroupId();
  await saveGroup(s, g, input([a.id, b.id]), NOW);
  const ma = meetingsOf(s, a.id)[0];
  await saveMeeting(s, a.id, { at: "2030-01-01T10:00", attendance: "present", privateNote: "solo mia", sharedReport: "brava", packageId: null }, ma.id);
  assert.equal(s.get(ma.id).value.at, "2026-11-10T18:00"); // la data è del gruppo
  assert.equal(s.get(ma.id).value.groupId, g);
  await saveGroup(s, g, { ...input([a.id, c.id], { at: "2026-11-11T18:00", note: "nota gruppo" }), members: [{ personId: a.id, attendance: "present" }, { personId: c.id, attendance: "none" }] }, NOW);
  const v = s.get(ma.id).value;
  assert.deepEqual([v.at, v.attendance, v.privateNote, v.sharedReport, v.groupNote], ["2026-11-11T18:00", "present", "solo mia", "brava", "nota gruppo"]);
  assert.equal(meetingsOf(s, b.id).length, 0);
  assert.deepEqual(getGroup(s, g).members.map((m) => m.person.value.name), ["Anna", "Carla"]);
});

test("gruppo: nel portale nessuno vede gli altri, il nome del gruppo o le note", async () => {
  const s = await mk();
  const [a, b, c] = await three(s);
  const g = newGroupId();
  await saveGroup(s, g, input([a.id, b.id, c.id], { title: "TITOLO-RISERVATO", note: "NOTA-RISERVATA", report: "Scale e respiro", fee: 17 }), NOW);
  const mb = meetingsOf(s, b.id)[0];
  await saveMeeting(s, b.id, { at: mb.value.at, attendance: "present", privateNote: "PRIVATA-BRUNO", sharedReport: "PERSONALE-BRUNO", packageId: null }, mb.id);
  const forAnna = JSON.stringify(buildPackage(s, a.id, NOW));
  for (const x of ["Bruno", "Carla", "BRUNO", "RISERVAT", g, "17"]) assert.ok(!forAnna.includes(x), x);
  assert.equal(buildPackage(s, a.id, NOW).history[0].report, "Scale e respiro");
  assert.equal(buildPackage(s, b.id, NOW).history[0].report, "Scale e respiro\n\nPERSONALE-BRUNO");
});

test("gruppo: controlli, eliminazione e persona tolta", async () => {
  const s = await mk();
  const [a, b, c] = await three(s);
  const g = newGroupId();
  await assert.rejects(saveGroup(s, g, input([a.id]), NOW), /almeno due/);
  await assert.rejects(saveGroup(s, g, input([a.id, a.id]), NOW), /almeno due/);
  await assert.rejects(saveGroup(s, g, input([a.id, "manca"]), NOW), /non c'è più/);
  await assert.rejects(saveGroup(s, g, input([a.id, b.id], { fee: -1 }), NOW), /quota/);
  await assert.rejects(saveGroup(s, g, input([a.id, b.id], { at: "" }), NOW), /Data/);
  assert.equal(s.list("meeting").length, 0);
  await saveGroup(s, g, input([a.id, b.id, c.id]), NOW);
  await deletePerson(s, a.id);
  await deleteMeeting(s, meetingsOf(s, b.id)[0].id);
  assert.deepEqual(getGroup(s, g).members.map((m) => m.person.value.name), ["Carla"]);
  await deleteGroup(s, g);
  assert.equal(groupMeetings(s, g).length, 0);
  assert.equal(getGroup(s, g), null);
});

test("gruppo: se la rete cade a metà, riprovare lo completa senza doppioni", async () => {
  const backend = new MemoryBackend();
  const s = await mk(backend);
  const [a, b, c] = await three(s);
  const put = backend.put.bind(backend);
  let n = 0;
  backend.put = async (...x) => { if (++n === 2) throw new Error("rete"); return put(...x); };
  const g = newGroupId();
  await assert.rejects(saveGroup(s, g, input([a.id, b.id, c.id]), NOW), /rete/);
  await saveGroup(s, g, input([a.id, b.id, c.id]), NOW);
  assert.equal(s.list("meeting").length, 3);
});
