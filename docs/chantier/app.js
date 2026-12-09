/* Prescrire Chantier — application web de chantier reliée à Prescrire Pro.
   Tout est enregistré sur l'appareil (IndexedDB) et fonctionne sans réseau.
   Les échanges avec Prescrire Pro passent par le relais Prescrire, chiffrés sur l'appareil (AES-GCM) :
   la clé n'est que dans le projet et dans le QR code de liaison.
   Organisation : stockage · chiffrement · synchronisation · vue (extrait + modifications en attente) · écrans.
   Aucun outil de compilation : le même dossier pourra être emballé plus tard en application iOS (Tauri). */
"use strict";
const APP_V = "1.2.0";
const RELAIS0 = "https://prescrire-licences.cas-chauvin.workers.dev";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => { const a = crypto.getRandomValues(new Uint8Array(8)); return Array.from(a, b => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); };
const pl = (n, s, p) => `${n} ${n > 1 ? (p || s + "s") : s}`;
const isoToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const frD = iso => { if (!iso) return ""; const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : iso; };
const frLong = iso => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return ""; return new Date(Date.UTC(+m[1], m[2] - 1, +m[3])).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); };
const hm = h => h ? String(h).replace(":", " h ") : "";
/* texte mis en forme dans Prescrire Pro (<b>, <i>, <u>, lignes « • » et « 1. ») : affichage, et texte simple pour la saisie */
const sansBalises = t => String(t || "").replace(/<\/?[biu]>/g, "");
const fmtHTML = t => esc(t).replace(/&lt;(\/?)([biu])&gt;/g, "<$1$2>");
const aMiseEnForme = t => /<\/?[biu]>/.test(String(t || ""));
const heure = t => t ? new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "jamais";

/* ---------- chiffrement (même code que Prescrire Pro) ---------- */
const TBC = {
  b64u: b => { let s = ""; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  unb64u: s => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)),
  key: k => crypto.subtle.importKey("raw", TBC.unb64u(k), "AES-GCM", false, ["encrypt", "decrypt"]),
  async gz(u, unzip) { if (typeof CompressionStream === "undefined") return null; const s = new Blob([u]).stream().pipeThrough(unzip ? new DecompressionStream("gzip") : new CompressionStream("gzip")); return new Uint8Array(await new Response(s).arrayBuffer()); },
  async enc(k, data) {
    const raw = data instanceof Uint8Array; let u = raw ? data : new TextEncoder().encode(JSON.stringify(data)), f = raw ? 0 : 2;
    if (!raw) { const z = await TBC.gz(u); if (z) { u = z; f = 3; } }
    const h = new Uint8Array([1, f]), iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: h }, await TBC.key(k), u));
    const out = new Uint8Array(14 + ct.length); out.set(h, 0); out.set(iv, 2); out.set(ct, 14); return out;
  },
  async dec(k, buf) {
    const b = new Uint8Array(buf); if (b[0] !== 1) throw new Error("format inconnu"); const f = b[1];
    let u = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(2, 14), additionalData: b.subarray(0, 2) }, await TBC.key(k), b.subarray(14)));
    if (f === 3) u = await TBC.gz(u, true); return f >= 2 ? JSON.parse(new TextDecoder().decode(u)) : u;
  },
};

/* ---------- stockage sur l'appareil ---------- */
const DB = {
  p: null,
  open() {
    return this.p || (this.p = new Promise((ok, ko) => {
      const r = indexedDB.open("prescrire-chantier", 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("kv"); d.createObjectStore("ph"); };
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    }));
  },
  async tx(store, mode, fn) {
    const d = await this.open();
    return new Promise((ok, ko) => {
      const t = d.transaction(store, mode), q = fn(t.objectStore(store)); let res;
      if (q) q.onsuccess = () => { res = q.result; };
      t.oncomplete = () => ok(res); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error);
    });
  },
  get(st, k) { return this.tx(st, "readonly", s => s.get(k)); },
  put(st, k, v) { return this.tx(st, "readwrite", s => s.put(v, k)); },
  del(st, k) { return this.tx(st, "readwrite", s => s.delete(k)); },
};

/* état de l'application */
let APP = { dev: "", ids: [] };   // réglages : nom de l'utilisateur, chantiers reliés
const CHS = {};                   // chantiers chargés : {c, r, t, k, nom, ext, etag, ops, ign, at, err}
const UI = { scr: "home", c: null, tab: "cr", cr: null, reu: null, q: "" };
const saveApp = () => DB.put("kv", "app", APP);
const saveCh = ch => DB.put("kv", "ch:" + ch.c, ch);

/* ---------- liaison ---------- */
function lireLien(txt) {
  const m = String(txt || "").trim().match(/(?:#|^)l=([A-Za-z0-9_-]+)/) || String(txt || "").trim().match(/^([A-Za-z0-9_-]{60,})$/);
  if (!m) return null;
  try {
    const o = JSON.parse(new TextDecoder().decode(TBC.unb64u(m[1])));
    if (!/^[A-Za-z0-9_-]{16}$/.test(o.c) || !o.t || !o.k || TBC.unb64u(o.k).length !== 32) return null;
    const r = o.r && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o.r) ? o.r : RELAIS0;
    return { c: o.c, t: o.t, k: o.k, r, nom: String(o.n || "Chantier").slice(0, 80) };
  } catch (e) { return null; }
}
async function relier(L) {
  let ch = CHS[L.c];
  if (ch) Object.assign(ch, { t: L.t, k: L.k, r: L.r, err: "" });
  else { ch = CHS[L.c] = { c: L.c, t: L.t, k: L.k, r: L.r, nom: L.nom, ext: null, etag: "", ops: [], ign: [], at: 0, err: "", relie: Date.now() }; APP.ids.push(L.c); }
  await saveCh(ch); await saveApp();
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { }
  UI.scr = "ch"; UI.c = ch.c; UI.tab = "cr"; UI.cr = null; render();
  toast("Chantier relié. Récupération du projet…");
  await synchro(ch, true);
  if (!APP.dev) demanderNom();
}
async function oublier(ch) {
  const att = ch.ops.length;
  if (!confirm(`Retirer « ${ch.nom} » de cet appareil ?${att ? `\n\nAttention : ${pl(att, "modification")} pas encore ${att > 1 ? "reçues" : "reçue"} par Prescrire Pro ${att > 1 ? "seront perdues" : "sera perdue"}.` : ""}`)) return;
  for (const op of ch.ops) if (op.k === "ph") for (const p of op.ph || []) await DB.del("ph", p.id);
  await DB.del("kv", "ch:" + ch.c); delete CHS[ch.c]; APP.ids = APP.ids.filter(x => x !== ch.c); await saveApp();
  UI.scr = "home"; UI.c = null; render();
}

/* ---------- synchronisation ---------- */
const EN_COURS = {};
function api(ch, path, o = {}) {
  return fetch(ch.r + "/sync/" + ch.c + path, { method: o.method || "GET", body: o.body, cache: "no-store",
    headers: Object.assign({ Authorization: "Bearer " + ch.t }, o.h || {}) });
}
async function erreurRelais(r) { let j = {}; try { j = await r.json(); } catch (e) { } const e = new Error(j.message || "Relais : erreur " + r.status); e.code = j.erreur || r.status; return e; }
async function synchro(ch, quiet) {
  if (!ch || EN_COURS[ch.c]) return;
  EN_COURS[ch.c] = true; renderTop();
  try {
    // 1. les photos des modifications pas encore envoyées
    for (const op of ch.ops) {
      if (op._s || op.k !== "ph") continue;
      for (const p of op.ph) {
        const rec = await DB.get("ph", p.id);
        if (!rec || rec.s) continue;
        const r = await api(ch, "/photos/" + p.id, { method: "PUT", body: await TBC.enc(ch.k, new Uint8Array(await rec.blob.arrayBuffer())) });
        if (!r.ok) throw await erreurRelais(r);
        rec.s = 1; await DB.put("ph", p.id, rec);
      }
    }
    // 2. les modifications, en un seul lot
    const lot = ch.ops.filter(o => !o._s);
    if (lot.length) {
      const r = await api(ch, "/envois", { method: "POST", body: await TBC.enc(ch.k, { v: 1, app: APP_V, dev: APP.dev || "Tablette", ops: lot.map(o => { const x = Object.assign({}, o); delete x._s; delete x._t; return x; }) }) });
      if (!r.ok) throw await erreurRelais(r);
      lot.forEach(o => { o._s = 1; }); await saveCh(ch);
    }
    // 3. l'extrait du projet, s'il a changé
    const r = await api(ch, "/etat", { h: ch.etag && ch.ext ? { "If-None-Match": ch.etag } : {} });
    if (r.status === 200) {
      const ext = await TBC.dec(ch.k, await r.arrayBuffer());
      ch.ext = ext; ch.etag = r.headers.get("ETag") || ""; if (ext.projet && ext.projet.nom) ch.nom = ext.projet.nom;
      // ce que Prescrire Pro a repris (ou écarté) n'est plus en attente
      const F = new Set(ext.faits || []), ign = new Map((ext.ign || []).map(g => [g.id, g]));
      const faites = ch.ops.filter(o => F.has(o.id));
      for (const op of faites) {
        if (op.k === "ph") for (const p of op.ph || []) await DB.del("ph", p.id);
        if (ign.has(op.id)) ch.ign.push({ id: op.id, why: ign.get(op.id).why, at: Date.now(), quoi: resumeOp(op) });
      }
      ch.ops = ch.ops.filter(o => !F.has(o.id)); ch.ign = ch.ign.slice(-30);
    } else if (r.status !== 304) {
      if (r.status === 404) { const e = await erreurRelais(r); if (e.code === "absent") { ch.err = ""; ch.at = Date.now(); return; } throw e; }
      throw await erreurRelais(r);
    }
    ch.at = Date.now(); ch.err = "";
  } catch (e) {
    ch.err = e.code === "canal" ? "Cette liaison n'existe plus. Reliez de nouveau le chantier depuis Prescrire Pro." : e.code === "acces" ? "Accès refusé : reliez de nouveau le chantier depuis Prescrire Pro."
      : e.code === "quota" ? e.message : !navigator.onLine || /fetch|network|load failed/i.test(e.message || "") ? "" : (e.message || "Erreur");
    if (!quiet && ch.err) toast(ch.err);
  } finally {
    delete EN_COURS[ch.c]; await saveCh(ch); render();
  }
}
let synT = null;
const bientot = ch => { clearTimeout(synT); synT = setTimeout(() => synchro(ch, true), 1500); };
function toutSynchro() { APP.ids.forEach(c => CHS[c] && synchro(CHS[c], true)); }

/* ---------- vue : l'extrait reçu + les modifications en attente ---------- */
const suivi = o => o.type === "obs" || o.type === "dem";
function vue(ch) {
  const E = JSON.parse(JSON.stringify(ch.ext || { projet: { nom: ch.nom }, lots: [], parts: [], crs: [], notes: [], reus: [], desc: [], faits: [] }));
  E.crs = E.crs || []; E.notes = E.notes || []; E.reus = E.reus || []; E.ncr = E.ncr || E.crs.length; E.nreu = E.nreu || E.reus.length;
  const F = new Set(E.faits || []);
  for (const op of ch.ops) if (!F.has(op.id)) try { appliquer(E, op); } catch (e) { }
  return E;
}
function appliquer(E, op) {
  const crOf = id => E.crs.find(c => c.id === id), ptOf = (cr, id) => cr && cr.obs.find(o => o.id === id);
  if (op.k === "cr") {
    if (crOf(op.cr)) return; const x = op.x || {}, last = E.crs[E.crs.length - 1];
    const cr = { id: op.cr, num: E.crs.reduce((m, c) => Math.max(m, c.num), 0) + 1, titre: "", date: x.date, heure: x.heure || "", lieu: x.lieu || (last ? last.lieu : ""), meteo: x.meteo || "", st: "brouillon", pres: {}, next: {}, obs: [], pend: 1 };
    if (last) last.obs.filter(o => suivi(o) && o.st !== "fait").forEach(o => cr.obs.push(Object.assign({}, o, { id: (x.rep || {})[o.id] || uid(), st: "ouv", orig: o.orig || { num: last.num, date: last.date }, ph0: o.nph || 0, nph: 0 })));
    E.crs.push(cr); E.ncr++; return;
  }
  if (op.k === "note") { if (!E.notes.some(n => n.id === op.n.id)) E.notes.push(Object.assign({ num: "", pend: 1 }, op.n, { suites: (op.n.suites || []).map(s => Object.assign({}, s)) })); return; }
  if (appliquerReu(E, op)) return;
  if (op.k === "suite") { const n = E.notes.find(z => z.id === op.note), s = n && (n.suites || []).find(z => z.id === op.su); if (s) { s.done = !!op.done; s.pend = 1; } return; }
  const cr = crOf(op.cr); if (!cr) return;
  if (op.k === "crm") { Object.assign(cr, op.f || {}); if (op.pres) Object.entries(op.pres).forEach(([k, v]) => { if (v) cr.pres[k] = v; else delete cr.pres[k]; }); cr.pend = 1; return; }
  if (op.k === "obs") { if (!ptOf(cr, op.o.id)) cr.obs.push(Object.assign({ st: "ouv", resp: "", ech: "", type: "obs" }, op.o, { orig: { num: cr.num, date: cr.date }, nph: 0, pend: 1 })); return; }
  const pt = ptOf(cr, op.pt); if (!pt) return;
  if (op.k === "maj") { Object.assign(pt, op.f || {}); pt.pend = 1; }
  if (op.k === "del") cr.obs.splice(cr.obs.indexOf(pt), 1);
  if (op.k === "ph") { pt.lph = (pt.lph || []).concat((op.ph || []).map(p => p.id)); pt.pend = 1; }
}
/* comptes rendus de réunion et notes (outil Notes et CR de Prescrire Pro) */
function appliquerReu(E, op) {
  const rv = id => E.reus.find(c => c.id === id);
  if (op.k === "reu") { if (rv(op.cr)) return true; const x = op.x || {}, prev = E.reus[E.reus.length - 1];
    E.reus.push({ id: op.cr, num: E.reus.reduce((m, c) => Math.max(m, c.num || 0), 0) + 1, code: "", date: x.date, h1: x.h1 || "", h2: "", lieu: x.lieu || (prev ? prev.lieu : ""), objet: x.objet || "", redac: prev ? prev.redac : "",
      part: prev ? prev.part.map(p => Object.assign({}, p, { p: "present" })) : [], odj: [], dev: [], act: [], prox: "", clo: "", pend: 1 }); E.nreu++; return true; }
  if (op.k === "nmaj") { const n = E.notes.find(z => z.id === op.note); if (n) { Object.assign(n, op.f || {}); n.pend = 1; } return true; }
  if (op.k === "ndel") { E.notes = E.notes.filter(z => z.id !== op.note); return true; }
  if (op.k === "nsu") { const n = E.notes.find(z => z.id === op.note); if (n && !(n.suites || []).some(z => z.id === op.s.id)) { n.suites = (n.suites || []).concat([Object.assign({ done: false, pend: 1 }, op.s)]); } return true; }
  if (!/^(reum|rpadd|rpmaj|raadd|ramaj)$/.test(op.k)) return false;
  const c = rv(op.cr); if (!c) return true; c.pend = 1;
  if (op.k === "reum") { Object.assign(c, op.f || {}); if (op.pres) c.part.forEach(p => { if (op.pres[p.c]) p.p = op.pres[p.c]; }); }
  if (op.k === "rpadd") { if (!c.dev.some(d => d.id === op.p.id)) { c.dev.push(Object.assign({ pend: 1 }, op.p)); if (op.p.t && !c.odj.includes(op.p.t)) c.odj.push(op.p.t); } }
  if (op.k === "rpmaj") { const d = c.dev.find(z => z.id === op.pt); if (d) { const t0 = d.t; Object.assign(d, op.f || {}); d.pend = 1; if (d.t !== t0) { const i = c.odj.indexOf(t0); if (i >= 0) c.odj[i] = d.t; } } }
  if (op.k === "raadd") { if (!c.act.some(a => a.id === op.a.id)) c.act.push(Object.assign({ pend: 1 }, op.a)); }
  if (op.k === "ramaj") { const a = c.act.find(z => z.id === op.a); if (a) { Object.assign(a, op.f || {}); a.pend = 1; } }
  return true;
}
function resumeOp(op) {
  return { cr: "nouveau compte rendu", crm: "en-tête du compte rendu", obs: "point « " + ((op.o && op.o.txt) || "").slice(0, 40) + " »", maj: "modification d'un point", del: "suppression d'un point", ph: "photos", note: "note « " + ((op.n && op.n.titre) || "") + " »", suite: "suite de note",
    reu: "nouveau compte rendu de réunion", reum: "en-tête d'un compte rendu de réunion", rpadd: "point « " + ((op.p && op.p.t) || "") + " »", rpmaj: "point du développement", raadd: "action « " + ((op.a && op.a.x) || "").slice(0, 40) + " »", ramaj: "modification d'une action", nmaj: "modification d'une note", nsu: "suite de note", ndel: "suppression d'une note" }[op.k] || op.k;
}
/* une modification de plus ; plusieurs retouches d'un même point non envoyé sont regroupées */
async function ajouter(ch, op) {
  op.id = op.id || uid(); op._t = Date.now();
  const prev = ch.ops.filter(o => !o._s);
  if (op.k === "maj") {
    const cree = prev.find(o => o.k === "obs" && o.cr === op.cr && o.o.id === op.pt);
    if (cree) { Object.assign(cree.o, op.f); return fini(ch); }
    const m = prev.find(o => o.k === "maj" && o.cr === op.cr && o.pt === op.pt);
    if (m) { Object.assign(m.f, op.f); return fini(ch); }
  }
  if (op.k === "del") {
    const cree = prev.find(o => o.k === "obs" && o.cr === op.cr && o.o.id === op.pt);
    if (cree) { ch.ops = ch.ops.filter(o => !(o === cree || (!o._s && o.cr === op.cr && o.pt === op.pt))); return fini(ch); }
  }
  if (op.k === "crm") {
    const m = prev.find(o => o.k === "crm" && o.cr === op.cr);
    if (m) { Object.assign(m.f = m.f || {}, op.f || {}); m.pres = Object.assign(m.pres || {}, op.pres || {}); return fini(ch); }
  }
  /* retouche d'un élément créé ou déjà modifié sur la tablette et pas encore envoyé : on garde la première « version de départ » */
  const fusion = (m, f) => { Object.assign(m.f = m.f || {}, f.f || {}); if (f.old) m.old = Object.assign({}, f.old, m.old || {}); if (f.pres) m.pres = Object.assign(m.pres || {}, f.pres); return fini(ch); };
  if (op.k === "rpmaj") { const cree = prev.find(o => o.k === "rpadd" && o.cr === op.cr && o.p.id === op.pt); if (cree) { Object.assign(cree.p, op.f); return fini(ch); }
    const m = prev.find(o => o.k === "rpmaj" && o.cr === op.cr && o.pt === op.pt); if (m) return fusion(m, op); }
  if (op.k === "ramaj") { const cree = prev.find(o => o.k === "raadd" && o.cr === op.cr && o.a.id === op.a); if (cree) { Object.assign(cree.a, op.f); return fini(ch); }
    const m = prev.find(o => o.k === "ramaj" && o.cr === op.cr && o.a === op.a); if (m) return fusion(m, op); }
  if (op.k === "reum") { const cree = prev.find(o => o.k === "reu" && o.cr === op.cr); const m = prev.find(o => o.k === "reum" && o.cr === op.cr);
    if (m) return fusion(m, op); if (cree && !op.pres) { const x = op.f || {}; if (Object.keys(x).every(k => ["date", "h1", "lieu", "objet"].includes(k))) { Object.assign(cree.x, x); return fini(ch); } } }
  if (op.k === "nmaj") { const cree = prev.find(o => o.k === "note" && o.n.id === op.note); if (cree) { Object.assign(cree.n, op.f); return fini(ch); }
    const m = prev.find(o => o.k === "nmaj" && o.note === op.note); if (m) return fusion(m, op); }
  if (op.k === "nsu") { const cree = prev.find(o => o.k === "note" && o.n.id === op.note); if (cree) { cree.n.suites = (cree.n.suites || []).concat([op.s]); return fini(ch); } }
  if (op.k === "ndel") { const cree = prev.find(o => o.k === "note" && o.n.id === op.note);
    ch.ops = ch.ops.filter(o => o._s || !(o.note === op.note || (o.k === "note" && o.n.id === op.note))); if (cree) return fini(ch); }
  if (op.k === "suite") {
    const m = prev.find(o => o.k === "suite" && o.note === op.note && o.su === op.su);
    if (m) { m.done = op.done; return fini(ch); }
  }
  ch.ops.push(op); return fini(ch);
}
/* on redessine tout de suite ; l'enregistrement sur l'appareil suit (il peut être lent sur iPad) */
async function fini(ch) { render(); saveCh(ch).then(() => bientot(ch), e => toast("Enregistrement sur l'appareil impossible : " + (e && e.message || e))); }

/* ---------- photos ---------- */
const URLS = new Map();
async function photoURL(id) {
  if (URLS.has(id)) return URLS.get(id);
  const rec = await DB.get("ph", id); if (!rec) return "";
  const u = URL.createObjectURL(rec.blob); URLS.set(id, u); return u;
}
function reduire(file) {
  return new Promise((ok, ko) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? ok(b) : ko(new Error("photo illisible")), "image/jpeg", 0.75);
    };
    im.onerror = () => { URL.revokeObjectURL(u); ko(new Error("photo illisible")); };
    im.src = u;
  });
}
async function ajouterPhotos(ch, cr, pt, files) {
  const ph = [];
  for (const f of files) {
    try {
      const blob = await reduire(f), id = "p" + uid() + uid();
      const name = (f.name && !/^image\.\w+$/i.test(f.name) ? f.name.replace(/\.[^.]+$/, "") : "Photo " + new Date().toLocaleString("fr-FR").replace(/[/:]/g, "-")) + ".jpg";
      await DB.put("ph", id, { c: ch.c, blob, name, s: 0, t: Date.now() }); ph.push({ id, name });
    } catch (e) { toast("Photo illisible : " + (f.name || "")); }
  }
  if (ph.length) { await ajouter(ch, { k: "ph", cr: cr.id, pt: pt.id, ph }); toast(pl(ph.length, "photo") + " ajoutée" + (ph.length > 1 ? "s" : "") + "."); }
}

/* ---------- écrans ---------- */
const ICON = {
  cr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 21H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M8.5 4V2.8h5V4"/><path d="M7.5 9.5l1.3 1.3 2.2-2.2"/><path d="M7.5 14.5h5"/><path d="M16 19l2 2 4-4"/></svg>',
  notes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/><path d="M8 12h8M8 16h6"/></svg>',
  reu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a7 7 0 0 1-10.3 6.2L6 19.5l1.3-4.3A7 7 0 1 1 21 12z"/><path d="M9 11h6M9 14h4"/></svg>',
  projet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M10 21v-6h4v6"/></svg>',
};
let TT = null;
function toast(t, ms) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(TT); TT = setTimeout(() => { e.hidden = true; }, ms || 3200); }
const cur = () => UI.c && CHS[UI.c];

function etatSync(ch) {
  if (!ch) return "";
  const busy = EN_COURS[ch.c], n = ch.ops.length, nonEnv = ch.ops.filter(o => !o._s).length;
  let cls = "", t;
  if (busy) { cls = "busy"; t = "Synchronisation…"; }
  else if (ch.err) { cls = "err"; t = "Erreur"; }
  else if (!navigator.onLine) { cls = "off"; t = nonEnv ? `Hors ligne · ${nonEnv} à envoyer` : "Hors ligne"; }
  else if (nonEnv) { cls = "pend"; t = `${nonEnv} à envoyer`; }
  else if (n) { cls = "pend"; t = `${n} en attente du bureau`; }
  else t = ch.at ? "À jour" : "Jamais synchronisé";
  return `<button class="sync ${cls}" data-a="sync" title="Dernière synchronisation : ${esc(heure(ch.at))}"><i></i>${esc(t)}</button>`;
}
function renderTop() {
  const ch = cur(), top = $("#top");
  if (UI.scr === "home" || !ch) { top.innerHTML = `<h1>Prescrire Chantier <small class="beta">bêta</small></h1>`; return; }
  const E = ch.ext || {};
  top.innerHTML = `<button class="ib" data-a="home" aria-label="Retour aux chantiers">‹</button><h1>${esc(ch.nom)}<span class="sub">${esc((E.projet && E.projet.adresse) || "")}</span></h1>${etatSync(ch)}`;
}
function renderTabs() {
  const t = $("#tabs");
  if (UI.scr !== "ch") { t.hidden = true; return; }
  t.hidden = false;
  t.innerHTML = [["cr", "Chantier"], ["reu", "Réunions"], ["notes", "Notes"], ["projet", "Projet"]].map(([k, l]) => `<button class="${UI.tab === k ? "on" : ""}" data-tab="${k}" aria-current="${UI.tab === k}">${ICON[k]}<span>${l}</span></button>`).join("");
}
function render() {
  document.body.dataset.t = UI.scr === "ch" ? UI.tab : "home";
  renderTop(); renderTabs();
  const m = $("#main"), ch = cur();
  const y = UI.scr === UI._scr && UI.tab === UI._tab ? scrollY : 0;
  m.innerHTML = UI.scr === "ch" && ch ? (UI.tab === "notes" ? htmlNotes(ch) : UI.tab === "reu" ? htmlReus(ch) : UI.tab === "projet" ? htmlProjet(ch) : htmlReunion(ch)) : htmlHome();
  UI._scr = UI.scr; UI._tab = UI.tab;
  if (y) scrollTo(0, y);
  m.querySelectorAll("img[data-ph]").forEach(async im => { const u = await photoURL(im.dataset.ph); if (u) im.src = u; });
}
const standalone = () => window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const ios = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function htmlHome() {
  const L = APP.ids.map(c => CHS[c]).filter(Boolean);
  const inst = ios() && !standalone() ? `<p class="note info"><b>Pour l'utiliser sans réseau</b> : touchez <b>Partager</b> puis <b>Sur l'écran d'accueil</b>, et ouvrez l'application depuis son icône. Reliez ensuite vos chantiers dans l'application installée.</p>` : "";
  return `<div class="hero"><h2>Vos chantiers</h2><p>Comptes rendus, photos et notes de chantier, même sans réseau. Tout est repris dans Prescrire Pro au bureau.</p></div>${inst}
  <section class="sec"><div class="card">${L.length ? L.map(ch => {
    const n = ch.ops.length, E = ch.ext || {}, crs = E.crs || [], last = crs[crs.length - 1];
    return `<button class="row" data-a="open" data-c="${esc(ch.c)}"><span class="t"><b>${esc(ch.nom)}</b><small>${last ? `Compte rendu n° ${last.num} du ${frD(last.date)}` : ch.ext ? "Aucun compte rendu" : "Pas encore récupéré"} · synchronisé : ${esc(heure(ch.at))}</small></span>${n ? `<span class="badge pend">${n} en attente</span>` : ""}${ch.err ? `<span class="badge warn">erreur</span>` : ""}<span class="chev">›</span></button>`;
  }).join("") : `<p class="empty">Aucun chantier relié pour l'instant.</p>`}</div></section>
  <div class="btns"><button class="btn primary" data-a="scan">Relier un chantier</button><button class="btn" data-a="coller">Coller un lien</button></div>
  <section class="sec" style="margin-top:28px"><div class="sec-h"><h2>Réglages</h2></div><div class="card">
    <button class="row" data-a="nom"><span class="t"><b>Votre nom</b><small>${APP.dev ? esc(APP.dev) : "à renseigner : il signe les notes envoyées au bureau"}</small></span><span class="chev">›</span></button>
    <div class="row"><span class="t"><b>Sur cet appareil</b><small>Les chantiers sont gardés dans cet appareil. Les échanges avec le bureau sont chiffrés : le relais Prescrire ne peut pas les lire, et les efface dès qu'ils sont repris (au plus tard après 30 jours).</small></span></div>
    <div class="row"><span class="t"><small>Prescrire Chantier ${APP_V} (bêta)</small></span></div>
  </div></section>`;
}

/* --- réunion (compte rendu de chantier) --- */
function lotLbl(E, id) { if (id === "gen") return "Généralités"; const l = (E.lots || []).find(x => x.id === id); return l ? `${l.nr} ${l.nom}` : "Lot supprimé"; }
function lotNr(E, id) { if (id === "gen") return "G"; const l = (E.lots || []).find(x => x.id === id); return l ? l.nr : "?"; }
const TYPES = { obs: "Observation", dec: "Décision", dem: "Demande", info: "Information" };
function partLbl(E, id) { const p = (E.parts || []).find(x => x.id === id); return p ? [p.soc, p.nom].filter(Boolean).join(" · ") : ""; }
function crCourant(E) { const L = E.crs || []; return L.find(c => c.id === UI.cr) || L[L.length - 1] || null; }
function htmlReunion(ch) {
  const E = vue(ch);
  if (!ch.ext) return `<div class="hero"><h2>${esc(ch.nom)}</h2><p>${ch.err ? esc(ch.err) : navigator.onLine ? "Récupération du projet…" : "Le projet sera récupéré à la prochaine connexion."}</p></div>`;
  const L = E.crs, cr = crCourant(E), last = L[L.length - 1];
  const err = ch.err ? `<p class="note err">${esc(ch.err)}</p>` : "";
  const ign = ch.ign.length ? `<details class="note"><summary>${pl(ch.ign.length, "modification")} non reprise${ch.ign.length > 1 ? "s" : ""} par le bureau</summary><ul>${ch.ign.slice().reverse().map(g => `<li>${esc(g.quoi)} : ${esc(g.why)}</li>`).join("")}</ul><button class="btn" data-a="ign-ok">J'ai compris</button></details>` : "";
  const nouveau = !last || last.st === "diffuse" ? `<button class="btn primary" data-a="cr-new">Nouveau compte rendu</button>` : "";
  if (!cr) return `${err}<div class="hero"><h2>Aucun compte rendu</h2><p>Commencez le premier compte rendu de chantier : il sera repris dans Prescrire Pro.</p></div>${nouveau}`;
  const ed = cr.st !== "diffuse";
  const sel = L.length > 1 ? `<select data-a="cr-sel" aria-label="Compte rendu">${L.slice().reverse().map(c => `<option value="${esc(c.id)}" ${c.id === cr.id ? "selected" : ""}>Compte rendu n° ${c.num} · ${frD(c.date)}${c.st === "diffuse" ? " · diffusé" : " · en cours"}</option>`).join("")}</select>` : `<h2 style="flex:1;font-size:20px">Compte rendu n° ${cr.num}</h2>`;
  const ouverts = cr.obs.filter(o => suivi(o) && o.st !== "fait").length;
  const head = `<div class="card"><dl class="kv">
    <dt>Date</dt><dd>${esc(frLong(cr.date))}${cr.heure ? " à " + esc(hm(cr.heure)) : ""}</dd>
    <dt>Lieu</dt><dd>${esc(cr.lieu || "à préciser")}</dd>
    <dt>Météo</dt><dd>${esc(cr.meteo || "—")}</dd>
    <dt>Points</dt><dd>${pl(cr.obs.length, "point")}, dont ${pl(ouverts, "ouvert")}</dd>
    <dt>État</dt><dd>${cr.st === "diffuse" ? "diffusé" : "en cours"}${cr.pend ? ` <span class="badge pend">${cr.num > (ch.ext.ncr || 0) ? "à créer au bureau" : "modifié, en attente du bureau"}</span>` : ""}</dd></dl>
    ${ed ? `<div class="add-pt"><button class="btn" data-a="cr-edit">Modifier l'en-tête</button><button class="btn" data-a="pres">Présences</button></div>` : `<p class="small muted" style="padding:0 14px 12px">Compte rendu diffusé : consultation seulement.</p>`}</div>`;
  // points par lot, dans l'ordre des lots
  const groups = new Map(); groups.set("gen", []);
  (E.lots || []).forEach(l => groups.set(l.id, []));
  cr.obs.forEach(o => { if (!groups.has(o.lot)) groups.set(o.lot, []); groups.get(o.lot).push(o); });
  const d0 = isoToday();
  const pts = [...groups.entries()].filter(([, a]) => a.length).map(([lid, a]) => {
    const l = (E.lots || []).find(x => x.id === lid);
    return `<div class="lot-h"><span class="n">${esc(lotNr(E, lid))}</span>${esc(lid === "gen" ? "Généralités" : l ? l.nom : "Lot supprimé")}${l && l.ent ? `<span class="e">${esc(l.ent)}</span>` : ""}</div>` + a.map((o, i) => {
      const fait = o.st === "fait", sv = suivi(o), late = sv && !fait && o.ech && o.ech < cr.date;
      const nph = (o.nph || 0) + (o.lph || []).length;
      return `<div class="pt ${fait ? "fait" : ""}" data-a="pt" data-pt="${esc(o.id)}" role="button" tabindex="0">
        <span class="no">${esc(lotNr(E, o.lot))}.${i + 1}</span>
        <span class="bd"><span class="tx">${esc(o.txt || "(sans texte)")}</span>
          <span class="mt"><span class="badge">${TYPES[o.type] || "Observation"}</span>${o.resp ? `<span>${esc(partLbl(E, o.resp))}</span>` : ""}${o.ech ? `<span class="${late ? "late" : ""}">échéance ${frD(o.ech)}</span>` : ""}${o.orig && o.orig.num !== cr.num ? `<span>depuis le n° ${o.orig.num}</span>` : ""}${nph ? `<span>📷 ${nph}</span>` : ""}${o.pend ? `<span class="badge pend">en attente</span>` : ""}</span>
          ${(o.lph || []).length ? `<span class="phs">${o.lph.map(id => `<img data-ph="${esc(id)}" alt="Photo">`).join("")}</span>` : ""}</span>
        ${sv ? `<button class="chk ${fait ? "on" : ""}" data-a="lever" data-pt="${esc(o.id)}" ${ed ? "" : "disabled"} aria-label="${fait ? "Point levé" : "Lever ce point"}"><span>✓</span></button>` : ""}</div>`;
    }).join("");
  }).join("");
  return `${err}${ign}<div class="cr-bar">${sel}${nouveau}</div>
  <section class="sec">${head}</section>
  <section class="sec"><div class="sec-h"><h2>Points</h2>${ed ? `<button class="btn primary" data-a="pt-new">+ Point</button>` : ""}</div>
  <div class="card">${pts || `<p class="empty">Aucun point.${ed ? " Touchez « + Point » pour en ajouter." : ""}</p>`}</div></section>`;
}

/* --- notes --- */
function htmlNotes(ch) {
  const E = vue(ch), N = (E.notes || []).slice().reverse();
  return `<div class="sec-h" style="margin-top:4px"><h2>Notes de visite et d'appel</h2><button class="btn primary" data-a="note-new">+ Note</button></div>
  ${N.length ? N.map(n => `<section class="sec card"><div class="row" data-a="note-ed" data-n="${esc(n.id)}" role="button" tabindex="0"><span class="t"><b>${esc(n.titre || "Note")}</b><small>${[n.num ? "n° " + n.num : "", frD(n.date), n.h, n.nat, n.avec ? "avec " + n.avec : ""].filter(Boolean).map(esc).join(" · ")}</small></span>${n.pend ? `<span class="badge pend">en attente</span>` : ""}<span class="chev">›</span></div>
    ${n.x ? `<div class="nt-x">${fmtHTML(n.x)}</div>` : ""}
    ${(n.suites || []).map(s => `<div class="su"><button class="chk ${s.done ? "on" : ""}" data-a="suite" data-n="${esc(n.id)}" data-s="${esc(s.id)}" aria-label="${s.done ? "Fait" : "Marquer comme fait"}"><span>✓</span></button><span class="t">${esc(s.x)}${s.qui || s.ech ? `<small class="muted"> · ${esc([s.qui, s.ech].filter(Boolean).join(" · "))}</small>` : ""}</span>${s.pend ? `<span class="badge pend">en attente</span>` : ""}</div>`).join("")}</section>`).join("") : `<div class="card"><p class="empty">Aucune note.</p></div>`}`;
}

let SHEET_NOTE = null;
/* --- comptes rendus de réunion (outil Notes et CR de Prescrire Pro) --- */
const ETATS = { af: "À faire", ec: "En cours", ok: "Faite" };
const PRES = { present: "Présent", excuse: "Excusé", absent: "Absent" };
const reuNom = c => c.code || ("CR-" + String(c.num || "").padStart(2, "0"));
function reuCourant(E) { const L = E.reus || []; return L.find(c => c.id === UI.reu) || L[L.length - 1] || null; }
function htmlReus(ch) {
  const E = vue(ch);
  if (!ch.ext) return `<div class="hero"><h2>${esc(ch.nom)}</h2><p>${navigator.onLine ? "Récupération du projet…" : "Le projet sera récupéré à la prochaine connexion."}</p></div>`;
  const L = E.reus, c = reuCourant(E);
  const nv = `<button class="btn primary" data-a="reu-new">+ Compte rendu</button>`;
  if (!c) return `<div class="hero"><h2>Aucun compte rendu de réunion</h2><p>Les comptes rendus de réunion de l'outil « Notes et CR » de Prescrire Pro s'affichent ici, et se complètent sur place.</p></div><div class="btns">${nv}</div>`;
  const sel = L.length > 1 ? `<select data-a="reu-sel" aria-label="Compte rendu de réunion">${L.slice().reverse().map(z => `<option value="${esc(z.id)}" ${z.id === c.id ? "selected" : ""}>${esc(reuNom(z))} · ${frD(z.date)}${z.objet ? " · " + esc(z.objet.slice(0, 50)) : ""}</option>`).join("")}</select>` : `<h2 style="flex:1;font-size:20px">${esc(reuNom(c))}</h2>`;
  const head = `<div class="card"><div class="row" data-a="reu-ed" role="button" tabindex="0"><span class="t"><b>${esc(c.objet || "Réunion")}</b><small>${esc([frLong(c.date), [c.h1, c.h2].filter(Boolean).join(" – "), c.lieu].filter(Boolean).join(" · "))}</small>${c.redac ? `<small>Rédigé par ${esc(c.redac)}</small>` : ""}</span>${c.pend ? `<span class="badge pend">${(c.num || 0) > (ch.ext.nreu || 0) ? "à créer au bureau" : "en attente"}</span>` : ""}<span class="chev">›</span></div></div>`;
  const parts = (c.part || []).map(p => `<div class="row"><span class="t"><b>${esc(p.nom)}</b><small>${esc([p.org, p.qual].filter(Boolean).join(" · "))}</small></span><span class="seg r" data-c="${esc(p.c)}">${Object.entries(PRES).map(([v, l]) => `<button type="button" data-a="reu-pres" data-v="${v}" class="${p.p === v ? "on" : ""}" aria-label="${l}" title="${l}">${l.slice(0, 3)}.</button>`).join("")}</span></div>`).join("");
  const odj = (c.odj || []).filter(Boolean);
  const dev = (c.dev || []).map((d, i) => `<div class="pt" data-a="reu-pt" data-pt="${esc(d.id)}" role="button" tabindex="0"><span class="no">${i + 1}</span><span class="bd"><span class="tx"><b>${esc(d.t || "(sans titre)")}</b></span>${d.x ? `<span class="nt-x" style="padding:4px 0 0">${fmtHTML(d.x)}</span>` : ""}${d.d ? `<span class="mt"><span class="badge">Décision</span><span>${fmtHTML(d.d)}</span></span>` : ""}${d.pend ? `<span class="mt"><span class="badge pend">en attente</span></span>` : ""}</span></div>`).join("");
  const act = (c.act || []).map(a => { const ok = a.etat === "ok"; return `<div class="pt ${ok ? "fait" : ""}" data-a="reu-act" data-ac="${esc(a.id)}" role="button" tabindex="0"><span class="bd"><span class="tx">${esc(a.x || "(sans texte)")}</span><span class="mt"><span class="badge">${a.side === "moa" ? "MOA" : "MOE"}</span>${a.resp ? `<span>${esc(a.resp)}</span>` : ""}${a.ech ? `<span>échéance ${esc(a.ech)}</span>` : ""}<span>${ETATS[a.etat] || "À faire"}</span>${a.pend ? `<span class="badge pend">en attente</span>` : ""}</span></span><button class="chk ${ok ? "on" : ""}" data-a="reu-fait" data-ac="${esc(a.id)}" aria-label="${ok ? "Action faite" : "Marquer l'action comme faite"}"><span>✓</span></button></div>`; }).join("");
  return `<div class="cr-bar">${sel}${nv}</div>
  <section class="sec">${head}</section>
  <section class="sec"><div class="sec-h"><h2>Participants</h2></div><div class="card">${parts || `<p class="empty">Aucun participant : ils s'ajoutent dans Prescrire Pro.</p>`}</div></section>
  ${odj.length ? `<section class="sec"><div class="sec-h"><h2>Ordre du jour</h2></div><div class="card"><ol class="odj">${odj.map(t => `<li>${esc(t)}</li>`).join("")}</ol></div></section>` : ""}
  <section class="sec"><div class="sec-h"><h2>Développement</h2><button class="btn primary" data-a="reu-pt-new">+ Point</button></div><div class="card">${dev || `<p class="empty">Aucun point. Un point ajouté ici s'ajoute aussi à l'ordre du jour.</p>`}</div></section>
  <section class="sec"><div class="sec-h"><h2>Actions</h2><button class="btn primary" data-a="reu-act-new">+ Action</button></div><div class="card">${act || `<p class="empty">Aucune action.</p>`}</div></section>
  ${c.prox || c.clo ? `<section class="sec"><div class="card"><dl class="kv">${c.prox ? `<dt>Prochaine réunion</dt><dd>${esc(c.prox)}</dd>` : ""}${c.clo ? `<dt>Clôture</dt><dd>${esc(c.clo)}</dd>` : ""}</dl></div></section>` : ""}`;
}
/* « version de départ » d'un élément : celle de l'extrait reçu du bureau, pour que le bureau repère ce qu'il a changé entre-temps */
const baseReu = (ch, id) => ((ch.ext && ch.ext.reus) || []).find(c => c.id === id);
function diffChamps(avant, apres, base) { const f = {}, old = {}; Object.keys(apres).forEach(k => { if (sansBalises(avant[k] || "").trim() !== String(apres[k] || "").trim()) { f[k] = apres[k]; if (base) old[k] = sansBalises(base[k] || ""); } }); return Object.keys(f).length ? { f, old } : null; }
const avisFmt = v => aMiseEnForme(v) ? `<p class="small muted">Ce texte a une mise en forme (gras, italique…) : si vous le modifiez ici, il sera repris en texte simple.</p>` : "";
function formReuEntete(ch, c) {
  const neuf = !c; c = c || { date: isoToday(), h1: "", h2: "", lieu: "", objet: "", redac: "", prox: "", clo: "" };
  sheet(neuf ? "Nouveau compte rendu de réunion" : reuNom(c), champ("Objet", `<input type="text" id="f-obj" value="${esc(c.objet)}" placeholder="Réunion de synthèse">`)
    + `<div class="grid2">${champ("Date", `<input type="date" id="f-date" value="${esc(c.date || "")}">`)}${champ("Lieu", `<input type="text" id="f-lieu" value="${esc(c.lieu)}">`)}</div>`
    + `<div class="grid2">${champ("Début", `<input type="text" id="f-h1" value="${esc(c.h1)}" placeholder="10 h 00">`)}${neuf ? "" : champ("Fin", `<input type="text" id="f-h2" value="${esc(c.h2)}" placeholder="11 h 30">`)}</div>`
    + (neuf ? "" : champ("Prochaine réunion", `<input type="text" id="f-prox" value="${esc(c.prox)}">`) + champ("Clôture", `<input type="text" id="f-clo" value="${esc(c.clo)}" placeholder="Séance levée à 11 h 30.">`)),
    `<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">${neuf ? "Créer" : "Enregistrer"}</button>`,
    async () => {
      const v = id => ($(id) ? $(id).value.trim() : undefined);
      if (neuf) { const id = uid(); UI.reu = id; await ajouter(ch, { k: "reu", cr: id, x: { date: v("#f-date") || isoToday(), h1: v("#f-h1"), lieu: v("#f-lieu"), objet: v("#f-obj") } }); return toast("Compte rendu créé : il sera repris dans Prescrire Pro."); }
      const a = { objet: v("#f-obj"), date: v("#f-date") || c.date, h1: v("#f-h1"), h2: v("#f-h2"), lieu: v("#f-lieu"), prox: v("#f-prox"), clo: v("#f-clo") };
      const d = diffChamps(c, a, baseReu(ch, c.id)); if (d) await ajouter(ch, { k: "reum", cr: c.id, f: d.f, old: d.old });
    });
}
function formReuPoint(ch, c, d) {
  const neuf = !d; d = d || { t: "", x: "", d: "" };
  const b = baseReu(ch, c.id), bd = b && (b.dev || []).find(z => z.id === d.id);
  sheet(neuf ? "Nouveau point" : "Point du développement", champ("Titre (repris dans l'ordre du jour)", `<input type="text" id="f-t" value="${esc(d.t)}">`)
    + champ("Développement", `<textarea id="f-x" style="min-height:160px">${esc(sansBalises(d.x))}</textarea>`) + avisFmt(d.x)
    + champ("Décision", `<textarea id="f-d" style="min-height:60px">${esc(sansBalises(d.d))}</textarea>`),
    `<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">${neuf ? "Ajouter" : "Enregistrer"}</button>`,
    async () => {
      const a = { t: $("#f-t").value.trim(), x: $("#f-x").value.replace(/\s+$/, ""), d: $("#f-d").value.trim() };
      if (neuf) { if (!a.t && !a.x) { toast("Écrivez un titre ou un texte."); return false; } return ajouter(ch, { k: "rpadd", cr: c.id, p: Object.assign({ id: uid() }, a) }); }
      const df = diffChamps(d, a, bd); if (df) await ajouter(ch, { k: "rpmaj", cr: c.id, pt: d.id, f: df.f, old: df.old });
    });
}
function formReuAction(ch, c, x) {
  const neuf = !x; x = x || { x: "", side: "moe", resp: "", ech: "", etat: "af" };
  const b = baseReu(ch, c.id), bx = b && (b.act || []).find(z => z.id === x.id);
  sheet(neuf ? "Nouvelle action" : "Action", champ("Action", `<textarea id="f-x" style="min-height:70px">${esc(x.x)}</textarea>`)
    + `<div class="grid2">${champ("Pour", `<select id="f-side">${opt("moe", "Maîtrise d'œuvre", x.side !== "moa")}${opt("moa", "Maîtrise d'ouvrage", x.side === "moa")}</select>`)}${champ("État", `<select id="f-et">${Object.entries(ETATS).map(([v, l]) => opt(v, l, v === x.etat)).join("")}</select>`)}</div>`
    + `<div class="grid2">${champ("Responsable", `<input type="text" id="f-resp" value="${esc(x.resp)}" list="f-parts">`)}${champ("Échéance", `<input type="text" id="f-ech" value="${esc(x.ech)}" placeholder="jj/mm/aa">`)}</div>`
    + `<datalist id="f-parts">${(c.part || []).map(p => `<option value="${esc(p.nom)}">`).join("")}</datalist>`,
    `<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">${neuf ? "Ajouter" : "Enregistrer"}</button>`,
    async () => {
      const a = { x: $("#f-x").value.trim(), side: $("#f-side").value, resp: $("#f-resp").value.trim(), ech: $("#f-ech").value.trim(), etat: $("#f-et").value };
      if (!a.x) { toast("Écrivez l'action."); return false; }
      if (neuf) return ajouter(ch, { k: "raadd", cr: c.id, a: Object.assign({ id: uid() }, a) });
      const df = diffChamps(x, a, bx); if (df) await ajouter(ch, { k: "ramaj", cr: c.id, a: x.id, f: df.f, old: df.old });
    });
}
function formNoteEd(ch, n) {
  const b = ((ch.ext && ch.ext.notes) || []).find(z => z.id === n.id);
  SHEET_NOTE = { n, b };
  sheet(n.num ? `Note n° ${n.num}` : "Note", champ("Titre", `<input type="text" id="f-t" value="${esc(n.titre)}">`)
    + `<div class="grid2">${champ("Nature", `<select id="f-nat">${[...new Set(["Visite", "Appel", "Réunion", "Décision", "Courriel", "Autre", n.nat].filter(Boolean))].map(v => opt(v, v, v === n.nat)).join("")}</select>`)}${champ("Avec", `<input type="text" id="f-avec" value="${esc(n.avec)}">`)}</div>`
    + champ("Note", `<textarea id="f-x" style="min-height:160px">${esc(sansBalises(n.x))}</textarea>`) + avisFmt(n.x)
    + champ("Suites à ajouter (une par ligne)", `<textarea id="f-su" style="min-height:70px" placeholder="Relancer l'entreprise"></textarea>`),
    `<button class="btn danger" data-a="note-del">Supprimer</button><span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">Enregistrer</button>`,
    async () => {
      const a = { titre: $("#f-t").value.trim(), nat: $("#f-nat").value, avec: $("#f-avec").value.trim(), x: $("#f-x").value.replace(/\s+$/, "") };
      const df = diffChamps(n, a, b); if (df) await ajouter(ch, { k: "nmaj", note: n.id, f: df.f, old: df.old });
      for (const x of $("#f-su").value.split("\n").map(z => z.trim()).filter(Boolean)) await ajouter(ch, { k: "nsu", note: n.id, s: { id: uid(), x, qui: "", ech: "" } });
    });
}

/* --- projet : intervenants, lots, descriptif --- */
function htmlProjet(ch) {
  const E = vue(ch), P = E.projet || {}, q = UI.q.trim().toLowerCase();
  const tel = t => t ? `<a href="tel:${esc(String(t).replace(/[^\d+]/g, ""))}">${esc(t)}</a>` : "";
  const mail = m => m ? `<a href="mailto:${esc(m)}">${esc(m)}</a>` : "";
  const parts = (E.parts || []).map(p => `<div class="row"><span class="t"><b>${esc(p.soc || p.nom)}</b><small>${esc([p.soc ? p.nom : "", p.role].filter(Boolean).join(" · "))}</small><small>${[tel(p.tel), mail(p.mail)].filter(Boolean).join(" · ")}</small></span></div>`).join("");
  const match = a => !q || (a.nr + " " + a.t + " " + a.d + " " + a.loc).toLowerCase().includes(q);
  const desc = (E.desc || []).map(d => {
    const l = (E.lots || []).find(x => x.id === d.id) || { nr: "", nom: "" }, items = d.items.filter(match);
    if (q && !items.length) return "";
    return `<details class="lot card sec" ${q ? "open" : ""}><summary class="row"><span class="t"><b>${esc(l.nr)} ${esc(l.nom)}</b><small>${esc(l.ent || "")}${l.ent ? " · " : ""}${pl(d.items.length, "article")}</small></span><span class="chev">›</span></summary>
      ${d.intro && !q ? `<div class="desc-a"><p>${esc(d.intro)}</p></div>` : ""}
      ${items.map(a => `<div class="desc-a"><b>${esc(a.nr)} ${esc(a.t)}${a.pse ? ` <span class="badge">PSE</span>` : ""}</b>${a.loc ? `<p>Localisation : ${esc(a.loc)}</p>` : ""}${a.d ? `<p>${esc(a.d)}</p>` : ""}</div>`).join("")}</details>`;
  }).join("");
  return `<section class="sec"><div class="card"><dl class="kv">${P.moa ? `<dt>Maître d'ouvrage</dt><dd>${esc(P.moa)}</dd>` : ""}${P.moe ? `<dt>Maître d'œuvre</dt><dd>${esc(P.moe)}</dd>` : ""}${P.adresse ? `<dt>Adresse</dt><dd>${esc(P.adresse)}</dd>` : ""}<dt>Mis à jour</dt><dd>${esc(heure(E.rev))}</dd></dl></div></section>
  <section class="sec"><div class="sec-h"><h2>Intervenants</h2></div><div class="card">${parts || `<p class="empty">Aucun intervenant.</p>`}</div></section>
  <section class="sec"><div class="sec-h"><h2>Descriptif</h2></div><input type="search" class="search" placeholder="Rechercher dans le descriptif" value="${esc(UI.q)}" data-a="q" aria-label="Rechercher dans le descriptif">${desc || `<div class="card"><p class="empty">${q ? "Aucun article trouvé." : "Aucun descriptif."}</p></div>`}</section>
  <section class="sec"><div class="card"><button class="row" data-a="oublier"><span class="t"><b style="color:var(--danger)">Retirer ce chantier de l'appareil</b><small>Le projet n'est pas touché au bureau.</small></span></button></div></section>`;
}

/* ---------- feuilles (formulaires) ---------- */
let SHEET = null;
function sheet(titre, body, foot, onOk) {
  $("#sh-t").textContent = titre; $("#sh-b").innerHTML = body; $("#sh-f").innerHTML = foot;
  $("#sheet").hidden = false; SHEET = { onOk };
  const f = $("#sh-b").querySelector("textarea,input[type=text]"); if (f && !ios()) setTimeout(() => f.focus(), 50);
}
function fermer() { $("#sheet").hidden = true; $("#sh-b").innerHTML = ""; if (SHEET && SHEET.close) SHEET.close(); SHEET = null; }
const champ = (lbl, html) => `<label class="fl"><span>${lbl}</span>${html}</label>`;
const opt = (v, l, s) => `<option value="${esc(v)}" ${s ? "selected" : ""}>${esc(l)}</option>`;

function formPoint(ch, cr, o) {
  const E = vue(ch), neuf = !o; o = o || { lot: UI.lastLot || "gen", type: "obs", txt: "", resp: "", ech: "", st: "ouv" };
  const repris = !neuf && o.orig && o.orig.num !== cr.num;
  const lots = [["gen", "Généralités"], ...(E.lots || []).filter(l => l.suivi !== false).map(l => [l.id, `${l.nr} ${l.nom}`])];
  const body = champ("Lot", `<select id="f-lot">${lots.map(([v, l]) => opt(v, l, v === o.lot)).join("")}</select>`)
    + champ("Texte", `<textarea id="f-txt" placeholder="Ce qui a été constaté, décidé ou demandé">${esc(o.txt)}</textarea>`)
    + `<div class="grid2">${champ("Nature", `<select id="f-type">${Object.entries(TYPES).map(([v, l]) => opt(v, l, v === o.type)).join("")}</select>`)}
       ${champ("Échéance", `<input type="date" id="f-ech" value="${esc(o.ech || "")}">`)}</div>`
    + champ("Responsable", `<select id="f-resp">${opt("", "—", !o.resp)}${(E.parts || []).map(p => opt(p.id, [p.soc, p.nom].filter(Boolean).join(" · "), p.id === o.resp)).join("")}</select>`)
    + (neuf ? "" : `<div class="btns" style="margin:4px 0 8px"><label class="btn"><input type="file" accept="image/*" multiple hidden id="f-ph">📷 Ajouter des photos</label></div>`)
    + ((o.lph || []).length ? `<div class="phs">${o.lph.map(id => `<img data-ph="${esc(id)}" alt="Photo">`).join("")}</div>` : "")
    + (o.nph ? `<p class="small muted">${pl(o.nph, "photo")} au bureau.</p>` : "");
  sheet(neuf ? "Nouveau point" : `Point ${lotNr(E, o.lot)}`, body,
    `${!neuf && !repris ? `<button class="btn danger" data-a="pt-del">Supprimer</button>` : ""}<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">${neuf ? "Ajouter" : "Enregistrer"}</button>`,
    async () => {
      const f = { lot: $("#f-lot").value, txt: $("#f-txt").value.trim(), type: $("#f-type").value, ech: $("#f-ech").value, resp: $("#f-resp").value };
      if (!f.txt) { toast("Écrivez le texte du point."); return false; }
      UI.lastLot = f.lot;
      if (neuf) await ajouter(ch, { k: "obs", cr: cr.id, o: Object.assign({ id: uid() }, f) });
      else { const d = {}; Object.keys(f).forEach(k => { if ((o[k] || "") !== f[k]) d[k] = f[k]; }); if (Object.keys(d).length) await ajouter(ch, { k: "maj", cr: cr.id, pt: o.id, f: d }); }
    });
  $("#sh-b").querySelectorAll("img[data-ph]").forEach(async im => { im.src = await photoURL(im.dataset.ph); });
  const inp = $("#f-ph"); if (inp) inp.onchange = async () => { const files = [...inp.files]; fermer(); await ajouterPhotos(ch, cr, o, files); };
  SHEET.pt = o; SHEET.cr = cr;
}
function formEntete(ch, cr) {
  sheet(`Compte rendu n° ${cr.num}`, `<div class="grid2">${champ("Date", `<input type="date" id="f-date" value="${esc(cr.date || "")}">`)}${champ("Heure", `<input type="time" id="f-h" value="${esc(cr.heure || "")}">`)}</div>
    ${champ("Lieu", `<input type="text" id="f-lieu" value="${esc(cr.lieu || "")}">`)}${champ("Météo", `<input type="text" id="f-met" value="${esc(cr.meteo || "")}" placeholder="Ensoleillé, 12 °C">`)}`,
    `<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">Enregistrer</button>`,
    async () => {
      const f = { date: $("#f-date").value || cr.date, heure: $("#f-h").value, lieu: $("#f-lieu").value.trim(), meteo: $("#f-met").value.trim() }, d = {};
      Object.keys(f).forEach(k => { if ((cr[k] || "") !== f[k]) d[k] = f[k]; });
      if (Object.keys(d).length) await ajouter(ch, { k: "crm", cr: cr.id, f: d });
    });
}
function formPresences(ch, cr) {
  const E = vue(ch), P = E.parts || [];
  const seg = p => `<span class="seg p" data-p="${esc(p.id)}">${[["P", "Présent"], ["A", "Absent"], ["E", "Excusé"]].map(([v, l]) => `<button type="button" data-v="${v}" class="${cr.pres[p.id] === v ? "on" : ""}" aria-label="${l}">${v}</button>`).join("")}</span>`;
  sheet("Présences", P.length ? `<div class="card">${P.map(p => `<div class="row"><span class="t"><b>${esc(p.soc || p.nom)}</b><small>${esc(p.role || "")}</small></span>${seg(p)}</div>`).join("")}</div><p class="small muted">P présent · A absent · E excusé. Touchez de nouveau pour effacer.</p>` : `<p class="empty">Aucun intervenant dans le projet.</p>`,
    `<span class="sp"></span><button class="btn primary" data-a="sh-ok">Terminé</button>`,
    async () => { const ch2 = {}; $("#sh-b").querySelectorAll(".seg").forEach(s => { const b = s.querySelector(".on"), v = b ? b.dataset.v : ""; if ((cr.pres[s.dataset.p] || "") !== v) ch2[s.dataset.p] = v; }); if (Object.keys(ch2).length) await ajouter(ch, { k: "crm", cr: cr.id, f: {}, pres: ch2 }); });
  $("#sh-b").onclick = e => { const b = e.target.closest(".seg button"); if (!b) return; const on = b.classList.contains("on"); b.parentNode.querySelectorAll("button").forEach(x => x.classList.remove("on")); if (!on) b.classList.add("on"); };
}
function formNote(ch) {
  const now = new Date();
  sheet("Nouvelle note", champ("Titre", `<input type="text" id="f-t" placeholder="Visite du chantier">`)
    + `<div class="grid2">${champ("Nature", `<select id="f-nat">${["Visite", "Appel", "Réunion", "Décision", "Courriel", "Autre"].map(v => opt(v, v)).join("")}</select>`)}${champ("Avec", `<input type="text" id="f-avec">`)}</div>`
    + champ("Note", `<textarea id="f-x"></textarea>`)
    + champ("Suites à donner (une par ligne)", `<textarea id="f-su" style="min-height:80px" placeholder="Relancer l'entreprise"></textarea>`),
    `<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">Ajouter</button>`,
    async () => {
      const titre = $("#f-t").value.trim(), x = $("#f-x").value.trim();
      if (!titre && !x) { toast("Écrivez un titre ou un texte."); return false; }
      const suites = $("#f-su").value.split("\n").map(s => s.trim()).filter(Boolean).map(s => ({ id: uid(), x: s, qui: "", ech: "", done: false }));
      await ajouter(ch, { k: "note", n: { id: uid(), date: isoToday(), h: now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h "), nat: $("#f-nat").value, titre: titre || "Note", avec: $("#f-avec").value.trim(), x, suites } });
    });
}
function demanderNom() {
  sheet("Votre nom", `<p class="small muted">Il signe les notes envoyées au bureau, par exemple « A. Durand ».</p>${champ("Nom", `<input type="text" id="f-nom" value="${esc(APP.dev)}" autocomplete="name">`)}`,
    `<span class="sp"></span><button class="btn primary" data-a="sh-ok">Enregistrer</button>`,
    async () => { APP.dev = $("#f-nom").value.trim().slice(0, 60); await saveApp(); render(); });
}
function formColler() {
  sheet("Relier un chantier", `<p class="small muted">Dans Prescrire Pro : Comptes rendus › Tablette de chantier › « Copier le lien », puis collez-le ici.</p>${champ("Lien de liaison", `<textarea id="f-l" style="min-height:90px" placeholder="https://prescrire.pro/chantier/#l=…"></textarea>`)}`,
    `<span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button><button class="btn primary" data-a="sh-ok">Relier</button>`,
    async () => { const L = lireLien($("#f-l").value); if (!L) { toast("Ce lien n'est pas un lien de liaison Prescrire."); return false; } fermer(); await relier(L); return false; });
}
/* lecture du QR code avec la caméra (jsQR, chargé à la demande) */
function chargerJsQR() { return window.jsQR ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "vendor/jsQR.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
async function scanner() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return formColler();
  sheet("Relier un chantier", `<div class="scan"><video id="f-v" playsinline muted></video></div><p class="small muted" style="text-align:center">Visez le QR code affiché par Prescrire Pro (Comptes rendus › Tablette de chantier).</p>`,
    `<button class="btn" data-a="coller">Coller un lien</button><span class="sp"></span><button class="btn" data-a="sh-x">Annuler</button>`, null);
  let stream = null, stop = false;
  SHEET.close = () => { stop = true; if (stream) stream.getTracks().forEach(t => t.stop()); };
  try {
    await chargerJsQR();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    if (stop) { stream.getTracks().forEach(t => t.stop()); return; }
    const v = $("#f-v"); v.srcObject = stream; await v.play();
    const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    const tick = async () => {
      if (stop) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        x.drawImage(v, 0, 0, c.width, c.height);
        const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: "dontInvert" });
        if (r && r.data) { const L = lireLien(r.data); if (L) { fermer(); await relier(L); return; } toast("Ce QR code n'est pas celui de Prescrire Pro."); }
      }
      setTimeout(() => requestAnimationFrame(tick), 120);
    };
    tick();
  } catch (e) { fermer(); toast("Caméra indisponible : collez le lien à la place."); formColler(); }
}

/* ---------- actions ---------- */
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-a],[data-tab]"); if (!t) return;
  if (t.dataset.tab) { UI.tab = t.dataset.tab; scrollTo(0, 0); render(); return; }
  const a = t.dataset.a, ch = cur();
  if (a === "sh-x") return fermer();
  if (a === "sh-ok") { const f = SHEET && SHEET.onOk; if (f) { t.disabled = true; const r = await f(); t.disabled = false; if (r === false) return; } return fermer(); }
  if (a === "home") { UI.scr = "home"; UI.c = null; scrollTo(0, 0); return render(); }
  if (a === "open") { UI.scr = "ch"; UI.c = t.dataset.c; UI.tab = "cr"; UI.cr = null; scrollTo(0, 0); render(); return synchro(cur(), true); }
  if (a === "scan") return scanner();
  if (a === "coller") { if (SHEET) fermer(); return formColler(); }
  if (a === "nom") return demanderNom();
  if (a === "sync") { if (ch) { await synchro(ch); if (!ch.err) toast(navigator.onLine ? (ch.ops.length ? "Envoyé. En attente de reprise au bureau." : "Chantier à jour.") : "Hors ligne : envoi à la prochaine connexion."); } return; }
  if (!ch) return;
  const E = vue(ch), cr = crCourant(E);
  if (a === "oublier") return oublier(ch);
  if (a === "ign-ok") { ch.ign = []; await saveCh(ch); return render(); }
  if (a === "cr-new") {
    const last = E.crs[E.crs.length - 1], rep = {};
    if (last) last.obs.filter(o => suivi(o) && o.st !== "fait").forEach(o => { rep[o.id] = uid(); });
    const id = uid(); UI.cr = id;
    const now = new Date();
    await ajouter(ch, { k: "cr", cr: id, x: { date: isoToday(), heure: now.toTimeString().slice(0, 5), lieu: last ? last.lieu : "", base: last ? last.id : "", rep } });
    toast(last ? `Compte rendu créé : ${pl(Object.keys(rep).length, "point")} repris du n° ${last.num}.` : "Premier compte rendu créé.");
    return;
  }
  if (a === "note-del") { const x = SHEET_NOTE; if (!x || !confirm(`Supprimer la note « ${x.n.titre || "Note"} » ? Elle sera aussi supprimée au bureau.`)) return; fermer();
    await ajouter(ch, { k: "ndel", note: x.n.id, old: x.b ? { titre: x.b.titre || "", x: sansBalises(x.b.x || "") } : {} }); return toast("Note supprimée."); }
  if (a === "note-ed") { const n = E.notes.find(z => z.id === t.dataset.n); if (n) formNoteEd(ch, n); return; }
  if (a.startsWith("reu")) {
    if (a === "reu-new") return formReuEntete(ch, null);
    const c = reuCourant(E); if (!c) return;
    if (a === "reu-ed") return formReuEntete(ch, c);
    if (a === "reu-pt-new") return formReuPoint(ch, c, null);
    if (a === "reu-pt") { const d = c.dev.find(z => z.id === t.dataset.pt); if (d) formReuPoint(ch, c, d); return; }
    if (a === "reu-act-new") return formReuAction(ch, c, null);
    if (a === "reu-act") { if (e.target.closest(".chk")) return; const x = c.act.find(z => z.id === t.dataset.ac); if (x) formReuAction(ch, c, x); return; }
    if (a === "reu-fait") { e.stopPropagation(); const x = c.act.find(z => z.id === t.dataset.ac); if (!x) return; const b = baseReu(ch, c.id), bx = b && b.act.find(z => z.id === x.id);
      const v = x.etat === "ok" ? "af" : "ok"; return ajouter(ch, { k: "ramaj", cr: c.id, a: x.id, f: { etat: v }, old: bx ? { etat: bx.etat } : {} }); }
    if (a === "reu-pres") { const cid = t.closest(".seg").dataset.c; return ajouter(ch, { k: "reum", cr: c.id, f: {}, pres: { [cid]: t.dataset.v } }); }
    return;
  }
  if (!cr && a !== "note-new" && a !== "suite") return;
  if (a === "cr-edit") return formEntete(ch, cr);
  if (a === "pres") return formPresences(ch, cr);
  if (a === "pt-new") return formPoint(ch, cr, null);
  if (a === "lever") { e.stopPropagation(); const o = cr.obs.find(x => x.id === t.dataset.pt); if (!o || cr.st === "diffuse") return; return ajouter(ch, { k: "maj", cr: cr.id, pt: o.id, f: { st: o.st === "fait" ? "ouv" : "fait" } }); }
  if (a === "pt") { if (e.target.closest(".chk")) return; const o = cr.obs.find(x => x.id === t.dataset.pt); if (!o) return; if (cr.st === "diffuse") return toast("Ce compte rendu est diffusé : consultation seulement."); return formPoint(ch, cr, o); }
  if (a === "pt-del") { const o = SHEET && SHEET.pt; if (!o || !confirm("Supprimer ce point ?")) return; fermer(); return ajouter(ch, { k: "del", cr: cr.id, pt: o.id }); }
  if (a === "note-new") return formNote(ch);
  if (a === "suite") { const n = E.notes.find(z => z.id === t.dataset.n), s = n && n.suites.find(z => z.id === t.dataset.s); if (!s) return;
    if (n.pend && !s.pend) { const op = ch.ops.find(o => o.k === "note" && o.n.id === n.id && !o._s); if (op) { const s0 = op.n.suites.find(z => z.id === s.id); if (s0) { s0.done = !s0.done; return fini(ch); } } }
    return ajouter(ch, { k: "suite", note: n.id, su: s.id, done: !s.done }); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset.a === "cr-sel") { UI.cr = t.value; render(); }
  if (t.dataset.a === "reu-sel") { UI.reu = t.value; render(); }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.a === "q") { UI.q = t.value; clearTimeout(UI.qt); UI.qt = setTimeout(() => { const p = t.selectionStart; render(); const n = $('[data-a="q"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (er) { } } }, 250); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#sheet").hidden) fermer();
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('.pt[role="button"],.row[role="button"]')) { e.preventDefault(); e.target.click(); }
});
$("#sheet").addEventListener("click", e => { if (e.target.id === "sheet") fermer(); });
addEventListener("online", () => { render(); toutSynchro(); });
addEventListener("offline", render);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { const ch = cur(); if (ch) synchro(ch, true); else toutSynchro(); } });
setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine) { const ch = cur(); if (ch) synchro(ch, true); } }, 60000);

/* ---------- démarrage ---------- */
(async function demarrer() {
  try {
    APP = Object.assign({ dev: "", ids: [] }, await DB.get("kv", "app") || {});
    for (const c of APP.ids) { const ch = await DB.get("kv", "ch:" + c); if (ch) CHS[c] = ch; }
    APP.ids = APP.ids.filter(c => CHS[c]);
  } catch (e) { $("#main").innerHTML = `<p class="note err">Stockage indisponible sur cet appareil (navigation privée ?) : Prescrire Chantier ne peut pas garder vos chantiers.</p>`; return; }
  const L = location.hash ? lireLien(location.hash) : null;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (APP.ids.length === 1 && !L) { UI.scr = "ch"; UI.c = APP.ids[0]; }
  render();
  if (L) await relier(L); else toutSynchro();
  addEventListener("hashchange", () => { const L2 = lireLien(location.hash); if (!L2) return; history.replaceState(null, "", location.pathname + location.search); relier(L2); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => { });
})();
