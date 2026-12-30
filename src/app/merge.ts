// Due dispositivi hanno modificato lo stesso elemento: si parte dalla versione comune (base)
// e si uniscono le due modifiche. Dove hanno cambiato la stessa cosa in modo diverso non si sceglie:
// si segnala, e chi scrive decide.

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Uguaglianza sul contenuto, senza badare all'ordine delle chiavi. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => sameValue(a[k], b[k]));
  }
  return false;
}

type WithId = { id: string };
const isIdList = (v: unknown): v is WithId[] => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === "string");

/** Elenchi di voci con un id (avvisi, materiali): si uniscono aggiunte e rimozioni. */
function mergeLists(base: WithId[], mine: WithId[], theirs: WithId[]): WithId[] | null {
  const b = new Map(base.map((x) => [x.id, x]));
  const m = new Map(mine.map((x) => [x.id, x]));
  const t = new Map(theirs.map((x) => [x.id, x]));
  const out: WithId[] = [];
  for (const id of new Set([...mine, ...theirs].map((x) => x.id))) {
    const inBase = b.get(id);
    const x = m.get(id);
    const y = t.get(id);
    if (x && y) {
      if (sameValue(x, y) || sameValue(y, inBase)) out.push(x);
      else if (sameValue(x, inBase)) out.push(y);
      else return null;
    } else {
      const only = (x ?? y)!;
      if (!inBase) out.push(only); // aggiunto da una parte
      else if (!sameValue(only, inBase)) return null; // tolto di qua, modificato di là
    }
  }
  return out;
}

export type Merge = { ok: true; value: unknown } | { ok: false; fields: string[] };

export function merge3(base: unknown, mine: unknown, theirs: unknown): Merge {
  if (sameValue(mine, theirs) || sameValue(theirs, base)) return { ok: true, value: mine };
  if (sameValue(mine, base)) return { ok: true, value: theirs };
  if (!isObj(base) || !isObj(mine) || !isObj(theirs)) return { ok: false, fields: [] };
  const value: Obj = {};
  const fields: string[] = [];
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(base)])) {
    const b = base[k];
    const m = mine[k];
    const t = theirs[k];
    let v: unknown;
    if (sameValue(m, t) || sameValue(t, b)) v = m;
    else if (sameValue(m, b)) v = t;
    else {
      const list = isIdList(m) && isIdList(t) && (b === undefined || isIdList(b)) ? mergeLists(b ?? [], m, t) : null;
      if (!list) {
        fields.push(k);
        continue;
      }
      v = list;
    }
    if (v !== undefined) value[k] = v;
  }
  return fields.length ? { ok: false, fields } : { ok: true, value };
}
