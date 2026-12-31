// Modulo per creare e modificare un incontro di gruppo.

import { euroInput, field, h, nextFullHour, openSheet, toast } from "./dom.js";
import { deleteGroup, getGroup, GROUP_TITLE, newGroupId, saveGroup } from "./groups.js";
import { ATTENDANCE_LABEL, nameKey, type Attendance, type Person } from "./model.js";
import type { Studio } from "./store.js";

export function openGroupForm(studio: Studio, groupId?: string): void {
  const g = groupId ? getGroup(studio, groupId) : null;
  if (groupId && !g) return toast("Questo incontro di gruppo non c'è più.");
  const id = groupId ?? newGroupId();
  const now = new Date();

  const title = h("input", { type: "text", value: g?.title ?? "", placeholder: GROUP_TITLE, autocomplete: "off" });
  const at = h("input", { type: "datetime-local", required: true, value: g?.at ?? nextFullHour(now) });
  const minutes = h("input", { type: "number", min: 15, max: 480, step: 5, inputmode: "numeric", value: String(g?.minutes ?? 60) });

  const pay = h(
    "select",
    null,
    h("option", { value: "path", selected: (g?.fee ?? null) === null }, "Conta nel percorso di ognuno"),
    h("option", { value: "fee", selected: (g?.fee ?? null) !== null }, "Quota a testa"),
  );
  const fee = h("input", { type: "text", inputmode: "decimal", value: g?.fee != null ? String(g.fee).replace(".", ",") : "" });
  const feeField = field("Quota a testa (€)", fee, "Non tocca i percorsi. Scrivi 0 se è gratuito.");
  const syncPay = () => { feeField.hidden = pay.value !== "fee"; };
  pay.addEventListener("change", syncPay);
  syncPay();

  const inside = new Map(g?.members.map((m) => [m.person.id, m.meeting.value.attendance] as const) ?? []);
  const rows = studio
    .list<Person>("person")
    .sort((a, b) => a.value.name.localeCompare(b.value.name, "it"))
    .map((p) => {
      const check = h("input", { type: "checkbox", checked: inside.has(p.id) });
      const att = h(
        "select",
        { "aria-label": `Presenza di ${p.value.name}` },
        ...(Object.keys(ATTENDANCE_LABEL) as Attendance[]).map((k) => h("option", { value: k, selected: (inside.get(p.id) ?? "none") === k }, ATTENDANCE_LABEL[k])),
      );
      const el = h("li", { class: "member" }, h("label", { class: "check" }, check, h("span", null, p.value.name)), att);
      check.addEventListener("change", () => sync());
      return { id: p.id, key: nameKey(p.value.name), check, att, el };
    });

  const count = h("span", { class: "field-hint", role: "status" });
  const past = () => !!at.value && new Date(at.value).getTime() <= Date.now();
  const search = h("input", { type: "text", placeholder: "Cerca un nome", "aria-label": "Cerca un nome", autocomplete: "off" });
  function sync() {
    const q = nameKey(search.value);
    for (const r of rows) {
      r.el.hidden = !!q && !r.key.includes(q);
      r.att.hidden = !(r.check.checked && past()); // la presenza si indica a incontro avvenuto
    }
    const n = rows.filter((r) => r.check.checked).length;
    count.textContent = n === 1 ? "1 persona scelta" : `${n} persone scelte`;
  }
  at.addEventListener("input", sync);
  search.addEventListener("input", sync);
  search.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  const allPresent = h("button", { type: "button", class: "btn btn-quiet btn-sm", onclick: () => { for (const r of rows) if (r.check.checked && r.att.value === "none") r.att.value = "present"; } }, "Segna tutti presenti");
  allPresent.hidden = !past();
  at.addEventListener("input", () => { allPresent.hidden = !past(); });

  const note = h("textarea", { rows: 3, value: g?.note ?? "" });
  const report = h("textarea", { rows: 3, value: g?.report ?? "" });
  sync();

  const members = h(
    "fieldset",
    { class: "members" },
    h("legend", { class: "field-label" }, "Persone"),
    rows.length > 8 ? search : null,
    h("ul", { class: "member-list" }, ...rows.map((r) => r.el)),
    h("div", { class: "row row-wrap" }, count, allPresent),
    g ? h("span", { class: "field-hint" }, "Se togli una persona, si cancellano anche le note scritte per lei su questo incontro.") : null,
  );

  const reportField = field("Resoconto per tutti", report, "Lo legge ogni partecipante nel suo portale: non scrivere nomi. Quello personale si scrive dalla scheda.");
  const sheet = openSheet({
    title: g ? "Incontro di gruppo" : "Nuovo incontro di gruppo",
    submitLabel: g ? "Salva" : "Fissa",
    body: [
      field("Nome del gruppo", title, "Lo vedi solo tu."),
      field("Data e ora", at),
      field("Durata (minuti)", minutes),
      members,
      field("Compenso", pay, "Per chi segui dentro una struttura vale il compenso della struttura, una volta sola per tutto il gruppo."),
      feeField,
      field("Nota privata sul gruppo", note, "Solo per te."),
      reportField,
    ],
    onSubmit: async () => {
      const byFee = pay.value === "fee";
      if (byFee && !fee.value.trim()) throw new Error("Scrivi la quota a testa, oppure 0.");
      await saveGroup(studio, id, {
        title: title.value,
        at: at.value,
        minutes: Number(minutes.value),
        fee: byFee ? euroInput(fee.value) : null,
        note: note.value,
        report: report.value,
        members: rows.filter((r) => r.check.checked).map((r) => ({ personId: r.id, attendance: past() ? (r.att.value as Attendance) : "none" })),
      });
    },
  });
  if (g) {
    reportField.after(
      h(
        "button",
        {
          type: "button",
          class: "btn btn-danger-quiet btn-sm",
          onclick: () => {
            openSheet({
              title: "Eliminare l'incontro di gruppo?",
              danger: true,
              submitLabel: "Elimina",
              body: [h("p", null, "Sparisce per tutte le persone, con presenze e note. Non si può annullare.")],
              onSubmit: async () => {
                await deleteGroup(studio, id);
                sheet.close();
              },
            });
          },
        },
        "Elimina per tutti",
      ),
    );
  }
}
