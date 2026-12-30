// Interface : accueil → quatre infos → première version à affiner.

import { V, modeOf, modeNote, onWheels, FORMATS, PALETTES, LAYOUT, fitFrame, paletteFor, formatOf, sizeOf, STYLES, MASQUES, stylesPour, DUO_MIN, contraste, styleOf, styleColor, TEXT_SIZE, textSizeOf } from "./config.js";
import * as telecharger from "./telecharger.js";
import { loadSalon, drawSalon } from "./salon.js";
import { createZoom } from "./zoom.js";
import { parseGpx, distKm, withKm, rawPoint, sift, thin } from "./gpx.js";
import { geocode, fillElevationOpenMeteo, suggestPlaces, placesAround } from "./sources.js";
import { nearest, goesToEnd, spotsBetween, isLoop, findPlace, commonRoutes, chainedRoutes, loadChain, loadOrientedRoute, placesForTrack, splitStages, findStep, straightLine, roadLine, autoRegions, properName, grRefFor } from "./generate.js";
import { buildModel, parseDate, LANGS, maxNamed, NO_ELEVATION, enAttente } from "./model.js";
import { renderPoster, designToLatLon, posterFonts, drawIcon, photoBox } from "./poster.js";
import { legende } from "./photos.js";
import { lireExif } from "./exif.js";
import { WAIT_LINES } from "./recit.js";
import * as traces from "./traces.js";
import * as history from "./history.js";
import { creditText, loadLogo } from "./credits.js";
import { trackScreen } from "./mesure.js";
import { countVisit, countStart, countDownload, countSave, countShare, countLinkOpened, countAccount, setupCounters, renderCounters } from "./compteurs.js";
import { setupMail } from "./connexion.js";
import { renderReviews } from "./avis-recus.js";
import { ICONS, DEFAULT_ICON, detectVoie, quotesFor, suggestedQuote } from "./voies.js";
import "./instagram.js";

const $ = id => document.getElementById(id);
const STORE = "mytrack:projet";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isoDate = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const fmtKm = v => (Math.round(v * 10) / 10).toFixed(1).replace(".", ",");

// ================================================================== état
const newSlot = () => ({ id: "", x: .5, y: .5, z: 1, text: "", pos: 0, at: "", show: true, leg: true });   // id : numéro de la photo dans ce navigateur
const blank = () => ({
  version: 2,
  input: { from: "", to: "", startDate: "", endDate: "" },
  route: null, places: null,
  start: { name: "", lat: null, lon: null, label: "", showCoords: true },
  startDate: "", stages: [],
  title: "", subtitle: "", participants: "", datesText: "",
  quote: { text: "", author: "", icon: "" },
  overrides: { distance: "", dplus: "", days: "", top: "" },
  story: "", storySeed: 0,   // texte du récit : vide = texte proposé (js/recit.js) ; storySeed : tirage des blagues
  textSize: {},   // taille des textes, par style (1 = normale)
  style: "carte", styleColors: {},   // style de l'affiche, et couleurs choisies pour chacun (STYLES dans config.js)
  mode: "marche",   // marche, run, velo, road : voir MODES dans config.js (27/12)
  vue3d: false,   // style Carte : terrain en relief, vu de biais (30/12)
  trait: true,   // false : l'affiche ne montre que les points, sans le tracé (27/12)
  palette: "noir", mono: false, map: { zoom: 1, dx: 0, dy: 0 }, north: true, regions: [], attribution: "",   // north : nord en haut (22/12)
  photo: { on: false, style: "polaroid", caption: "", size: 1, x: null, y: null },
  photos: { depart: newSlot(), arrivee: newSlot(), pleine: newSlot() },   // photos des styles « Partir, arriver » et « Pleine page »
  format: "A4", sized: false, orient: "portrait", output: "jpg", dpi: 300, bleed: false, lang: "fr",   // A4 par défaut (25/12) ; sized : taille choisie par la personne
});
let state = blank();
const newStage = () => ({ name: "", km: "", date: "", side: "auto", dy: 0, lat: null, lon: null, found: "", restAfter: false });

function projectCopy() {
  const copy = structuredClone(state);
  if (copy.route?.source === "wmt") delete copy.route.points;   // retéléchargé à l'ouverture
  return copy;
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(projectCopy())); $("ed-saved").hidden = false; } catch { $("ed-saved").hidden = true; }
  storeKept(); updKeep();
}
// Contenu de l'affiche, pour savoir si elle a changé depuis « Enregistrer ». Sans ce qui arrive tout seul
// (villages, altitudes du tracé) ni l'ordre des clés, que « Annuler » modifie.
function stamp(p = state) {
  const { places, ...rest } = p;
  if (rest.route) rest.route = { ...rest.route, points: undefined, calc: undefined };
  return JSON.stringify(rest, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
}
let saveTimer;
function changed({ preview = true } = {}) {
  syncDirect();
  clearTimeout(saveTimer); saveTimer = setTimeout(() => { save(); recordUndo(); }, 500);
  if (preview) schedulePreview();
}

// Étapes saisies à la main, hors chemin balisé (23/12) : le tracé est refait dès qu'un lieu change.
// route.by === "route" (27/12) : elles sont reliées par la route, selon state.mode ; sinon à vol d'oiseau
const isDirect = () => state.route?.source === "direct";
function syncDirect() {
  if (!isDirect()) return;
  if (byRoad()) return syncRoad();
  delete state.route.calc;
  const pts = straightLine([state.start, ...state.stages]), old = state.route.points || [];
  if (pts.length < 2 || pts.length === old.length && pts.every((p, i) => p[0] === old[i][0] && p[1] === old[i][1])) return;
  state.route.points = pts;
}

const byRoad = () => isDirect() && state.route.by === "route";
// Route et altitudes arrivent après coup ; en attendant, les étapes sont reliées en ligne droite.
// route.calc : { key : lieux reliés, gaps : étapes sans route, err : service en panne, done : altitudes comprises }
const roadKey = s => (onWheels(s.mode) ? s.mode + ":" : "") + [s.start, ...s.stages].filter(p => p?.lat != null).map(p => (+p.lat).toFixed(5) + "," + (+p.lon).toFixed(5)).join(";");
let roadTried = "";   // déjà demandé depuis l'ouverture de la page : pas de nouvel essai à chaque lettre tapée
function syncRoad() {
  const key = roadKey(state), old = state.route.calc;
  if (old?.key === key && (old.done || roadTried === key)) return;
  const places = [state.start, ...state.stages].map(p => ({ name: p.name, lat: p.lat, lon: p.lon })), pts = straightLine(places);
  if (pts.length < 2) return;
  if (old?.key !== key) state.route.points = pts;
  state.route.calc = { key }; roadTried = key;
  const job = elevJob = { points: state.route.points, road: true }; enAttente.add(job.points);
  const poser = (points, calc) => {
    enAttente.delete(job.points);
    if (state.route?.points !== job.points) return false;
    job.points = state.route.points = points; state.route.calc = { key, ...calc }; schedulePreview();
    return true;
  };
  job.done = (async () => {
    try {
      const { points, gaps, highway } = await roadLine(places, state.mode);
      if (!gaps.length) enAttente.add(points);
      if (!poser(points, { gaps, highway, done: gaps.length > 0 }) || gaps.length) return;
      job.road = false;
      const full = structuredClone(points);
      await fillElevationOpenMeteo(full);
      full.forEach(p => { if (p[2] != null) p[2] = Math.round(p[2]); });
      poser(full, { gaps, highway, done: full.some(p => p[2] != null) });
    } catch (e) { console.warn("Route non calculée :", e); poser(straightLine(places), { err: true }); }
    finally { if (elevJob === job) elevJob = null; if (state.route?.calc?.key === key) save(); telecharger.render(); }
  })();
}

// Altitudes : elles arrivent après le tracé (voir loadOrientedRoute). L'affiche est déjà modifiable ;
// le profil, le D+ et le point culminant se complètent tout seuls.
let elevJob = null;
const elevPending = () => !!elevJob && state.route?.points === elevJob.points;
function followElevation(r) {
  if (!r.elevation) return;
  const job = elevJob = { points: r.points }; enAttente.add(r.points);
  job.done = r.elevation.then(pts => {
    enAttente.delete(job.points);
    if (state.route?.points === job.points) { state.route.points = pts; schedulePreview(); }
    if (elevJob === job) elevJob = null;
    telecharger.render();
  });
}

// ================================================================== navigation
const HOME_PARTS = ["comment", "styles-galerie", "tailles", "questions"];
const SCREENS = ["accueil", "exemples", "mes-cartes", "compteurs", "avis-recus", "infos", "assemblage", "editeur", "telecharger"];
// noms lus dans Google Analytics
const SCREEN_NAMES = { accueil: "Accueil", exemples: "Exemples", "mes-cartes": "Mes cartes", infos: "Saisie", assemblage: "Assemblage GPX", editeur: "Éditeur", telecharger: "Télécharger" };
function route() {
  let s = location.hash.slice(1);
  if (HOME_PARTS.includes(s)) { show("accueil"); $(s).scrollIntoView(); return; }
  if (s === "infos") { show("accueil"); startForm(); return; }   // la saisie est sur l'accueil ; #infos ne sert plus qu'aux anciens liens
  if (s.startsWith("essayer-")) {   // depuis les pages « affiche-….html » : chemin déjà rempli
    const k = s.slice(8); show("accueil"); homeMode("chemin");
    loadExamples().then(() => { if (TRAILS.includes(k) && location.hash === "#" + s) chooseTrail(k); }).catch(() => { /* formulaire vide */ }); return;
  }
  if (s === "gpx") { show("accueil"); homeMode("gpx"); return; }   // depuis la page « affiche-trace-gpx.html »
  if (s === "modifier") { show("infos", { keep: true }); return; }
  if (s.startsWith("s=")) { openShared(() => history.readShare(s.slice(2))); return; }   // lien de partage
  if (s.startsWith("p=")) { openShared(() => Date.now() < OLD_LINKS_UNTIL ? unpack(s.slice(2)) : null); return; }   // ancien lien
  if (!SCREENS.includes(s)) s = "accueil";
  if ((s === "editeur" || s === "telecharger") && !state.route?.points?.length && !(s === "editeur" && state.route) || s === "assemblage" && !asm.list.length) s = "accueil";
  show(s);
}
const startAccount = () => { history.init().catch(() => { /* l'historique restera local */ }); };
function show(s, { keep = false } = {}) {
  if (s !== "accueil") startAccount();
  const stay = s === "accueil" && !$("accueil").hidden && $("home-form").contains($("form-infos"));   // lien interne à l'accueil : on garde la saisie
  for (const id of SCREENS) $(id).hidden = id !== s;
  if (s === "editeur") {
    if (undo.owner !== state) Object.assign(undo, { past: [], future: [], last: snapshot(), owner: state });
    fillEditor(); renderPreview(); updUndo();
    requestAnimationFrame(() => document.documentElement.style.setProperty("--edbar", document.querySelector("#editeur .ed-bar").offsetHeight + "px"));
  }
  if (s === "telecharger") { telecharger.enter(); updateSummary(); } else telecharger.leave();
  if (s === "infos") { placeForm("infos-form"); fillInfos(keep); }
  if (s === "accueil") { $("link-resume").hidden = !state.route; placeForm("home-form"); if (!stay) fillInfos(false); renderHome(); }
  if (s === "assemblage") renderAsm();
  if (s === "exemples") renderExamples();
  if (s === "mes-cartes") renderCards();
  if (s === "compteurs") renderCounters(); else if (s === "avis-recus") renderReviews(); else trackScreen(s, SCREEN_NAMES[s]);
  if (s !== "accueil" || !HOME_PARTS.includes(location.hash.slice(1))) window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
const go = s => { if (location.hash === "#" + s) route(); else location.hash = s; };

// ================================================================== choix du style avant l'éditeur
// Style choisi sur l'accueil ou avec les quatre infos ; repris par la première version et par l'import GPX.
let picked = { style: "frontiere", colors: {} };   // l'affiche montrée en premier sur l'accueil
const pickStyle = (k, color) => { picked = { style: k, colors: color ? { [k]: color } : {} }; };
const pickedStyle = () => ({ style: picked.style, styleColors: { ...picked.colors } });
const exOf = (ex, k) => STYLES[k].photos && ex.photos ? { ...ex, ...ex.photos } : ex;   // l'exemple des styles photo peut avoir ses propres étapes
const exImage = (ex, k) => (k === "carte" ? `exemples/${ex.image}` : `exemples/styles/${ex.file.replace(".json", "")}-${k}.jpg`) + V;
async function loadExamples() { return examples ||= await (await fetch("exemples/index.json" + V)).json(); }
// boutons « radio » des styles : flèches du clavier, un seul arrêt de tabulation
function radioKeys(box) {
  const all = [...box.querySelectorAll("[role=radio]")], on = all.find(b => b.getAttribute("aria-checked") === "true") || all[0];
  for (const b of all) b.tabIndex = b === on ? 0 : -1;
  box.onkeydown = e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = all.indexOf(document.activeElement);
    if (!d || i < 0) return;
    e.preventDefault(); all[(i + d + all.length) % all.length].click();
  };
}
// vignettes de choix ; on garde le défilement et on montre la vignette choisie
function styleCards(box, cur, choose, src = k => `assets/styles/${k}.jpg${V}`) {
  const focus = box.contains(document.activeElement), list = stylesPour(cur);
  if ([...box.children].map(b => b.dataset.k).join() !== Object.keys(list).join()) {
    box.innerHTML = "";
    for (const [k, v] of Object.entries(list)) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "style-card"; b.title = v.desc; b.dataset.k = k; b.setAttribute("role", "radio");
      b.innerHTML = `<img alt="" width="180" height="254" decoding="async"><span>${esc(v.label)}</span>`;
      box.appendChild(b);
    }
  }
  for (const b of box.children) {
    const k = b.dataset.k, im = b.querySelector("img"), u = src(k);
    if (im.getAttribute("src") !== u) im.src = u;
    b.setAttribute("aria-checked", k === cur); b.onclick = () => choose(k);
  }
  radioKeys(box);
  const on = box.querySelector("[aria-checked=true]");
  if (focus) on.focus({ preventScroll: true });
  const a = on.getBoundingClientRect(), z = box.getBoundingClientRect();
  if (box.scrollWidth > box.clientWidth && (a.left < z.left || a.right > z.right)) box.scrollLeft += a.left - z.left - (z.width - a.width) / 2;
  if (box.scrollHeight > box.clientHeight && (a.top < z.top || a.bottom > z.bottom)) box.scrollTop += a.top - z.top - (z.height - a.height) / 2;
}
function renderPick() {
  styleCards($("pick-styles"), picked.style, k => { if (k !== picked.style) pickStyle(k); renderPick(); });
  $("pick-desc").textContent = `${STYLES[picked.style].label} : ${STYLES[picked.style].desc}`;
}
// ================================================================== 1. accueil
// Couleur du mur derrière l'affiche, selon son style
const WALLS = { carte: "#dde5cf", partir: "#d3dbd2", pleine: "#cfdae4", recit: "#f3d9c4", frontiere: "#ffd3dd", horizons: "#f9de9c", cahier: "#d5dff3", mosaique: "#cfe0d6", crete: "#dcd6c6", minimal: "#c9ddd8", pixel: "#bfe0f5", blocs: "#cfe3f7", manga: "#d9d9d9", kawaii: "#fbd9e6", pop: "#ffe98a" };
const TRAILS = ["gr70", "gr65", "tmb", "gr20", "gr71"];   // ordre des chemins connus
let trail = "gr70", trailPicked = false, tried = "";   // chemin montré ; chemin essayé dans le formulaire
// Tant qu'aucun chemin n'est choisi, chaque style est montré sur le chemin qui lui va le mieux (26/12)
const VEDETTES = { carte: "tmb", recit: "gr65", frontiere: "gr70", partir: "gr65", pleine: "gr65", minimal: "tmb", crete: "gr20", horizons: "gr70", mosaique: "gr71", cahier: "gr65", pixel: "tmb", blocs: "gr20", manga: "gr71", kawaii: "gr70", pop: "gr20" };
const trailOf = k => examples.find(e => e.file.startsWith(k)), shown = s => trailPicked ? trail : VEDETTES[s] || trail;
// le style est repris avec les couleurs de l'affiche montrée
function choosePoster(k) { pickStyle(k, trailOf(shown(k))?.colors[k]); renderHome(); }
function chooseTrail(k) {
  trail = tried = k; trailPicked = true; if (onWheels(travel)) { setTravel("marche"); manual.on = false; }   // ces chemins se font à pied
  const ex = trailOf(k), [a, b] = ex.ends;
  pickStyle(picked.style, ex.colors[picked.style]);
  $("in-from").value = ex.from; $("in-from")._pick = { name: ex.from, where: "France", lat: a[0], lon: a[1] };
  $("in-to").value = ex.to; $("in-to")._pick = { name: ex.to, where: "France", lat: b[0], lon: b[1] };
  $("in-start").value = ex.start; $("in-end").value = ex.end;
  genStatus(""); detectRoute(); renderHome();
}
function trailChips(box, on, choose) {
  if (!box.children.length) for (const k of TRAILS) {
    const b = document.createElement("button"); b.type = "button"; b.dataset.k = k; b.textContent = trailOf(k).short;
    box.appendChild(b);
  }
  box.onclick = e => { const b = e.target.closest("button"); if (b) choose(b.dataset.k); };
  for (const b of box.children) b.setAttribute("aria-pressed", b.dataset.k === on);
}
const setSrc = (im, u) => { if (im.getAttribute("src") !== u) im.src = u; };
// Bas de l'accueil : l'image n'est demandée qu'à l'approche de l'écran (loading="lazy" les prend toutes d'un coup quand le réseau est lent)
const near = window.IntersectionObserver && new IntersectionObserver(l => {
  for (const { target: im, isIntersecting } of l) if (isIntersecting) { near.unobserve(im); im._near = true; setSrc(im, im._src); }
}, { rootMargin: "500px 0px" });
function laterSrc(im, u) { im._src = u; if (im._near || !near) setSrc(im, u); else near.observe(im); }
async function renderHome() {
  try { await loadExamples(); } catch { return; }   // sans les exemples, le formulaire marche quand même
  if (MASQUES.includes(picked.style)) pickStyle("frontiere");   // repris d'une affiche faite avant que ce style soit masqué
  const ex = trailOf(trail), k = picked.style, big = trailOf(shown(k));
  pickStyle(k, big.colors[k]);   // ce qu'on voit est ce qu'on obtient
  for (const el of document.querySelectorAll("[data-wall]")) el.style.backgroundColor = WALLS[k];
  setSrc($("home-poster"), exImage(big, k)); $("home-poster").alt = `Affiche ${exOf(big, k).title}, style ${STYLES[k].label}`;
  $("home-style").textContent = STYLES[k].label; $("home-trail").textContent = big.short;
  $("gal-lead").textContent = trailPicked ? "Un seul chemin" : "Des chemins phares";
  trailChips($("home-trails"), tried, chooseTrail);
  trailChips($("gallery-trails"), trailPicked ? trail : "", t => { trail = t; trailPicked = true; pickStyle(picked.style, trailOf(t).colors[picked.style]); renderHome(); });
  const box = $("home-styles");
  if (!box.children.length) for (const [s, v] of Object.entries(stylesPour())) {
    const b = document.createElement("button"); b.type = "button"; b.dataset.k = s; b.title = v.label;
    b.setAttribute("role", "radio"); b.setAttribute("aria-label", v.label);
    b.innerHTML = `<img alt="" width="180" height="254" decoding="async">`;
    b.addEventListener("click", () => { choosePoster(s); b.focus({ preventScroll: true }); }); box.appendChild(b);
  }
  for (const b of box.children) { b.setAttribute("aria-checked", b.dataset.k === k); setSrc(b.firstChild, `assets/styles/mini/${shown(b.dataset.k)}-${b.dataset.k}.jpg${V}`); }
  radioKeys(box);
  const on = box.querySelector("[aria-checked=true]");
  if (box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  const grid = $("gallery");
  if (!grid.children.length) {
    for (const [s, v] of Object.entries(stylesPour())) {
      const b = document.createElement("button"); b.type = "button"; b.dataset.k = s;
      b.innerHTML = `<img alt="" width="560" height="747" loading="lazy" decoding="async"><span>${esc(v.label)}<small></small></span>`;
      b.setAttribute("aria-label", `Choisir le style ${v.label}`);
      b.addEventListener("click", () => { choosePoster(s); toTop(); }); grid.appendChild(b);
    }
    grid.insertAdjacentHTML("beforeend", `<a href="#infos" data-start><span>Et votre chemin&nbsp;?</span>Créer mon affiche</a>`);
  }
  for (const b of grid.querySelectorAll("button")) { const t = trailOf(shown(b.dataset.k)); laterSrc(b.querySelector("img"), exImage(t, b.dataset.k)); b.querySelector("small").textContent = t.short; }
  for (const im of document.querySelectorAll("#accueil [data-ex]")) laterSrc(im, exImage(trailOf(shown(im.dataset.ex)), im.dataset.ex));
  const day = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  $("how-from").textContent = ex.from; $("how-to").textContent = ex.to;
  $("how-start").textContent = day(ex.start); $("how-end").textContent = day(ex.end);
  $("how-sum").textContent = `${ex.km} km, ${ex.stages.length} étapes et le relief traversé.`;
  $("how-stages").innerHTML = ex.stages.map((n, i) => `<li><b>${i + 1}</b>${esc(n)}</li>`).join("");
}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const toTop = () => window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
function startForm() { homeMode("chemin"); toTop(); $("in-from").focus({ preventScroll: true }); }
// Le formulaire est unique : sur l'accueil pour une nouvelle affiche, sur sa page pour « Modifier les quatre infos »
function placeForm(where) {
  const f = $("form-infos"), home = where === "home-form";
  if (f.parentElement.id !== where) $(where).prepend(f);
  f.classList.toggle("home", home);
  genStatus(home ? "" : "Vous pourrez tout modifier ensuite : étapes, textes, couleurs, format.");
  genLabel();
}
const genStatus = (t, err = false) => { $("gen-status").textContent = t; $("gen-status").classList.toggle("err", err); };
const genLabel = () => {
  const f = $("form-infos");
  $("btn-generate").textContent = !f.classList.contains("home") ? "Générer ma première version" : ["ok", "direct"].includes(f.dataset.st) ? "Générer mon affiche" : "Créer mon affiche";
};

// Phrases d'accroche (22/12) : elles tournent en tête de page et dans le dernier bloc.
// La première est fixe, les autres viennent dans un ordre tiré au sort à chaque visite.
const HOOKS = [
  "Vos pas ont une histoire. Affichez-la.",
  "La trace est finie. L'objet commence.",
  "Ne laissez pas le dénivelé dans un fichier GPX.",
  "Du sentier au salon.",
  "Vos jambes ont fait le travail. Vos murs méritent la preuve.",
  "Trop beau pour rester dans Strava.",
  "Un fichier GPX s'oublie. Une affiche, non.",
  "Votre montre a enregistré l'effort. Le papier garde l'émotion.",
  "Sortez votre tracé de votre téléphone.",
  "Les photos restent dans le cloud. Le chemin, lui, s'encadre.",
  "Le tracé exact. Sans le bruit.",
  "Vous avez parcouru les kilomètres. Encadrez le dessin.",
  "Un itinéraire. Des étapes. Un mur.",
  "La géographie de votre effort.",
  "Ce que vos chaussures ont vu, en format A3.",
  "C'est dommage de faire 800 bornes pour un fond d'écran.",
  "Votre mur est vide. Pas votre compteur.",
  "Le seul souvenir de rando qui ne finira pas au fond d'un tiroir.",
];
const HOOK_MS = 4500;
function setupHooks() {
  const boxes = [...document.querySelectorAll("[data-hooks]")].map(box => {
    const first = box.firstElementChild.dataset.t, rest = HOOKS.filter(t => t !== first);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    // écrites par le CSS (data-t) : le titre lu par les moteurs reste une seule phrase
    // toutes les phrases sont empilées dans la même case : la plus longue fixe la hauteur, rien ne bouge autour
    while (box.children.length > 1) box.lastChild.remove();   // phrases écrites dans le HTML pour réserver la hauteur
    for (const t of rest) { const s = document.createElement("span"); s.dataset.t = t; box.appendChild(s); }
    return { box, k: 0 };
  });
  const btn = $("hooks-pause");
  let off = calm.matches;
  const label = () => { btn.setAttribute("aria-pressed", off); btn.textContent = off ? "Relancer les phrases qui défilent" : "Arrêter les phrases qui défilent"; };
  btn.addEventListener("click", () => { off = !off; label(); }); label();
  setInterval(() => {
    // pas de mouvement pendant la saisie, ni quand la page n'est pas visible
    if (off || document.hidden || $("accueil").hidden || $("form-infos").contains(document.activeElement)) return;
    for (const b of boxes) { b.box.children[b.k].className = ""; b.k = (b.k + 1) % b.box.children.length; b.box.children[b.k].className = "on"; }
  }, HOOK_MS);
  setupWords(() => off);
}
// « Racontez-nous votre marche, rando, course… » : seul le dernier mot défile, la phrase se recentre à sa largeur.
const WORD_MS = 2200;
function setupWords(stopped) {
  const box = $("infos-mots"), words = [...box.children];
  let k = 0;
  const width = () => { box.style.width = words[k].offsetWidth / parseFloat(getComputedStyle(box).fontSize) + "em"; };
  setInterval(() => {
    if (stopped() || document.hidden || $("infos").hidden || $("form-infos").contains(document.activeElement)) return;
    width(); box.offsetWidth;   // largeur de départ écrite, pour que le changement soit progressif
    for (const w of words) w.className = "";
    words[k].className = "out"; k = (k + 1) % words.length; words[k].className = "on";
    width();
  }, WORD_MS);
}

// ================================================================== 2. les quatre infos
// Nouvelle affiche : champs vides. Retour depuis l'éditeur : les infos de l'affiche en cours.
let sameTrip = false;   // « Modifier les quatre infos » : même rando, on garde les marcheurs
function fillInfos(keep) {
  sameTrip = keep; setTravel(keep ? modeOf(state.mode) : "marche");
  if (!keep) tried = "";
  $("form-infos").classList.remove("places-ok");
  manual.on = keep && isDirect(); if (manual.on) manual.by = byRoad() ? "route" : "vol";
  $("manual-list").innerHTML = "";
  if (keep) picked = { style: styleOf(state.style), colors: { ...state.styleColors } };
  renderPick();
  $("in-start").value = keep ? state.input.startDate || state.startDate || "" : "";
  $("in-end").value = keep ? state.input.endDate || "" : "";
  $("in-from").value = keep ? state.input.from || state.start.name || "" : "";
  $("in-to").value = keep ? state.input.to || state.stages.at(-1)?.name || "" : "";
  if (!keep) { detect = { a: null, b: null, routes: [], key: "" }; detecting = null; $("in-from")._pick = $("in-to")._pick = null; $("found-name").textContent = "—"; $("found-sub").textContent = ""; $("found-choice").hidden = true; $("found-km").textContent = "—"; $("found-km").dataset.km = ""; foundState("idle"); }
  if (manual.on) {   // étapes saisies à la main : on les retrouve, avec leurs lieux déjà connus
    const pin = (el, p) => { if (el.value && p?.lat != null) el._pick = { name: el.value, where: "", lat: p.lat, lon: p.lon, type: p.type || "" }; };
    pin($("in-from"), state.start); pin($("in-to"), state.stages.at(-1));
    for (const s of state.stages.slice(0, -1)) pin(addStep(s.name), s);
    openManual(false);
  }
  updateDays();
}
function updateDays() {
  const a = parseDate($("in-start").value), b = parseDate($("in-end").value);
  const n = a && b ? Math.round((b - a) / 864e5) + 1 : null;
  $("found-days").textContent = n && n > 0 ? n : "—";
  const km = +$("found-km").dataset.km;
  $("found-perday").textContent = n > 0 && km ? "≈ " + Math.round(km / n) : "—";
  // on n'affiche que les chiffres connus
  const cells = ["found-days", "found-km", "found-perday"].map(id => $(id));
  cells.forEach(b => { b.parentElement.hidden = b.textContent === "—"; });
  cells[0].closest(".three").hidden = manual.on || cells.every(b => b.textContent === "—") || document.querySelector("#form-infos .found").classList.contains("none");
  return n;
}
// État de l'encadré « On a trouvé » : idle, busy, ok, none (rien trouvé : solution GPX, bouton Générer bloqué)
function foundState(st) {
  const box = document.querySelector("#form-infos .found");
  $("form-infos").dataset.st = st; genLabel();
  if (st !== "direct") $("form-infos").classList.remove("places-ok");
  box.classList.toggle("none", st === "none");
  box.querySelector(".found-fix").hidden = st !== "none";
  for (const id of ["btn-road", "btn-crow"]) $(id).hidden = !detect.a || !detect.b;   // lieux introuvables : rien à relier
  $("manual").hidden = st !== "direct";
  $("btn-generate").disabled = st === "none";
  $("btn-generate").title = st === "none" ? "Il faut d'abord un tracé : choisissez comment relier vos lieux, changez le départ ou l'arrivée, ou importez vos GPX" : "";
  if (st !== "ok") drawMinimap(null);
  updateDays();
}
// Tracé trouvé, dès que le chemin est prêt : grande mini-carte sur téléphone et tablette,
// petite vignette dans l'encadré « On a trouvé » sur ordinateur (22/12)
function drawMinimap(points) {
  const box = $("minimap");
  box.classList.toggle("empty", !points);
  $("minimap-msg").textContent = points ? "" : "Le tracé apparaîtra ici dès qu'on a trouvé votre chemin.";
  $("minimap-msg").hidden = !!points;
  document.querySelector("#form-infos .found").classList.toggle("mapped", !!points?.length);
  drawTrace($("minimap-canvas"), points, { pad: 56, line: 5, halo: 12, dot: 13 });
  drawTrace($("found-map"), points, { pad: 26, line: 5, halo: 9, dot: 11 });
}
function drawTrace(cv, points, { pad, line, halo, dot: radius }) {
  const ctx = cv.getContext("2d");
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!points?.length) return;
  const k = Math.cos(points.reduce((s, p) => s + p[0], 0) / points.length * Math.PI / 180);
  const xs = points.map(p => p[1] * k), ys = points.map(p => -p[0]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const W = cv.width - 2 * pad, sc = W / Math.max(x1 - x0, y1 - y0, 1e-6);
  const ox = pad + (W - (x1 - x0) * sc) / 2, oy = pad + (W - (y1 - y0) * sc) / 2;
  const P = i => [ox + (xs[i] - x0) * sc, oy + (ys[i] - y0) * sc];
  const step = Math.max(1, Math.floor(points.length / 3000));
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < points.length; i += step) { const [x, y] = P(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  const [ex, ey] = P(points.length - 1); ctx.lineTo(ex, ey);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = halo; ctx.stroke();
  ctx.strokeStyle = "#1a1c19"; ctx.lineWidth = line; ctx.stroke();
  const dot = (i, fill) => { const [x, y] = P(i); ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = line; ctx.strokeStyle = "#fff"; ctx.stroke(); };
  dot(points.length - 1, "#1a1c19"); dot(0, "#2a9d55");
}
let detect = { a: null, b: null, routes: [], key: "" }, detecting = null;
// Marche, run, vélo, roadtrip : choisi avant les villes. Sur roues, aucun chemin de rando n'est cherché : on relie les lieux par la route.
let travel = "marche";
function setTravel(m) {
  travel = m;
  for (const b of $("in-mode").children) b.setAttribute("aria-checked", b.dataset.mode === m);
  radioKeys($("in-mode"));
  for (const el of document.querySelectorAll("#form-infos .field i")) el.hidden = m !== "marche";
}
function chooseTravel(m) {
  if (m === travel) return;
  const wheels = onWheels(travel) || onWheels(m);
  setTravel(m); genStatus("");
  if (!wheels) return;   // marche ou run : mêmes chemins
  if (tried) { tried = ""; renderHome(); }
  if (!onWheels(m)) manual.on = false;   // de nouveau à pied : les chemins balisés d'abord
  detectRoute();
}
// Recherche du chemin dès que départ et arrivée sont saisis ; la même recherche en cours est réutilisée
function detectRoute(ev) {
  const from = $("in-from").value.trim(), to = $("in-to").value.trim();
  if (!from || !to) return Promise.resolve();
  const pk = el => el._pick ? `@${el._pick.lat.toFixed(4)},${el._pick.lon.toFixed(4)}` : "";
  const known = tried && trailOf(tried).id;   // chemin connu essayé depuis l'accueil : c'est lui qu'on propose, pas un autre qui passe aux mêmes endroits
  const key = from + pk($("in-from")) + "|" + to + pk($("in-to")) + (known ? "|" + known : "") + (onWheels(travel) ? "|" + travel : "");
  if (detect.key === key && detecting) return detecting;
  if (ev instanceof Event && detect.failed === key) return Promise.resolve();   // on quitte le champ sans rien changer : pas de nouvel essai, qui masquerait les boutons proposés
  detect = { a: null, b: null, routes: [], key };
  $("found-name").textContent = onWheels(travel) ? "On cherche votre route…" : "On cherche votre chemin…"; $("found-sub").textContent = `${from} → ${to}`;
  $("found-choice").hidden = true; $("found-km").textContent = "—"; $("found-km").dataset.km = ""; updateDays();
  const foundBox = document.querySelector("#form-infos .found"); foundState("busy"); foundBox.classList.add("busy");
  detecting = (async () => {
    try {
      const a = await findPlace(from, $("in-from")._pick), b = await findPlace(to, $("in-to")._pick);
      if (detect.key === key) Object.assign(detect, { a, b });
      if (onWheels(travel)) {
        if (detect.key !== key) return;
        if (!manual.on) manual.by = "route";
        return openManual(false);
      }
      let routes = await commonRoutes(a, b);
      // aucun chemin direct : on essaie d'en enchaîner deux (ex. GR 65 puis Camino Francés à Saint-Jean-Pied-de-Port)
      if (!routes.length) { $("found-name").textContent = "On cherche un carrefour…"; routes = await chainedRoutes(a, b); }
      if (detect.key !== key) return;
      if (known) routes = [...routes].sort((x, y) => (String(y.id) === String(known)) - (String(x.id) === String(known)));
      Object.assign(detect, { a, b, routes });
      if (!routes.length) {
        const abroad = !inFrance(a) || !inFrance(b);
        $("found-name").textContent = abroad ? NOT_YET.title : "Aucun chemin balisé commun";
        $("found-sub").textContent = abroad ? NOT_YET.sub : "Comment relier vos lieux ? Vous pourrez ajouter vos étapes. Vérifiez aussi l'orthographe des deux noms, ou importez vos traces GPX.";
        if (manual.on) openManual(false); else foundState("none");
        return;
      }
      manual.on = false;
      showFound(routes[0]); foundState("ok");
      if (isLoop(a, b)) $("found-sub").textContent = `Boucle au départ ${deFr(from)}`;
      if (routes.length > 1) {
        $("found-choice").innerHTML = routes.map(r => `<option value="${r.id}">${esc(foundLabel(r))}</option>`).join("");
        $("found-choice").hidden = false;
      }
      prepare(routes[0].id);   // on prépare la suite pendant que la personne relit
    } catch (e) {
      if (detect.key !== key) return;
      detect.key = ""; detect.failed = key; detecting = null;
      $("found-name").textContent = "Impossible de trouver le chemin pour l'instant"; $("found-sub").textContent = e.message + " Réessayez dans un instant, ou importez vos GPX.";
      if (manual.on && detect.a && detect.b) openManual(false); else foundState("none");
    } finally { if (detect.key === key || !detect.key) foundBox.classList.remove("busy"); }
  })();
  return detecting;
}
// Hors de France, seules les grandes voies vers Compostelle sont connues pour l'instant
const NOT_YET = {
  title: "Cette voie n'est pas encore référencée… mais c'est pour bientôt !",
  sub: "Nos baliseurs ont lacé leurs chaussures et sont partis la reconnaître, crédenciale en poche. Pour l'instant, on connaît les chemins de France, le Camino Francés depuis Saint-Jean-Pied-de-Port et le Camino del Norte depuis Irun. En attendant, on peut relier vos lieux par la route ou à vol d'oiseau. Ou importez vos GPX.",
};

// ---------------------------------------------------------------- étapes saisies à la main, reliées par la route ou à vol d'oiseau
const manual = { on: false, by: "route", n: 0 };
const stepInputs = () => [...$("manual-list").querySelectorAll("input")];
function addStep(name = "", after = null) {
  const li = document.createElement("li"), n = "step-" + (addStep.n = (addStep.n || 0) + 1);
  li.innerHTML = `<input id="${n}" placeholder="Ville, village, gîte…" autocomplete="off"><button type="button" class="del" aria-label="Retirer cette étape">✕</button>`;
  if (after) after.after(li); else $("manual-list").appendChild(li);
  const input = li.querySelector("input"); input.value = name;
  setupSuggest(input, { box: li, row: input, picked: manualMap });
  input.addEventListener("input", () => { genStatus(""); manualMap(); });
  input.addEventListener("keydown", e => {   // Entrée : étape suivante, sans envoyer le formulaire
    if (e.key !== "Enter" || e.defaultPrevented) return;
    e.preventDefault();
    if (!input.value.trim()) return;
    const next = li.nextElementSibling?.querySelector("input");
    (next && !next.value ? next : addStep("", li)).focus();
  });
  li.querySelector("button").addEventListener("click", () => {
    const near = li.nextElementSibling || li.previousElementSibling;
    li.remove(); labelSteps(); manualMap(); (near?.querySelector("input") || $("manual-add")).focus();
  });
  labelSteps();
  return input;
}
// villes repliées après le choix « Par la route » ou « À vol d'oiseau » : on les rouvre pour les changer
function openPlaces(el) { $("form-infos").classList.remove("places-ok"); (el || $("in-from")).focus(); }
function labelSteps() { stepInputs().forEach((el, i) => el.setAttribute("aria-label", `Étape ${i + 1}`)); }
function openManual(focus = true) {
  manual.on = true;
  $("found-choice").hidden = true;
  foundState("direct"); manualMap();
  if (focus) $("form-infos").classList.add("places-ok");   // villes déjà saisies : on ne les redemande pas (27/12)
  if (focus) $("manual-by").querySelector("[aria-checked=true]").focus();
}
function chooseManual(by) { manual.by = by; manualMap(); }
function manualMap() {
  const road = manual.by === "route", places = [$("in-from")._pick || detect.a, ...stepInputs().map(el => el._pick), $("in-to")._pick || detect.b], pts = straightLine(places), n = ++manual.n;
  $("found-name").textContent = `${$("in-from").value.trim()} → ${$("in-to").value.trim()}, ${road ? "par la route" : "à vol d'oiseau"}`;
  $("found-sub").textContent = stepInputs().length ? "Vos étapes, dans l'ordre :" : "Vous pourrez ajouter vos étapes ensuite, sur l'affiche, ou dès maintenant.";
  for (const b of $("manual-by").children) b.setAttribute("aria-checked", b.dataset.by === manual.by);
  radioKeys($("manual-by"));
  drawMinimap(pts.length > 1 ? pts : null);
  const note = t => { $("manual-note").textContent = t; }, km = p => Math.round(withKm(p).at(-1)[3]).toLocaleString("fr-FR");
  if (pts.length < 2) return note("");
  if (!road) return note(`${km(pts)} km à vol d'oiseau, sans courbe d'altitude. Vous pourrez ensuite taper vos vrais km.`);
  note("Calcul de la route…");
  clearTimeout(manual.t);
  manual.t = setTimeout(async () => {
    let t; try {
      const r = await roadLine(places, travel); if (n !== manual.n) return;
      drawMinimap(r.points);
      t = r.gaps.length ? `Pas de route trouvée pour ${r.gaps.join(", ")} : ce sera une ligne droite, sans courbe d'altitude.${travel === "road" ? " Si elles sont à plus de 1 500 km l'une de l'autre, ajoutez une étape entre les deux." : ""}` : `${km(r.points)} km ${modeNote(travel, r.highway)}. Le trajet est calculé : ce n'est pas forcément le vôtre.`;
    } catch { t = "Le calcul de route ne répond pas pour l'instant. Réessayez dans un instant, ou choisissez « À vol d'oiseau »."; }
    if (n === manual.n) note(t);
  }, 500);
}
// Affiche à partir des étapes saisies : chaque lieu est retrouvé dans OpenStreetMap
async function buildDirect(input, say) {
  const find = async (el, around) => {
    const name = el.value.trim();
    say(`Recherche de ${name}…`);
    try { return { ...await findStep(name, el._pick, around), typed: name }; }
    catch (e) {
      const err = /introuvable/.test(e.message) ? e : new Error(`La recherche de lieux ne répond pas pour « ${name} ». Choisissez-le dans la liste proposée pendant la saisie, ou réessayez dans un instant.`);
      err.field = el; throw err;
    }
  };
  const a = await find($("in-from"), []), b = await find($("in-to"), []), mid = [];
  for (const el of stepInputs().filter(el => el.value.trim())) mid.push(await find(el, [a, ...mid, b]));
  // une étape qui répète le lieu juste avant ou l'arrivée ne compte pas (départ et arrivée retapés comme étapes, 27/12)
  const same = (p, q) => distKm([p.lat, p.lon], [q.lat, q.lon]) < (norm(p.typed) === norm(q.typed) ? 2 : .05), stops = [];
  for (const p of mid) if (!same(p, stops.at(-1) || a)) stops.push(p);
  while (stops.length && same(stops.at(-1), b)) stops.pop();
  stops.push(b);
  let pts = straightLine([a, ...stops]);
  if (pts.length < 2) throw new Error("Le départ et l'arrivée sont au même endroit : ajoutez au moins une étape.");
  let calc = null, by = manual.by === "route" ? "route" : "";
  if (by) {
    say("Calcul de la route…");
    try { const r = await roadLine([a, ...stops].map(p => ({ ...p, name: properName(p.typed, p) })), travel); pts = r.points; calc = { gaps: r.gaps, highway: r.highway, done: r.gaps.length > 0 }; }
    catch { throw new Error("Le calcul de route ne répond pas pour l'instant. Réessayez dans un instant, ou choisissez « À vol d'oiseau »."); }
  }
  say("Recherche des régions traversées…");
  const regions = await Promise.race([autoRegions(pts, null, null).catch(() => []), new Promise(ok => setTimeout(ok, 15000, []))]);
  const keep = state, from = properName(a.typed, a), to = properName(b.typed, b);
  state = blank(); setKept(null);
  Object.assign(state, { palette: "noir", mono: false, format: keep.format, sized: keep.sized, output: keep.output, dpi: keep.dpi, participants: sameTrip ? keep.participants : "", ...pickedStyle() });
  state.input = input; state.mode = travel;
  state.title = from === to ? `Autour ${deFr(to)}` : `${cap(deFr(from))} ${aFr(to)}`;
  state.route = { source: "direct", ...(by && { by }), name: state.title, points: pts };
  state.start = { ...state.start, name: from, lat: a.lat, lon: a.lon };
  state.startDate = input.startDate;
  state.stages = stops.map(p => ({ ...newStage(), name: properName(p.typed, p), lat: p.lat, lon: p.lon, type: p.type || "" }));
  state.quote = suggestedQuote(currentVoie());
  state.regions = structuredClone(regions);
  if (calc) { state.route.calc = { key: roadKey(state), ...calc }; roadTried = ""; syncRoad(); }   // la route est là ; restent les altitudes
}
const inFrance = p => /France\s*$/i.test(p?.display || "") || (!p?.display && p?.lat > 41.3 && p?.lat < 51.1 && p?.lon > -5.2 && p?.lon < 9.6);
// « GR 65 · GR 65 puis Camiño Francés » → « GR 65 puis Camiño Francés »
const foundLabel = r => (r.ref && !(r.name || "").startsWith(r.ref) ? [r.ref, r.name] : [r.name || r.ref]).filter(Boolean).join(" · ");
function showFound(r) {
  $("found-name").textContent = foundLabel(r);
  $("found-sub").textContent = r.itinerary || "Tracé OpenStreetMap";
}

// Préparation d'un chemin : tracé et altitudes, puis villages et régions en même temps.
// Lancée dès qu'un chemin est trouvé : au clic sur « Générer », le travail est souvent déjà fait.
const prepCache = new Map();
let prepStatus = () => {};
function prepare(id) {
  const dk = detect.key, key = id + "#" + dk, { a, b, routes } = detect;
  const route = routes.find(r => String(r.id) === String(id));
  posterFonts();   // d'avance : l'affiche va être dessinée
  if (!prepCache.has(key)) {
    const job = (async () => {
      const r = route?.legs ? await loadChain(route, t => prepStatus(t)) : await loadOrientedRoute(id, a, b, t => prepStatus(t));
      if (!r.ref && !r.legs) {   // numéro de GR trouvé sur une autre relation du même chemin
        const ref = await grRefFor(r, routes);
        if (ref) { r.ref = ref; r.name = [ref, r.rawName].filter(Boolean).join(" · "); }
      }
      const [pl, regions] = await Promise.all([
        placesForTrack(r.points, a, b, t => prepStatus(t)),
        autoRegions(r.points, a, b).catch(() => []),   // facultatif
      ]);
      return { r, ...pl, regions };
    })();
    job.catch(() => prepCache.delete(key));
    prepCache.set(key, job);
  }
  {
    prepCache.get(key).then(x => {   // distance affichée avant même la génération
      if (detect.key !== dk || String(chosenId()) !== String(id)) return;
      $("found-km").textContent = Math.round(x.totalKm); $("found-km").dataset.km = x.totalKm; updateDays();
      drawMinimap(x.r.points);
      // numéro de GR retrouvé sur une autre fiche du même chemin (Voie d'Arles : GR 653)
      if (!route?.ref && !route?.legs && /^GR/i.test(x.r.ref || "")) $("found-name").textContent = foundLabel(x.r);
    }, () => {});
  }
  return prepCache.get(key);
}
const chosenId = () => $("found-choice").hidden ? detect.routes[0]?.id : $("found-choice").value;

function waiting(box, on) {
  clearInterval(box._t);
  if (box.id === "gen-wait") box.hidden = !on;
  if (!on) return;
  let k = Math.floor(Math.random() * WAIT_LINES.length);
  const msg = box.querySelector(".wait-msg"), next = () => { msg.textContent = WAIT_LINES[k++ % WAIT_LINES.length]; };
  next(); box._t = setInterval(next, 2600);
}

async function generate(ev) {
  ev.preventDefault();
  const input = { from: $("in-from").value.trim(), to: $("in-to").value.trim(), startDate: $("in-start").value, endDate: $("in-end").value };
  const days = updateDays();
  const st = genStatus, ask = (id, t, err = true) => { st(t, err); $(id).dataset.ask = 1; $(id).focus(); delete $(id).dataset.ask; };   // ask : pas de date proposée d'office
  if (!input.from) return ask("in-from", "Indiquez votre lieu de départ.");
  if (!input.to) return ask("in-to", "Indiquez votre lieu d'arrivée.");
  if (manual.on && detecting) await detecting;   // départ ou arrivée changés à l'instant : un chemin existe peut-être
  const direct = manual.on;   // dates facultatives ; sans dernier jour, un jour par étape
  if (!direct && (!input.startDate || !input.endDate)) {   // sur l'accueil, les dates se déplient une fois le chemin trouvé
    st(""); await detectRoute();
    if (!detect.routes.length) return;
    if (!$("in-start").value) return ask("in-start", "Il ne manque que vos dates : le premier jour…", false);
    if (!$("in-end").value) return ask("in-end", "Il ne manque que le dernier jour.", false);
    return;
  }
  if (input.endDate && !input.startDate) return ask("in-start", "Indiquez aussi le premier jour.");
  if (direct ? days != null && days < 1 : !days || days < 1) return ask("in-end", "Le dernier jour doit être après le premier.");
  const btn = $("btn-generate"); btn.disabled = true;
  const wait = $("gen-wait"), step = wait.querySelector(".wait-step");
  if (wait.parentElement !== document.body) document.body.appendChild(wait);   // voile sur toute la page
  waiting(wait, true); btn.hidden = true;
  prepStatus = t => { step.textContent = t; };
  try {
    st("");
    if (direct) { await buildDirect(input, prepStatus); save(); countStart("chemin"); go("editeur"); return; }
    await detectRoute();
    if (!detect.routes.length) throw new Error(!inFrance(detect.a) || !inFrance(detect.b) ? NOT_YET.title + " " + NOT_YET.sub
      : "Aucun GR ou chemin balisé ne relie ces deux lieux dans OpenStreetMap. Vérifiez les noms, ou importez vos GPX.");
    const id = chosenId();
    const chosen = detect.routes.find(r => String(r.id) === String(id)) || detect.routes[0];
    const { r, places, totalKm, warning, regions } = await prepare(chosen.id);
    $("found-km").textContent = Math.round(totalKm); $("found-km").dataset.km = totalKm; updateDays();
    const keep = state;   // on garde les réglages de style d'une affiche précédente
    state = blank(); setKept(null);
    // nouvelle affiche : tout en noir (21/12) ; on garde le format ; les marcheurs seulement si c'est la même rando (22/12)
    Object.assign(state, { palette: "noir", mono: false, format: keep.format, sized: keep.sized, output: keep.output, dpi: keep.dpi, participants: sameTrip ? keep.participants : "", ...pickedStyle() });
    state.input = input; state.mode = travel;
    state.route = { source: "wmt", id: chosen.id, name: r.name, points: r.points, ...(chosen.legs ? { legs: chosen.legs } : {}) };
    followElevation(r);
    state.places = places;
    state.notice = warning || "";
    // départ et arrivée posés au bout du chemin s'ils sont à l'écart du tracé (voir goesToEnd) ; une boucle finit toujours à son départ
    const loop = isLoop(detect.a, detect.b);
    const snap = (p, q) => (loop ? distKm(q, [p.lat, p.lon]) < 5 : goesToEnd(r.points, q, p)) ? { ...p, lat: q[0], lon: q[1] } : p;
    const A = snap(detect.a, r.points[0]), B = snap(detect.b, r.points.at(-1));
    state.start = { ...state.start, name: properName(input.from, detect.a), lat: A.lat, lon: A.lon };
    state.startDate = input.startDate;
    state.stages = splitStages(places, totalKm, days, { ...B, name: properName(input.to, detect.b) }).map(s => ({ ...newStage(), ...s }));
    state.title = suggestTitle(r);
    state.quote = suggestedQuote(currentVoie());
    state.regions = structuredClone(regions);
    st("Première version prête.");
    save(); countStart("chemin");
    go("editeur");
  } catch (e) { st(e.message, true); if (e.field) setTimeout(() => /^in-/.test(e.field.id) ? openPlaces(e.field) : e.field.focus()); }
  finally { btn.disabled = document.querySelector("#form-infos .found").classList.contains("none"); btn.hidden = false; waiting(wait, false); step.textContent = ""; prepStatus = () => {}; }
}

// ---------------------------------------------------------------- suggestions de lieux pendant la saisie
function setupSuggest(input, { box = input.closest(".group"), row = input.closest(".row-field"), picked = null } = {}) {
  const list = document.createElement("ul");
  list.className = "sugg"; list.id = "sugg-" + input.id; list.setAttribute("role", "listbox"); list.hidden = true;
  box.appendChild(list);
  input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id); input.setAttribute("aria-expanded", "false");
  let items = [], sel = -1, timer, ctl;
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); sel = -1; };
  const place = () => { list.style.top = (row.offsetTop + row.offsetHeight + 4) + "px"; };
  const mark = () => [...list.children].forEach((li, i) => li.setAttribute("aria-selected", i === sel));
  const pick = it => {
    input.value = it.name; input._pick = it; close();
    if (picked) return picked();
    detectRoute();
    if (input.id === "in-from" && !$("in-to").value) $("in-to").focus();
  };
  input.addEventListener("input", () => {
    input._pick = null;
    clearTimeout(timer); ctl?.abort();
    const q = input.value.trim();
    if (q.length < 2) return close();
    timer = setTimeout(async () => {
      ctl = new AbortController();
      try { items = await suggestPlaces(q, ctl.signal); } catch { return; }
      if (input.value.trim() !== q || document.activeElement !== input) return;   // on est déjà passé au champ suivant
      if (!items.length) return close();
      list.innerHTML = items.map((it, i) => `<li role="option" id="${list.id}-${i}"><b>${esc(it.name)}</b><span>${esc(it.where)}</span></li>`).join("");
      [...list.children].forEach((li, i) => li.addEventListener("mousedown", e => { e.preventDefault(); pick(items[i]); }));
      sel = -1; place(); list.hidden = false; input.setAttribute("aria-expanded", "true");
    }, 220);
  });
  input.addEventListener("keydown", e => {
    if (list.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; mark(); }
    else if (e.key === "Enter" && sel >= 0) { e.preventDefault(); pick(items[sel]); }
    else if (e.key === "Escape") close();
  });
  input.addEventListener("blur", () => setTimeout(close, 120));
}
function suggestTitle(r) {
  const ref = (r.ref || "").replace(/^GR\s*/i, "GR®");
  const name = r.rawName && !/part|tron|liaison/i.test(r.rawName) ? r.rawName : "";
  return [ref, name].filter(Boolean).join(" : ") || r.name || "Mon itinérance";
}

// ---------------------------------------------------------------- traces GPX : lecture, puis assemblage s'il y en a plusieurs
const asm = { list: [], by: "jour", choices: {}, how: "date", ends: {}, look: 0, note: "" };
const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;
// « Mes traces GPX » ou « Un chemin balisé » sur l'accueil
function homeMode(m) {
  const gpx = m === "gpx";
  $("by-gpx").setAttribute("aria-pressed", gpx); $("by-trail").setAttribute("aria-pressed", !gpx);
  $("home-gpx").hidden = !gpx; $("home-form").hidden = $("home-try").hidden = gpx;
}
function gpxStatus(t, err = false) {
  for (const id of ["gpx-status", "gen-status"]) { $(id).textContent = t; $(id).classList.toggle("err", err); }
  if (!$("assemblage").hidden) { $("as-note").textContent = t; $("as-note").hidden = !t; $("as-note").classList.toggle("err", err); }
}
async function importGpx(files, add = false) {
  if (!files.length) return;
  gpxStatus("Lecture des fichiers…");
  const bad = [], found = [];
  let twice = 0;
  for (const f of files) {
    try {
      if (!/\.gpx$/i.test(f.name) && !/gpx/i.test(f.type)) throw new Error();
      const parts = parseGpx(await f.text()).parts.map(p => traces.toPiece(p, f.name)).filter(Boolean);
      if (!parts.length) throw new Error();
      for (const t of parts) if ([...(add ? asm.list : []), ...found].some(o => traces.same(o, t))) twice++; else found.push(t);
    } catch { bad.push(f.name); }
  }
  const notes = [
    bad.length ? `${bad.length > 1 ? "Fichiers impossibles" : "Fichier impossible"} à lire comme un GPX : ${bad.join(", ")}.` : "",
    twice ? `${twice > 1 ? `${twice} traces étaient` : "Une trace était"} en double : gardée${twice > 1 ? "s" : ""} une seule fois.` : "",
  ].filter(Boolean).join(" ");
  if (!found.length) { gpxStatus(notes, true); return; }
  if (!add) Object.assign(asm, { list: [], by: "jour", choices: {}, ends: {}, counted: false });
  const { list, how } = traces.sortPieces([...asm.list, ...found]);
  Object.assign(asm, { list, how, note: notes });
  gpxStatus("");
  if (list.length > 1 || add || bad.length) { go("assemblage"); return; }
  // une seule trace : rien à assembler
  try { await createFromTraces("trait"); }
  catch (e) { gpxStatus(e.message, true); }
}

const BY_HELP = {
  jour: "Deux sorties le même jour forment une seule étape.",
  sortie: "Chaque trace devient une étape, même le même jour.",
  trait: "Pour une sortie enregistrée en plusieurs morceaux : ni étape, ni numéro.",
};
const dayTxt = day => day ? parseDate(day).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "sans date";
const endsOf = t => asm.ends[t.id] || {};
function pieceName(t) {
  const { from, to } = endsOf(t);
  return from && to ? from === to ? `Autour ${deFr(to)}` : `${from} → ${to}` : t.name;
}
// Nom d'une étape : le village où elle finit, sinon le nom de la trace
const stageName = s => endsOf(s.piece).to || s.piece.name;

const ICON = d => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const UP = ICON("M12 19V5M6 11l6-6 6 6"), DOWN = ICON("M12 5v14M6 13l6 6 6-6"), CROSS = ICON("M6 6l12 12M18 6L6 18");
function renderAsm() {
  const L = asm.list, J = traces.links(L, asm.choices), N = traces.stageNumbers(L, asm.by), line = asm.by === "trait";
  for (const b of document.querySelectorAll("#assemblage [data-by]")) b.setAttribute("aria-pressed", b.dataset.by === asm.by);
  $("as-help").textContent = BY_HELP[asm.by];
  const undated = L.filter(t => !t.time).length;
  const order = undated && L.length > 1 ? `${undated === L.length ? "Vos fichiers n'ont pas de date" : `${plural(undated, "fichier")} sans date`} : ${asm.how === "proche" ? "on a rangé les traces pour qu'elles se suivent sur la carte" : "on a suivi l'ordre des noms de fichiers"}. Vérifiez l'ordre.` : "";
  $("as-note").textContent = [asm.note, order].filter(Boolean).join(" "); $("as-note").hidden = !$("as-note").textContent; $("as-note").classList.remove("err");
  $("as-order").hidden = !traces.outOfOrder(L);
  $("as-list").innerHTML = L.map((t, i) => {
    const j = J[i], sameDay = j && asm.by === "jour" && N[i] === N[i - 1], name = esc(pieceName(t)), info = [dayTxt(t.day), `${fmtKm(t.km)}\u00a0km`, t.file].map(esc).join(" · ");
    const band = !j ? "" : j.gap ? `<div class="as-gap"><span>${j.join ? `Il manque ${fmtKm(j.km)} km entre ces deux traces : reliés en ligne droite.` : `${fmtKm(j.km)} km laissés vides entre ces deux traces.`}</span><span class="seg" role="group" aria-label="Que faire de ce vide de ${fmtKm(j.km)} km"><button type="button" data-join="${j.key}" aria-pressed="${j.join}">Relier</button><button type="button" data-void="${j.key}" aria-pressed="${!j.join}">Laisser vide</button></span></div>` : sameDay ? `<div class="as-same">Même jour : réunies en une étape.</div>` : "";
    return `<li>${band}<div class="as-row"><span class="as-n${line ? " line" : ""}">${line ? "" : N[i]}</span><span class="as-t"><b>${name}</b><span>${info}</span></span><span class="as-acts">
      <button type="button" data-act="up" data-i="${i}" aria-label="Monter : ${name}"${i ? "" : " disabled"}>${UP}</button><button type="button" data-act="down" data-i="${i}" aria-label="Descendre : ${name}"${i < L.length - 1 ? "" : " disabled"}>${DOWN}</button><button type="button" data-act="del" data-i="${i}" aria-label="Retirer : ${name}">${CROSS}</button></span></div></li>`;
  }).join("");
  const r = traces.assemble(L, { mode: asm.by, choices: asm.choices }), days = new Set(L.map(t => t.day).filter(Boolean)).size;
  $("as-nums").innerHTML = [[Math.round(r.km).toLocaleString("fr-FR"), "km"], ...(days ? [[days, days > 1 ? "jours" : "jour"]] : []), ...(line ? [] : [[r.stages.length, r.stages.length > 1 ? "étapes" : "étape"]])].map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join("");
  $("as-go").disabled = !L.length;
  drawAsm(r);
  lookAround();
}
// Carte : traces en vert, raccords en pointillé, étapes numérotées
function drawAsm(r) {
  const cv = $("as-map"), w = cv.clientWidth, h = cv.clientHeight, z = Math.min(3, window.devicePixelRatio || 1), c = cv.getContext("2d");
  if (!w) return;
  cv.width = Math.round(w * z); cv.height = Math.round(h * z); c.scale(z, z);
  const L = asm.list, J = traces.links(L, asm.choices), all = r.points; if (!all.length) return;
  let a = 90, b = -90, e = 180, g = -180; for (const p of all) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); e = Math.min(e, p[1]); g = Math.max(g, p[1]); }
  const k = Math.cos((a + b) / 2 * Math.PI / 180), mx = Math.min(70, w * .16), my = 44, s = Math.min((w - 2 * mx) / ((g - e) * k || 1e-6), (h - 2 * my) / (b - a || 1e-6));
  const f = p => [w / 2 + (p[1] - (e + g) / 2) * k * s, h / 2 - (p[0] - (a + b) / 2) * s];
  const path = pts => { const n = Math.max(1, Math.floor(pts.length / 1500)); c.beginPath(); pts.forEach((p, i) => { if (i % n && i < pts.length - 1) return; const q = f(p); i ? c.lineTo(...q) : c.moveTo(...q); }); };
  c.lineJoin = c.lineCap = "round";
  c.strokeStyle = "#1a1c19"; c.lineWidth = 2; c.setLineDash([2, 5]);
  J.forEach((j, i) => { if (j?.gap && j.join) { path([L[i - 1].points.at(-1), L[i].points[0]]); c.stroke(); } });
  c.setLineDash([]);
  for (const [col, lw] of [["#fff", 7], ["#1f8443", 3.5]]) for (const t of L) { path(t.points); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
  const line = asm.by === "trait", dots = [{ p: f(all[0]), t: "", name: endsOf(L[0]).from || "Départ" }, ...r.stages.map((s, i) => ({ p: f([s.lat, s.lon]), t: line ? "" : String(i + 1), name: stageName(s) }))];
  // noms : à côté de leur point, sans chevauchement ; ceux qui n'ont pas de place restent dans la liste
  const taken = dots.map(({ p }) => [p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12]), hit = q => q[0] < 4 || q[2] > w - 4 || q[1] < 4 || q[3] > h - 4 || taken.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]);
  c.font = `600 13px Inter, system-ui, sans-serif`; c.textAlign = "left"; c.textBaseline = "middle";
  const seen = new Set();
  for (const { p: [x, y], name } of [dots.at(-1), ...dots.slice(0, -1)]) {
    if (seen.has(name)) continue;
    const tw = c.measureText(name).width; if (tw > w * .5) continue;
    const spots = [[x - tw / 2, y - 24], [x - tw / 2, y + 24], [x + 16, y], [x - 16 - tw, y], [x + 8, y - 24], [x - 8 - tw, y + 24]];
    const q = spots.find(([u, v]) => !hit([u, v - 9, u + tw, v + 9])); if (!q) continue;
    seen.add(name); taken.push([q[0] - 3, q[1] - 9, q[0] + tw + 3, q[1] + 9]);
    c.strokeStyle = "#e9efe6"; c.lineWidth = 4; c.strokeText(name, ...q); c.fillStyle = "#1a1c19"; c.fillText(name, ...q);
  }
  c.textAlign = "center"; c.font = `600 12px Inter, system-ui, sans-serif`;
  for (const { p: [x, y], t } of dots) { c.beginPath(); c.arc(x, y, t ? 11 : 7, 0, 7); c.fillStyle = "#1a1c19"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#fff"; c.stroke(); if (t) { c.fillStyle = "#fff"; c.fillText(t, x, y + .5); } }
}
// Villages de départ et d'arrivée de chaque trace (OpenStreetMap) ; sans réponse, les noms des fichiers restent
let looking = null;
function lookAround(retry = false) {
  const todo = asm.list.filter(t => !(t.id in asm.ends)); if (!todo.length || looking && !retry) return looking;
  const st = $("as-places"); st.textContent = "On cherche les villages de départ et d'arrivée…";
  return looking = (async () => {
    let done = false;
    try {
      const places = await placesAround(todo.flatMap(t => [t.points[0], t.points.at(-1)]));
      for (const t of todo) asm.ends[t.id] = { from: traces.placeNear(t.points[0], places)?.name || "", to: traces.placeNear(t.points.at(-1), places)?.name || "" };
      st.textContent = ""; done = true;
    } catch {
      st.innerHTML = `Les noms des villages n'ont pas pu être trouvés : les étapes prennent le nom de vos traces, à changer ensuite si besoin. <button type="button" class="link">Réessayer</button>`;
      st.querySelector("button").addEventListener("click", () => lookAround(true));
    }
    looking = null;
    if (done && !$("assemblage").hidden) renderAsm();
  })();
}
// Traces → affiche modifiable, sous le voile vert d'attente jusqu'à ce que l'affiche soit dessinée (23/12)
async function createFromTraces(mode) {
  const wait = $("gen-wait"), step = wait.querySelector(".wait-step"), say = t => { step.textContent = t; };
  if (wait.parentElement !== document.body) document.body.appendChild(wait);
  say(""); waiting(wait, true);
  const shown = new Promise(ok => setTimeout(ok, 1000));   // une seconde au moins : plus court, le voile clignote
  try {
    await new Promise(ok => setTimeout(ok, 60));   // le voile s'affiche avant les calculs
    await buildFromTraces(mode, say);
    const drawn = new Promise(ok => { firstDraw = { say, ok }; }), left = new Promise(ok => { leftEditor = ok; });
    say(""); go("editeur");
    await Promise.race([Promise.all([drawn, shown]), left, new Promise(ok => setTimeout(ok, 30000))]);   // carte très lente : l'éditeur, avec sa propre attente, prend le relais
  } finally { firstDraw = leftEditor = null; waiting(wait, false); say(""); }
}
async function buildFromTraces(mode, say) {
  const L = asm.list;
  if (mode !== "trait" && looking) { say("On cherche les villages…"); await Promise.race([looking, new Promise(ok => setTimeout(ok, 8000))]); }
  const r = traces.assemble(L, { mode, choices: asm.choices }), pts = r.points;
  if (pts.filter(p => p[2] != null).length < pts.length * 0.5) {
    pts.forEach(p => { p[2] = null; });
    await fillElevationOpenMeteo(pts, (a, b) => say(`Altitudes ${a}/${b}…`));
    pts.forEach(p => { if (p[2] != null) p[2] = Math.round(p[2]); });
  }
  const one = L.length === 1, from = endsOf(L[0]).from, to = endsOf(L.at(-1)).to;
  const keep = state; state = blank(); setKept(null);
  Object.assign(state, { palette: "noir", mono: false, format: keep.format, sized: keep.sized, output: keep.output, dpi: keep.dpi, ...pickedStyle() });
  state.title = one || !from || !to ? L[0].name : from === to ? `Autour ${deFr(to)}` : `${cap(deFr(from))} ${aFr(to)}`;
  state.route = { source: "gpx", name: state.title, points: pts };
  state.start = { ...state.start, name: from || one && $("in-from").value.trim() || "Départ", lat: pts[0][0], lon: pts[0][1] };
  state.startDate = r.startDate || (one ? $("in-start").value : "");
  if (!r.startDate && one) Object.assign(state.input, { startDate: state.startDate, endDate: $("in-end").value });   // trace sans date : les deux jours saisis
  state.stages = r.stages.map(s => ({ ...newStage(), name: mode === "trait" ? to || one && $("in-to").value.trim() || "Arrivée" : stageName(s), lat: s.lat, lon: s.lon, atKm: s.atKm, date: s.date, restAfter: s.restAfter }));
  save();
  if (!asm.counted) { asm.counted = true; countStart("gpx"); }   // revenir à l'assemblage puis recréer ne compte pas deux fois
}
function setupGpx() {
  const input = $("file-gpx");
  let adding = false;
  const choose = add => { adding = add; input.click(); };
  input.addEventListener("change", async e => { const files = [...e.target.files], add = adding; adding = false; e.target.value = ""; await importGpx(files, add); });
  input.addEventListener("cancel", () => { adding = false; });
  $("by-trail").addEventListener("click", () => homeMode("chemin")); $("by-gpx").addEventListener("click", () => homeMode("gpx"));
  $("gpx-pick").addEventListener("click", () => choose(false)); $("as-add").addEventListener("click", () => choose(true));
  // glisser-déposer : sur l'accueil (où que tombent les fichiers) et sur l'écran d'assemblage
  const files = e => [...(e.dataTransfer?.types || [])].includes("Files") && (!$("accueil").hidden || !$("assemblage").hidden);
  document.addEventListener("dragover", e => { if (!files(e)) return; e.preventDefault(); if (!$("accueil").hidden) homeMode("gpx"); $("gpx-drop").classList.add("over"); });
  document.addEventListener("dragleave", e => { if (!e.relatedTarget) $("gpx-drop").classList.remove("over"); });
  document.addEventListener("drop", e => { if (!files(e)) return; e.preventDefault(); $("gpx-drop").classList.remove("over"); importGpx([...e.dataTransfer.files], !$("assemblage").hidden); });
  // écran d'assemblage
  $("assemblage").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const L = asm.list, { act } = b.dataset, i = +b.dataset.i;
    if (b.dataset.by) asm.by = b.dataset.by;
    else if (b.dataset.join) asm.choices[b.dataset.join] = true;
    else if (b.dataset.void) asm.choices[b.dataset.void] = false;
    else if (b.id === "as-sort") asm.list = traces.byDate(L);
    else if (act === "del") { $("as-live").textContent = `${pieceName(L[i])} : retirée.`; L.splice(i, 1); }
    else if (act) { const k = act === "up" ? i - 1 : i + 1; [L[i], L[k]] = [L[k], L[i]]; $("as-live").textContent = `${pieceName(L[k])} : position ${k + 1} sur ${L.length}.`; }
    else return;
    asm.note = "";
    if (!asm.list.length) { go("accueil"); homeMode("gpx"); return; }
    renderAsm();
    // la liste est redessinée : le clavier reste au même endroit
    const at = act === "del" ? Math.min(i, L.length - 1) : act === "up" ? i - 1 : i + 1;
    const next = act ? [act, act === "up" ? "down" : "up", "del"].map(a => $("as-list").querySelector(`[data-act="${a}"][data-i="${at}"]`)).find(x => x && !x.disabled)
      : b.dataset.join || b.dataset.void ? $("as-list").querySelector(b.dataset.join ? `[data-join="${b.dataset.join}"]` : `[data-void="${b.dataset.void}"]`) : b.id === "as-sort" ? $("as-go") : null;
    next?.focus({ preventScroll: b.id === "as-sort" });
  });
  $("as-go").addEventListener("click", async () => {
    const b = $("as-go"), st = $("as-status"), idle = "Vous pourrez encore changer les étapes, les textes et le style.";
    b.disabled = true; st.classList.remove("err");
    try { await createFromTraces(asm.by); st.textContent = idle; }
    catch (e) { st.textContent = e.message; st.classList.add("err"); }
    b.disabled = false;
  });
  let timer; addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { if (!$("assemblage").hidden) renderAsm(); }, 150); });
}

// ================================================================== 3. éditeur : formulaires
const bindings = [
  ["title", s => s.title, (s, v) => { s.title = v; }],
  ["subtitle", s => s.subtitle, (s, v) => { s.subtitle = v; }],
  ["participants", s => s.participants, (s, v) => { s.participants = v; }],
  ["dates-text", s => s.datesText, (s, v) => { s.datesText = v; }],
  ["start-name", s => s.start.name, (s, v) => { s.start.name = v; }],
  ["start-label", s => s.start.label, (s, v) => { s.start.label = v; }],
  ["quote-text", s => s.quote.text, (s, v) => { s.quote.text = v; }],
  ["quote-author", s => s.quote.author, (s, v) => { s.quote.author = v; }],
  ["quote-icon", s => s.quote.icon, (s, v) => { s.quote.icon = v; }],
  ["ov-distance", s => s.overrides.distance, (s, v) => { s.overrides.distance = v; }],
  ["ov-dplus", s => s.overrides.dplus, (s, v) => { s.overrides.dplus = v; }],
  ["ov-days", s => s.overrides.days, (s, v) => { s.overrides.days = v; }],
  ["ov-top", s => s.overrides.top, (s, v) => { s.overrides.top = v; }],
  ["map-zoom", s => Math.round((s.map.zoom || 1) * 100), (s, v) => { s.map.zoom = v / 100; $("zoom-out").textContent = v + " %"; }],
  ["map-dx", s => s.map.dx || 0, (s, v) => { s.map.dx = +v; }],
  ["map-dy", s => s.map.dy || 0, (s, v) => { s.map.dy = +v; }],
  ["attribution", s => s.attribution, (s, v) => { s.attribution = v; }],
];
// ------------------------------------------------------------------ citations et pictogramme
const currentVoie = () => detectVoie(state.route?.name, state.title, state.input.from, state.input.to);
function renderQuotes() {
  const voie = currentVoie();
  const ref = ((state.route?.name || "") + " " + (state.title || "")).match(/(GR\s*®?\s*\d+\w*)/i)?.[1]?.replace(/\s*®\s*/, " ");
  $("quote-voie").textContent = voie ? "· " + [ref, voie.label].filter(Boolean).join(" · ") : (ref ? "· " + ref : "");
  $("quote-icon").innerHTML = ICONS.map(i => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join("");
  $("quote-icon").value = state.quote.icon || "";
  const list = quotesFor(voie);
  const cur = list.findIndex(q => q.text === state.quote.text);
  $("quote-pick").innerHTML = (cur < 0 ? `<option value="">Citation personnalisée</option>` : "")
    + list.map((q, i) => `<option value="${i}" title="${esc(q.source)}">${esc(q.author.replace(/_/g, "").split(" · ")[0])} : ${esc(q.text.slice(0, 60))}…</option>`).join("")
    + `<option value="none">Pas de citation</option>`;
  $("quote-pick").value = cur < 0 ? (state.quote.text ? "" : "none") : String(cur);
}
function pickQuote() {
  const v = $("quote-pick").value, voie = currentVoie();
  if (v === "") return;
  if (v === "none") state.quote = { text: "", author: "", icon: state.quote.icon };
  else { const q = quotesFor(voie)[+v]; state.quote = { text: q.text, author: q.author, icon: state.quote.icon || voie?.icon || DEFAULT_ICON }; }
  $("quote-text").value = state.quote.text; $("quote-author").value = state.quote.author;
  renderQuotes(); changed();
}

function fillEditor() {
  renderQuotes();
  for (const [id, get] of bindings) $(id).value = get(state) ?? "";
  $("story").value = state.story || lastModel?.storyAuto || "";
  $("start-coords").checked = state.start.showCoords !== false;
  $("lang").value = state.lang || "fr";
  $("zoom-out").textContent = Math.round((state.map.zoom || 1) * 100) + " %";
  renderOrient(); renderStyles(); renderSwatches(); renderRegions(); renderStages(); renderPhoto();
  updateSummary();
}
// En-tête de l'éditeur : chemin (avec son numéro de GR), date, nombre de jours, comme sur l'affiche
function routeLabel() {
  const name = state.route?.name || "";
  if (/\bGR/i.test(name)) return name;
  const ref = (state.title || "").match(/\bGR\s*®?\s*(\d+[A-Z]?)/i);
  return ref ? `GR ${ref[1]} · ${name}` : name;
}
function updateSummary(model) {
  const located = model?.stops;
  const days = located ? model.nDays
    : state.stages.length + state.stages.filter(s => s.restAfter).length;
  $("ed-name").textContent = $("ed-name").title = routeLabel() || state.title || "Affiche sans titre";
  $("ed-summary").textContent = [state.startDate && parseDate(state.startDate)?.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }), days ? days + (days > 1 ? " jours" : " jour") : ""].filter(Boolean).join(" · ");
}
function selectTab(t) {
  for (const b of $("tabs").children) b.setAttribute("aria-selected", b.dataset.tab === t);
  for (const p of document.querySelectorAll(".pane")) p.hidden = p.dataset.pane !== t;
}
// Style de l'affiche : vignettes à côté de l'aperçu, couleurs juste au-dessus de l'aperçu
let own = null;   // vignettes calculées avec le chemin de la personne (voir openCompare)
function chooseStyle(k) { if (styleOf(state.style) === k) return; state.style = k; renderStyles(); changed(); }
// Réglages du tracé : le montrer ou non ; étapes saisies à la main : par la route ou à vol d'oiseau
function renderTrait() {
  const s = STYLES[styleOf(state.style)];
  $("trait").checked = state.trait !== false || !!s.trait; $("trait").disabled = !!s.trait;
  $("trait-note").textContent = s.trait ? `Dans le style « ${s.label} », le chemin fait le dessin : il ne peut pas être retiré.` : "";
  $("trait-note").hidden = !s.trait;
  for (const b of $("vue-seg").children) b.setAttribute("aria-checked", (b.dataset.vue === "3d") === !!state.vue3d);
  radioKeys($("vue-seg"));
  $("mode-by").hidden = state.route?.source === "wmt";   // chemin de rando balisé : toujours à pied
  for (const b of $("mode-seg").children) b.setAttribute("aria-checked", b.dataset.mode === modeOf(state.mode));
  radioKeys($("mode-seg"));
  $("link-by").hidden = !isDirect();
  for (const b of $("link-seg").children) b.setAttribute("aria-checked", b.dataset.by === (byRoad() ? "route" : "vol"));
  radioKeys($("link-seg"));
}
function changeMode(m) {
  const wheels = onWheels(state.mode) || onWheels(m);
  state.mode = m;
  if (wheels && byRoad()) { delete state.route.calc; roadTried = ""; }   // autre trajet ; marche et run suivent le même
  renderTrait(); changed();
}
function linkBy(by) {
  if (by === "route") state.route.by = by; else delete state.route.by;
  delete state.route.calc; roadTried = "";
  renderTrait(); changed();
}
function renderStyles() {
  const cur = styleOf(state.style), s = STYLES[cur];
  styleCards($("styles"), cur, chooseStyle, k => own?.start === ownKey() && own.urls[k] || `assets/styles/${k}.jpg${V}`);
  $("styles").classList.toggle("wide", state.orient === "paysage" && own?.start === ownKey());   // vignettes couchées
  $("style-name").textContent = s.label; $("style-desc").textContent = s.desc;
  for (const e of document.querySelectorAll(".only-carte")) e.hidden = cur !== "carte";
  for (const e of document.querySelectorAll(".not-carte")) e.hidden = cur === "carte";
  for (const e of document.querySelectorAll(".only-story")) e.hidden = !s.story;
  $("style-notes").hidden = cur === "carte"; $("style-notes").textContent = `Le style « ${s.label} » n'affiche pas ${[!s.quote && "la citation", !s.picto && "le pictogramme", "le sous-titre", "la mention au départ"].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " ni $1")}.`;
  renderTextSize(); renderTrait();
  $("style-photo-note").hidden = !!(s.photo || s.photos); $("photo-corner").hidden = !!s.photos; $("photo-slots").hidden = !s.photos; renderSlots();
  $("style-colors-box").hidden = !s.colors;
  renderPair();
  if (!s.colors) return;
  const colors = $("style-colors"), val = styleColor(cur, state.styleColors?.[cur]);
  const choose = v => { state.styleColors = { ...state.styleColors, [cur]: v }; changed(); };
  colors.innerHTML = ""; colors.classList.toggle("off", !!state.mono);
  for (const [k, p] of Object.entries(s.colors)) {
    const b = document.createElement("button"), n = p.c.length;
    b.type = "button"; b.className = "swatch"; b.title = p.label; b.setAttribute("aria-label", p.label);
    b.style.background = n > 1 ? `linear-gradient(135deg, ${p.c.map((c, i) => `${c} ${i / n * 100}% ${(i + 1) / n * 100}%`).join(", ")})` : p.c[0];
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", val === k);
    b.addEventListener("click", () => { choose(k); renderStyles(); });
    colors.appendChild(b);
  }
  const free = val.startsWith("#") && !s.colors[val];
  if (s.free) {
    const c = document.createElement("label"); c.className = "swatch custom"; c.title = `Autre couleur (${s.free})…`;
    c.setAttribute("role", "radio"); c.setAttribute("aria-checked", free);
    if (free) c.style.background = val;
    c.innerHTML = `<input type="color" aria-label="Autre couleur (${esc(s.free)})" value="${free ? val : "#2a9d55"}">`;
    const inp = c.querySelector("input");
    inp.addEventListener("input", () => { c.style.background = inp.value; [...colors.children].forEach(x => x.setAttribute("aria-checked", x === c)); $("style-color-name").textContent = "Couleur personnalisée"; choose(inp.value); });
    colors.appendChild(c);
  }
  $("style-color-name").textContent = s.colors[val]?.label || (s.pair ? "Vos deux couleurs" : "Couleur personnalisée");
  radioKeys(colors);
}
// Taille des textes : un réglage par style (22/12)
function renderTextSize() {
  const v = Math.round(textSizeOf(state.textSize?.[styleOf(state.style)]) * 100);
  $("text-size").value = v; $("text-size-out").textContent = v + " %"; $("text-size-reset").hidden = v === 100;
}
function setTextSize(v) {
  const k = styleOf(state.style), old = textSizeOf(state.textSize?.[k]), t = textSizeOf(v);
  state.textSize = { ...state.textSize, [k]: t };
  if (state.photo.x != null) { state.photo.x = Math.round(state.photo.x * old / t); state.photo.y = Math.round(state.photo.y * old / t); }   // la photo reste au même endroit
  renderTextSize(); changed();
}
// Texte du récit : tant qu'il n'a pas été modifié, le champ suit le texte proposé
function renderStory() {
  const el = $("story"), auto = !String(state.story || "").trim();
  if (auto && document.activeElement !== el) el.value = lastModel?.storyAuto || "";
  $("story-auto").hidden = auto; $("story-more").hidden = !auto;
  $("story-help").textContent = auto ? "Texte proposé, avec les données de votre rando. Modifiez-le ou remplacez-le entièrement." : "Votre texte. S'il est court, il est répété pour remplir la feuille.";
}
async function loadStory(f) {
  if (!f) return;
  const t = f.size > 200000 ? null : new TextDecoder("utf-8", { fatal: true });
  try {
    if (!t) throw 0;
    const buf = await f.arrayBuffer(); let v; try { v = t.decode(buf); } catch { v = new TextDecoder("windows-1252").decode(buf); }   // vieux fichiers Windows
    if (!v.trim() || v.includes("\0")) throw 0;
    state.story = v.replace(/^\uFEFF/, "").trim(); $("story").value = state.story; renderStory(); changed();
  } catch { $("story-help").textContent = "Ce fichier n'a pas pu être lu : choisissez un fichier texte (.txt), ou copiez et collez votre texte."; }
}
// La frontière : deux couleurs libres, une par côté. Les sélecteurs partent du duo affiché.
const pairColors = () => { const v = styleColor("frontiere", state.styleColors?.frontiere); return STYLES.frontiere.colors[v]?.c || v.split("-"); };
function renderPair() {
  const on = !!STYLES[styleOf(state.style)].pair, [a, b] = pairColors();
  $("style-pair").hidden = !on; $("style-pair").classList.toggle("off", !!state.mono);
  $("pair-a").value = a.toLowerCase(); $("pair-b").value = b.toLowerCase();
  $("pair-warn").hidden = !on || state.mono || contraste(a, b) >= DUO_MIN;
}
function choosePair(a, b) {
  state.styleColors = { ...state.styleColors, frontiere: `${a}-${b}` };
  for (const x of $("style-colors").children) x.setAttribute("aria-checked", false);
  $("style-color-name").textContent = "Vos deux couleurs";
  renderPair(); changed();
}
// Tous les styles avec le chemin en cours, en petit format, calculés un par un dans le navigateur
const ownKey = () => [state.route?.id, state.route?.name, state.route?.points?.length, state.title, state.format, state.orient, state.north, JSON.stringify([state.mode, state.vue3d, state.trait, state.route?.by, state.textSize, state.styleColors, state.story, state.photos]), state.stages.map(s => s.name + s.km + s.lat).join()].join("|");
let compareId = 0;
function closeCompare() { if ($("compare").hidden) return; compareId++; $("compare").hidden = true; $("btn-compare").focus(); }
async function openCompare() {
  const id = ++compareId, box = $("compare-grid"), f = sizeOf(state), key = ownKey(), urls = {}, todo = [];
  box.innerHTML = ""; $("compare").hidden = false; $("compare-close").focus();
  for (const [k, v] of Object.entries(stylesPour(styleOf(state.style)))) {
    const b = document.createElement("button"); b.type = "button"; b.className = "gal-card"; b.setAttribute("aria-pressed", k === styleOf(state.style));
    b.innerHTML = `<div class="gal-img busy"><canvas aria-hidden="true"></canvas></div><b>${esc(v.label)}</b><span>${esc(v.desc)}</span>`;
    b.firstChild.style.aspectRatio = `${f.w} / ${f.h}`;
    b.addEventListener("click", () => { closeCompare(); chooseStyle(k); });
    box.appendChild(b); todo.push([k, b]);
  }
  $("compare-title").querySelector("span").textContent = todo.length;   // un de plus si l'affiche ouverte est dans un style masqué
  for (const [k, b] of todo) {
    await new Promise(r => setTimeout(r, 20));   // laisse la page respirer entre deux rendus
    if (id !== compareId) return;
    const wrap = b.firstChild, cv = wrap.firstChild, off = document.createElement("canvas");
    try {
      await renderPoster(off, await withPhoto(buildModel({ ...state, style: k })), pageLayout(state, 560 / Math.min(f.w, f.h)), {});
      if (id !== compareId) return;
      cv.width = off.width; cv.height = off.height; cv.getContext("2d").drawImage(off, 0, 0);
      const t = document.createElement("canvas"); t.width = f.landscape ? 254 : 180; t.height = Math.round(t.width * f.h / f.w);
      const g = t.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(off, 0, 0, t.width, t.height); urls[k] = t.toDataURL("image/jpeg", .85);
    } catch { if (id === compareId) wrap.dataset.msg = "Aperçu indisponible"; }
    wrap.classList.remove("busy");
  }
  own = { start: key, urls }; renderStyles();
}
function renderSwatches() {
  $("swatches").innerHTML = "";
  for (const [k, p] of Object.entries(PALETTES)) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "swatch"; b.style.background = p.accent; b.title = p.label;
    b.classList.toggle("doublon", p.proche ? state.palette !== k : PALETTES[state.palette]?.proche === k);   // caché sur téléphone ; la couleur choisie reste visible
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", state.palette === k); b.setAttribute("aria-label", p.label);
    b.addEventListener("click", () => { state.palette = k; renderSwatches(); changed(); });
    $("swatches").appendChild(b);
  }
  // nuancier libre
  const custom = !PALETTES[state.palette];
  const c = document.createElement("label");
  c.className = "swatch custom"; c.title = "Autre couleur…";
  c.setAttribute("role", "radio"); c.setAttribute("aria-checked", custom);
  if (custom) c.style.background = paletteFor(state.palette).accent;
  c.innerHTML = `<input type="color" aria-label="Autre couleur" value="${custom ? paletteFor(state.palette).accent : "#2a9d55"}">`;
  const inp = c.querySelector("input");
  inp.addEventListener("input", () => { state.palette = inp.value; c.style.background = inp.value; [...$("swatches").children].forEach(x => x.setAttribute("aria-checked", x === c)); changed(); });
  $("swatches").appendChild(c);
  $("mono").checked = !!state.mono;
  $("swatches").classList.toggle("off", !!state.mono);
}
// ---------------------------------------------------------------- étapes
const DAY0 = "depart";   // valeur de openStage quand le jour 0 est déplié
let openStage = -1, lastModel = null;
function renderStages() {
  const list = $("stage-list");
  // la liste est reconstruite après chaque aperçu : on rend la main au champ en cours de saisie
  const act = list.contains(document.activeElement) ? document.activeElement : null;
  if (act?.validity?.badInput) return;   // nombre en cours de frappe (« - »)
  const back = act?.dataset.k, typed = act?.matches("input:not([type=checkbox])") ? act.value : null;
  const caret = typed != null && act.selectionStart != null ? [act.selectionStart, act.selectionEnd] : null;
  buildStages(list);
  const el = back && list.querySelector(`[data-k="${back}"]`);
  if (!el) return;
  if (typed != null) el.value = typed;
  el.focus({ preventScroll: true });
  if (caret) el.setSelectionRange(...caret);
}
function buildStages(list) {
  list.innerHTML = "";
  const stops = lastModel?.stops || [];
  let j = 0;
  // jour 0 : la ville de départ, avant la première étape (21/12)
  if (state.start?.name || state.stages.length) {
    const d0 = parseDate(state.startDate);
    const zero = document.createElement("div"); zero.className = "stage-line";
    const named = STYLES[styleOf(state.style)].names;   // les autres styles n'écrivent pas le départ sur la carte
    zero.innerHTML = `<button type="button" class="stage-row start" data-k="row0" aria-expanded="${openStage === DAY0}"><span class="n">0</span><span class="t"><b></b><span>${esc(["Départ", d0 ? d0.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit" }) : ""].filter(Boolean).join(" · "))}</span></span><span class="km">0 km</span></button>`
      + (named ? `<label class="on-map" title="Nom du départ sur la carte"><input type="checkbox" data-k="map0" aria-label="Afficher le nom du départ sur la carte"><span>Carte</span></label>` : `<span class="on-map"></span>`);
    zero.querySelector("b").textContent = state.start?.name || "Ville de départ";
    zero.querySelector("button").addEventListener("click", () => { openStage = openStage === DAY0 ? -1 : DAY0; renderStages(); });
    const box = zero.querySelector("input");
    if (box) { box.checked = state.start.onMap !== false; box.addEventListener("change", () => { state.start.onMap = box.checked; changed(); }); }
    list.appendChild(zero);
    if (openStage === DAY0) list.appendChild(startEditor());
  }
  state.stages.forEach((s, i) => {
    const located = s.lat != null || s.kmTarget != null;
    const st = located ? stops[j++] : null;
    const line = document.createElement("div"); line.className = "stage-line";
    // case « sur la carte » : par défaut, le choix fait par le modèle (quelques grandes villes quand il y a beaucoup d'étapes)
    const on = typeof s.onMap === "boolean" ? s.onMap : st ? st.onMap !== false : true;
    const box = document.createElement("label"); box.className = "on-map"; box.title = "Numéro et nom sur la carte";
    box.innerHTML = `<input type="checkbox" data-k="map${i + 1}" aria-label="Afficher ${esc(s.name || "cette étape")} sur la carte"><span>Carte</span>`;
    box.querySelector("input").checked = on;
    box.querySelector("input").addEventListener("change", e => { s.onMap = e.target.checked; changed(); });
    const row = document.createElement("button");
    row.type = "button"; row.dataset.k = "row" + (i + 1); row.className = "stage-row" + (s.restAfter ? " rest" : "") + (on ? "" : " dot");
    row.setAttribute("aria-expanded", openStage === i);
    const sub = [st?.dayLabel, st?.dplus != null ? `D+ ${Math.round(st.dplus)} m` : null, located ? null : "non localisée"].filter(Boolean).join(" · ");
    row.innerHTML = `<span class="n">${i + 1}</span><span class="t"><b></b><span>${esc(sub)}</span></span><span class="km">${st ? fmtKm(st.dist) + " km" : ""}</span>`;
    row.querySelector("b").textContent = s.name || "Sans nom";
    row.addEventListener("click", () => { openStage = openStage === i ? -1 : i; renderStages(); });
    line.append(row, box);
    list.appendChild(line);
    if (openStage === i) list.appendChild(stageEditor(s, i, st));
  });
  const n = state.stages.length, max = maxNamed(state.format, styleOf(state.style), n);
  $("btn-resplit").hidden = isDirect();   // rien à redécouper : les étapes sont le tracé
  $("stages-intro").textContent = n ? `${n} étape${n > 1 ? "s" : ""}${state.places ? ", arrêtées sur des villages (avec hébergement quand c'est possible)" : ""}. Touchez une étape pour la modifier.`
    + (n > max ? ` Pour rester lisible, seules ${max} étapes sont nommées : la plus grande ville de chaque tronçon (d'après OpenStreetMap) et l'arrivée. Les autres sont un simple point. Cochez « Carte » pour choisir les vôtres.` : " Décochez « Carte » pour n'en faire qu'un point sur la carte.")
    : "Ajoutez la ville d'arrivée de chaque jour.";
}
let stageMsg = { i: -1, t: "" };
// Côté et décalage du nom sur la carte (étapes et départ)
function labelField() {
  const st = STYLES[styleOf(state.style)];
  if (!st.names) return `<p class="muted small">Le style « ${esc(st.label)} » n'a pas d'étiquette à déplacer sur la carte. Le réglage existe pour ${Object.values(stylesPour()).filter(v => v.names).map(v => `«\u00a0${esc(v.label)}\u00a0»`).join(", ")}.</p>`;
  return `<div class="field">Étiquette sur la carte
      <div style="display:flex;gap:10px;align-items:center"><span class="seg-s e-side"><button type="button" data-v="auto" data-k="side-auto">Auto</button><button type="button" data-v="L" data-k="side-L">Gauche</button><button type="button" data-v="R" data-k="side-R">Droite</button></span>
      <label class="small muted" style="display:flex;gap:6px;align-items:center" title="Vers le bas ; un nombre négatif fait monter le nom">Décalage <input type="number" step="5" class="e-dy" data-k="dy" style="width:70px;height:32px;border:1px solid var(--line);border-radius:8px;padding:0 6px"></label></div>
    </div>`;
}
function bindLabel(d, s) {
  const dy = d.querySelector(".e-dy"); if (!dy) return;
  dy.value = s.dy || 0;
  dy.addEventListener("input", () => { s.dy = +dy.value || 0; changed(); });
  d.querySelectorAll(".e-side button").forEach(b => { b.setAttribute("aria-pressed", (s.side || "auto") === b.dataset.v); b.addEventListener("click", () => { s.side = b.dataset.v; renderStages(); changed(); }); });
}
// ------------------------------------------------ jour 0 : lieu, date et étiquette du départ
// Le dernier jour suit le premier : la durée reste la même
function setStartDate(v) {
  const a = parseDate(state.startDate), b = parseDate(state.input.endDate), d = parseDate(v);
  if (a && b && d) state.input.endDate = isoDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + Math.round((b - a) / 864e5), 12));
  state.startDate = state.input.startDate = v;
}
let fullKm = { of: null, pts: [] };   // tracé avec ses km cumulés, calculé une fois
function kmTrack() {
  const raw = state.route.points;
  if (fullKm.of !== raw) fullKm = { of: raw, pts: withKm(raw) };
  return fullKm.pts;
}
function kmOnRoute(p) { const pts = kmTrack(); return pts[nearest(pts, p.lat, p.lon).i][3]; }
const startKm = () => state.start.lat != null ? kmOnRoute(state.start) : 0;
function firstStageKm() {
  const s = state.stages.find(s => s.lat != null || s.kmTarget != null);
  return !s ? Infinity : s.lat != null ? kmOnRoute(s) : startKm() + s.kmTarget;
}
function moveStart(p) {
  if (isDirect()) {
    Object.assign(state.start, { name: p.name, lat: p.lat, lon: p.lon, found: "" }); state.input.from = p.name; $("start-name").value = p.name;
    if (state.stages[0]) state.stages[0].km = "";
    changed(); return "";
  }
  const from = startKm(), to = kmOnRoute(p), first = firstStageKm();
  if (to >= first - 0.3 && first > from) return `${p.name} est après la première étape sur le chemin : changez ou supprimez d'abord l'étape 1.`;
  Object.assign(state.start, { name: p.name, lat: p.lat, lon: p.lon, found: "" });
  state.input.from = p.name; $("start-name").value = p.name;
  for (const s of state.stages) if (s.kmTarget != null) s.kmTarget = Math.max(0, s.kmTarget + from - to);   // étapes posées à un km : elles ne bougent pas
  if (state.stages[0]) state.stages[0].km = "";   // km du premier jour recalculés
  state.places = placesPending = null;            // les km des villages sont comptés depuis le départ
  changed();
  return "";
}
// Où l'étape i peut se trouver, en km du tracé : de l'étape précédente à 50 km plus loin (23/12),
// jusqu'à l'arrivée au plus ; l'arrivée, elle, peut aller jusqu'au bout du chemin.
const REACH = 50;
function stageRange(i) {
  const stops = lastModel?.stops || [], off = lastModel?.offsetKm || 0, j = stopIndexOf(i);
  const s = state.stages[i], placed = s.lat != null || s.kmTarget != null, prev = placed ? j - 1 : j;
  const lo = Math.max(0, (prev >= 0 ? stops[prev]?.km ?? 0 : 0) + off), next = stops[j + 1], end = kmTrack().at(-1)[3];
  const last = !next, limit = last ? end : stops.at(-1).km + off;
  return { lo, hi: Math.min(limit, Math.max(next ? next.km + off : 0, lo + REACH)), here: placed && stops[j] ? stops[j].km + off : null, limit, last };
}
// L'étape i passe au lieu p, au km `at` du tracé. Les étapes suivantes qui se retrouveraient derrière elle sont
// reposées entre elle et la première étape encore devant, sans toucher au nombre de jours ni à l'arrivée.
function moveStage(i, p, at) {
  const { limit } = stageRange(i), off = lastModel?.offsetKm || 0, from = startKm(), s = state.stages[i];
  const later = state.stages.map((o, k) => ({ o, k })).filter(({ o, k }) => k > i && (o.lat != null || o.kmTarget != null))
    .map(x => ({ ...x, km: lastModel.stops[stopIndexOf(x.k)].km + off }));
  Object.assign(s, { name: p.name, lat: p.lat, lon: p.lon, type: p.type || "", pop: p.pop || 0, wd: p.wd || 0, kmTarget: null, km: "", found: "" });
  let n = later.slice(0, -1).filter(x => x.km < at + 0.3).length;
  if (!n) return "";
  // pas de journées minuscules : au besoin, les étapes d'après bougent aussi
  const day = (limit - at) / later.length;
  while (n < later.length - 1 && (later[n].km - at) / (n + 1) < day / 2) n++;
  const room = later[n].km - at, places = (state.places || windowPlaces.map(q => ({ ...q, km: q.at - from }))).map(q => ({ ...q, km: q.km + from - at })).filter(q => q.km > 0.3);
  const moved = splitStages(places, room, n + 1, {}).slice(0, -1);
  moved.forEach((m, k) => Object.assign(later[k].o, { name: m.kmTarget != null ? `Km ${Math.round(m.kmTarget + at - from)}` : m.name, lat: m.lat, lon: m.lon, type: m.type || "", pop: m.pop || 0, wd: m.wd || 0, kmTarget: m.kmTarget != null ? m.kmTarget + at - from : null, atKm: null, km: "", found: "" }));
  later[n].o.km = "";
  const nums = moved.map((_, k) => later[k].k + 1), names = moved.map((_, k) => later[k].o.name);
  if (n > 3) return `Pour garder l'ordre du chemin, les étapes ${nums[0]} à ${nums.at(-1)} ont été reposées plus loin.`;
  const and = l => l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l.at(-1) : l[0];
  return `Pour garder l'ordre du chemin, ${n > 1 ? `les étapes ${and(nums)} passent` : `l'étape ${nums[0]} passe`} à : ${and(names)}.`;
}
// ------------------------------------------------ un lieu hors de la liste des villages
// Propose les lieux nommés du tracé (hébergements, stations, cols…) pendant la saisie ; à défaut, cherche le nom
// ailleurs (Nominatim, seulement sur demande : ses règles interdisent la saisie semi-automatique) et fait confirmer.
const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.6 3.6 7.4-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function otherField(label) {
  return `<div class="e-other"><label class="field">${isDirect() ? label : "Pas dans la liste ? Tapez un autre lieu"}<span class="e-in"><input class="e-name" data-k="name" placeholder="Ville, station, refuge, col…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sugg-stage"><button type="button" class="e-ok" hidden>${TICK}</button></span></label><ul class="sugg" id="sugg-stage" role="listbox" aria-label="Lieux proposés" hidden></ul></div>
    <p class="status e-status" aria-live="polite"></p>`;
}
let spots = { key: "", job: null };
function loadSpots([lo, hi]) {
  const pts = kmTrack(), key = [state.route.id, pts.length, lo.toFixed(1), hi.toFixed(1)].join();
  if (spots.key !== key) {
    const mine = spots = { key, job: spotsBetween(pts, lo, hi) };
    mine.job.catch(() => { if (spots === mine) spots = { key: "", job: null }; });
  }
  return spots.job;
}
const SMALL_WORDS = /^(de|du|des|d|la|le|les|l|et|en|sur|sous|au|aux|a)$/;
function matchSpots(list, typed, here) {
  const words = norm(typed).split(" "), key = words.filter(w => !SMALL_WORDS.test(w)), want = key.length ? key : words;
  const score = p => (norm(p.name) === norm(typed) ? 0 : norm(p.name).startsWith(norm(typed)) ? 1 : 2);
  return list.filter(p => { const own = norm(p.name).split(" "); return want.every(w => own.some(o => o.startsWith(w))); })
    .sort((a, b) => score(a) - score(b) || Math.abs(a.km - here) - Math.abs(b.km - here) || a.rank - b.rank).slice(0, 6);
}
const NEARBY = 30;   // au-delà, en km du tracé, un homonyme n'est proposé que s'il n'y a rien de plus proche
// Région et pays tirés de l'adresse complète de Nominatim (« Ostabat-Asme, Bayonne, Pyrénées-Atlantiques, Nouvelle-Aquitaine,
// France métropolitaine, 64120, France »)
function placeWhere(p) {
  const a = (p.display || "").split(", ").filter(x => x && !/\d/.test(x) && x !== "France métropolitaine");
  return a.slice(1).slice(-3).join(", ");
}
// Un même lieu connu de deux sources n'apparaît qu'une fois, avec la région de l'une et le km de l'autre
function mergePlaces(...lists) {
  const out = [];
  for (const p of lists.flat()) {
    const twin = out.find(o => distKm([o.lat, o.lon], [p.lat, p.lon]) < 3 && (norm(o.name) === norm(p.name) || distKm([o.lat, o.lon], [p.lat, p.lon]) < 0.3 && (norm(o.name).startsWith(norm(p.name)) || norm(p.name).startsWith(norm(o.name)))));
    if (twin) { twin.where ||= p.where; if (twin.km == null) twin.km = p.km; } else out.push({ ...p });
  }
  return out;
}
function bindOther(d, { say, range, pick, rename, place, dist = (km, lo) => `étape de ${fmtKm(Math.max(0, km - lo))} km` }) {
  const input = d.querySelector(".e-name"), list = d.querySelector(".sugg"), ok = d.querySelector(".e-ok"), owner = state;
  // coche : verte quand le lieu écrit est reconnu et enregistré (place.found = sa région et son pays), grise et cliquable
  // tant qu'il reste à valider (23/12)
  const checked = () => !!place.found && input.value === place.name;
  const tick = () => {
    const on = checked();
    ok.hidden = !input.value.trim(); ok.classList.toggle("on", on); ok.disabled = on;
    ok.title = on ? "Lieu validé" : "Valider ce lieu"; ok.setAttribute("aria-label", ok.title);
  };
  if (place.found) input.value = place.name;
  tick();
  let opts = [], sel = 0, asked = 0, moved = false;
  const live = () => owner === state && input.isConnected;
  const close = () => { asked++; list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const mark = () => [...list.children].forEach((li, k) => {
    li.setAttribute("aria-selected", k === sel);
    if (k === sel) { input.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); }
  });
  const show = o => {
    opts = o; sel = o[0]?.keep ? -1 : 0;   // un nom non vérifié n'est jamais retenu par un simple Entrée
    list.innerHTML = o.map((x, k) => `<li role="option" id="sugg-stage-${k}"${x.p ? "" : ' class="act"'}><b>${esc(x.title)}</b><span>${esc(x.sub)}</span></li>`).join("");
    [...list.children].forEach((li, k) => li.addEventListener("mousedown", e => { e.preventDefault(); opts[k].run(); }));
    list.hidden = !o.length; input.setAttribute("aria-expanded", String(!!o.length)); if (o.length) { mark(); list.scrollIntoView({ block: "nearest" }); }
  };
  const take = p => {
    const res = pick(p), note = res?.note ? " " + res.note : "";   // un texte : refusé ; { note } : accepté, avec une précision
    close();
    if (typeof res === "string" && res) return say(res);
    place.found = p.where || "OpenStreetMap"; input.value = place.name; tick();
    const at = [place.name, p.where].filter(Boolean).join(", ");
    say(!isDirect() && p.d > 2 ? `${at} : à ${fmtKm(p.d)} km du tracé. Vérifiez que c'est le bon.${note}` : `${at}.${note}`);
  };
  const extras = typed => [
    { title: `Chercher « ${typed} » plus largement`, sub: isDirect() ? "Dans OpenStreetMap" : "Dans OpenStreetMap, au-delà des abords du chemin", run: () => search(typed) },
    ...(rename ? [{ keep: true, title: `Garder le nom « ${typed} »`, sub: "Non vérifié : seul le nom change, l'étape reste au même endroit", run: () => { rename(typed); input.value = ""; tick(); close(); say(`« ${typed} » : nom non vérifié, l'emplacement n'a pas changé.`); } }] : []),
  ];
  async function search(typed) {
    close(); const me = ++asked;
    say("Recherche du lieu…");
    try {
      const p = await checkPlace(typed);
      if (!live() || me !== asked) return;
      const keep = extras(typed).slice(1);
      if (!p) { say(`« ${typed} » est introuvable. Vérifiez l'orthographe${keep.length ? ", ou gardez ce nom sans vérification" : ""}.`); return show(keep); }
      say("Est-ce bien ce lieu ?");
      show([{ p, title: p.name, sub: [p.display?.replace(p.name + ", ", ""), !isDirect() && `à ${fmtKm(p.d)} km du tracé`].filter(Boolean).join(" · "), run: () => take({ ...p, where: placeWhere(p) }) }, ...keep]);
    } catch { if (live()) say("La recherche ne répond pas pour le moment. Réessayez dans un instant."); }
  }
  async function suggest() {
    const typed = input.value.trim(), me = ++asked; moved = false;
    if (typed.length < 2) return close();
    // trois sources, montrées dès que chacune répond : les villages déjà connus, les villes proches avec leur région
    // et leur pays (Photon), puis les refuges, cols, stations… du chemin (Overpass, parfois très lent)
    let known = [], towns = [], onPath = [], busy = 0, failed = false;
    const r = isDirect() ? null : range(), max = r && (r[3] ?? r[1]);   // max : dernier km permis, même au-delà des 50 km de la liste
    const paint = () => {
      if (!live() || me !== asked) return;
      const hadPick = moved && opts[sel]?.p;
      const all = mergePlaces(known, towns, onPath);
      const near = isDirect() ? all : all.filter(p => p.d <= NEARBY), rows = (near.length ? near : all.slice(0, 3)).slice(0, 6);
      say(rows.length ? "" : busy ? "Recherche du lieu…" : failed ? "Suggestions indisponibles pour le moment." : `Aucun lieu nommé « ${typed} » trouvé.`);
      show([...rows.map(p => ({ p, title: p.name, sub: [p.where || p.kind, r && (p.out ? "hors de cette portion du chemin" : p.d > 2 ? `à ${fmtKm(p.d)} km du tracé` : p.km != null ? dist(p.km, r[0]) : "")].filter(Boolean).join(" · "), run: () => take(p) })), ...extras(typed)]);
      const again = hadPick ? opts.findIndex(o => o.p && o.p.name === hadPick.name && distKm([o.p.lat, o.p.lon], [hadPick.lat, hadPick.lon]) < 3) : -1;
      if (again > 0) { sel = again; mark(); }   // la liste s'est complétée : la ligne choisie au clavier le reste
    };
    const source = (job, put) => { busy++; job.then(put, e => { failed = true; }).finally(() => { busy--; paint(); }); };
    if (r) known = matchSpots((state.places || []).map(p => ({ ...p, km: p.km + startKm(), rank: 0, kind: "village" })).filter(p => p.km > r[0] + 0.3 && p.km <= max), typed, r[2]).map(p => ({ ...p, d: p.off || 0 }));
    if (known.length) paint(); else say("Recherche du lieu…");
    await new Promise(done => setTimeout(done, 220)); if (!live() || me !== asked) return;
    const here = r ? kmTrack().find(p => p[3] >= r[2]) || kmTrack().at(-1) : null;
    source(suggestPlaces(typed, undefined, here && { lat: here[0], lon: here[1] }), l => {
      if (!r) { towns = l.map(p => ({ ...p, d: 0 })); return; }
      const seg = kmTrack().filter(p => p[3] >= r[0] && p[3] <= max);
      towns = l.map(p => {
        const all = distToRoute(p.lat, p.lon), n = nearest(seg, p.lat, p.lon), out = n.km > all + 1;   // `out` : sur une autre partie du chemin
        return { ...p, d: out ? all : n.km, out, km: out ? null : seg[n.i]?.[3] };
      }).sort((a, b) => (a.out || a.d > NEARBY) - (b.out || b.d > NEARBY) || (a.d > NEARBY ? a.d - b.d : 0));
    });
    if (r) source(loadSpots(r), l => { onPath = matchSpots(l.filter(p => p.km <= max), typed, r[2]).map(p => ({ ...p, d: p.off })); });
  }
  input.addEventListener("focus", () => { if (checked()) return input.select(); try { if (!isDirect()) loadSpots(range()).catch(() => {}); } catch { /* pas de tracé */ } if (input.value) suggest(); });
  input.addEventListener("input", () => { tick(); suggest(); });
  // la coche grise vaut « Entrée » : elle retient la ligne en surbrillance, ou relance la recherche
  ok.addEventListener("mousedown", e => e.preventDefault());
  ok.addEventListener("click", e => { e.preventDefault(); if (!list.hidden && opts[sel]) opts[sel].run(); else { input.focus(); suggest(); } });
  input.addEventListener("keydown", e => {
    if (list.hidden) { if (e.key === "Enter") { e.preventDefault(); suggest(); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = sel < 0 ? 0 : (sel + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length; moved = true; mark(); }
    else if (e.key === "Enter") { e.preventDefault(); opts[sel]?.run(); }
    else if (e.key === "Escape") { e.stopPropagation(); close(); }
  });
  input.addEventListener("blur", () => setTimeout(() => { if (live() && document.activeElement !== input) { close(); if (input.value.trim() && !checked()) say(`« ${input.value.trim()} » n'est pas encore enregistré : choisissez une proposition.`); } }, 150));
}
function startEditor() {
  const d = document.createElement("div"); d.className = "stage-edit";
  d.innerHTML = `
    ${isDirect() ? "" : `<label class="field">Lieu de départ<select class="e-near" data-k="near"><option>Chargement des villages…</option></select></label>`}
    ${otherField("Changer le lieu de départ")}
    <label class="field">Date de départ<input type="date" class="e-date"></label>
    ${labelField()}`;
  const q = c => d.querySelector(c), say = t => { stageMsg = { i: DAY0, t }; const el = $("stage-list").querySelector(".e-status"); if (el && openStage === DAY0) el.textContent = t; };
  if (stageMsg.i === DAY0) q(".e-status").textContent = stageMsg.t;
  q(".e-date").value = state.startDate || "";
  bindLabel(d, state.start);
  bindOther(d, {
    say,
    range: () => { const here = startKm(); return [Math.max(0, here - 30), Math.min(firstStageKm(), kmTrack().at(-1)[3]), here]; },
    place: state.start,
    pick: p => moveStart(p),
    dist: km => { const d = km - startKm(); return Math.abs(d) < 0.3 ? "au départ actuel" : `${fmtKm(Math.abs(d))} km ${d < 0 ? "plus tôt" : "plus loin"}`; },
    rename: name => { state.start.name = state.input.from = name; state.start.found = ""; $("start-name").value = name; changed(); },
  });
  // toute la randonnée se décale avec le départ : les dates des étapes repassent en calcul automatique
  q(".e-date").addEventListener("change", e => {
    if (!e.target.value) { e.target.value = state.startDate || ""; return; }
    setStartDate(e.target.value);
    state.stages.forEach(s => { s.date = ""; });
    say(""); changed();
  });
  if (!isDirect()) fillStartPlaces(q(".e-near"), say);
  return d;
}
// Villages où l'on peut partir : jusqu'à 30 km avant le départ actuel, et après lui jusqu'à la première étape
let startPlaces = { key: "", job: null };
async function fillStartPlaces(sel, say) {
  const name = state.start.name || "Choisir…";
  try {
    const here = startKm(), pts = fullKm.of === state.route.points ? fullKm.pts : withKm(state.route.points), first = Math.min(firstStageKm(), pts.at(-1)[3]);
    let places;
    if (here < 1) places = (await ensurePlaces()).map(p => ({ ...p, at: p.km + here }));
    else {
      const a = pts.find(p => p[3] >= here - 30), b = pts.findLast(p => p[3] <= first), key = [state.route.id, pts.length, a[3], b[3]].join();
      if (startPlaces.key !== key) startPlaces = { key, job: placesForTrack(pts, { lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] }) };
      const job = startPlaces, r = await job.job;
      if (r.warning) { if (startPlaces === job) startPlaces = { key: "", job: null }; throw new Error(r.warning); }
      places = r.places.map(p => ({ ...p, at: kmOnRoute(p) }));
    }
    places = places.filter(p => p.at < first - 0.3 && Math.abs(p.at - here) > 0.3);   // le lieu du départ y figure s'il est ailleurs que le point de départ (cartes d'avant la v35)
    const opt = p => `<option value="${places.indexOf(p)}">${esc(p.name)} · ${fmtKm(Math.abs(p.at - here))} km ${p.at < here ? "plus tôt" : "plus loin"} (étape 1 de ${fmtKm(first - p.at)} km)${p.lodging ? " · hébergement" : ""}</option>`;
    const before = places.filter(p => p.at < here).reverse(), after = places.filter(p => p.at > here);
    sel.innerHTML = `<option value="" selected>${esc(name)}</option>`
      + (before.length ? `<optgroup label="Avant sur le chemin">${before.map(opt).join("")}</optgroup>` : "")
      + (after.length ? `<optgroup label="Après sur le chemin">${after.map(opt).join("")}</optgroup>` : "")
      + (places.length ? "" : `<option disabled>Aucun autre village avant l'étape 1</option>`);
    sel.addEventListener("change", () => {
      const p = places[+sel.value]; if (!p || sel.value === "") return;
      const no = moveStart(p); if (no) sel.value = "";
      say(no);
    });
  } catch { sel.innerHTML = `<option>${esc(name)} · villages voisins indisponibles</option>`; sel.disabled = true; }
}
// Date d'une étape pas encore localisée : le lendemain de la précédente (ou deux jours après, s'il y a un jour de repos)
function nextDate(i) {
  const p = lastModel?.stops[stopIndexOf(i)]; if (!p?.date) return "";
  const d = new Date(p.date); d.setDate(d.getDate() + (p.restAfter ? 2 : 1)); return isoDate(d);
}
function stageEditor(s, i, st) {
  const d = document.createElement("div"); d.className = "stage-edit";
  d.innerHTML = `
    ${isDirect() ? "" : `<label class="field">Village d'arrivée, en km depuis ${i ? "l'étape précédente" : "le départ"}<select class="e-near" data-k="near"><option>Chargement des villages…</option></select></label>`}
    ${otherField(s.name ? "Changer le lieu de cette étape" : "Lieu de cette étape")}
    <label class="check"><input type="checkbox" class="e-rest" data-k="rest"> Jour de repos après cette étape</label>
    <div class="three-f">
      <label class="field">Km du jour<input class="e-km" data-k="km" inputmode="decimal" title="Calculé automatiquement ; tapez une valeur pour la remplacer"></label>
      <label class="field">Date<input type="date" class="e-date"></label>
    </div>
    ${labelField()}
    <button type="button" class="pill ghost-b small e-after" data-k="after">+ Ajouter une étape après celle-ci</button>
    <button type="button" class="link-danger e-del">Supprimer cette étape</button>`;
  const q = c => d.querySelector(c);
  const say = t => { stageMsg = { i, t }; const el = $("stage-list").querySelector(".e-status"); if (el && openStage === i) el.textContent = t; };
  if (stageMsg.i === i) q(".e-status").textContent = stageMsg.t;
  q(".e-km").value = s.km ?? ""; q(".e-km").placeholder = st ? fmtKm(st.computed) : "";
  q(".e-date").value = s.date || (st?.date ? isoDate(st.date) : nextDate(i));
  q(".e-rest").checked = !!s.restAfter;
  bindLabel(d, s);
  bindOther(d, {
    say,
    place: s,
    range: () => { const r = stageRange(i); return [r.lo, r.hi, r.here ?? r.lo, r.last ? r.limit : r.limit - 0.3]; },
    pick: p => {
      if (isDirect()) {
        if (state.stages[i + 1]) state.stages[i + 1].km = "";   // l'étape suivante part d'ailleurs
        Object.assign(s, { name: p.name, lat: p.lat, lon: p.lon, type: p.type || "", pop: p.pop || 0, wd: p.wd || 0, kmTarget: null, km: "", found: "" });
        changed(); return "";
      }
      // avant l'étape précédente ou après l'arrivée, l'ordre des étapes serait faux
      const { lo, limit } = stageRange(i), seg = kmTrack().filter(x => x[3] >= lo && x[3] <= limit), at = seg.length ? nearest(seg, p.lat, p.lon) : null;
      if (at && at.km > p.d + 1) return `${p.name} n'est pas entre l'étape précédente et l'arrivée : changez d'abord ces étapes.`;
      const note = moveStage(i, p, at ? seg[at.i][3] : lo);
      changed();
      return { note };
    },
    rename: s.lat != null || s.kmTarget != null ? name => { s.name = name; s.found = ""; changed(); } : null,
  });
  q(".e-after").addEventListener("click", () => {
    state.stages.splice(i + 1, 0, newStage()); if (state.stages[i + 2]) state.stages[i + 2].km = "";
    openStage = i + 1; renderStages(); $("stage-list").querySelector(".e-name")?.focus();
  });
  if (!isDirect()) fillNearby(q(".e-near"), i, s, say);
  q(".e-km").addEventListener("input", e => { s.km = e.target.value; changed(); });
  // une date changée décale les suivantes : elles repassent en calcul automatique à partir d'elle
  q(".e-date").addEventListener("change", e => {
    s.date = e.target.value;
    state.stages.forEach((o, k) => { if (k > i) o.date = ""; });
    const typed = isDirect() || state.route?.source !== "wmt" && state.input.endDate;   // dernier jour saisi : c'est la date d'arrivée
    if (typed && state.startDate && i === state.stages.length - 1 && !(s.date && s.date < state.startDate)) { state.input.endDate = s.date; s.date = ""; }
    else if (i === 0 && s.date) { setStartDate(s.date); s.date = ""; }
    else if (typed && s.date > state.input.endDate && state.input.endDate) state.input.endDate = s.date;
    changed();
  });
  q(".e-rest").addEventListener("change", e => { s.restAfter = e.target.checked; changed(); fillEditorSummary(); });
  q(".e-del").addEventListener("click", () => { state.stages.splice(i, 1); if (isDirect() && state.stages[i]) state.stages[i].km = ""; openStage = -1; renderStages(); changed(); });
  return d;
}
function fillEditorSummary() { fillEditor(); }

// Villages le long du tracé (calculés à la génération, ou à la demande)
let placesPending = null;
async function ensurePlaces(statusEl) {
  if (state.places?.length) return state.places;
  const pts = state.route?.points; if (!pts) return [];
  if (!placesPending) {
    const last = state.stages.filter(s => s.lat != null).at(-1);
    const a = state.start.lat != null ? state.start : { lat: pts[0][0], lon: pts[0][1] };
    const b = last || { lat: pts.at(-1)[0], lon: pts.at(-1)[1] };
    placesPending = placesForTrack(pts, a, b).finally(() => { placesPending = null; });
  }
  statusEl && (statusEl.textContent = "Recherche des villages le long du tracé…");
  const { lat, lon } = state.start, { places, warning } = await placesPending;
  if (state.start.lat !== lat || state.start.lon !== lon) return ensurePlaces(statusEl);   // départ changé entre-temps
  statusEl && (statusEl.textContent = warning || "");
  if (warning) throw new Error(warning);
  state.places = places;
  return places;
}
// Menu d'une étape : une seule liste, dans l'ordre du chemin, de l'étape précédente à 50 km plus loin.
// Chaque distance est comptée depuis l'étape précédente, donc c'est la longueur de la journée (23/12).
let beyond = { key: "", job: null };   // villages d'une portion du chemin
async function placesBetween(a, b) {
  const pts = kmTrack(), pa = pts.find(p => p[3] >= a), pb = pts.findLast(p => p[3] <= b);
  if (!pa || !pb || pb[3] - pa[3] < 0.5) return [];
  const key = [state.route.id, pts.length, pa[3], pb[3]].join();
  if (beyond.key !== key) beyond = { key, job: placesForTrack(pts, { lat: pa[0], lon: pa[1] }, { lat: pb[0], lon: pb[1] }) };
  const mine = beyond, r = await mine.job;
  if (r.warning) { if (beyond === mine) beyond = { key: "", job: null }; throw new Error(r.warning); }
  return r.places.map(p => ({ ...p, at: p.km + pa[3] }));
}
// Villages entre deux km du tracé. Seule la portion utile est demandée : recharger tout un Le Puy → Saint-Jacques
// (1 500 km) pour ajouter une étape laissait le menu sur « Chargement » (23/12).
let windowPlaces = [];
async function villagesFor(lo, hi, last) {
  const from = startKm(), owner = state, known = state.places?.length ? state.places.map(p => ({ ...p, at: p.km + from })) : null;
  if (!known) return windowPlaces = await placesBetween(lo, hi);
  const covered = known.at(-1).at;   // la liste s'arrête à l'arrivée d'origine
  if (!last || hi < covered + 0.5) return known;
  const more = await placesBetween(Math.max(lo, covered), hi).catch(e => { if (covered <= lo + 0.3) throw e; return []; });
  const names = new Set(known.filter(p => p.at > lo).map(p => p.name)), fresh = more.filter(p => !names.has(p.name) && p.at > covered);
  if (fresh.length && owner === state && state.places && startKm() === from) state.places = state.places.concat(fresh.map(({ at, ...p }) => ({ ...p, km: +(at - from).toFixed(2) }))).sort((a, b) => a.km - b.km);
  return known.concat(fresh);
}
async function fillNearby(sel, i, s, say) {
  try {
    const { lo, here, limit, last } = stageRange(i), hi = lo + REACH;
    let opts = limit - lo < 0.5 ? [] : await villagesFor(lo, Math.min(last ? hi : hi + REACH, limit), last);   // 50 km de plus : de quoi reposer les étapes dépassées
    opts = opts.filter(p => p.at > lo + 0.3 && p.at <= hi && (last ? p.at <= limit : p.at < limit - 0.3));
    // le lieu actuel est à sa place dans la liste, même s'il n'est pas un village connu ou s'il est au-delà des 50 km
    if (here != null) {
      const twin = opts.find(p => norm(p.name) === norm(s.name || "") && Math.abs(p.at - here) < 2);
      opts = opts.filter(p => p !== twin).concat({ name: s.name || "Sans nom", at: here, lodging: twin?.lodging, now: true });
    }
    opts.sort((a, b) => a.at - b.at);
    sel.innerHTML = (here == null ? `<option value="" selected>Choisir…</option>` : "")
      + opts.map((p, k) => `<option value="${k}"${p.now ? " selected" : ""}>${esc(p.name)} · ${fmtKm(Math.max(0, p.at - lo))} km${p.lodging ? " · hébergement" : ""}</option>`).join("")
      + (opts.some(p => !p.now) ? "" : `<option disabled>${last && limit - lo < 0.5 ? "Le chemin s'arrête ici" : "Aucun autre village à proposer"}</option>`);
    sel.addEventListener("change", () => {
      const p = opts[+sel.value]; if (!p || p.now || sel.value === "") return;
      const note = moveStage(i, p, p.at);
      say(note);
      changed();
    });
  } catch (e) { sel.innerHTML = `<option>${esc(s.name || "—")} · villages voisins indisponibles</option>`; sel.disabled = true; }
}
// Vérifie qu'un lieu existe et renvoie son nom officiel (même écriture que les autres étapes)
const norm = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
async function checkPlace(typed) {
  const known = (state.places || []).find(p => norm(p.name) === norm(typed));
  if (known) return { name: known.name, lat: known.lat, lon: known.lon, d: known.off };
  const p = await locateNearRoute(typed);
  return p ? { name: p.name, display: p.display, lat: p.lat, lon: p.lon, d: p.d } : null;
}
function stopIndexOf(i) { let j = -1; for (let k = 0; k <= i; k++) if (state.stages[k].lat != null || state.stages[k].kmTarget != null) j++; return j; }

function routeBBox() {
  const pts = state.route?.points; if (!pts?.length) return null;
  let a = 90, b = 180, c = -90, d = -180;
  for (const p of pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
  return [a - 0.08, b - 0.08, c + 0.08, d + 0.08];
}
function distToRoute(lat, lon) {
  const pts = state.route?.points; if (!pts) return 0;
  let best = Infinity; const step = Math.max(1, Math.floor(pts.length / 4000));
  for (let i = 0; i < pts.length; i += step) best = Math.min(best, distKm([lat, lon], pts[i]));
  return best;
}
async function locateNearRoute(name) {
  let res = await geocode(name, routeBBox());
  if (!res.length) res = await geocode(name, null);
  if (!res.length) return null;
  return res.map(r => ({ ...r, d: distToRoute(r.lat, r.lon) })).sort((a, b) => a.d - b.d).map(r => isDirect() ? { ...r, d: 0 } : r)[0];
}
async function resplit() {
  const st = $("stages-status");
  try {
    const places = await ensurePlaces(st);
    const end = state.stages.filter(s => s.lat != null).at(-1);
    if (!end) return;
    const days = Math.max(1, state.stages.length);
    const total = lastModel?.totalKm || 0;
    state.stages = splitStages(places, total, days, end).map(s => ({ ...newStage(), ...s }));
    st.textContent = "Étapes redécoupées en journées régulières.";
    openStage = -1; changed();
  } catch (e) { st.textContent = e.message; }
}
function pasteStages() {
  const lines = $("paste-text").value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  state.stages = lines.map(l => {
    const c = l.split(/\t|;/).map(x => x.trim());
    const s = newStage(); s.name = c[0];
    const km = (c[1] || "").replace(",", ".").replace(/\s*km$/i, "");
    if (km && Number.isFinite(+km)) s.km = c[1].replace(/\s*km$/i, "");
    if (c[2]) s.date = toIsoDate(c[2]);
    return s;
  });
  $("paste-box").hidden = true; openStage = -1;
  renderStages(); locateAll();
}
async function locateAll() {
  const todo = state.stages.filter(s => s.name && s.lat == null && s.kmTarget == null);
  for (let i = 0; i < todo.length; i++) {
    $("stages-status").textContent = `Localisation ${i + 1}/${todo.length} : ${todo[i].name}…`;
    try { const p = await locateNearRoute(todo[i].name); if (p) Object.assign(todo[i], { lat: p.lat, lon: p.lon }); } catch { /* suivant */ }
    changed();
  }
  $("stages-status").textContent = "";
}
function toIsoDate(t) {
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = t.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return "";
}

// ---------------------------------------------------------------- annuler / rétablir
// Instantanés de l'affiche (sans le tracé ni les villages, qui ne changent pas dans l'éditeur)
const undo = { past: [], future: [], last: null, owner: null };
function snapshot() {
  const c = structuredClone({ ...state, route: state.route ? { ...state.route, points: undefined, calc: undefined } : null, places: undefined });
  return JSON.stringify(c);
}
function recordUndo() {
  const snap = snapshot();
  if (undo.owner !== state) { Object.assign(undo, { past: [], future: [], last: snap, owner: state }); return updUndo(); }
  if (snap === undo.last) return;
  undo.past.push(undo.last); if (undo.past.length > 100) undo.past.shift();
  undo.last = snap; undo.future = []; updUndo();
}
function restoreSnap(snap) {
  const pts = state.route?.points, calc = state.route?.calc, places = state.places, before = state.start, same = (a, b) => a?.lat === b?.lat && a?.lon === b?.lon;
  state = JSON.parse(snap);
  if (state.route && pts) { state.route.points = pts; if (calc) state.route.calc = calc; }
  syncDirect();
  state.places = places && same(before, state.start) ? places : null;   // leurs km sont comptés depuis le départ
  undo.last = snap; undo.owner = state; stageMsg = { i: -1, t: "" };
  fillEditor(); save(); schedulePreview(); updUndo();
}
function doUndo() { if (!undo.past.length) return; clearTimeout(saveTimer); undo.future.push(undo.last); restoreSnap(undo.past.pop()); }
function doRedo() { if (!undo.future.length) return; clearTimeout(saveTimer); undo.past.push(undo.last); restoreSnap(undo.future.pop()); }
function updUndo() { $("btn-undo").disabled = !undo.past.length; $("btn-redo").disabled = !undo.future.length; }

// ---------------------------------------------------------------- partage par lien
// Lien court valable 72 h (22/12) : l'affiche, sans la photo, est déposée en ligne (js/history.js).
// Avant, elle était compressée dans l'adresse elle-même (#p=…), sans expiration possible : ces anciens liens
// s'ouvrent encore jusqu'à cette date, puis le site les refuse.
const OLD_LINKS_UNTIL = Date.parse("2026-12-26T00:00:00+01:00");
const unb64url = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function unpack(t) {
  const stream = new Blob([unb64url(t)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(stream).text());
}
function sharedProject() {
  const c = projectCopy();
  delete c.places;
  c.photo = { ...blank().photo, style: c.photo?.style || "polaroid" }; c.photos = blank().photos;
  if (state.start.showCoords === false) hideStart(c);
  if (c.route?.calc) c.route.calc.key = roadKey(c);   // jamais la position d'un départ caché
  if (c.route?.points?.length > 1500) {   // tracé GPX : allégé
    c.route.points = thin(c.route.points, Math.ceil(c.route.points.length / 1500), c.stages);
  }
  if (c.route?.points) c.route.points = c.route.points.map(p => [+p[0].toFixed(5), +p[1].toFixed(5), ...p.slice(2)]);
  return c;
}
// Coordonnées du départ masquées sur l'affiche : le lien ne doit pas les donner non plus. Tout ce qui est à moins
// de 1 km du départ est retiré, et le départ est placé là où le tracé en sort. Les km affichés restent les vrais.
const HIDE_KM = 1;
function hideStart(c) {
  const raw = state.route.points, home = state.start.lat != null ? [state.start.lat, state.start.lon] : raw[0];
  const near = p => distKm(home, p) < HIDE_KM, i0 = nearest(kmTrack(), home[0], home[1]).i;
  const first = kmTrack().findIndex((p, i) => i >= i0 && !near(p)), out = kmTrack()[first];
  if (!out) throw new Error("ce parcours est trop court pour cacher son départ. Cochez « Coordonnées GPS du départ » ou partagez seulement l'image.");
  const stops = buildModel(state).stops, all = c.stages.every(s => s.lat != null || s.kmTarget != null);
  if (c.route.points) c.route.points = sift(kmTrack().slice(first).map(rawPoint), p => !near(p));
  const rest = c.route.points || kmTrack().slice(first).filter(p => !near(p));
  Object.assign(c.start, { lat: out[0], lon: out[1] });
  c.stages.forEach((s, i) => {
    const moved = s.lat != null && near([s.lat, s.lon]);
    if (moved) { const p = i === c.stages.length - 1 ? rest.at(-1) : rest[nearest(rest, s.lat, s.lon).i]; s.lat = p[0]; s.lon = p[1]; }
    if (s.kmTarget != null) s.kmTarget = Math.max(0, s.kmTarget - (out[3] - kmTrack()[i0][3]));
    if (all && (i === 0 || moved || i === c.stages.length - 1) && (s.km === "" || s.km == null)) s.km = fmtKm(stops[i].dist);
  });
}
// Image montrée par les messageries et les réseaux dans l'aperçu du lien (partage.php) : l'affiche entière sur fond papier,
// au format qu'ils attendent. Dessinée à partir de la copie partagée, donc sans la photo et avec un départ caché s'il l'est.
// Renvoie null si elle n'a pas pu être faite : le lien part quand même, avec l'image par défaut du site.
const LINK_IMG = { w: 1200, h: 630, pad: 20, max: 240_000, wait: 25_000 };
async function linkImage(shared) {
  const s = { ...state, ...shared, route: { ...shared.route, points: shared.route.points || state.route.points } };
  const { w, h, pad, max } = LINK_IMG, f = sizeOf(s), r = Math.min((w - 2 * pad) / f.w, (h - 2 * pad) / f.h);
  const draw = async () => {
    const model = buildModel(s), off = document.createElement("canvas"), c = document.createElement("canvas");
    await renderPoster(off, model, pageLayout(s, 2 * r), {});   // deux fois trop grande, puis réduite : plus nette
    c.width = w; c.height = h;
    const g = c.getContext("2d"), pw = f.w * r, ph = f.h * r, x = (w - pw) / 2, y = (h - ph) / 2;
    g.fillStyle = "#f6f5f1"; g.fillRect(0, 0, w, h);
    g.save(); g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = 18; g.shadowOffsetY = 4; g.fillStyle = "#fff"; g.fillRect(x, y, pw, ph); g.restore();
    g.imageSmoothingQuality = "high"; g.drawImage(off, x, y, pw, ph);
    off.width = off.height = 0;
    // crédits illisibles sur une affiche si petite : repris dans la marge de gauche, un mot trop long réduit le texte
    const room = x - 2 * pad, words = creditText(model).split(" "), font = px => { g.font = `${px}px "IBM Plex Sans Condensed", Arial, sans-serif`; }, wide = t => g.measureText(t).width;
    let px = 16; font(px); while (px > 9 && words.some(t => wide(t) > room)) font(--px);
    const lines = [""]; for (const t of words) { const l = (lines.at(-1) + " " + t).trim(); if (wide(l) > room && lines.at(-1)) lines.push(t); else lines[lines.length - 1] = l; }
    g.fillStyle = "#5d5b55"; lines.forEach((t, i) => g.fillText(t, pad, h - pad - (lines.length - 1 - i) * px * 1.3));
    for (const q of [.86, .75, .6, .45]) {
      const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", q));
      if (b && b.size <= max) return new Uint8Array(await b.arrayBuffer());
    }
    return null;
  };
  try { return await Promise.race([draw(), new Promise(ok => setTimeout(ok, LINK_IMG.wait, null))]); }
  catch (e) { console.warn("Aperçu du lien non créé :", e); return null; }
}
// L'aperçu demande partage.php, donc l'hébergement OVH. Ailleurs (essais en local), l'ancienne forme #s=… suffit.
const linkUrl = code => /^(preprod\.)?mytrackeditions\.com$/.test(location.hostname) ? `${location.origin}/a/${code}` : SITE() + "#s=" + code;
// Bloc « lien » de l'écran Partager
let lastLink = null, linkBusy = false;   // lastLink : { json, uid, url, end }, pour ne pas recréer un lien identique
function renderLink(err = "") {
  const on = !!history.currentUser(), json = JSON.stringify(projectCopy());
  if (lastLink && (lastLink.uid !== ownerId() || lastLink.json !== json || lastLink.end <= Date.now())) lastLink = null;
  $("link-signin").hidden = on; $("link-make").hidden = !on || !!lastLink; $("link-done").hidden = !lastLink;
  $("link-make").disabled = linkBusy; $("link-make").textContent = linkBusy ? "Création du lien…" : "Créer un lien";
  $("link-msg").textContent = lastLink ? `Valable jusqu'au ${history.dateTime(lastLink.end)}.` : err; $("link-msg").classList.toggle("err", !lastLink && !!err);
  if (lastLink) $("share-link").value = lastLink.url;
}
async function makeLink() {
  if (linkBusy) return;
  linkBusy = true; renderLink();
  let err = "";
  try {
    const json = JSON.stringify(projectCopy()), uid = ownerId(), shared = sharedProject(), { code, end } = await history.createShare(shared, await linkImage(shared));
    lastLink = { json, uid, end, url: linkUrl(code) }; countShare("lien");
  } catch (e) { err = "Lien non créé : " + (e.code === "permission-denied" ? "le service en ligne l'a refusé. Réessayez plus tard." : e.message); }
  linkBusy = false; renderLink(err);
  if (lastLink && !$("telecharger").hidden) $("share-link").focus();
}
async function copyLink() {
  const b = $("link-copy");
  try { await navigator.clipboard.writeText($("share-link").value); b.textContent = "Copié ✓"; setTimeout(() => { b.textContent = "Copier"; }, 2500); }
  catch { $("share-link").select(); $("link-msg").textContent = "Copiez le lien sélectionné."; }
}
const SITE = () => location.origin + location.pathname;
// Message à coller (26/12) : une phrase d'accroche de l'accueil, tirée au sort à chaque visite. Écartées : celles qui ne se comprennent
// pas à côté d'une affiche reçue (« Le tracé exact… ») ou qui citent un format précis.
const NOT_SHARED = ["Le tracé exact. Sans le bruit.", "Ce que vos chaussures ont vu, en format A3."];
const shareHooks = HOOKS.filter(t => !NOT_SHARED.includes(t)).map(t => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const nextShareText = () => { shareHooks.push(shareHooks.shift()); };
const shareText = () => `${shareHooks[0]} Affiche créée avec @mytrackeditions. Créez la vôtre : ${SITE()}?de=message`;   // ?de=message : visite venue d'un partage (js/compteurs.js, js/mesure.js)
const baseName = () => slug((state.title || "").split(":")[0]) || "affiche";
// Une affiche reçue vient de quelqu'un d'autre : tracé absurde refusé, il figerait la page
function checkProject(p) {
  const r = p?.route, pts = r?.points;
  if (!r || typeof r !== "object" || !Array.isArray(p.stages || []) || (p.stages || []).length > 400) return false;
  if (!pts) return r.id != null;
  if (!Array.isArray(pts) || pts.length < 2 || !pts.every(q => Array.isArray(q) && Math.abs(q[0]) <= 90 && Math.abs(q[1]) <= 180)) return false;
  return withKm(pts).at(-1)[3] < 20000;
}
async function openShared(read) {
  const home = () => { window.history.replaceState(null, "", "#accueil"); show("accueil"); };
  let p;
  show("accueil"); startAccount();
  try {
    p = await read();
    if (p && !checkProject(p)) throw new Error("contenu illisible");
  } catch (e) { home(); tell("Lien impossible à ouvrir", `Ce lien n'a pas pu être ouvert : ${e.message} Réessayez, ou demandez un nouveau lien.`); return; }
  if (!p) { home(); tell("Ce lien n'est plus valable", `Un lien de partage s'ouvre pendant ${history.LINK_HOURS} heures. Celui-ci a expiré, ou son adresse est incomplète : demandez-en un nouveau à la personne qui vous l'a envoyé.`); return; }
  let put = null;
  try { await history.settled(); if (state.route) { put = await storeCard("Affiche mise de côté à l'ouverture d'un lien", true); if (!put) { home(); return; } } }
  catch (e) { home(); tell("Lien pas encore ouvert", `Votre affiche en cours n'a pas pu être mise de côté : ${e.message} Pour ne pas la perdre, le lien n'a pas été ouvert.`); return; }
  try {
    await applyProject(p);
    window.history.replaceState(null, "", "#editeur");
    show("editeur");
    countLinkOpened();
    $("preview-info").textContent = "Affiche ouverte depuis un lien de partage." + (put?.id ? " Votre affiche précédente est dans Mes cartes." : "");
  } catch (e) { home(); tell("Lien impossible à ouvrir", `Cette affiche n'a pas pu être ouverte : ${e.message}`); }
}
function tell(title, text) {
  $("tell-title").textContent = title; $("tell-text").textContent = text;
  if (!$("tell").open) $("tell").showModal();
}

// ---------------------------------------------------------------- ranger l'affiche dans Mes cartes
const mine = () => kept && kept.uid === ownerId() ? [kept.id] : [];   // version précédente de la même carte
async function keepCopy(note, replaces, same = false) {
  const m = buildModel(state), f = sizeOf(state);
  const project = projectCopy();
  const id = await history.addEntry({ title: m.title || state.title, participants: m.participants || "", dates: m.empty ? "" : m.datesText, format: f.label,
    output: "brouillon", dpi: 0, size: "", fileName: note || "", project }, replaces, same);
  return { id, project };
}
// Enregistre l'affiche en cours ; quand les 20 places sont prises, fait choisir la carte à supprimer.
// Renvoie { id, project } (le contenu enregistré), {} si la personne continue sans la garder (skip), ou null si elle annule.
async function storeCard(note, skip = false) {
  try { return await keepCopy(note, mine(), true); }
  catch (e) {
    if (e.code !== "full") throw e;
    const pick = await askRoom(e.items, skip);
    return !pick ? null : pick === "skip" ? {} : await keepCopy(note, pick);
  }
}
function askRoom(items, skip) {
  const box = $("ask-room"), need = items.length - history.MAX_CARDS + 1, ok = $("room-yes"), list = $("room-list");
  if (box.open) return Promise.resolve(null);
  const cards = need > 1 ? `${need} cartes` : "une carte";
  $("room-title").textContent = need > 1 ? "Trop de cartes enregistrées" : `Vos ${history.MAX_CARDS} places sont prises`;
  $("room-text").textContent = `Pour enregistrer « ${buildModel(state).title || state.title || "Affiche sans titre"} », choisissez ${cards} à supprimer.`
    + (need > 1 ? ` Vous en avez ${items.length}, la limite est de ${history.MAX_CARDS}.` : "") + " La suppression est définitive.";
  list.innerHTML = "";
  for (const e of items) {
    let p = {}; try { p = history.projectOf(e); } catch { /* entrée abîmée */ }
    const l = document.createElement("label");
    l.innerHTML = `<input type="${need > 1 ? "checkbox" : "radio"}" name="room"><span><b></b><small></small></span>`;
    l.querySelector("input").value = e.id;
    l.querySelector("b").textContent = history.cardName(e) || posterTitle(e);
    l.querySelector("small").textContent = [STYLES[styleOf(p?.style)].label, e.format, "enregistrée le " + new Date(e.date).toLocaleDateString("fr-FR", { dateStyle: "long" })].filter(Boolean).join(" · ");
    list.appendChild(l);
  }
  const chosen = () => [...list.querySelectorAll("input:checked")].map(i => i.value);
  const upd = () => { const n = chosen().length; ok.disabled = n < need; ok.textContent = need > 1 && n < need ? `Encore ${need - n} à choisir` : "Supprimer et enregistrer"; };
  list.onchange = upd; upd();
  $("room-skip").hidden = !skip;
  box.returnValue = ""; box.showModal(); list.querySelector("input").focus({ preventScroll: true });
  return new Promise(done => box.addEventListener("close", () => done(box.returnValue === "ok" ? chosen() : box.returnValue === "skip" ? "skip" : null), { once: true }));
}

// ---------------------------------------------------------------- dupliquer
// L'original est rangé dans Mes cartes ; on continue sur la copie.
async function onDuplicate() {
  try {
    if (!await storeCard("Enregistrée")) return;
    setKept(null);
    $("preview-info").textContent = "L'original est rangé dans Mes cartes. Vous modifiez maintenant une copie : changez l'année, les marcheurs…";
  } catch (e) { $("preview-info").textContent = "Duplication impossible : " + e.message; }
}

// ---------------------------------------------------------------- zoom sur l'aperçu
// Version nette : 2 500 px de petit côté (≈ 9 Mpx en A3, sous la limite de 16,7 Mpx des canvas sur iPhone), calculée à l'ouverture seulement.
const ZOOM_PX = 2500;
const zoom = createZoom(
  { box: $("zoom"), stage: $("zoom-stage"), canvas: $("zoom-canvas"), out: $("zoom-level"), minus: $("zoom-minus"), plus: $("zoom-plus"), fit: $("zoom-fit"), close: $("zoom-close"), status: $("zoom-status") },
  { render: async canvas => {
    const f = sizeOf(state), px = Math.min(ZOOM_PX / Math.min(f.w, f.h), Math.sqrt(15e6 / (f.w * f.h)));   // px par mm
    await renderPoster(canvas, await withPhoto(buildModel(state)), pageLayout(state, px), {});
    if (WATERMARK) await watermark(canvas);
  } });

// ---------------------------------------------------------------- aperçu au mur
// Changer de taille ici ne touche pas à l'affiche : « Garder cette taille » l'applique.
let wallFrame = "noir", wallFormat = null, wallRoom = null, wallId = 0;
const wallPosters = new Map();   // format -> affiche dessinée dans ses proportions
const WALL_NAMES = { "carte-postale": "10 × 15" };
const wallName = k => WALL_NAMES[k] || (k in FORMATS ? k.replace("x", " × ") : formatOf(k).label.replace(" cm", ""));
function openWall() {
  const src = $("preview"); if (!src.width) return;
  wallFormat = state.format; wallPosters.clear(); wallPosters.set(wallFormat, src);
  const keys = Object.keys(FORMATS); if (!keys.includes(wallFormat)) keys.push(wallFormat);
  $("wall-size").innerHTML = "";
  for (const k of keys) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.format = k; b.setAttribute("role", "radio"); b.setAttribute("aria-label", formatOf(k).label); b.textContent = wallName(k);
    b.addEventListener("click", () => { wallFormat = k; drawWall(); });
    $("wall-size").appendChild(b);
  }
  $("wall").hidden = false; drawWall();
}
function closeWall() { $("wall").hidden = true; wallId++; wallPosters.clear(); }
async function drawWall() {
  const id = ++wallId, k = wallFormat, f = sizeOf({ ...state, format: k });
  for (const b of $("wall-frame").children) b.setAttribute("aria-checked", b.dataset.frame === wallFrame);
  for (const b of $("wall-size").children) b.setAttribute("aria-checked", b.dataset.format === k);
  $("wall-keep").disabled = k === state.format;
  const say = t => { $("wall-scale").textContent = t; };
  try {
    if (!wallRoom || !wallPosters.has(k)) say("L'affiche s'accroche au mur…");
    wallRoom ||= await loadSalon().catch(() => null);   // sans la photo : un mur uni
    if (id !== wallId) return;
    if (!wallPosters.has(k)) {
      const c = document.createElement("canvas"), s = { ...state, format: k };
      await renderPoster(c, await withPhoto(buildModel(s)), pageLayout(s, 900 / Math.min(f.w, f.h)), {});
      if (WATERMARK) await watermark(c);
      if (id !== wallId) return;
      wallPosters.set(k, c);
    }
  } catch (e) { console.error(e); if (id === wallId) say("Cette taille n'a pas pu être dessinée. Réessayez."); return; }
  const box = $("wall-stage"), r = Math.min(2, devicePixelRatio || 1);
  drawSalon($("wall-canvas"), { room: wallRoom, poster: wallPosters.get(k), size: { w: f.w / 10, h: f.h / 10 }, frame: wallFrame, width: box.clientWidth * r, height: box.clientHeight * r });
  $("wall-canvas").setAttribute("aria-label", `Affiche ${f.label} au mur d'un salon`);
  say(`${f.label} · canapé d'environ 2,20 m`);
}

// ---------------------------------------------------------------- photo
// L'image est gardée dans IndexedDB (trop lourde pour localStorage), jamais dans le compte.
let photoImg = null;
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open("mytrack", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("files");
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function idbDo(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const t = db.transaction("files", mode); const q = fn(t.objectStore("files")); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); });
}
const blobToImg = blob => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
async function loadStoredPhoto() {
  try { const b = await idbDo("readonly", st => st.get("photo")); photoImg = b ? await blobToImg(b) : null; } catch { photoImg = null; }
}
// Photo réduite à 3000 px de côté : plus de 200 ppp même en grand sur un 50 × 70 cm
async function shrinkPhoto(file) {
  const img = await blobToImg(file);
  const max = 3000, r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("image illisible")), "image/jpeg", 0.9));
}
async function setPhoto(file) {
  const blob = await shrinkPhoto(file);
  try { await idbDo("readwrite", st => st.put(blob, "photo")); } catch { /* navigation privée : la photo vit le temps de la page */ }
  photoImg = await blobToImg(blob);
  Object.assign(state.photo, { on: true, x: null, y: null });
}
// Tant que la personne n'a pas mis sa photo, une photo proposée tient la place, dans l'aperçu comme dans le fichier (26/12)
const PROPOSEES = { depart: { x: .47, y: .5 }, arrivee: { x: .5, y: .5 }, pleine: { x: .5, y: .5 } }, exImgs = new Map();
async function withPhoto(model) {
  if (model.empty) return model;
  if (state.photo?.on && photoImg) model.photo = { ...state.photo, img: photoImg };
  const list = STYLES[styleOf(model.style)].photos; if (!list) return model;
  model.photos = Object.fromEntries(list.map(k => [k, slotOf(k, model)]));
  await Promise.all(Object.entries(model.photos).filter(([, s]) => !s.img).map(async ([k, s]) => {
    const u = `assets/photos/${k}.jpg${V}`; let p = exImgs.get(u);
    if (!p) { p = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }); exImgs.set(u, p); }
    try { s.exemple = { ...PROPOSEES[k], img: await p }; } catch { exImgs.delete(u); }
  }));
  return model;
}
// Photos des styles « Partir, arriver » et « Pleine page » : une par place, gardées chacune sous son numéro pour que
// chaque affiche retrouve les siennes. L'affiche enregistrée ne contient que ce numéro, le cadrage et la légende ;
// la date et le lieu lus dans le fichier restent avec l'image, dans ce navigateur.
const SLOTS = {
  depart: ["Photo du départ", "Le premier jour : elle va à gauche du chemin."],
  arrivee: ["Photo de l'arrivée", "Le dernier jour : elle va à droite du chemin."],
  pleine: ["Photo de l'affiche", "Elle remplit toute la feuille. Une photo avec du ciel en haut laisse la place au chemin."],
};
const PHOTOS_KEPT = 40, slotImgs = new Map();   // numéro → { img, when, lat, lon }, ou null si la photo n'est plus là
const slotKeys = () => Object.keys(SLOTS).filter(k => state.photos[k].id);
async function loadSlots() {
  await Promise.all(slotKeys().map(async k => {
    const id = state.photos[k].id; if (slotImgs.get(id)) return;
    try { const r = await idbDo("readonly", st => st.get("photo-" + id)); slotImgs.set(id, r ? { img: await blobToImg(r.blob), when: r.when, lat: r.lat, lon: r.lon } : null); } catch { slotImgs.set(id, null); }
  }));
}
async function setSlot(k, file) {
  const [info, blob] = await Promise.all([lireExif(file), shrinkPhoto(file)]), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  slotImgs.set(id, { ...info, img: await blobToImg(blob) });
  try {
    await idbDo("readwrite", st => st.put({ ...info, blob }, "photo-" + id));
    const old = (await idbDo("readonly", st => st.getAllKeys())).filter(x => String(x).startsWith("photo-")).sort().slice(0, -PHOTOS_KEPT);   // les plus anciennes d'abord
    if (old.length) await idbDo("readwrite", st => { old.forEach(x => st.delete(x)); });
  } catch { /* navigation privée : la photo vit le temps de la page */ }
  state.photos = { ...state.photos, [k]: { ...newSlot(), pos: state.photos[k].pos, id } };
}
function slotOf(k, model) {
  const s = state.photos[k], p = s.id && slotImgs.get(s.id); if (!p) return { ...s, id: "" };
  let km = null;
  if (s.at !== "") km = +String(s.at).replace(",", ".");
  else if (p.lat != null) { let m = 1; for (const t of model.track) { const q = distKm([p.lat, p.lon], t); if (q < m) { m = q; km = t[3]; } } }   // à moins de 1 km du chemin
  return { ...s, img: p.img, when: p.when, km: Number.isFinite(km) ? km : null };
}
const lostSlots = style => (STYLES[style].photos || []).filter(k => state.photos[k].id && !slotImgs.get(state.photos[k].id));
function renderSlots() {
  const box = $("photo-slots"), list = STYLES[styleOf(state.style)].photos || [], sig = list.map(k => k + state.photos[k].id + !!slotImgs.get(state.photos[k].id)).join();
  if (box.dataset.sig !== sig) {
    box.dataset.sig = sig;
    box.innerHTML = `<p class="muted small">Vos photos restent dans ce navigateur : elles ne sont ni enregistrées dans votre compte, ni jointes aux liens de partage. Sans la vôtre, une photo proposée, prise sur le chemin de Compostelle, reste sur l'affiche et dans le fichier.</p>`;
    for (const k of list) {
      const s = state.photos[k], p = slotImgs.get(s.id), el = document.createElement("div"), range = (key, label, min, max) => `<label class="field">${label}<input type="range" data-k="${key}" min="${min}" max="${max}" step="1"></label>`;
      el.className = "slot"; el.dataset.slot = k;
      el.innerHTML = `<p class="strong">${SLOTS[k][0]}</p><p class="muted small">${SLOTS[k][1]}</p>
        <div class="slot-top">${p ? '<img alt="">' : ""}<div class="buttons"><label class="pill ghost-b small file-btn">${p ? "Changer la photo" : "Choisir une photo"}<input type="file" accept="image/*" class="sr-file" aria-label="${SLOTS[k][0]}"></label>${s.id ? '<button type="button" class="pill ghost-b small" data-act="remove">Retirer</button>' : ""}</div></div>
        <p class="status" role="status">${s.id && !p ? "Cette photo n'est plus dans ce navigateur : choisissez-la à nouveau." : ""}</p>`
        + (p ? range("x", "Cadrage, de gauche à droite", 0, 100) + range("y", "Cadrage, de haut en bas", 0, 100) + range("z", "Zoom", 100, 300) + `<label class="field">Légende <small>(vide : texte proposé)</small><input data-k="text" maxlength="120"></label><label class="check"><input type="checkbox" data-k="leg"> Écrire la légende sur l'affiche</label>` : "")
        + (p && k === "pleine" ? `<label class="check"><input type="checkbox" data-k="show"> Montrer sur le chemin l'endroit de la photo</label><label class="field">Kilomètre de la photo <small>(vide : lu dans la photo, si elle contient sa position)</small><input data-k="at" inputmode="decimal" maxlength="7"></label>` : "")
        + (k === "pleine" ? range("pos", "Hauteur du tracé, de haut en bas", 0, 100) : "");
      if (p) el.querySelector("img").src = p.img.src;
      el.querySelector("input[type=file]").addEventListener("change", async e => {
        const f = e.target.files[0]; e.target.value = ""; if (!f) return;
        const st = el.querySelector(".status"); st.textContent = "Préparation de la photo…";
        try { await setSlot(k, f); renderSlots(); changed(); } catch { st.textContent = "Cette image n'a pas pu être lue. Essayez un fichier JPG ou PNG."; }
      });
      el.querySelector("[data-act]")?.addEventListener("click", async () => {
        const id = state.photos[k].id; state.photos = { ...state.photos, [k]: { ...newSlot(), pos: state.photos[k].pos } }; slotImgs.delete(id);
        try { await idbDo("readwrite", st => st.delete("photo-" + id)); } catch { /* rien à effacer */ }
        renderSlots(); changed();
      });
      for (const i of el.querySelectorAll("[data-k]")) i.addEventListener("input", () => {
        const q = i.dataset.k; state.photos[k][q] = i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value / 100 : i.value; changed();
      });
      box.append(el);
    }
  }
  for (const el of box.querySelectorAll(".slot")) for (const i of el.querySelectorAll("[data-k]")) if (i !== document.activeElement) {
    const v = state.photos[el.dataset.slot][i.dataset.k]; if (i.type === "checkbox") i.checked = v !== false; else i.value = i.type === "range" ? Math.round(v * 100) : v;
  }
}
// Boutons posés sur l'aperçu tant qu'une photo manque : ils ouvrent l'onglet Photo, à la bonne place
const PICK = { pleine: "Choisir ma photo", depart: "Photo du départ", arrivee: "Photo de l'arrivée" };
function renderPickPhoto(model) {
  const box = $("pick-photo"), list = model.empty ? [] : Object.entries(model.photos || {}).filter(([, s]) => !s.img).map(([k]) => k), sig = list.join();
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig; box.hidden = !list.length; box.replaceChildren(...list.map(k => {
    const b = document.createElement("button"); b.type = "button"; b.className = "pick " + k; b.textContent = PICK[k]; b.setAttribute("aria-label", k === "pleine" ? PICK[k] : "Choisir la " + PICK[k].toLowerCase());
    b.addEventListener("click", () => {
      selectTab("photo"); const el = $("photo-slots").querySelector(`[data-slot=${k}]`); if (!el) return;
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "center" }); el.querySelector("input[type=file]").focus({ preventScroll: true });
      el.classList.remove("vu"); void el.offsetWidth; el.classList.add("vu");
    });
    return b;
  }));
}
// légendes proposées, visibles dans les champs vides
function slotPlaceholders(model) {
  for (const el of $("photo-slots").querySelectorAll(".slot")) {
    const k = el.dataset.slot, s = model.photos?.[k], t = el.querySelector("[data-k=text]"), a = el.querySelector("[data-k=at]");
    if (t) t.placeholder = legende(k, model, s); if (a) a.placeholder = s?.km != null ? fmtKm(s.km) : "inconnu";
  }
}
function renderPhoto() {
  const on = !!(state.photo.on && photoImg);
  $("photo-opts").hidden = !on;
  for (const b of $("photo-style").children) b.setAttribute("aria-checked", b.dataset.style === state.photo.style);
  $("photo-caption-f").hidden = state.photo.style !== "polaroid";
  $("photo-caption").value = state.photo.caption || "";
  $("photo-size").value = Math.round((state.photo.size || 1) * 100);
  $("photo-size-out").textContent = $("photo-size").value + " %";
  $("photo-status").textContent = state.photo.on && !photoImg ? "La photo n'est plus dans ce navigateur : choisissez-la à nouveau." : "";
  if (state.photo.on && !photoImg) $("photo-opts").hidden = false;
}
function setupPhoto() {
  $("photo-file").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    $("photo-status").textContent = "Préparation de la photo…";
    try { await setPhoto(f); renderPhoto(); changed(); }
    catch { $("photo-status").textContent = "Cette image n'a pas pu être lue."; }
  });
  for (const b of $("photo-style").children) b.addEventListener("click", () => { state.photo.style = b.dataset.style; state.photo.x = state.photo.y = null; renderPhoto(); changed(); });
  $("photo-caption").addEventListener("input", e => { state.photo.caption = e.target.value; changed(); });
  $("photo-size").addEventListener("input", e => { state.photo.size = +e.target.value / 100; $("photo-size-out").textContent = e.target.value + " %"; changed(); });
  $("photo-place").addEventListener("click", () => { placing = "photo"; $("preview").classList.add("placing"); $("preview-info").textContent = "Cliquez sur la carte à l'endroit où centrer la photo."; });
  $("photo-auto").addEventListener("click", () => { state.photo.x = state.photo.y = null; changed(); });
  $("photo-remove").addEventListener("click", async () => {
    state.photo.on = false; photoImg = null;
    try { await idbDo("readwrite", st => st.delete("photo")); } catch { /* rien à effacer */ }
    renderPhoto(); changed();
  });
}

// ---------------------------------------------------------------- régions
let placing = null;
function renderRegions() {
  const box = $("regions"); box.innerHTML = "";
  state.regions.forEach((r, i) => {
    const d = document.createElement("div"); d.className = "region";
    d.innerHTML = `<input placeholder="ex. CÉVENNES" aria-label="Nom de région"><button type="button" class="pill ghost-b small pl">${r.lat == null ? "Placer" : "Déplacer"}</button><button type="button" class="pill ghost-b small del" aria-label="Supprimer">×</button>`;
    d.querySelector("input").value = r.t;
    d.querySelector("input").addEventListener("input", e => { r.t = e.target.value; delete r.names; changed(); });
    d.querySelector(".pl").addEventListener("click", () => { placing = r; $("preview").classList.add("placing"); $("preview-info").textContent = "Cliquez sur la carte à l'endroit du nom."; });
    d.querySelector(".del").addEventListener("click", () => { state.regions.splice(i, 1); renderRegions(); changed(); });
    box.appendChild(d);
  });
}
function onPreviewClick(e) {
  if (!lastPage || !lastModel || lastModel.empty) return;
  const c = $("preview"), rect = c.getBoundingClientRect();
  if (!placing) { zoom.open(c, (e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height); return; }
  const px = (e.clientX - rect.left) * c.width / rect.width, py = (e.clientY - rect.top) * c.height / rect.height;
  const { x, y, k } = lastPage.poster;
  if (placing === "photo") {   // centre de la photo, en px de maquette relatifs à la carte
    state.photo.x = Math.round((px - x) / k - LAYOUT.map.x); state.photo.y = Math.round((py - y) / k - LAYOUT.map.y);
    placing = null; $("preview").classList.remove("placing"); $("preview-info").textContent = "";
    changed(); return;
  }
  const [lat, lon] = designToLatLon(lastModel, (px - x) / k, (py - y) / k);
  Object.assign(placing, { lat, lon });
  placing = null; $("preview").classList.remove("placing"); $("preview-info").textContent = "";
  renderRegions(); changed();
}

// ================================================================== aperçu
export function pageLayout(s, pxPerMm) {   // s : affiche (format, orient) ; page.poster est rempli par renderPoster
  const f = sizeOf(s);
  return { wMm: f.w, hMm: f.h, margin: f.margin, wPx: Math.round(f.w * pxPerMm), hPx: Math.round(f.h * pxPerMm) };
}
let previewTimer, renderId = 0, lastPage = null;
function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(renderPreview, 350); }
let firstDraw = null, leftEditor = null;   // { say, ok } : le voile d'attente qui suit le premier dessin (voir createFromTraces)
window.addEventListener("hashchange", () => { if (location.hash !== "#editeur") leftEditor?.(); });
async function renderPreview() {
  if ($("editeur").hidden) return;
  const id = ++renderId;
  await loadSlots(); if (id !== renderId) return;   // après « Annuler » ou l'ouverture d'une autre affiche
  renderSlots();
  const model = await withPhoto(buildModel(state)); if (id !== renderId) return;
  slotPlaceholders(model); renderPickPhoto(model);
  lastModel = model.empty ? null : model;
  $("warnings").innerHTML = [state.notice, ...model.warnings.map(w => w === NO_ELEVATION && elevPending() ? elevJob.road ? "Calcul de la route entre vos étapes…" : "Les altitudes arrivent : le profil, le dénivelé et le point culminant vont se compléter tout seuls." : w)].filter(Boolean).map(w => `<div>${esc(w)}</div>`).join("");
  renderStages(); updatePlaceholders(model); renderStory();
  $("ov-days-f").hidden = model.nDays < 2 && !state.overrides.days;   // rando à la journée : pas de nombre d'étapes
  if (!model.empty) { updateSummary(model); renderPair(); }
  if (model.empty) return;
  const c = $("preview"), wrap = c.parentElement;
  const f = sizeOf(state);
  wrap.style.aspectRatio = `${f.w} / ${f.h}`; wrap.style.setProperty("--ar", f.w / f.h); wrap.classList.toggle("wide", !!f.landscape);
  const cssW = Math.min(wrap.clientWidth || 600, 900);
  const page = pageLayout(state, cssW * Math.min(window.devicePixelRatio || 1, 2) / f.w);
  const off = document.createElement("canvas");
  const busy = $("preview-busy");
  if (busy.hidden) { busy.hidden = false; waiting(busy, true); }
  try {
    const info = await renderPoster(off, model, page, { onProgress: (a, b) => { const t = `Morceaux de carte : ${a}/${b}`; busy.querySelector(".wait-step").textContent = t; firstDraw?.say(t); } });
    if (id !== renderId) return;
    c.width = off.width; c.height = off.height; c.getContext("2d").drawImage(off, 0, 0);
    if (WATERMARK) await watermark(c);
    lastPage = page; zoom.refresh(c);
    renderTurn(info);
    if (!placing) $("preview-info").textContent = `Aperçu rapide · ${f.label} · le fichier haute définition est calculé au téléchargement` + (info.exag > 1 ? ` · relief 3D : hauteurs × ${String(info.exag).replace(".", ",")}` : "") + (info.missingTiles ? ` · ${info.missingTiles} morceau(x) de carte non chargé(s)` : "");
  } catch (e) { if (id === renderId) $("preview-info").textContent = "Erreur d'aperçu : " + e.message; }
  finally { if (id === renderId) { busy.hidden = true; waiting(busy, false); firstDraw?.ok(); } }
}
// Filigrane de l'aperçu (et de l'image partagée) : logo MY TRACK Editions en biais, répété.
// Le fichier haute définition téléchargé n'en a pas.
// Filigrane du logo sur l'aperçu (et donc sur l'image partagée) : retiré pour le moment (21/12).
// Passer à true pour le remettre.
const WATERMARK = false;
async function watermark(c) {
  const logo = await loadLogo("logo-affiche"); if (!logo) return;
  const ctx = c.getContext("2d"), w = c.width * 0.34, h = w * logo.height / logo.width;
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.translate(c.width / 2, c.height / 2); ctx.rotate(-28 * Math.PI / 180);
  const R = Math.hypot(c.width, c.height) / 2;
  for (let y = -R, row = 0; y < R; y += h * 2.6, row++) for (let x = -R + (row % 2) * w * 0.65; x < R; x += w * 1.3) ctx.drawImage(logo, x, y, w, h);
  ctx.restore();
}
// Portrait ou paysage ; nord en haut, ou carte tournée pour les styles où le chemin peut descendre la feuille
function renderOrient() {
  for (const b of $("orient").children) b.setAttribute("aria-checked", b.dataset.orient === (state.orient === "paysage" ? "paysage" : "portrait"));
  radioKeys($("orient"));
  $("turn").checked = state.north === false;
}
function setOrient(v) {
  if ((state.orient === "paysage" ? "paysage" : "portrait") === v) return;
  state.orient = v;
  state.photo.x = state.photo.y = null;   // la photo reprend une place libre sur la nouvelle feuille
  renderOrient(); renderStyles(); changed();
}
// Après le dessin : le style sait si tourner la carte changerait quelque chose, et comment la frontière est coupée
function renderTurn(info) {
  $("turn-f").hidden = !info.turn;
  if (info.sides) { $("pair-a-l").textContent = info.sides[0]; $("pair-b-l").textContent = info.sides[1]; }
}
// Contrôle qualité avant impression, d'après ce que le dessin a signalé
function qualityIssues(info, style = styleOf(state.style)) {
  const out = [...(info?.issues || [])];
  if (info?.missingTiles) out.push(`${info.missingTiles} morceau(x) de carte n'ont pas pu être chargés : attendez un peu puis réessayez.`);
  for (const k of lostSlots(style)) out.push(`${SLOTS[k][0]} : elle n'est plus dans ce navigateur. Choisissez-la à nouveau dans l'onglet Photo.`);
  if (STYLES[style].photos) return out;
  if (state.photo.on && !photoImg) out.push("La photo n'est plus dans ce navigateur : choisissez-la à nouveau ou retirez-la.");
  if (state.photo.on && photoImg && !STYLES[style].photo) out.push(`Le style « ${STYLES[style].label} » n'affiche pas la photo.`);
  else if (state.photo.on && photoImg) {
    // ppp effectifs = pixels de la photo / largeur imprimée en pouces
    const b = photoBox(state.photo), kmm = fitFrame({ ...sizeOf(state), landscape: state.orient === "paysage" }).k * textSizeOf(state.textSize?.[style]);   // mm par px de maquette
    const src = Math.min(photoImg.naturalWidth, photoImg.naturalHeight * b.imgW / b.imgH);
    const ppp = Math.round(src * 25.4 / (b.imgW * kmm));
    if (ppp < 100) out.push(`Photo un peu petite pour ce format : ${ppp} pixels par pouce une fois imprimée. En dessous de 100, elle risque d'être floue : prenez la photo d'origine ou réduisez sa taille.`);
  }
  return out;
}
function showQuality(list) {
  const box = $("quality");
  box.className = "quality " + (list.length ? "warn" : "ok");
  box.innerHTML = list.length
    ? `<b>À vérifier avant d'imprimer</b><ul>${list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`
    : "✓ Rien à signaler : textes, carte et photo sont prêts pour cette taille.";
}
function updatePlaceholders(model) {
  if (model.empty) return;
  const tmp = buildModel({ ...state, overrides: {} });
  ["ov-distance", "ov-dplus", "ov-days", "ov-top"].forEach((id, i) => { $(id).placeholder = tmp.stats[i].v; });
  $("dates-text").placeholder = buildModel({ ...state, datesText: "" }).datesText;
  $("subtitle").placeholder = model.subtitleSuggested;
}

// ================================================================== écran Télécharger (js/telecharger.js)
function setupDownload() {
  telecharger.setup({
    get state() { return state; }, esc, slug, radioKeys, changed, setOrient, copy: projectCopy, withPhoto, pageLayout, qualityIssues, showQuality,
    photoKey: () => [photoImg, ...slotKeys().map(k => slotImgs.get(state.photos[k].id)?.img)].map(i => i?.src || "").join(), elevPending, elevDone: () => elevJob?.done, fileName, baseName, download, countDownload, countShare, renderLink, shareText, nextShareText,
    // Avant le 25/12, toute affiche naissait en A3 : sans choix de taille connu, l'écran propose l'A4. Une carte déjà enregistrée le reste.
    proposeA4() {
      if (state.sized || state.format !== "A3") return;
      const same = !!kept && kept.json === stamp();
      state.format = "A4"; state.dpi = formatOf("A4").dpi;
      if (same) kept.json = stamp();
      changed();
    },
    watermark: async c => { if (WATERMARK) await watermark(c); },
    // Garde une trace du téléchargement dans Mes cartes ; même affiche téléchargée ou enregistrée plusieurs fois : une seule carte
    keeper() {
      const project = projectCopy(), before = mine();
      return async (entry, say) => {
        const was = JSON.stringify(kept);
        try { const id = await history.addEntry({ ...entry, project }, before, true); if (JSON.stringify(kept) === was) setKept(id, project); }
        catch (e) {
          if (e.code === "full") say(`Affiche non gardée dans Mes cartes : vos ${history.MAX_CARDS} places sont prises. Dans l'éditeur, touchez « Enregistrer » pour choisir laquelle remplacer.`);
          else console.warn("Historique non enregistré", e);
        }
      };
    },
  });
}
const slug = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/®/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
// style null : tous les styles ; carte : nommer aussi le style par défaut
function fileName(dpi, s, style, carte = false) {
  return [slug((s.title || "").split(":")[0]) || "affiche", slug(s.participants), style ? (carte || style !== "carte") && slug(STYLES[style].label) : Object.keys(stylesPour(styleOf(s.style))).length + "-styles", s.format, s.orient === "paysage" && "paysage", dpi + "dpi"].filter(Boolean).join("-");
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ================================================================== projets
function saveProject() {
  // altitudes pas encore arrivées : projet enregistré sans le tracé, retéléchargé complet à l'ouverture
  download(new Blob([JSON.stringify(elevPending() ? projectCopy() : state)], { type: "application/json" }),
    (slug((state.title || "").split(":")[0]) || "affiche") + "-" + (slug(state.participants) || "projet") + ".mytrack.json");
}
async function applyProject(p) {
  setKept(null);
  state = Object.assign(blank(), p);
  for (const k of ["start", "quote", "overrides", "map", "input", "photo"]) state[k] = Object.assign(blank()[k], p[k] || {});
  state.photos = Object.fromEntries(Object.keys(SLOTS).map(k => [k, Object.assign(newSlot(), p.photos?.[k])]));
  await loadSlots();
  state.stages = (p.stages || []).map(s => Object.assign(newStage(), s));
  // « Kilomètre zéro » d'origine : n'était pas un choix, il n'est plus affiché que s'il est saisi
  if (Object.values(LANGS).some(l => l.startLabel === state.start.label)) state.start.label = "";
  // projets d'avant le passage au noir : l'orange était la couleur par défaut, pas un choix
  if (!(p.version >= 2)) { if (!p.palette || p.palette === "orange") state.palette = "noir"; state.version = 2; }
  if (state.route && !state.route.points?.length && state.route.id) {
    $("preview-info").textContent = "Téléchargement du tracé…";
    const a = state.start.lat != null ? state.start : null;
    const lastS = state.stages.filter(s => s.lat != null).at(-1);
    const r = state.route.legs ? await loadChain(state.route) : await loadOrientedRoute(state.route.id, a || lastS, lastS || a);
    state.route.points = r.points;
    followElevation(r);
  }
  if (byRoad()) syncRoad();   // enregistrée avant l'arrivée de la route ou des altitudes
  save();
  Object.assign(undo, { past: [], future: [], last: snapshot(), owner: state }); updUndo();
}
// « de Conques », « du Puy », « des Houches »
const aFr = n => /^les\s/i.test(n) ? "aux " + n.slice(4) : /^le\s/i.test(n) ? "au " + n.slice(3) : "à " + n;
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const deFr = n => /^les\s/i.test(n) ? "des " + n.slice(4) : /^le\s/i.test(n) ? "du " + n.slice(3) : /^[aeiouyhéèêâîôû]/i.test(n) ? "d'" + n : "de " + n;
// ---------------------------------------------------------------- exemples
let examples = null, exStyle = "";   // style montré sur les cinq exemples ; vide = un style par chemin
async function renderExamples() {
  const box = $("examples-list");
  if (!examples) {
    box.innerHTML = `<p class="muted">Chargement…</p>`;
    try { await loadExamples(); }
    catch { box.innerHTML = `<p class="muted">Les exemples n'ont pas pu être chargés.</p>`; return; }
  }
  box.innerHTML = "";
  const chips = $("examples-styles"), hadFocus = chips.contains(document.activeElement); chips.innerHTML = "";
  for (const [k, label] of [["", "Un style par chemin"], ...Object.entries(stylesPour()).map(([k, v]) => [k, v.label])]) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = label;
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", k === exStyle);
    b.addEventListener("click", () => { exStyle = k; b.focus(); renderExamples(); });
    chips.appendChild(b);
  }
  radioKeys(chips);
  if (hadFocus) { const on = chips.querySelector("[aria-checked=true]"); on.focus({ preventScroll: true }); on.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  const fmt = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  for (const ex of examples) {
    const st = exStyle || (MASQUES.includes(ex.style) ? "carte" : ex.style);
    const card = document.createElement("article"); card.className = "example";
    const d = ex.shape.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" ");
    card.innerHTML = `<div class="shape"><svg viewBox="-4 -4 108 108" aria-hidden="true"><path></path><circle r="2.6"></circle></svg></div>
      <div class="head"><canvas width="68" height="68" aria-hidden="true"></canvas><h2></h2></div>
      <p class="where"></p><p class="who"></p><p class="look"></p>
      <button type="button" class="pill primary small">Ouvrir cet exemple</button>`;
    card.querySelector("path").setAttribute("d", d);
    const xs = ex.shape.map(p => p[0]), ys = ex.shape.map(p => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = Math.max(w, h);
    card.querySelector("svg").setAttribute("viewBox", `${x0 - (m - w) / 2 - 4} ${y0 - (m - h) / 2 - 4} ${m + 8} ${m + 8}`);
    const c0 = card.querySelector("circle"); c0.setAttribute("cx", ex.shape[0][0]); c0.setAttribute("cy", ex.shape[0][1]);
    if (ex.image) {   // aperçu basse définition de l'affiche, calculé à l'avance
      const sh = card.querySelector(".shape"); sh.classList.add("photo");
      const im = new Image(); im.alt = `Affiche ${ex.title}, style ${STYLES[st].label}`; im.decoding = "async";
      im.src = exImage(ex, st); im.width = 400; im.height = Math.round(400 * (ex.ratio || 1.414));
      im.addEventListener("error", () => { im.remove(); sh.classList.remove("photo"); });
      sh.appendChild(im);
    }
    const seen = exOf(ex, st);
    card.querySelector("h2").textContent = seen.title;
    card.querySelector(".where").textContent = (ex.loop ? `Boucle au départ ${deFr(ex.from)}` : `${ex.from} → ${ex.to}`) + ` · ${ex.km} km · ${ex.days} jours`;
    card.querySelector(".who").textContent = `${seen.who ? seen.who + " · " : ""}du ${fmt(seen.start)} au ${fmt(seen.end)}`;
    const pal = PALETTES[ex.palette] || PALETTES.noir;
    card.style.setProperty("--ex", pal.accent);
    card.querySelector(".look").innerHTML = `<b>${esc(STYLES[st].label)}</b><span>· ${esc(formatOf(ex.format).label)}</span>`;
    const cv = card.querySelector("canvas"), cx = cv.getContext("2d");
    cx.scale(1.4, 1.4);
    if (!drawIcon(cx, ex.icon, 1, 1, pal.accent)) cv.hidden = true;
    card.querySelector("button").addEventListener("click", e => openExample(ex, st, e.currentTarget));
    box.appendChild(card);
  }
}
async function openExample(ex, style, btn) {
  const txt = btn.textContent; btn.disabled = true; btn.textContent = "Téléchargement du tracé…";
  try {
    const p = await (await fetch("exemples/" + exOf(ex, style).file + V)).json();
    await applyProject({ ...p, style, styleColors: { ...ex.colors } });
    countStart("exemple"); go("editeur");
  } catch (e) { btn.textContent = "Erreur : " + e.message; return; }
  finally { btn.disabled = false; }
  btn.textContent = txt;
}

// ================================================================== compte et cartes enregistrées
// Carte enregistrée correspondant à l'affiche en cours : « Enregistrer » la remplace au lieu d'en ajouter une.
const KEEP = "mytrack:carte";
let kept = null;                       // { id, uid, json } ; json = contenu enregistré (stamp), "" si inconnu
let keeping = false;
const ownerId = () => history.currentUser()?.uid || "";
function setKept(id, project) {
  kept = id ? { id, uid: ownerId(), json: stamp(project) } : null;
  storeKept(); updKeep();
}
// `ok` : le brouillon gardé dans ce navigateur est identique à la carte enregistrée
function storeKept() {
  try { kept ? localStorage.setItem(KEEP, JSON.stringify({ id: kept.id, uid: kept.uid, ok: kept.json === stamp() })) : localStorage.removeItem(KEEP); } catch { /* sans gravité : une copie de plus */ }
}
// Bouton « Enregistrer » : « Enregistrée » tant que l'affiche est celle rangée dans Mes cartes
function updKeep() {
  const same = !keeping && !!kept && kept.uid === ownerId() && kept.json === stamp();
  $("btn-keep").classList.toggle("done", same); $("btn-keep").classList.toggle("busy", keeping);
  $("btn-keep").disabled = keeping;
  $("keep-txt").textContent = keeping ? "Enregistrement…" : same ? "Enregistrée" : "Enregistrer";
}
const isCard = e => e.output === "brouillon";
const posterTitle = e => [e.title, e.participants].filter(Boolean).join(" · ") || "Carte sans titre";

// Bouton du compte, dans l'en-tête de chaque page
function renderAccounts() {
  const u = history.currentUser(), st = history.authStatus();
  for (const box of document.querySelectorAll(".acct")) {
    box.innerHTML = `<a href="#mes-cartes"><span class="who" aria-hidden="true"></span><span class="txt"></span></a>`;
    const link = box.firstChild, name = u?.displayName || u?.email || "";
    link.querySelector(".txt").textContent = u || st === "off" ? "Mes cartes" : "Se connecter";
    link.setAttribute("aria-label", u ? `Mes cartes, connecté : ${name}` : link.textContent.trim());
    const who = link.querySelector(".who");
    if (u) who.textContent = (name.trim()[0] || "•").toUpperCase();
    else who.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>`;
    link.classList.toggle("on", !!u);
    box.style.visibility = st === "loading" ? "hidden" : "";   // évite de montrer « Se connecter » à quelqu'un qui l'est déjà
  }
}

// Une autre affiche va remplacer celle en cours, pas enregistrée : renvoie true si la personne accepte.
// Échap, un clic à côté ou le retour du navigateur valent « Annuler ».
function askReplace(title) {
  const box = $("ask-replace");
  if (box.open) return Promise.resolve(false);
  $("replace-new").textContent = title;
  $("replace-old").textContent = buildModel(state).title || state.title || "Affiche sans titre";
  box.returnValue = "";
  box.showModal();
  return new Promise(done => box.addEventListener("close", () => done(box.returnValue === "ok"), { once: true }));
}

// Renommer une carte (26/12) : seulement son nom dans Mes cartes, l'affiche garde son titre.
let renaming = null;                   // carte dont la fenêtre est ouverte
function askName(e) {
  const box = $("ask-name"), input = $("name-input");
  if (box.open) return;
  renaming = { e, uid: ownerId() };
  input.value = history.cardName(e) || posterTitle(e).slice(0, history.MAX_NAME); input.maxLength = history.MAX_NAME; input.placeholder = posterTitle(e);
  $("name-msg").textContent = "";
  box.showModal(); input.select();
}
async function onRename(ev) {
  ev.preventDefault();
  const { e, uid } = renaming, yes = $("name-yes"), msg = $("name-msg"), name = $("name-input").value.trim(), title = posterTitle(e);
  if (yes.disabled) return;
  if (uid !== ownerId()) { msg.textContent = "Le compte a changé : fermez cette fenêtre, puis recommencez."; return; }
  yes.disabled = true; msg.textContent = "";
  try {
    // titre de l'affiche laissé tel quel : pas de nom à part, la carte suivra le titre s'il change
    const id = await history.rename(e.id, name === title.slice(0, history.MAX_NAME).trim() ? "" : name);
    if (kept?.id === e.id && kept.uid === uid) { kept.id = id; storeKept(); }
    $("ask-name").close();
    await renderCards();
    document.querySelector(`.saved-card[data-id="${CSS.escape(id)}"] .ren`)?.focus({ preventScroll: true });
  } catch (err) { msg.textContent = "Nom non enregistré : " + (err.code === "permission-denied" ? "le service en ligne l'a refusé. Réessayez plus tard." : err.message); }
  finally { yes.disabled = false; }
}

let cardsRun = 0;
async function renderCards() {
  const run = ++cardsRun, u = history.currentUser(), st = history.authStatus();
  const lead = $("cards-lead"), box = $("cards-list");
  $("account-del").hidden = !u;
  $("signin").hidden = !!u || st === "off" || st === "loading";
  if (u) {
    lead.innerHTML = `Connecté avec <b></b>. <button type="button" class="link">Se déconnecter</button>`;
    lead.querySelector("b").textContent = u.email || u.displayName || "Google";
    lead.querySelector("button").addEventListener("click", () => history.signOut());
    if (history.hasPassword()) {
      lead.insertAdjacentHTML("beforeend", ` · <button type="button" class="link">Changer mon mot de passe</button>`);
      lead.lastElementChild.addEventListener("click", async e => {
        const b = e.currentTarget; b.disabled = true;
        try { await history.resetPassword(u.email); tell("Regardez vos e-mails", `Un lien pour choisir un nouveau mot de passe est parti à ${u.email}. Pensez aux courriers indésirables.`); }
        catch (err) { tell("E-mail non envoyé", err.message[0].toUpperCase() + err.message.slice(1)); }
        finally { b.disabled = false; }
      });
    }
  } else lead.textContent = st === "loading" ? "" : "Rouvrez une carte pour la modifier ou la télécharger à nouveau.";
  $("cards-count").textContent = "";
  const n = u ? history.localCount() : 0, imp = $("import-local");
  imp.hidden = !n;
  if (n) imp.querySelector("p").textContent = n > 1 ? `${n} cartes sont gardées seulement dans ce navigateur.` : "Une carte est gardée seulement dans ce navigateur.";
  imp.querySelector("button").textContent = n > 1 ? "Les ajouter à mon compte" : "L'ajouter à mon compte";
  if (st === "loading") { box.innerHTML = `<p class="muted">Chargement…</p>`; return; }
  let items;
  try { items = await history.list(); }
  catch (e) { if (run === cardsRun) box.innerHTML = `<p class="muted">Vos cartes n'ont pas pu être chargées : ${esc(e.message)}</p>`; return; }
  if (run !== cardsRun) return;   // compte changé entre-temps
  $("cards-count").textContent = items.length ? `${items.length} carte${items.length > 1 ? "s" : ""} sur ${history.MAX_CARDS} possibles.` : "";
  if (!items.length) {
    box.innerHTML = `<p class="muted">${u ? "Aucune carte dans votre compte pour l'instant." : "Aucune carte dans ce navigateur pour l'instant."} Dans l'éditeur, touchez « Enregistrer » : elle apparaîtra ici.</p><p><a class="pill primary small" href="#infos">Créer mon affiche</a></p>`;
    return;
  }
  box.innerHTML = u ? "" : `<p class="muted small">Gardées dans ce navigateur seulement.</p>`;
  for (const e of items) {
    let p = {}; try { p = history.projectOf(e); } catch { /* entrée abîmée : on peut encore la supprimer */ }
    const d = document.createElement("article"); d.className = "saved-card"; d.dataset.id = e.id;
    d.innerHTML = `<div class="meta"><h2></h2><p class="what"></p><p class="muted small when"></p></div><div class="actions"><button type="button" class="pill primary small open">Ouvrir</button><button type="button" class="pill ghost-b small ren">Renommer</button><button type="button" class="pill ghost-b small del">Supprimer</button></div>`;
    const name = history.cardName(e), title = name || posterTitle(e);
    d.querySelector("h2").textContent = title;
    d.querySelector(".what").textContent = [name && e.title, e.dates, STYLES[styleOf(p.style)].label, e.format].filter(Boolean).join(" · ");
    const when = new Date(e.date).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
    d.querySelector(".when").textContent = isCard(e) ? `${e.fileName || "Enregistrée"} le ${when}` : `Téléchargée en ${String(e.output).toUpperCase()} le ${when}`;
    const open = d.querySelector(".open"), del = d.querySelector(".del"), ren = d.querySelector(".ren");
    open.setAttribute("aria-label", "Ouvrir " + title); del.setAttribute("aria-label", "Supprimer " + title); ren.setAttribute("aria-label", "Renommer " + title);
    ren.addEventListener("click", () => askName(e));
    open.addEventListener("click", async () => {
      const unsaved = state.route && kept?.json !== stamp();
      if (unsaved && !await askReplace(title)) return;
      open.disabled = true; open.textContent = "Ouverture…";
      try { await applyProject(history.projectOf(e)); setKept(e.id); go("editeur"); }
      catch (err) { alert("Cette carte n'a pas pu être ouverte : " + err.message); }
      finally { open.disabled = false; open.textContent = "Ouvrir"; }
    });
    del.addEventListener("click", async () => {
      if (!confirm(`Supprimer définitivement « ${title} » ?`)) return;
      del.disabled = true;
      try { await history.remove(e.id); if (kept?.id === e.id) setKept(null); renderCards(); }
      catch (err) { del.disabled = false; alert("Suppression impossible : " + err.message); }
    });
    box.appendChild(d);
  }
}

// Supprimer son compte (24/12) : Google (ou le mot de passe) est redemandé, puis cartes, liens de partage et compte sont effacés.
let leaving = false;
function askLeave() {
  $("leave-who").textContent = history.currentUser()?.email || "Google";
  $("leave-msg").textContent = ""; $("leave-msg").classList.remove("err");
  const ask = history.deleteAsksPassword();
  $("leave-form").hidden = !ask; $("leave-google").hidden = ask; $("leave-pw").value = "";
  $("ask-leave").showModal();
}
async function onLeave() {
  const box = $("ask-leave"), msg = $("leave-msg"), yes = $("leave-yes"), no = $("leave-no"), uid = ownerId();
  if (leaving) return;
  let begun = false;
  const ask = history.deleteAsksPassword(), password = $("leave-pw").value;
  if (ask && !password) { msg.classList.add("err"); msg.textContent = "Indiquez votre mot de passe."; $("leave-pw").focus(); return; }
  leaving = yes.disabled = no.disabled = true; msg.classList.remove("err"); msg.textContent = ask ? "Vérification du mot de passe…" : "Confirmez votre compte dans la fenêtre de Google.";
  try {
    const done = await history.deleteAccount(() => { begun = true; msg.textContent = "Suppression en cours…"; }, password);
    if (!done) { msg.textContent = "Fenêtre de Google refermée : rien n'a été supprimé."; return; }
    if (kept?.uid === uid) setKept(null);
    countAccount("supprime", ask ? "email" : "google"); box.close();
    tell("Votre compte est supprimé", "Vos cartes en ligne et vos liens de partage sont effacés. Ce qui était gardé dans ce navigateur y reste.");
  } catch (e) {
    msg.classList.add("err");
    msg.textContent = begun ? `La suppression n'est pas terminée : ${e.message} Une partie de vos cartes ou de vos liens a pu être effacée. Recommencez pour finir.` : `Rien n'a été supprimé : ${e.message}`;
  } finally { $("leave-pw").value = ""; leaving = yes.disabled = no.disabled = false; if (!$("mes-cartes").hidden) renderCards(); }
}

async function keepCard() {
  const info = $("preview-info");
  if (!state.route || keeping) return;
  keeping = true; updKeep();
  try {
    const put = await storeCard("Enregistrée");
    if (!put) { info.textContent = "Carte non enregistrée : rien n'a été supprimé."; return; }
    setKept(put.id, put.project); countSave(history.currentUser() ? "compte" : "navigateur");
    info.textContent = (history.currentUser() ? "Carte enregistrée dans votre compte." : "Carte enregistrée dans ce navigateur.")
      + (state.photo.on || slotKeys().length ? " Les photos, elles, restent seulement sur cet appareil." : "");
  } catch (e) { tell("Carte non enregistrée", `${e.message} Votre affiche est toujours là : réessayez dans un instant.`); }
  finally { keeping = false; updKeep(); }
}
// Menu « … » de la barre
function toggleMenu(open) {
  if (open === !$("ed-menu").hidden) return;
  $("ed-menu").hidden = !open; $("btn-more").setAttribute("aria-expanded", open);
}
const openDownload = m => { telecharger.setMode(m); go("telecharger"); };
function onKeep() {
  if (history.currentUser() || history.authStatus() !== "ready") return keepCard();
  $("ask-signin").hidden = false; $("ask-signin").querySelector(".google").focus();
}
function closeAsk() { if ($("ask-signin").hidden) return; $("ask-signin").hidden = true; $("btn-keep").focus(); }
// Connecté : on reprend ce que la personne voulait faire, selon le bloc de connexion utilisé
async function signedIn(el) {
  if (el.closest("#ask-signin")) { closeAsk(); await keepCard(); }
  else if (el.closest("#telecharger")) await makeLink();
}
async function onSignIn(btn) {
  const box = btn.closest(".signin"), msg = box.querySelector("[data-signin-msg]");
  msg.textContent = ""; btn.disabled = true;
  try {
    const how = await history.signIn(); if (!how) return;
    countAccount(how); await signedIn(btn);
  } catch (e) { msg.textContent = "Connexion impossible : " + e.message; }
  finally { btn.disabled = false; }
}

// ================================================================== branchements
function setup() {
  // accueil
  setupHooks();
  document.addEventListener("click", e => { if (e.target.closest("[data-start]")) { e.preventDefault(); startForm(); } });
  for (const id of ["in-from", "in-to"]) $(id).addEventListener("input", () => { if (tried) { tried = ""; renderHome(); } genStatus(""); });
  // quatre infos
  $("form-infos").addEventListener("submit", generate);
  $("btn-road").addEventListener("click", () => { manual.by = "route"; openManual(); });
  $("btn-crow").addEventListener("click", () => { manual.by = "vol"; openManual(); });
  setTravel(travel);
  for (const b of $("in-mode").children) b.addEventListener("click", () => { chooseTravel(b.dataset.mode); b.focus(); });
  for (const b of $("manual-by").children) b.addEventListener("click", () => { chooseManual(b.dataset.by); b.focus(); });
  $("manual-add").addEventListener("click", () => { const el = addStep(); manualMap(); el.focus(); });
  $("manual-places").addEventListener("click", () => openPlaces());
  for (const id of ["in-start", "in-end"]) $(id).addEventListener("change", updateDays);
  for (const id of ["in-from", "in-to"]) $(id).addEventListener("change", detectRoute);
  $("found-choice").addEventListener("change", e => { showFound(detect.routes.find(r => String(r.id) === e.target.value)); $("found-km").textContent = "—"; $("found-km").dataset.km = ""; drawMinimap(null); updateDays(); prepare(e.target.value); });
  // on retape un lieu : le bouton Générer redevient disponible
  for (const id of ["in-from", "in-to"]) $(id).addEventListener("input", () => { if (document.querySelector("#form-infos .found").classList.contains("none")) foundState("idle"); });
  // en-tête plus petit dès qu'on fait défiler la page
  const onScroll = () => document.documentElement.classList.toggle("scrolled", scrollY > 24);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  setupSuggest($("in-from")); setupSuggest($("in-to"));
  setupGpx();
  // éditeur
  for (const [id, , set] of bindings) {
    const el = $(id);
    el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => { set(state, el.value); changed(); });
  }
  $("start-coords").addEventListener("change", e => { state.start.showCoords = e.target.checked; changed(); });
  $("lang").addEventListener("change", e => {
    // la mention du départ suit la langue tant qu'elle n'a pas été personnalisée
    const defaults = Object.values(LANGS).map(l => l.startLabel);
    state.lang = e.target.value;
    if (defaults.includes(state.start.label)) state.start.label = "";   // mention par défaut : pas affichée
    $("start-label").value = state.start.label;
    changed();
  });
  $("text-size").min = TEXT_SIZE.min * 100; $("text-size").max = TEXT_SIZE.max * 100;
  $("text-size").addEventListener("input", e => setTextSize(e.target.value / 100));
  $("text-size-reset").addEventListener("click", () => { setTextSize(1); $("text-size").focus(); });
  $("story").addEventListener("input", e => { state.story = e.target.value === lastModel?.storyAuto ? "" : e.target.value; renderStory(); changed(); });
  $("story").addEventListener("blur", renderStory);
  $("story-more").addEventListener("click", () => { state.storySeed = (+state.storySeed || 0) + 1; changed(); });
  $("story-auto").addEventListener("click", () => { state.story = ""; $("story").value = lastModel?.storyAuto || ""; renderStory(); $("story").focus(); changed(); });
  $("story-file").addEventListener("change", e => { loadStory(e.target.files[0]); e.target.value = ""; });
  $("pair-a").addEventListener("input", e => choosePair(e.target.value, pairColors()[1]));
  $("pair-b").addEventListener("input", e => choosePair(pairColors()[0], e.target.value));
  $("pair-swap").addEventListener("click", () => { const [a, b] = pairColors(); choosePair(b, a); });
  for (const b of $("orient").children) b.addEventListener("click", () => { setOrient(b.dataset.orient); b.focus(); });
  $("turn").addEventListener("change", e => { state.north = !e.target.checked; changed(); });
  $("btn-compare").addEventListener("click", openCompare);
  $("compare-close").addEventListener("click", closeCompare);
  $("compare").addEventListener("click", e => { if (e.target.id === "compare") closeCompare(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeCompare(); });
  $("trait").addEventListener("change", e => { state.trait = e.target.checked; changed(); });
  for (const b of $("vue-seg").children) b.addEventListener("click", () => { state.vue3d = b.dataset.vue === "3d"; renderTrait(); changed(); b.focus(); });
  for (const b of $("mode-seg").children) b.addEventListener("click", () => { changeMode(b.dataset.mode); b.focus(); });
  for (const b of $("link-seg").children) b.addEventListener("click", () => { linkBy(b.dataset.by); b.focus(); });
  $("mono").addEventListener("change", e => { state.mono = e.target.checked; renderSwatches(); renderStyles(); changed(); });
  for (const b of $("tabs").children) b.addEventListener("click", () => selectTab(b.dataset.tab));
  setupDownload();
  $("btn-goto-format").addEventListener("click", () => openDownload("print"));
  $("btn-more").addEventListener("click", () => toggleMenu($("ed-menu").hidden));
  $("ed-menu").addEventListener("click", e => { if (e.target.closest("a,button")) toggleMenu(false); });
  document.addEventListener("pointerdown", e => { if (!$("ed-more").contains(e.target)) toggleMenu(false); });
  $("ed-more").addEventListener("focusout", e => { if (e.relatedTarget && !$("ed-more").contains(e.relatedTarget)) toggleMenu(false); });
  $("ed-more").addEventListener("keydown", e => { if (e.key === "Escape" && !$("ed-menu").hidden) { toggleMenu(false); $("btn-more").focus(); } });
  $("btn-keep").addEventListener("click", onKeep);
  for (const b of document.querySelectorAll("[data-signin]")) b.addEventListener("click", () => onSignIn(b));
  setupMail({ done: (el, how) => { if (how === "connexion") countAccount(how, "email"); return signedIn(el); }, created: () => countAccount("cree", "email") });
  $("ask-local").addEventListener("click", () => { closeAsk(); keepCard(); });
  $("ask-cancel").addEventListener("click", closeAsk);
  $("ask-signin").addEventListener("click", e => { if (e.target.id === "ask-signin") closeAsk(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeAsk(); });
  $("replace-yes").addEventListener("click", () => $("ask-replace").close("ok"));
  $("replace-no").addEventListener("click", () => $("ask-replace").close());
  $("name-form").addEventListener("submit", onRename); $("name-no").addEventListener("click", () => $("ask-name").close());
  // clic sur le voile : la cible est la fenêtre elle-même, mais hors de son cadre
  $("ask-replace").addEventListener("click", e => {
    const r = $("ask-replace").getBoundingClientRect();
    if (e.target.id === "ask-replace" && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $("ask-replace").close();
  });
  window.addEventListener("hashchange", () => $("ask-replace").close());
  $("import-local").querySelector("button").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Ajout en cours…";
    try { const left = await history.importLocal(); if (left) tell("Votre compte est plein", `${left > 1 ? `${left} cartes restent` : "Une carte reste"} seulement dans ce navigateur : votre compte garde ${history.MAX_CARDS} cartes au plus. Supprimez-en pour ajouter les autres.`); } catch (err) { alert("Certaines cartes n'ont pas pu être ajoutées : " + err.message); }
    finally { b.disabled = false; renderCards(); }
  });
  $("btn-stage-add").addEventListener("click", () => { state.stages.push(newStage()); openStage = state.stages.length - 1; renderStages(); });
  $("btn-resplit").addEventListener("click", resplit);
  $("btn-stage-paste").addEventListener("click", () => { $("paste-box").hidden = !$("paste-box").hidden; });
  $("btn-paste-ok").addEventListener("click", pasteStages);
  $("quote-pick").addEventListener("change", pickQuote);
  // dates vides : le calendrier s'ouvre sur aujourd'hui − 15 jours (le dernier jour, sur le premier jour choisi)
  const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const jm15 = () => iso(new Date(Date.now() - 15 * 864e5));
  for (const id of ["in-start", "in-end"]) {
    const el = $(id);
    const prefill = () => { if (!el.value && !el.dataset.ask) { el.value = id === "in-end" && $("in-start").value ? $("in-start").value : jm15(); updateDays(); } };
    el.addEventListener("pointerdown", prefill); el.addEventListener("focus", prefill);
  }
  // sous-titre : vide = automatique ; au premier clic, le texte calculé est proposé pour être retouché
  $("subtitle").addEventListener("focus", e => { if (!e.target.value) e.target.value = e.target.placeholder; });
  $("subtitle").addEventListener("blur", e => { if (e.target.value === e.target.placeholder) { e.target.value = ""; state.subtitle = ""; changed(); } });
  $("btn-region-add").addEventListener("click", () => { state.regions.push({ t: "", lat: null, lon: null }); renderRegions(); });
  $("btn-region-auto").addEventListener("click", async e => {
    if (!state.route?.points?.length) return;
    const b = e.currentTarget, txt = b.textContent; b.disabled = true; b.textContent = "Recherche…";
    try { state.regions = await autoRegions(state.route.points, state.start, state.stages.filter(s => s.lat != null).at(-1)); renderRegions(); changed(); }
    catch (err) { $("preview-info").textContent = err.message; }
    finally { b.disabled = false; b.textContent = txt; }
  });
  $("btn-save").addEventListener("click", saveProject);
  $("preview").addEventListener("click", onPreviewClick);
  setupPhoto();
  $("btn-undo").addEventListener("click", doUndo);
  $("btn-redo").addEventListener("click", doRedo);
  document.addEventListener("keydown", e => {
    if ($("editeur").hidden || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" && e.key.toLowerCase() !== "y") return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;   // annulation native dans les champs
    e.preventDefault();
    (e.key.toLowerCase() === "y" || e.shiftKey) ? doRedo() : doUndo();
  });
  $("btn-share").addEventListener("click", () => openDownload("share"));
  $("share-link").addEventListener("focus", e => e.target.select());
  $("link-make").addEventListener("click", makeLink); $("link-copy").addEventListener("click", copyLink);
  $("tell-ok").addEventListener("click", () => $("tell").close());
  for (const [id, v] of [["room-yes", "ok"], ["room-skip", "skip"], ["room-no", ""]]) $(id).addEventListener("click", () => $("ask-room").close(v));
  window.addEventListener("hashchange", () => $("ask-room").close());
  $("account-del").querySelector("button").addEventListener("click", askLeave);
  $("leave-form").addEventListener("submit", e => { e.preventDefault(); onLeave(); });
  $("leave-yes").addEventListener("click", onLeave); $("leave-no").addEventListener("click", () => $("ask-leave").close());
  $("ask-leave").addEventListener("cancel", e => { if (leaving) e.preventDefault(); });
  window.addEventListener("hashchange", () => { if (!leaving) $("ask-leave").close(); });
  $("btn-dup").addEventListener("click", onDuplicate);
  $("btn-zoom").addEventListener("click", () => { if (lastPage) zoom.open($("preview")); });
  $("btn-wall").addEventListener("click", openWall);
  $("wall-close").addEventListener("click", closeWall);
  $("wall-keep").addEventListener("click", () => { state.format = wallFormat; state.sized = true; state.dpi = formatOf(wallFormat).dpi; closeWall(); changed(); });
  addEventListener("resize", () => { if (!$("wall").hidden) drawWall(); });
  $("wall").addEventListener("click", e => { if (e.target.id === "wall") closeWall(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("wall").hidden) closeWall(); });
  for (const b of $("wall-frame").children) b.addEventListener("click", () => { wallFrame = b.dataset.frame; drawWall(); });
  // hauteur de la barre de l'éditeur, pour coller les onglets juste en dessous (téléphone)
  const barH = () => document.documentElement.style.setProperty("--edbar", ($("editeur").querySelector(".ed-bar").offsetHeight || 60) + "px");
  window.addEventListener("resize", () => { schedulePreview(); barH(); });
  window.addEventListener("hashchange", () => setTimeout(barH, 0)); setTimeout(barH, 0);
}

setup(); setupCounters(); countVisit();
(async () => {
  await loadStoredPhoto();
  history.onChange(() => { renderAccounts(); updKeep(); if (!$("telecharger").hidden) renderLink(); if (!$("mes-cartes").hidden) renderCards(); if (!$("compteurs").hidden) renderCounters(); if (!$("avis-recus").hidden) renderReviews(); });
  renderAccounts();
  // le compte n'est pas utile à l'accueil : il attend que la page soit affichée (show() et l'ouverture d'un lien n'attendent pas)
  if (document.readyState === "complete") startAccount(); else addEventListener("load", startAccount, { once: true });
  let p = null;
  try { p = JSON.parse(localStorage.getItem(STORE)); } catch { p = null; }
  let k = null;
  try { k = JSON.parse(localStorage.getItem(KEEP)); } catch { k = null; }
  if (p && p.route) {
    try { await applyProject(p); if (k?.id) { kept = { id: k.id, uid: k.uid, json: k.ok ? stamp() : "" }; storeKept(); updKeep(); } }
    catch { state = blank(); }
  }
  route();
})();
