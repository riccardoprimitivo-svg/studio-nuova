// Prepara la cartella "public" da pubblicare: pagine di web/ e codice compilato in dist/.
import { cp, rm, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const out = join(root, "public");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(join(root, "web"), out, { recursive: true });
await cp(join(root, "dist"), join(out, "dist"), { recursive: true, filter: (s) => !s.endsWith(".d.ts") });

// Pagina pubblica con i tre testi legali: si può leggere prima di iscriversi, stampare e salvare.
const { documents } = await import("../dist/app/legal.js");
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const docs = documents();
await writeFile(
  join(out, "testi.html"),
  `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Studio. Condizioni, privacy e dati</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
<main class="legal-page">
<div class="logo">Studio<span>.</span></div>
<nav aria-label="Testi">${docs.map((d) => `<a href="#${d.key}">${esc(d.title)}</a>`).join("")}</nav>
${docs
  .map(
    (d) => `<section id="${d.key}">
<h1>${esc(d.title)}</h1>
<p class="muted">Versione del ${d.version.split("-").reverse().join("/")}. ${esc(d.summary)}</p>
${d.sections.map((x) => `<h2>${esc(x.title)}</h2>\n${x.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("\n")}`).join("\n")}
</section>`,
  )
  .join("\n")}
</main>
</body>
</html>
`,
);
console.log("public/ pronta");
