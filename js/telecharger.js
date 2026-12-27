// Écran « Télécharger l'affiche », trois usages (26/12) : Imprimer (PDF HD, proposé d'abord), Tirage photo (JPG HD), Réseaux sociaux
// (JPG léger). Papier, PNG, version légère, fonds perdus, styles et exemplaires : dans le volet « Papier, PNG et réglages avancés ».
// app : fonctions et état de l'éditeur, fournis par js/app.js (voir setupDownload là-bas).

import { V, FORMATS, PRINT_TIPS, STYLES, stylesPour, MASQUES, CUSTOM_CM, BLEED_MM, customKey, formatOf, sizeOf, styleOf, dpiFor, lowDpiFor } from "./config.js";
import { buildModel } from "./model.js";
import { renderPoster, renderInsta } from "./poster.js";
import { creditPt, creditText } from "./credits.js";
import { plansFor, cellsOn, pdfPage, startSheet, putOnSheet, markSheet, setJpegDpi, setPngDpi } from "./print.js";
import { newZip, crc32 } from "./zip.js";
import * as avis from "./avis.js";
import { askPrint } from "./souhait.js";

const $ = id => document.getElementById(id), NB = "\u00a0";
const tous = () => Object.keys(stylesPour(styleOf(app.state.style)));   // les styles proposés, et celui de l'affiche
const num = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toString().replace(".", ",");
const pl = (n, m) => `${n}${NB}${m}${n > 1 ? "s" : ""}`;
const cm = (w, h) => `${num(w / 10)}${NB}×${NB}${num(h / 10)}${NB}cm`;
const pause = () => new Promise(r => setTimeout(r, 20));   // laisse la page respirer entre deux rendus
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
const TOO_BIG = "Image trop grande pour ce navigateur";

let low = false, png = false;   // choix du volet : version légère, PNG au lieu du fichier de l'usage
let app, on = false, mode = "print", all = false, copies = 1, paper = 0, pageNo = 0, job = null, done = false;
let ready = null;   // téléphone : dernier fichier créé, { file, finish }, à enregistrer ou à envoyer

// ------------------------------------------------------------------ poids estimés
// Mo mesurés dans Chromium sur la rando Stevenson, à 0,9, 2,2, 8,7 et 25,4 millions de pixels : [JPG, PDF, PNG] pour chaque style.
// L'écran l'annonce avec « ≈ » : le poids réel dépend du chemin.
const MPX = [0, .93, 2.18, 8.7, 25.44];
const WEIGHTS = {
  carte: [[.26, .32, 1.17], [.48, .61, 2.29], [1.44, 1.82, 7.69], [3.03, 3.90, 17.64]],
  recit: [[.37, .43, .41], [.73, .86, .73], [1.76, 2.06, 1.54], [2.84, 3.31, 2.72]],
  frontiere: [[.14, .16, .15], [.27, .32, .26], [.61, .72, .64], [1.17, 1.37, 1.37]],
  partir: [[.28, .35, 1.89], [.53, .68, 4.09], [1.45, 1.89, 13.54], [3.04, 4.08, 33.36]],   // avec de vraies photos : le poids dépend surtout d'elles
  pleine: [[.16, .21, 1.50], [.30, .41, 3.29], [.84, 1.18, 10.56], [1.77, 2.58, 25.50]],
  horizons: [[.16, .20, .22], [.28, .33, .34], [.67, .80, .90], [1.34, 1.59, 1.80]],
  cahier: [[.25, .30, .30], [.43, .52, .41], [1.14, 1.33, 1.09], [2.50, 2.91, 2.45]],
  mosaique: [[.20, .26, .39], [.34, .43, .55], [.81, 1.00, 1.59], [1.56, 1.89, 1.85]],
  crete: [[.23, .28, 1.09], [.54, .67, 2.93], [1.49, 1.86, 9.95], [2.65, 3.39, 20.43]],
  minimal: [[.09, .11, .16], [.14, .17, .24], [.37, .44, .60], [.76, .92, 1.25]],
  pixel: [[.28, .34, .34], [.55, .67, .45], [1.35, 1.63, .81], [2.20, 2.61, 1.22]],
  blocs: [[.27, .34, .94], [.56, .71, 2.29], [1.58, 1.99, 7.36], [3.13, 3.99, 16.07]],
  manga: [[.29, .34, .51], [.70, .81, 1.10], [1.89, 2.20, 2.73], [3.40, 3.97, 4.98]],
  kawaii: [[.19, .24, .37], [.37, .46, .69], [.94, 1.15, 1.61], [1.77, 2.15, 2.96]],
  pop: [[.45, .54, .64], [.97, 1.17, 1.29], [2.40, 2.92, 2.91], [4.19, 5.07, 5.50]],
};
const KIND = { jpg: 0, pdf: 1, png: 2 };
function weightOf(style, kind, mpx) {
  const v = [0, ...WEIGHTS[style].map(x => x[KIND[kind]])]; let i = MPX.findIndex(m => m >= mpx); if (i < 1) i = MPX.length - 1;
  return v[i - 1] + (v[i] - v[i - 1]) * (mpx - MPX[i - 1]) / (MPX[i] - MPX[i - 1]);
}
const mo = v => v < .1 ? `${Math.max(10, Math.round(v * 100) * 10)}${NB}ko` : `${num(v, v < 1 ? 2 : v < 10 ? 1 : 0)}${NB}Mo`;

// ------------------------------------------------------------------ réglages courants
// nom public du chemin (OpenStreetMap), proposé avec l'avis ; jamais le titre ni le nom d'un fichier GPX
const trailName = () => app.state.route?.source === "wmt" ? app.state.route.name || "" : "";
const kinds = () => all ? tous() : [styleOf(app.state.style)];
// Format exact d'abord, sauf pour imprimer plusieurs affiches : là, le moins de feuilles possible. Un labo photo, lui, attend une image par tirage.
const papers = (f, total) => { const p = plansFor(f, total); return total === 1 || mode === "photo" ? p.sort((a, b) => (b.exact ? 1 : 0) - (a.exact ? 1 : 0)) : p; };
function current() {
  const f = sizeOf(app.state), styles = kinds(), total = styles.length * copies, plans = papers(f, total), plan = plans[Math.min(paper, plans.length - 1)];
  const output = png ? "png" : mode === "photo" ? "jpg" : "pdf";
  return { f, styles, total, plans, plan, output, dpi: dpiOf(f, plan, output) };
}
const small = () => matchMedia("(pointer:coarse) and (max-width:899px), (pointer:coarse) and (max-height:500px)").matches;   // téléphone
const hdDpi = (w, h) => dpiFor(w, h, small());
// Une image de feuille entière a plus de pixels que l'affiche seule : on s'adapte à la plus grande des deux
const dpiOf = (f, plan, output, fit = low ? lowDpiFor : hdDpi) => output === "pdf" ? fit(f.w, f.h) : Math.min(fit(f.w, f.h), fit(plan.W, plan.H));
const SEEN = { 300: 30, 200: 45, 150: 60, 100: 90 };   // distance (cm) où deux points voisins ne se distinguent plus, pour une vue de 10/10

function radios(box, list, pick) {   // list : { key, on, html }
  const had = box.contains(document.activeElement);
  box.innerHTML = "";
  for (const it of list) {
    const b = document.createElement("button"); b.type = "button"; b.className = it.cls || ""; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", !!it.on); b.dataset.key = it.key;
    b.innerHTML = it.html; b.addEventListener("click", () => pick(it.key)); box.appendChild(b);
  }
  app.radioKeys(box);
  if (had) box.querySelector("[aria-checked=true]")?.focus();
}
const row = (name, desc, right, tag = "") => `<i aria-hidden="true"></i><span class="dl-t"><b>${name}${tag && ` <em>${tag}</em>`}</b><small>${desc}</small></span><span class="dl-r">${right}</span>`;

const SIZE_NAME = { "carte-postale": ["10 × 15", "Carte postale"], A4: ["A4", "21 × 29,7"], A3: ["A3", "29,7 × 42"], A2: ["A2", "42 × 59,4"], A1: ["A1", "59,4 × 84,1"] };
let customOpen = false;
const reset = () => { done = false; ready = null; $("export-status").textContent = ""; $("export-status").classList.remove("err"); };

function setFormat(k) {
  const s = app.state; reset(); customOpen = false; paper = pageNo = 0;
  if (k !== s.format) { s.format = k; s.sized = true; s.dpi = formatOf(k).dpi; app.changed({ preview: false }); }
  render();
}
function onCustom() {
  const a = $("custom-w").value.trim(), b = $("custom-h").value.trim(), s = app.state;
  if (!a || !b) return;
  const key = customKey(a, b);
  if (!key) { $("custom-msg").textContent = `Indiquez des tailles en centimètres, de ${CUSTOM_CM.min} à ${CUSTOM_CM.maxW} × ${CUSTOM_CM.maxH} cm au plus.`; return; }
  // la feuille suit le sens dans lequel les tailles sont saisies (50 × 40 : paysage)
  const n = v => parseFloat(v.replace(",", ".")), o = n(a) > n(b) ? "paysage" : n(a) < n(b) ? "portrait" : s.orient;
  reset(); paper = pageNo = 0; s.format = key; s.sized = true; s.dpi = formatOf(key).dpi;
  if (o !== s.orient) app.setOrient(o); else app.changed({ preview: false });
  render();
}

export function render() {
  if (!on) return;
  renderUses();
  $("dl-print").hidden = mode === "share"; $("dl-share").hidden = mode !== "share";
  if (mode === "share") renderShare(); else renderPrint();
}
// Les trois usages. La résolution annoncée est celle du fichier que l'on obtiendra pour la taille choisie.
function renderUses() {
  const f = sizeOf(app.state), dpi = hdDpi(f.w, f.h);
  const uses = [["print", "Imprimer", `PDF haute définition, ${dpi} dpi, au format exact`], ["photo", "Tirage photo", `JPG haute définition, ${dpi} dpi, pour un labo photo`], ["share", "Réseaux sociaux", "JPG léger pour e-mail, WhatsApp, Facebook…"]];
  radios($("dl-mode"), uses.map(([k, n, d]) => ({ key: k, on: k === mode, cls: "dl-row", html: `<i aria-hidden="true"></i><span class="dl-t"><b>${n}</b><small>${d}</small></span>` })), pickUse);
}
function pickUse(k) {
  if (k === mode) return;
  low = png = false; paper = pageNo = 0;   // chaque usage repart de son fichier conseillé ; taille, styles et exemplaires restent
  if (!job) reset();
  setMode(k);
}
function renderScope(box) {
  radios(box, [{ key: "un", on: !all, html: `Ce style${NB}: ${STYLES[styleOf(app.state.style)].label}` }, { key: "tous", on: all, html: `Les ${tous().length} styles` }],
    k => { all = k === "tous"; paper = pageNo = 0; reset(); render(); });
}
function renderPrint() {
  const s = app.state, { f, styles, total, plans, plan, output, dpi } = current(), many = plan.pages > 1, custom = customOpen || !!f.custom;
  pageNo = Math.min(pageNo, plan.pages - 1);
  // taille de l'affiche
  const keys = Object.keys(FORMATS), size = k => { const [n, d] = SIZE_NAME[k] || [k.replace("x", " × "), ""]; return { key: k, on: !custom && s.format === k, cls: "dl-size", html: `<b>${n}</b><small>${d}</small>` }; };
  $("dl-sizes").innerHTML = `<p>Feuilles standard</p><p>Tailles de cadre (cm)</p><p>Autre taille</p>`;
  const list = document.createElement("div"); radios(list, [...keys.map(size), { key: "", on: custom, cls: "dl-size", html: "<b>Sur mesure</b><small>Votre taille</small>" }], k => { if (k) return setFormat(k); customOpen = true; reset(); render(); $("custom-w").focus(); });
  const [t1, t2, t3] = [...$("dl-sizes").children]; [...list.children].forEach((b, i) => (i < 5 ? t2 : i < keys.length ? t3 : null) ? $("dl-sizes").insertBefore(b, i < 5 ? t2 : t3) : $("dl-sizes").append(b)); void t1;
  app.radioKeys($("dl-sizes"));
  $("custom-format").hidden = !custom;
  if (f.custom && !$("custom-format").contains(document.activeElement)) { $("custom-w").value = num(f.w / 10); $("custom-h").value = num(f.h / 10); }
  $("custom-msg").textContent = f.custom ? "" : `De ${CUSTOM_CM.min} à ${CUSTOM_CM.maxW} × ${CUSTOM_CM.maxH} cm.`;
  // à imprimer
  renderScope($("export-scope"));
  $("copies-label").textContent = all ? "Exemplaires de chaque" : "Exemplaires"; $("copies").textContent = copies;
  $("copies-less").disabled = copies < 2; $("copies-more").disabled = copies >= MAX_COPIES;
  // papier
  const dims = cm(f.w, f.h);
  radios($("dl-papers"), plans.map((p, i) => ({ key: i, on: p === plan, cls: "dl-row", html: p.exact
    ? row("Taille exacte", total > 1 ? `Une affiche par page, ${dims}` : `${dims}, rien à couper`, pl(p.pages, "page"))
    : row(`Feuille ${p.name}`, `${total === 1 ? cm(p.W, p.H) : `${p.n} par feuille`}, ${p.cut ? "à couper" : "rien à couper"}`, pl(p.pages, "feuille"), i === 0 && plans.length > 1 ? "Conseillée" : "") })),
    i => { paper = +i; pageNo = 0; reset(); render(); });
  // fichier et définition
  radios($("dl-def"), [{ key: "hd", on: !low, html: "Haute définition" }, { key: "bd", on: low, html: "Plus légère" }], k => { low = k === "bd"; paper = pageNo = 0; reset(); render(); });
  const guess = kind => { const d = dpiOf(f, plan, kind), mpx = f.w * f.h * (d / 25.4) ** 2 / 1e6; return styles.reduce((t, k) => t + weightOf(k, kind, mpx), 0) * (kind === "pdf" ? 1 : copies); };   // PDF : une image répétée n'est écrite qu'une fois
  const zip = many ? " (ZIP)" : "";
  const files = [mode === "photo" ? ["jpg", (low ? "JPG" : "JPG haute définition") + zip, many ? `${pl(plan.pages, "image")} dans un dossier ZIP.` : "Le format demandé par les labos photo."]
    : ["pdf", low ? "PDF" : "PDF haute définition", many ? `Un seul fichier de ${pl(plan.pages, "page")}.` : "Garde la taille exacte de l'affiche."], ["png", "PNG" + zip, many ? `${pl(plan.pages, "image")} sans perte de compression.` : "Sans perte de compression. Pour retoucher ou archiver."]];
  radios($("dl-files"), files.map(([k, n, d]) => ({ key: k, on: output === k, cls: "dl-row", html: row(n, d, "≈ " + mo(guess(k))) })), k => { png = k === "png"; reset(); render(); });
  $("dl-dpi").innerHTML = low ? `<b>${dpi} dpi.</b> Pour un essai sur votre imprimante ou un envoi. Pour un beau tirage, gardez la haute définition.` : `<b>${dpi} dpi, réglés selon la taille.</b> Textes et tracé nets à partir de ${SEEN[dpi]} cm de distance.${hasPhoto(styles) ? " Votre photo garde sa propre définition : si elle est trop petite pour ce format, le contrôle qualité vous le dit." : ""}${dpiFor(f.w, f.h) > hdDpi(f.w, f.h) ? ` Sur un ordinateur, cette taille sort en ${dpiFor(f.w, f.h)} dpi.` : ""}`;
  $("bleed-f").hidden = !(!low && output === "pdf" && plan.n === 1 && !plan.cut); $("bleed").checked = !!s.bleed;
  // résumé et bouton
  $("dl-recap").textContent = `${total > 1 ? total + " affiches" : "1 affiche"} de ${dims}, ${low ? "version légère" : "haute définition"}, ${dpi} dpi, ${plan.exact ? pl(plan.pages, "page") : pl(plan.pages, "feuille") + " " + plan.name}`;
  $("btn-send").hidden = !ready || !!job; if (ready) $("btn-send").textContent = `Envoyer ${fileWord(ready.file)} avec un message`;
  if (!job) { $("btn-export").disabled = false; $("btn-export").textContent = ready && IOS ? `Enregistrer ${fileWord(ready.file)}` : done ? "Télécharger à nouveau" : `Télécharger le ${output.toUpperCase()}, ≈ ${mo(guess(output))}`; }
  // au centre
  $("dl-name").textContent = plan.exact ? `Papier ${dims}` : `Feuille ${plan.name}, ${cm(plan.W, plan.H)}`;
  $("dl-how").textContent = plan.exact ? mode === "photo" ? `${total > 1 ? `Commandez ${total} tirages` : "Commandez un tirage"} de ${dims}. Il n'y a rien à couper.`
      : `Demandez une impression à «${NB}100${NB}%${NB}», en ${dims}. Si votre imprimeur n'a que des feuilles A4, A3…, choisissez-en une dans «${NB}Papier, PNG et réglages avancés${NB}».`
    : `Demandez ${many ? plan.pages + " feuilles" : "une feuille"} ${plan.name} «${NB}à${NB}100${NB}%${NB}», sans «${NB}ajuster à la page${NB}». ` + (plan.cut ? `Coupez ensuite aux traits${NB}: vous aurez ${total > 1 ? total + " affiches" : "une affiche"} de ${dims}.` : "Il n'y a rien à couper.");
  pager("dl", pageNo, plan.pages, plan.exact ? "Page" : "Feuille");
  const pt = creditPt(f.w, f.h), text = creditText(buildModel(s));
  $("dl-credit-how").textContent = `Sur une ligne, en bas de chaque affiche. Imprimées en ${pt} points${NB}:`;
  $("dl-credit").textContent = text; $("dl-credit").style.fontSize = pt + "pt";
  renderTips(plan);
  drawStage();
}
const hasPhoto = styles => app.state.photo?.on || styles.some(k => STYLES[k].photos);
const MAX_COPIES = 20;
function pager(id, i, n, word) {
  $(id + "-pager").hidden = n < 2; $(id + "-page").textContent = `${word} ${i + 1} sur ${n}`;
  $(id + "-prev").disabled = i === 0; $(id + "-next").disabled = i >= n - 1;
}
function renderTips(plan) {
  const esc = app.esc, tips = (PRINT_TIPS[app.state.format] || []).filter(t => mode === "photo" ? t.url : !t.url);   // les labos cités demandent un JPG
  $("print-tips").innerHTML = `<ul>${plan.cut ? "<li>Imprimeur ou reprographie près de chez vous : demandez s'il peut aussi faire la coupe.</li>" : ""}${tips.map(t => `<li>${t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.name)}</a>` : esc(t.name)} : ${esc(t.note)}</li>`).join("")}</ul>
    ${tips.some(t => t.url) ? `<p class="muted">Offres relevées sur ces sites le 21 décembre 2026 ; elles peuvent changer. Pour ces labos, choisissez le papier « Taille exacte ».</p>` : ""}<p class="muted">Pour un imprimeur professionnel, demandez sa marge de fond perdu (souvent 3 à 5 mm).</p>`;
  $("tips-t").textContent = mode === "photo" ? "Quel labo photo ?" : "Où l'imprimer ?";
  $("print-tips").parentElement.hidden = !$("print-tips").querySelector("li");
}

// ------------------------------------------------------------------ aperçu de la feuille
const cache = new Map();   // affiches déjà dessinées pour l'aperçu
const issues = new Map();   // remarques du contrôle qualité, par style dessiné
let stageId = 0, cacheKey = "";
async function thumb(style, px) {   // px : petit côté
  const s = app.state, f = sizeOf(s), key = JSON.stringify([{ ...app.copy(), style: 0, output: 0, dpi: 0, bleed: 0 }, s.route?.points?.length, app.elevPending(), app.photoKey()]);
  if (key !== cacheKey) { cache.clear(); issues.clear(); cacheKey = key; }
  const size = px <= 260 ? 260 : px <= 560 ? 560 : 1000, id = style + size;
  if (!cache.has(id)) cache.set(id, (async () => {
    const c = document.createElement("canvas"), info = await renderPoster(c, await app.withPhoto(buildModel({ ...s, style })), app.pageLayout(s, size / Math.min(f.w, f.h)), {}); issues.set(style, app.qualityIssues(info, style)); return c;
  })().catch(e => { cache.delete(id); throw e; }));
  return cache.get(id);
}
async function drawStage() {
  const id = ++stageId, { f, styles, total, plan } = current(), box = $("dl-stage"), cv = $("dl-canvas"), cells = cellsOn(plan, pageNo, total, f);
  const phone = matchMedia("(max-width:899px)").matches, W = box.clientWidth, H = phone ? 320 : Math.max(420, Math.min(720, innerHeight - 330));
  const css = Math.min(W / plan.W, H / plan.H), r = Math.min(2, devicePixelRatio || 1), k = css * r;
  const sheet = startSheet(plan, k), g = sheet.getContext("2d"), show = () => { cv.width = sheet.width; cv.height = sheet.height; cv.getContext("2d").drawImage(sheet, 0, 0); };
  cv.style.width = plan.W * css + "px"; cv.style.height = plan.H * css + "px";
  cv.setAttribute("aria-label", `Aperçu : ${pl(cells.length, "affiche")} sur ${plan.exact ? "le papier" : "la feuille " + plan.name}`);
  g.fillStyle = "#e9e7e1"; for (const c of cells) g.fillRect(c.x * k, c.y * k, c.w * k, c.h * k);
  const lines = () => { markSheet(sheet, k, plan, cells); if (plan.cut) { g.save(); g.setLineDash([4 * r, 3 * r]); g.strokeStyle = "#8a8880"; g.lineWidth = r; for (const c of cells) g.strokeRect(c.x * k, c.y * k, c.w * k, c.h * k); g.restore(); } };
  lines(); show(); $("dl-msg").textContent = "";
  let failed = 0;
  for (const [i, c] of cells.entries()) {
    const style = styles[Math.floor((pageNo * plan.n + i) / copies)];
    try { const img = await thumb(style, Math.min(c.w, c.h) * k); if (id !== stageId) return; putOnSheet(sheet, k, c, cells, img); }
    catch (e) { console.warn("Aperçu non calculé", style, e); failed++; }
    if (id !== stageId) return;
    lines(); show(); if (i < cells.length - 1) await pause();
    if (id !== stageId) return;
  }
  if (!job) {
    const notes = new Map(), drawn = styles.filter(x => issues.has(x));
    for (const x of drawn) for (const t of issues.get(x)) notes.set(t, [...(notes.get(t) || []), x]);
    $("quality").hidden = drawn.length < styles.length && !notes.size;   // « rien à signaler » seulement quand tout a été dessiné
    showNotes(notes, drawn.length);
  }
  if (failed) $("dl-msg").textContent = "Une partie de l'aperçu n'a pas pu être dessinée.";
}

// ------------------------------------------------------------------ fichier à imprimer
// Image agrandie de `n` pixels de chaque côté, en étirant le pixel du bord (fond perdu)
function withBleed(src, n) {
  const w = src.width, h = src.height, c = document.createElement("canvas"); c.width = w + 2 * n; c.height = h + 2 * n;
  const g = c.getContext("2d"); if (!g) throw new Error(TOO_BIG);
  g.imageSmoothingEnabled = false;
  for (const [sx, sw, dx, dw] of [[0, 1, 0, n], [0, w, n, w], [w - 1, 1, n + w, n]]) for (const [sy, sh, dy, dh] of [[0, 1, 0, n], [0, h, n, h], [h - 1, 1, n + h, n]]) g.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
  return c;
}
const free = c => { if (c) c.width = c.height = 0; };   // libère la mémoire tout de suite (téléphone)
async function encode(canvas, type, dpi, q) {
  const blob = await toBlob(canvas, type, q); if (!blob) throw new Error(TOO_BIG);
  const b = new Uint8Array(await blob.arrayBuffer());
  return type === "image/png" ? setPngDpi(b, dpi, crc32) : setJpegDpi(b, dpi);
}
const status = (t, err = false) => { $("export-status").textContent = t; $("export-status").classList.toggle("err", err); };

// jsPDF (lib/) : chargé en ouvrant l'écran Télécharger
let pdfLib = null;
const loadPdf = () => pdfLib ||= new Promise((ok, no) => {
  const s = document.createElement("script"); s.src = "lib/jspdf.umd.min.js" + V;
  s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { pdfLib = null; s.remove(); no(new Error("L'outil qui écrit les PDF n'a pas pu être chargé. Vérifiez votre connexion internet, puis réessayez.")); };
  document.head.append(s);
});

// iPhone et iPad : un fichier « téléchargé » s'ouvre dans une page du navigateur, à une adresse « blob: » qui n'existe que sur ce téléphone.
// Un PDF reçu dans WhatsApp le 27/12 portait ce lien mort : sans doute partagé depuis cette page (déduit, non reproduit sur un iPhone). On passe donc par le menu de partage du
// téléphone, qui sait aussi enregistrer. Il ne s'ouvre que juste après un toucher : d'où un second bouton, une fois le fichier créé.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // un iPad se présente comme un Mac
const canSend = files => { try { return !!navigator.canShare?.({ files }); } catch { return false; } };
const fileWord = f => /zip$/.test(f.name) ? "le dossier ZIP" : /pdf$/.test(f.name) ? "le PDF" : "l'image";
// Vrai si le fichier est parti. Sans message, rien n'est ajouté : « Enregistrer dans Fichiers » garderait aussi le texte.
async function sendFiles(files, message) {
  try { await navigator.share(message ? { files, title: app.state.title || "MY TRACK Editions", text: app.shareText() } : { files }); return true; }
  catch (e) { if (e.name === "AbortError") return false; throw e; }
}
async function sendReady(message) {
  const r = ready; if (!r) return;
  try { if (await sendFiles([r.file], message)) r.finish(); }
  catch (e) { console.warn("Menu de partage non ouvert", e); if (message) status("Le menu de partage ne s'est pas ouvert. Joignez le fichier enregistré à votre message.", true); else { app.download(r.file, r.file.name); r.finish(); } }
}

async function exportHD() {
  if (ready && IOS && !job) return sendReady(false);
  const btn = $("btn-export");
  if (job) { job.stop = true; btn.disabled = true; btn.textContent = "Arrêt après le style en cours…"; return; }
  if (!app.state.route?.points?.length) return;
  const me = job = { stop: false }; done = false; ready = null; $("btn-send").hidden = true;
  if (all) btn.textContent = "Arrêter"; else btn.disabled = true;
  try {
    if (app.elevPending()) { status("Les altitudes arrivent, le fichier sera créé juste après…"); await app.elevDone(); }
    // réglages figés : on peut continuer à modifier l'affiche pendant le calcul
    const cur = { ...current(), copies, all }, snap = { ...structuredClone(app.state), ...(low ? { bleed: false } : {}) }, keep = app.keeper();
    let res = null, dpi = cur.dpi;
    // trop de pixels pour ce navigateur : on recommence un cran plus bas plutôt que d'échouer
    while (!res) {
      try { res = await produce(snap, { ...cur, dpi }, me); }
      catch (e) { const next = { 300: 200, 200: 150, 150: 100 }[dpi]; if (!String(e.message).startsWith(TOO_BIG) || !next) throw e; dpi = next; status(`Image trop lourde pour cet appareil : nouvel essai à ${dpi} dpi…`); }
    }
    if (me.stop) { status("Téléchargement arrêté."); return; }
    const { blob, name, missing, failed, model, count } = res, { f, plan, output } = cur;
    const file = new File([blob], name, { type: blob.type || (/zip$/.test(name) ? "application/zip" : "") }), byMenu = matchMedia("(pointer:coarse)").matches && canSend([file]), later = byMenu && IOS;
    let counted = false;
    const finish = () => { if (counted) return; counted = true; app.countDownload(cur.all ? "tous" : styleOf(snap.style), snap.format, output); if (!missing && !failed.length) askAfter($("btn-export").parentElement); };
    if (byMenu) ready = { file, finish };
    if (!later) app.download(blob, name);
    done = true;
    status((later ? `Touchez «${NB}Enregistrer${NB}», puis «${NB}Enregistrer ${/(jpg|png)$/.test(name) ? "l'image" : "dans Fichiers"}${NB}». ` : "") + `Fichier prêt, ${mo(blob.size / 1e6)}${NB}: ${name}` + (dpi < cur.dpi ? `. Résolution ramenée à ${dpi} dpi, la plus haute que cet appareil accepte` : "")
      + (missing ? `. Attention${NB}: ${missing} morceau(x) de carte manquant(s), réessayez` : "") + (failed.length ? `. Non créé${NB}: ${failed.join(", ")}. Réessayez` : "") + ".", !!missing || !!failed.length);
    if (!later) finish();
    await keep({ title: model.title, participants: model.participants, dates: model.datesText, format: f.label + (plan.exact || !plan.cut ? "" : ` sur ${plan.name}`) + (cur.all ? ` · ${count} styles` : ""),
      output, dpi, size: `${Math.round(f.w * dpi / 25.4)} × ${Math.round(f.h * dpi / 25.4)} px`, fileName: name }, t => { $("export-status").textContent += " " + t; });
  } catch (e) { console.error(e); status(String(e.message).startsWith(TOO_BIG) ? TOO_BIG + " : choisissez une taille plus petite ou utilisez un ordinateur." : e.message, true); }
  finally { job = null; btn.disabled = false; render(); }
}
// Après un téléchargement, une seule question à la fois : l'affiche imprimée, puis les étoiles une fois la première répondue
const askAfter = place => {
  const stars = () => avis.ask(place, trailName());
  if (!askPrint(place, stars)) stars();
  if (place.querySelector("form.avis")) place.scrollIntoView({ block: "nearest" });
};
async function produce(snap, { f, styles, total, plan, output, dpi, copies, all }, me) {
  const k = dpi / 25.4, pdfOut = output === "pdf", type = output === "png" ? "image/png" : "image/jpeg", ext = output === "png" ? "png" : "jpg";
  const notes = new Map(), failed = [], pdfImages = [], pages = [];
  const base = app.fileName(dpi, snap, all ? null : styles[0]) + (copies > 1 ? `-x${copies}` : "") + (plan.exact || !plan.cut ? "" : `-sur-${plan.name}`);
  const jsPDF = pdfOut && await loadPdf();
  const zip = !pdfOut && plan.pages > 1 ? newZip() : null, whole = plan.n === 1 && !plan.cut;   // whole : l'image est l'affiche elle-même
  let sheet = null, cells = null, pos = 0, missing = 0, model = null, count = 0, last = null;
  const addPage = async (canvas, name) => { const b = await encode(canvas, type, dpi, .92); if (zip) zip.add(name + "." + ext, b); else pages.push(b); };
  const closeSheet = async () => { markSheet(sheet, k, plan, cells); await addPage(sheet, `${base}-feuille-${Math.ceil(pos / plan.n)}`); free(sheet); sheet = null; };
  try {
    for (const [i, key] of styles.entries()) {
      if (me.stop) return {};
      const step = all ? `${i + 1}/${styles.length}, ${STYLES[key].label}${NB}: ` : "", m = await app.withPhoto(buildModel({ ...snap, style: key }));
      if (m.empty) throw new Error("L'affiche est vide.");
      status(step + "préparation…"); await pause();
      const canvas = document.createElement("canvas"); let bled = null;
      try {
        const info = await renderPoster(canvas, m, app.pageLayout(snap, k), { onProgress: (a, b) => status(step + `carte haute définition, ${a}/${b} morceaux…`) });
        status(step + "compression de l'image…");
        // styles à fond coloré : la couleur continue dans les 3 mm autour de la coupe
        const n = key !== "carte" && (plan.cut || pdfOut && whole && snap.bleed) ? Math.round(BLEED_MM * k) : 0;
        if (n) bled = withBleed(canvas, n);
        if (pdfOut) pdfImages.push({ id: key, bleed: !!n, jpg: await encode(bled || canvas, "image/jpeg", dpi, .95) });
        else for (let c = 0; c < copies; c++) {
          if (whole) { await addPage(canvas, `${String(pos + 1).padStart(2, "0")}-${app.fileName(dpi, snap, key, true)}${copies > 1 ? "-" + (c + 1) : ""}`); pos++; continue; }
          if (!sheet) { sheet = startSheet(plan, k); cells = cellsOn(plan, Math.floor(pos / plan.n), total, f); }
          putOnSheet(sheet, k, cells[pos % plan.n], cells, bled || canvas, n);
          if (++pos % plan.n === 0) await closeSheet();
        }
        model = m; count++; missing += info.missingTiles || 0;
        for (const t of app.qualityIssues(info, key)) notes.set(t, [...(notes.get(t) || []), key]);
      } catch (e) { if (!all || String(e.message).startsWith(TOO_BIG)) throw e; console.warn("Style non calculé", key, e); last = e; failed.push(STYLES[key].label); }
      finally { free(canvas); free(bled); }
    }
    if (me.stop) return {};
    if (!count) throw last;
    if (sheet) await closeSheet();
  } finally { free(sheet); }
  showNotes(notes, count);
  const done = { model, missing, failed, count };
  if (!pdfOut) return { ...done, blob: zip ? zip.blob() : new Blob(pages, { type }), name: base + "." + (zip ? "zip" : ext) };
  status("Création du PDF…"); await pause();
  const items = pdfImages.flatMap(x => Array(copies).fill(x)), n = items.length; let pdf = null;
  // imprimeur professionnel : page agrandie, avec fonds perdus et traits de coupe
  const pro = whole && snap.bleed, P = pro ? proPlan(plan) : plan;
  for (let i = 0; i < Math.ceil(n / P.n); i++) {
    const cs = pro ? P.cells : cellsOn(P, i, n, f);
    pdf = pdfPage(jsPDF, pdf, P, cs, items.slice(i * P.n, i * P.n + cs.length), pro ? "" : `Imprimer sur ${P.name} à 100 %, sans ajuster à la page. Couper aux traits : ${f.label}.`);
  }
  pdf.setProperties({ title: [model.title, model.participants, f.label].filter(Boolean).join(", "), creator: "MY TRACK Editions" });
  return { ...done, blob: pdf.output("blob"), name: base + ".pdf" };
}
// remarques : le nom du style devant, sauf si elles valent pour tous
const showNotes = (notes, count) => app.showQuality([...notes].map(([t, ks]) => ks.length === count || t.startsWith("Le style «") ? t : `${ks.map(x => STYLES[x].label).join(", ")} : ${t}`));
const PRO = BLEED_MM + 10;   // place autour de l'affiche pour le fond perdu et les traits
const proPlan = p => ({ ...p, W: p.W + 2 * PRO, H: p.H + 2 * PRO, cut: true, cells: [{ ...p.cells[0], x: PRO, y: PRO }] });

// ------------------------------------------------------------------ images légères à partager
const SHARE = { mail: ["Affiche entière", "Sans bordure ajoutée", 0, 0, 1], post: ["Publication Instagram", "Format 4:5, plein cadre", 1080, 1350, .85], story: ["Story", "Format 9:16, plein écran", 1080, 1920, 1] };
// Mo mesurés sur la rando Stevenson pour l'image entière ; la publication pèse environ 0,6 fois autant, la Story à peu près autant (dernier nombre ci-dessus)
const SHARE_MO = { carte: .37, recit: .58, frontiere: .22, partir: .35, pleine: .19, horizons: .25, cahier: .34, mosaique: .29, crete: .41, minimal: .13, pixel: .44, blocs: .41, manga: .55, kawaii: .31, pop: .69 };
const SHARE_PX = 1200, FRAME = "#f6f5f1";   // petit côté de l'image entière ; fond du cadre des publications
let shareKind = "mail", shareRun = 0, shareFiles = null, shareUrls = [], sharePage = 0, shareKey = "";
const shareSize = k => { const f = sizeOf(app.state), r = SHARE_PX / Math.min(f.w, f.h); return k === "mail" ? [Math.round(f.w * r), Math.round(f.h * r)] : [SHARE[k][2], SHARE[k][3]]; };
const canShareFiles = () => { try { return !!navigator.canShare?.({ files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] }); } catch { return false; } };

async function shareImage(kind, style, snap, f) {
  const model = await app.withPhoto(buildModel({ ...snap, style })), [W, H] = shareSize(kind), c = document.createElement("canvas");
  if (kind === "mail") { await renderPoster(c, model, app.pageLayout(snap, SHARE_PX / Math.min(f.w, f.h)), { band: "screen" }); return c; }
  // l'affiche est recomposée au format et remplit l'image, toujours debout (js/poster.js). Les styles masqués gardent l'affiche entière sur fond papier.
  if (!MASQUES.includes(style)) { await renderInsta(c, await app.withPhoto(buildModel({ ...snap, style, orient: "portrait" })), H); return c; }
  // affiche entière, jamais rognée, sur un fond papier ; elle porte ses crédits et son logo, à la taille de l'écran.
  const off = document.createElement("canvas"), safe = kind === "story" ? 270 : 24, side = 24, r = Math.min((W - 2 * side) / f.w, (H - 2 * safe) / f.h);
  await renderPoster(off, model, app.pageLayout(snap, r), { band: "screen", screenW: W / r });
  c.width = W; c.height = H; const g = c.getContext("2d"); g.fillStyle = FRAME; g.fillRect(0, 0, W, H);
  g.drawImage(off, Math.round((W - off.width) / 2), Math.round((H - off.height) / 2));
  free(off); return c;
}
function renderShare() {
  radios($("share-kinds"), Object.entries(SHARE).map(([k, v]) => ({ key: k, on: k === shareKind, cls: "dl-row dl-kind", html: `<span class="dl-t"><b>${v[0]}</b><small>${v[1]}, ${shareSize(k).join(" × ")}</small><small class="w">JPG ≈ ${mo(kinds().reduce((t, x) => t + SHARE_MO[x], 0) * v[4])}</small></span>` })), k => { shareKind = k; render(); });
  renderScope($("share-scope")); app.renderLink();
  $("share-text").textContent = app.shareText();
  prepare();
}
function showShare() {
  const n = kinds().length, url = shareUrls[sharePage];
  $("share-name").textContent = `${SHARE[shareKind][0]}, ${shareSize(shareKind).join(" × ")} pixels`;
  const img = $("share-img"); img.hidden = !url; if (url) img.src = url;
  $("share-wait").hidden = !!url; img.alt = `Image à partager, style ${STYLES[kinds()[sharePage]].label}`;
  pager("share", sharePage, n, "Image");
}
// Les images sont calculées avant le clic sur « Partager » : les navigateurs n'ouvrent leur menu de partage
// que tout de suite après un clic.
async function prepare() {
  const snap = structuredClone(app.state), f = sizeOf(snap), key = JSON.stringify([shareKind, all, { ...app.copy(), output: 0, bleed: 0 }, app.elevPending(), app.photoKey()]), go = $("btn-share-save"), direct = canShareFiles();
  const word = all ? `les ${tous().length} images` : "l'image", ready = () => { const kb = shareFiles.reduce((t, x) => t + x.size, 0) / 1e6; $("share-kinds").querySelector("[aria-checked=true] .w").textContent = "JPG, " + mo(kb); go.disabled = $("btn-share-go").disabled = false; go.textContent = `Télécharger ${shareFiles.length > 1 ? `les ${shareFiles.length}` : "l'image"}, ${mo(kb)}`; };
  $("btn-share-go").hidden = !direct; $("btn-share-go").textContent = `Partager ${word}`;
  if (key === shareKey && shareFiles) { showShare(); ready(); return; }
  const run = ++shareRun, say = t => { $("share-msg").textContent = t; };
  shareKey = key; shareFiles = null; shareUrls.forEach(u => URL.revokeObjectURL(u)); shareUrls = []; sharePage = 0;
  go.disabled = $("btn-share-go").disabled = true; go.textContent = `Préparation ${all ? "des images" : "de l'image"}…`; say(""); showShare();
  try {
    if (app.elevPending()) { say("Les altitudes arrivent, l'image sera prête juste après…"); await app.elevDone(); if (run !== shareRun) return; shareKey = ""; return prepare(); }
    const styles = kinds(), files = [], failed = [];
    for (const [i, style] of styles.entries()) {
      if (all) say(`${i + 1}/${styles.length}, ${STYLES[style].label}…`);
      await pause(); if (run !== shareRun) return;
      let c = null;
      try {
        c = await shareImage(shareKind, style, snap, f); await app.watermark(c);
        const blob = await toBlob(c, "image/jpeg", .85); if (!blob) throw new Error("image non créée");
        if (run !== shareRun) return;
        files.push(new File([blob], [app.baseName(), all && String(i + 1).padStart(2, "0"), app.slug(STYLES[style].label), shareKind === "mail" ? "apercu" : shareKind].filter(Boolean).join("-") + ".jpg", { type: "image/jpeg" }));
        shareUrls[i] = URL.createObjectURL(blob); if (i === sharePage) showShare();
      } catch (e) { console.warn("Style non calculé", style, e); failed.push(STYLES[style].label); }
      finally { free(c); }
    }
    if (run !== shareRun) return;
    if (!files.length) throw new Error("l'image n'a pas pu être créée. Réessayez.");
    shareFiles = files; ready(); say(failed.length ? `Non disponible pour le moment : ${failed.join(", ")}.` : "");
  } catch (e) { if (run === shareRun) { say("Partage impossible : " + e.message); go.textContent = "Télécharger " + word; shareKey = ""; } }
}
async function saveShare() {
  const files = shareFiles; if (!files) return;
  let name = files[0].name;
  if (files.length > 1) {
    const zip = newZip(); name = `${app.baseName()}-${files.length}-styles-${shareKind === "mail" ? "apercu" : shareKind}.zip`;
    for (const f of files) zip.add(f.name, new Uint8Array(await f.arrayBuffer()));
    app.download(zip.blob(), name);
  } else if (IOS && canSend(files)) {
    try { if (!await sendFiles(files)) return; } catch { app.download(files[0], name); }
  } else app.download(files[0], name);
  app.countShare("image", shareKind);
  $("share-msg").textContent = `Fichier prêt${NB}: ${name}`;
  askAfter($("share-msg").parentElement);
}
async function sendShare() {
  const files = shareFiles, msg = $("share-msg"); if (!files) return;
  if (!canShareFiles() || !navigator.canShare({ files })) return saveShare();
  try { if (!await sendFiles(files, true)) return; app.countShare("menu", shareKind); msg.textContent = files.length > 1 ? "Images partagées." : "Image partagée."; }
  catch { msg.textContent = "Le menu de partage ne s'est pas ouvert. Téléchargez l'image, puis joignez-la à votre message."; }
}
async function copyText() {
  const b = $("share-copy");
  try { await navigator.clipboard.writeText(app.shareText()); app.countShare("message"); b.textContent = "Copié"; setTimeout(() => { b.textContent = "Copier"; }, 2500); }
  catch { getSelection().selectAllChildren($("share-text")); $("share-msg").textContent = "Copiez le message sélectionné."; }
}

// ------------------------------------------------------------------ entrée et sortie de l'écran
export const setMode = m => { mode = m; render(); };
export function enter() { loadPdf().catch(() => { /* nouvel essai au téléchargement */ }); on = true; customOpen = false; paper = pageNo = 0; if (!job) reset(); app.proposeA4(); render(); }
export function leave() { on = false; stageId++; }
export function setup(api) {
  app = api;
  for (const id of ["custom-w", "custom-h"]) $(id).addEventListener("change", onCustom);
  const step = d => { copies = Math.max(1, Math.min(MAX_COPIES, copies + d)); paper = pageNo = 0; reset(); render(); };
  $("copies-less").addEventListener("click", () => step(-1)); $("copies-more").addEventListener("click", () => step(1));
  $("dl-prev").addEventListener("click", () => { pageNo--; render(); }); $("dl-next").addEventListener("click", () => { pageNo++; render(); });
  $("share-prev").addEventListener("click", () => { sharePage--; showShare(); }); $("share-next").addEventListener("click", () => { sharePage++; showShare(); });
  $("bleed").addEventListener("change", e => { app.state.bleed = e.target.checked; reset(); app.changed({ preview: false }); });
  $("btn-export").addEventListener("click", exportHD); $("btn-send").addEventListener("click", () => sendReady(true));
  $("btn-share-save").addEventListener("click", saveShare); $("btn-share-go").addEventListener("click", sendShare); $("share-copy").addEventListener("click", copyText);
  $("share-other").addEventListener("click", () => { app.nextShareText(); $("share-text").textContent = app.shareText(); $("share-copy").textContent = "Copier"; });
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (on && mode !== "share") drawStage(); }, 150); });
}
