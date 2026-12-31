// Incontri di gruppo. Nessun accesso al DOM.
//
// Un incontro di gruppo è fatto di un incontro per ogni partecipante, uniti dallo stesso `groupId`.
// Così presenze, percorsi, compensi, cancellazioni e portale seguono le regole di sempre,
// e nel portale di una persona non può finire nulla che riguardi le altre.
// I dati del gruppo (nome, data, note comuni) sono ripetuti su ogni incontro e si cambiano solo da qui.

import { type Attendance, type Entity, type Meeting, type Person } from "./model.js";
import { sameValue } from "./merge.js";
import { activePackage } from "./people.js";
import { Studio, StudioError } from "./store.js";

export const MAX_GROUP = 60;
export const GROUP_TITLE = "Incontro di gruppo";

export const newGroupId = (): string => globalThis.crypto.randomUUID();

export interface GroupInput {
  title: string;
  /** AAAA-MM-GGTHH:MM */
  at: string;
  minutes?: number;
  /** Quota a testa. `null`: l'incontro conta nel percorso di ognuno (o vale la tariffa della scheda). */
  fee: number | null;
  /** Solo per chi insegna. */
  note: string;
  /** Lo legge ogni partecipante nel suo portale. */
  report: string;
  members: { personId: string; attendance: Attendance }[];
}

export interface GroupView {
  id: string;
  title: string;
  at: string;
  minutes: number | undefined;
  fee: number | null;
  note: string;
  report: string;
  members: { person: Entity<Person>; meeting: Entity<Meeting> }[];
}

export function groupMeetings(studio: Studio, groupId: string): Entity<Meeting>[] {
  return studio.list<Meeting>("meeting").filter((m) => m.value.groupId === groupId);
}

export function getGroup(studio: Studio, groupId: string): GroupView | null {
  const members = groupMeetings(studio, groupId)
    .map((meeting) => ({ meeting, person: studio.get<Person>(meeting.value.personId) }))
    .filter((x): x is { meeting: Entity<Meeting>; person: Entity<Person> } => x.person !== null)
    .sort((a, b) => a.person.value.name.localeCompare(b.person.value.name, "it"));
  const v = members[0]?.meeting.value;
  if (!v) return null;
  return {
    id: groupId,
    title: v.groupTitle || GROUP_TITLE,
    at: v.at,
    minutes: v.minutes,
    fee: v.fee ?? null,
    note: v.groupNote ?? "",
    report: v.groupReport ?? "",
    members,
  };
}

/**
 * Crea o aggiorna. L'identificativo lo decide chi chiama: se il salvataggio si interrompe a metà
 * (rete caduta), riprovare completa lo stesso gruppo invece di crearne un altro.
 */
export async function saveGroup(studio: Studio, groupId: string, input: GroupInput, now = new Date()): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.at)) throw new StudioError("Data o ora non valide.");
  if (input.fee !== null && (!Number.isFinite(input.fee) || input.fee < 0 || input.fee > 10000)) throw new StudioError("La quota non è valida.");
  if (input.minutes !== undefined && (!Number.isFinite(input.minutes) || input.minutes < 15 || input.minutes > 480)) throw new StudioError("La durata deve essere tra 15 e 480 minuti.");
  const members = new Map(input.members.map((m) => [m.personId, m] as const));
  const before = new Map(groupMeetings(studio, groupId).map((m) => [m.value.personId, m] as const));
  if (members.size === 0 || (before.size === 0 && members.size < 2)) throw new StudioError("Scegli almeno due persone.");
  if (members.size > MAX_GROUP) throw new StudioError(`Al massimo ${MAX_GROUP} persone per gruppo.`);
  for (const id of members.keys()) if (!studio.get<Person>(id)) throw new StudioError("Una delle persone scelte non c'è più. Chiudi e riapri.");

  for (const m of members.values()) {
    const prev = before.get(m.personId);
    // Il percorso si sceglie quando la persona entra nel gruppo, o quando si passa dalla quota al percorso.
    const keep = prev && prev.value.fee === undefined;
    const packageId = input.fee !== null ? null : keep ? prev.value.packageId : (activePackage(studio, m.personId, now)?.pkg.id ?? null);
    const value: Meeting = {
      personId: m.personId,
      packageId,
      at: input.at,
      attendance: m.attendance,
      privateNote: prev?.value.privateNote ?? "",
      sharedReport: prev?.value.sharedReport ?? "",
      ...(input.minutes ? { minutes: Math.round(input.minutes) } : {}),
      groupId,
      groupTitle: input.title.trim() || GROUP_TITLE,
      groupNote: input.note,
      groupReport: input.report,
      ...(input.fee !== null ? { fee: input.fee } : {}),
    };
    if (prev && sameValue(prev.value, value)) continue;
    await studio.save<Meeting>("meeting", value, prev?.id);
  }
  const gone = [...before.values()].filter((m) => !members.has(m.value.personId)).map((m) => m.id);
  if (gone.length) await studio.remove(...gone);
}

export async function deleteGroup(studio: Studio, groupId: string): Promise<void> {
  await studio.refresh(true); // anche chi è stato aggiunto da un altro dispositivo
  await studio.remove(...groupMeetings(studio, groupId).map((m) => m.id));
}

/** Un elemento per appuntamento: chi partecipa a un gruppo non lo moltiplica. */
export function appointments(meetings: Entity<Meeting>[]): Entity<Meeting>[] {
  const seen = new Set<string>();
  return meetings.filter((m) => {
    const g = m.value.groupId;
    if (!g) return true;
    if (seen.has(g)) return false;
    seen.add(g);
    return true;
  });
}
