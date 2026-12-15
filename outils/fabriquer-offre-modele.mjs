// Prescrire Offre : prépare la page de l'entreprise (offre/modele.html) pour l'application.
// Les polices Archivo et le logo y sont intégrés ; il ne reste que __AO__ (les données de
// l'appel d'offres) et __TITRE__, remplis par Prescrire au moment de Publier.
// Le résultat est un script, chargé à la demande, qui marche aussi hors ligne et en file://.
// Écrit src/vendor/offre-modele.js (application) et docs/vendor/offre-modele.js (essai du site).
// Utilisation : node outils/fabriquer-offre-modele.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const lire = f => readFileSync(join(racine, f));
let html = lire("offre/modele.html").toString("utf8");
const remplace = (a, b) => { if (!html.includes(a)) throw new Error("offre/modele.html : " + a + " introuvable"); html = html.split(a).join(b) };
const polices = lire("src/fonts/fonts.css").toString("utf8").replace(/url\("([^"]+)"\)/g, (m, f) => `url("data:font/woff2;base64,${lire("src/fonts/" + f).toString("base64")}")`);
remplace("/*__POLICES__*/", polices);
remplace("__LOGO__", "data:image/png;base64," + lire("offre/logo-offre.png").toString("base64"));
if (!html.includes("__AO__") || !html.includes("__TITRE__")) throw new Error("offre/modele.html : __AO__ ou __TITRE__ manquant");
const js = "/* Prescrire Offre : modèle de la page de l'entreprise, produit par outils/fabriquer-offre-modele.mjs à partir de offre/modele.html. Ne pas modifier à la main. */\n" +
  "window.PRESCRIRE_OFFRE_MODELE=" + JSON.stringify(html).replace(/<\/script/gi, "<\\/script") + ";\n";
for (const d of ["src/vendor", "docs/vendor"]) { mkdirSync(join(racine, d), { recursive: true }); writeFileSync(join(racine, d, "offre-modele.js"), js) }
console.log(`offre-modele.js prêt (${Math.round(js.length / 1024)} Ko)`);
