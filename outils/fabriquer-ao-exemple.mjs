// Fabrique un dossier de consultation d'exemple pour Prescrire Offre :
// offre/modele.html + un appel d'offres fictif + deux pièces PDF
// → offre/exemple/AO Maison de ville.html, le fichier tel que le reçoit une entreprise.
// Plus tard, Prescrire fera la même chose depuis le projet ouvert (Publier › Dossier de consultation).
// Utilisation : node outils/fabriquer-ao-exemple.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const lire = f => readFileSync(join(racine, f));

/* ---------- PDF minimal (texte et traits), sans bibliothèque ---------- */
// Encodage WinAnsi pour les accents français ; une page = une liste de commandes.
const WIN = { "€": 0x80, "’": 0x92, "œ": 0x9c, "Œ": 0x8c, "…": 0x85, "–": 0x96, "—": 0x97, "«": 0xab, "»": 0xbb, " ": 0xa0 };
const enc = s => Buffer.from([...s].map(c => WIN[c] ?? (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 0x3f)));
const pstr = s => Buffer.concat([Buffer.from("("), Buffer.from(enc(s).toString("latin1").replace(/[\\()]/g, m => "\\" + m), "latin1"), Buffer.from(")")]);
function pdf(pages, w = 595, h = 842) {
  const objs = [];
  const add = b => { objs.push(b); return objs.length };
  const font = add(Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
  const bold = add(Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
  const pagesId = objs.length + 1 + pages.length * 2;
  const kids = [];
  pages.forEach(cmds => {
    const parts = cmds.map(c => {
      if (c.t != null) return Buffer.concat([Buffer.from(`BT /${c.b ? "F2" : "F1"} ${c.s || 10} Tf ${c.x} ${h - c.y} Td `), pstr(c.t), Buffer.from(" Tj ET\n")]);
      if (c.rect) return Buffer.from(`${c.lw || 1} w ${c.rect.join(" ")} re S\n`);
      if (c.line) return Buffer.from(`${c.lw || .6} w ${c.line[0]} ${h - c.line[1]} m ${c.line[2]} ${h - c.line[3]} l S\n`);
      return Buffer.alloc(0);
    });
    const body = Buffer.concat(parts);
    const cs = add(Buffer.concat([Buffer.from(`<< /Length ${body.length} >>\nstream\n`), body, Buffer.from("\nendstream")]));
    kids.push(add(Buffer.from(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${cs} 0 R >>`)));
  });
  add(Buffer.from(`<< /Type /Pages /Kids [${kids.map(k => k + " 0 R").join(" ")}] /Count ${kids.length} >>`));
  const cat = add(Buffer.from(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`));
  const out = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")], offs = [];
  let pos = out[0].length;
  objs.forEach((b, i) => { offs.push(pos); const o = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), b, Buffer.from("\nendobj\n")]); out.push(o); pos += o.length });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") +
    `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  out.push(Buffer.from(xref));
  return Buffer.concat(out);
}
// Texte courant découpé en lignes, avec saut de page automatique
function document(titre, blocs) {
  const pages = [[]]; let y = 70; const p = () => pages[pages.length - 1];
  const ligne = (t, o = {}) => { if (y > 790) { pages.push([]); y = 70 } p().push({ x: o.x || 60, y, t, s: o.s || 10, b: o.b }); y += o.lh || 14 };
  const couper = (t, n) => { const m = []; let l = ""; t.split(" ").forEach(w => { if ((l + " " + w).trim().length > n) { m.push(l.trim()); l = w } else l += " " + w }); if (l.trim()) m.push(l.trim()); return m };
  p().push({ x: 60, y: 40, t: "EXEMPLE — document fictif produit pour tester Prescrire Offre", s: 8 });
  ligne(titre, { s: 16, b: true, lh: 26 });
  blocs.forEach(([h, t]) => { if (h) { y += 6; ligne(h, { b: true, s: 11, lh: 17 }) } couper(t, 95).forEach(l => ligne(l)) });
  pages.forEach((pg, i) => pg.push({ x: 500, y: 815, t: `Page ${i + 1} / ${pages.length}`, s: 8 }));
  return pdf(pages);
}

const contrat = document("Contrat de travaux prévisionnel", [
  [null, "Réhabilitation d'une maison de ville — dossier de consultation des entreprises, indice A."],
  ["Article 1 — Objet", "Le présent contrat a pour objet l'exécution des travaux du ou des lots attribués à l'entreprise, tels que décrits au CCTP et chiffrés dans la DPGF jointe à son offre."],
  ["Article 2 — Parties", "Maître d'ouvrage : [NOM DU MAÎTRE D'OUVRAGE]. Maître d'œuvre : [NOM DE L'AGENCE]. Entreprise : celle qui remet l'offre, identifiée dans le fichier de son offre."],
  ["Article 3 — Pièces contractuelles", "Par ordre de priorité : le présent contrat, le CCTP, la DPGF complétée par l'entreprise, les plans, le planning des travaux."],
  ["Article 4 — Prix", "Les travaux sont traités à prix global et forfaitaire, établi sur la base de la DPGF. Les quantités sont données à titre indicatif : il appartient à l'entreprise de les vérifier et de signaler tout écart avant la remise de son offre."],
  ["Article 5 — Délais", "Le délai d'exécution est fixé dans le planning général. Il court à compter de l'ordre de service de démarrage des travaux."],
  ["Article 6 — Pénalités de retard", "En cas de retard imputable à l'entreprise, une pénalité égale à 1/1000 du montant du marché par jour calendaire de retard pourra être appliquée, dans la limite de 5 % du montant du marché."],
  ["Article 7 — Retenue de garantie", "Une retenue de garantie de 5 % est prélevée sur chaque acompte, conformément à la loi du 16 juillet 1971. Elle peut être remplacée par une caution bancaire."],
  ["Article 8 — Assurances", "L'entreprise justifie, avant tout commencement des travaux, de ses assurances de responsabilité civile et de responsabilité décennale couvrant les travaux du marché."],
  ["Article 9 — Réception", "La réception est prononcée à l'achèvement des travaux, avec ou sans réserves, en présence du maître d'ouvrage, du maître d'œuvre et de l'entreprise."],
  ["", "Fait en deux exemplaires. Signatures précédées de la mention « lu et approuvé »."]
]);

// Plan de rez-de-chaussée très simplifié (A4 paysage)
const plan = pdf([[
  { x: 40, y: 40, t: "EXEMPLE — plan fictif produit pour tester Prescrire Offre", s: 8 },
  { x: 40, y: 64, t: "Plan du rez-de-chaussée — état projeté", s: 14, b: true },
  { rect: [80, 120, 520, 300], lw: 3 },
  { line: [380, 122, 380, 422] }, { line: [380, 300, 600, 300] }, { line: [82, 300, 230, 300] }, { line: [230, 300, 230, 422] },
  { x: 180, y: 220, t: "Séjour", s: 12, b: true }, { x: 470, y: 220, t: "Cuisine", s: 12, b: true },
  { x: 120, y: 370, t: "Entrée", s: 11 }, { x: 290, y: 370, t: "WC", s: 11 }, { x: 470, y: 370, t: "Cellier", s: 11 },
  { line: [150, 422, 290, 422], lw: 5 }, { x: 160, y: 440, t: "Porte-fenêtre 03.2 (× 2)", s: 9 },
  { x: 80, y: 470, t: "Échelle indicative · cotes à relever sur place", s: 8 }
]], 842, 595);

/* ---------- appel d'offres d'exemple ---------- */
const it = (id, nr, nom, u, qte, desc, loc, o = {}) => ({ id, nr, nom, u, qte, desc, loc, tva: 20, pse: !!o.pse });
const ao = {
  format: "prescrire-ao", version: 1, id: "exemple-maison-de-ville-A",
  fichier: "AO Maison de ville",
  projet: {
    nom: "Réhabilitation d'une maison de ville", adresse: "[ADRESSE DU CHANTIER]",
    moa: "[NOM DU MAÎTRE D'OUVRAGE]", moe: "[NOM DE L'AGENCE]", email: "",
    phase: "DCE", indice: "A", publie: "2026-12-10", remise: "2027-01-15T12:00:00"
  },
  lots: [
    { id: "L01", nr: "01", nom: "Démolition – Dépose", dtu: "", clauses: "Protection des existants conservés pendant toute la durée des travaux. Évacuation des gravats en décharge agréée, bordereaux de suivi remis au maître d'œuvre.", items: [
      it("a011", "01.1", "Protection des ouvrages conservés", "ens", 1, "Protection des sols, escaliers et menuiseries conservés par polyane et panneaux, entretien et dépose en fin de chantier.", "Toutes pièces"),
      it("a012", "01.2", "Dépose de cloison en carreaux de plâtre", "m²", 18, "Démolition soignée de cloisons non porteuses, y compris huisseries, évacuation.", "Cuisine (RDC)"),
      it("a013", "01.3", "Dépose de revêtement de sol collé", "m²", 42, "Dépose de revêtement souple et ragréage de reprise des défauts du support.", "Séjour, Entrée (RDC)"),
      it("a014", "01.4", "Benne 10 m³ et évacuation", "U", 2, "Location, rotation et évacuation de benne, droits de décharge compris.", "Extérieur") ] },
    { id: "L02", nr: "02", nom: "Gros œuvre – Maçonnerie", dtu: "NF DTU 20.1 · NF DTU 26.2", clauses: "Étaiement provisoire à la charge du présent lot. Note de calcul des linteaux soumise au maître d'œuvre avant exécution.", items: [
      it("a021", "02.1", "Ouverture en mur porteur avec linteau", "U", 1, "Création d'une baie de 2,40 m dans mur en moellons, linteau métallique sur appuis béton, étaiement et reprise des tableaux.", "Séjour (RDC)"),
      it("a022", "02.2", "Chape de ravoirage", "m²", 42, "Chape ciment de 5 cm moyen, dressée à la règle, prête à recevoir un revêtement collé.", "Séjour, Entrée (RDC)") ] },
    { id: "L03", nr: "03", nom: "Menuiseries extérieures", dtu: "NF DTU 36.5 · NF DTU 34.4 · NF DTU 40.21", clauses: "Relevé des cotes sur place avant fabrication. Plans d'atelier et échantillons de teinte soumis au maître d'œuvre. Calfeutrement, habillages et réglages compris.", items: [
      it("a031", "03.1", "Fenêtre PVC double vitrage", "U", 6, "Fenêtre PVC blanc deux vantaux, double vitrage 4/16/4 à isolation renforcée, Uw ≤ 1,3 W/m².K, entrée d'air hygroréglable.", "Chambre 1, Chambre 2, Cuisine (RDC)"),
      it("a032", "03.2", "Porte-fenêtre aluminium 2 vantaux", "U", 2, "Porte-fenêtre aluminium à rupture de pont thermique, laquage RAL au choix de l'architecte, seuil PMR, double vitrage sécurité.\nFinition : laquage RAL 7022 gris terre d'ombre, sablé.", "Séjour (RDC)"),
      it("a033", "03.3", "Volet roulant électrique", "U", 8, "Volet roulant à lames aluminium, coffre intérieur, manœuvre électrique filaire avec inverseur.", "Toutes pièces"),
      it("a034", "03.4", "Fenêtre de toit", "U", 2, "Fenêtre de toit à rotation 78 × 98, raccord d'étanchéité pour tuiles, store occultant.", "Combles", { pse: true }) ] },
    { id: "L04", nr: "04", nom: "Plâtrerie – Isolation", dtu: "NF DTU 25.41 · NF DTU 25.42", clauses: "Joints et bandes compris, finition prête à peindre. Plaques hydrofuges dans les pièces humides.", items: [
      it("a041", "04.1", "Cloison plaque de plâtre 72/48", "m²", 26, "Cloison sur ossature métallique, deux plaques BA13, isolant laine minérale 45 mm.", "R+1"),
      it("a042", "04.2", "Doublage isolant thermique", "m²", 64, "Complexe de doublage polystyrène graphité 100 + 10, R ≥ 3,15 m².K/W, collé sur murs extérieurs.", "Toutes pièces"),
      it("a043", "04.3", "Faux plafond plaque de plâtre", "m²", 38, "Plafond sur ossature suspendue, plaque BA13, isolant laine de verre 200 mm sous combles.", "R+1") ] },
    { id: "L05", nr: "05", nom: "Électricité", dtu: "NF C 15-100", clauses: "Attestation Consuel à la charge du présent lot. Schémas de l'installation remis à la réception.", items: [
      it("a051", "05.1", "Tableau électrique", "U", 1, "Tableau trois rangées, disjoncteurs différentiels 30 mA, repérage des circuits.", "Entrée (RDC)"),
      it("a052", "05.2", "Point lumineux", "U", 14, "Point lumineux en plafond, commande simple allumage ou va-et-vient, appareillage blanc.", "Toutes pièces"),
      it("a053", "05.3", "Prise de courant 16 A", "U", 32, "Prise 2P+T encastrée, appareillage blanc.", "Toutes pièces") ] },
    { id: "L06", nr: "06", nom: "Peinture", dtu: "NF DTU 59.1", clauses: "Teintes au choix de l'architecte sur échantillons. Protection des ouvrages finis.", items: [
      it("a061", "06.1", "Peinture murs, finition velours", "m²", 210, "Impression et deux couches de peinture acrylique velours, préparation des supports comprise.", "Toutes pièces"),
      it("a062", "06.2", "Peinture plafonds, finition mate", "m²", 96, "Impression et deux couches de peinture acrylique mate.", "Toutes pièces") ] }
  ],
  pieces: [
    { nom: "Contrat de travaux prévisionnel", info: "PDF · indice A", fichier: "Contrat de travaux prévisionnel.pdf", type: "application/pdf", data: contrat.toString("base64") },
    { nom: "Plan du rez-de-chaussée", info: "PDF · 1 planche A4", fichier: "Plan RDC.pdf", type: "application/pdf", data: plan.toString("base64") }
  ]
};

/* ---------- assemblage ---------- */
const json = JSON.stringify(ao).replace(/</g, "\\u003c");
const logo = "data:image/png;base64," + lire("offre/logo-offre.png").toString("base64");
let html = lire("offre/modele.html").toString("utf8");
const remplace = (a, b) => { if (!html.includes(a)) throw new Error("offre/modele.html : " + a + " introuvable"); html = html.split(a).join(b) };
remplace("__AO__", json);
// Polices Archivo intégrées : le fichier garde l'identité de Prescrire hors connexion
const polices = lire("src/fonts/fonts.css").toString("utf8").replace(/url\("([^"]+)"\)/g, (m, f) => `url("data:font/woff2;base64,${lire("src/fonts/" + f).toString("base64")}")`);
remplace("/*__POLICES__*/", polices);
remplace("__LOGO__", logo);
remplace("__TITRE__", ao.fichier + " — Prescrire Offre");
const dest = join(racine, "offre", "exemple");
mkdirSync(dest, { recursive: true });
writeFileSync(join(dest, ao.fichier + ".html"), html);
console.log(`offre/exemple/${ao.fichier}.html prêt (${Math.round(html.length / 1024)} Ko)`);
