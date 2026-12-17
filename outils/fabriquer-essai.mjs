// Essai dans le navigateur du site : écrit les deux applications (Prescrire et
// Prescrire BIB) dans docs/essai/ à partir de src/index.html, et met à jour les
// numéros de version affichés sur docs/index.html.
// Utilisation : node outils/fabriquer-essai.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const b64 = f => readFileSync(join(racine, "bib", f)).toString("base64");
let app = readFileSync(join(racine, "src", "index.html"), "utf8");
const version = (app.match(/APP_VERSION="([0-9.]+)"/) || [])[1];
if (!version) throw new Error("src/index.html : APP_VERSION introuvable");

// Dans une page web, pas de dossier fonts/ ni vendor/ : polices et bibliothèques en ligne.
const remplace = (a, b) => { if (!app.includes(a)) throw new Error("introuvable : " + a); app = app.replace(a, b) };
remplace('<link rel="stylesheet" href="fonts/fonts.css">',
  '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@300;400;500;600;700;800&family=Archivo+Narrow:wght@500;600&family=JetBrains+Mono:wght@400;600&display=swap">');
remplace('<script src="vendor/exceljs.min.js"></script>', '<script async src="https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js"></script>');
remplace('<script src="vendor/pdfmake.min.js"></script>', '<script src="https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/pdfmake.min.js" defer></script>');
remplace('<script src="vendor/vfs_fonts.js"></script>', '<script src="https://cdn.jsdelivr.net/npm/pdfmake@0.2.10/build/vfs_fonts.js" defer></script>');
remplace('<script src="vendor/jszip.min.js"></script>', '<script async src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>');

// Prescrire BIB : même code, lancé en mode bibliothèque (comme outils/fabriquer-bib.mjs).
let bib = app.replace("<title>Prescrire</title>", "<title>Prescrire BIB</title>");
const i = bib.indexOf("<body>") + "<body>".length;
if (i < 6) throw new Error("src/index.html : balise <body> introuvable");
bib = bib.slice(0, i) +
  `\n<script>window.PRESCRIRE_MODE="bib";window.BIB_LOGO="data:image/png;base64,${b64("logo_128.png")}";</script>` +
  `\n<link rel="icon" href="data:image/png;base64,${b64("logo_64.png")}">\n` + bib.slice(i);

// Les deux applications sont des fichiers à part (docs/essai/), chargées par
// <iframe src> : la page d'accueil reste légère et rapide pour Google.
// noindex : ces pages d'application ne doivent pas apparaître dans Google.
const noindex = h => h.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex">');
writeFileSync(join(racine, "docs", "essai", "prescrire.html"), noindex(app));
writeFileSync(join(racine, "docs", "essai", "bib.html"), noindex(bib));
const pageF = join(racine, "docs", "index.html");
let page = readFileSync(pageF, "utf8");

// Numéros de version affichés sur le site
page = page.replace(/Prescrire [0-9.]+ — essai dans le navigateur/, `Prescrire ${version} — essai dans le navigateur`)
  .replace(/Version libre [0-9.]+</, `Version libre ${version}<`)
  .replace(/Version [0-9.]+\. Aucune connaissance/, `Version ${version}. Aucune connaissance`)
  .replace(/"softwareVersion": "[0-9.]+"/, `"softwareVersion": "${version}"`);
writeFileSync(pageF, page);
console.log(`docs/index.html : essai en version ${version}`);
