// Interface : formulaire, aperçu basse définition, export haute définition.

import { FORMATS, PALETTES, DEFAULTS, DESIGN } from "./config.js";
import { parseGpx, mergeTracks } from "./gpx.js";
import { searchRoutes, fetchRoute, fetchRouteElevation, fillElevationOpenMeteo, geocode } from "./sources.js";
import { buildModel } from "./model.js";
import { renderPoster, designToLatLon, loadFonts } from "./poster.js";
import * as history from "./history.js";

const $ = id => document.getElementById(id);
const STORE = "mytrack:projet";

// ------------------------------------------------------------------ état
const blank = () => ({
  version: 1,
  route: null,
  start: { name: "", lat: null, lon: null, label: DEFAULTS.startLabel, showCoords: true },
  startDate: "",
  stages: [],
  title: "", subtitle: DEFAULTS.subtitle, participants: "", datesText: "",
  quote: { text: "", author: "", icon: "" },
  overrides: { distance: "", dplus: "", days: "", top: "" },
  palette: "orange", map: { zoom: 1, dx: 0, dy: 0 }, regions: [], attribution: "",
  format: "A3", output: "jpg", dpi: 300,
});
let state = blank();

function projectCopy() {
  const copy = structuredClone(state);
  if (copy.route?.source === "wmt") delete copy.route.points;   // retéléchargé à l'ouverture
  return copy;
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(projectCopy())); } catch { /* quota : on ignore */ }
}

// ------------------------------------------------------------------ formulaire ↔ état
const bindings = [
  ["start-name", s => s.start.name, (s, v) => { s.start.name = v; }],
  ["start-label", s => s.start.label, (s, v) => { s.start.label = v; }],
  ["start-date", s => s.startDate, (s, v) => { s.startDate = v; }],
  ["title", s => s.title, (s, v) => { s.title = v; }],
  ["subtitle", s => s.subtitle, (s, v) => { s.subtitle = v; }],
  ["participants", s => s.participants, (s, v) => { s.participants = v; }],
  ["dates-text", s => s.datesText, (s, v) => { s.datesText = v; }],
  ["quote-text", s => s.quote.text, (s, v) => { s.quote.text = v; }],
  ["quote-author", s => s.quote.author, (s, v) => { s.quote.author = v; }],
  ["quote-icon", s => s.quote.icon, (s, v) => { s.quote.icon = v; }],
  ["ov-distance", s => s.overrides.distance, (s, v) => { s.overrides.distance = v; }],
  ["ov-dplus", s => s.overrides.dplus, (s, v) => { s.overrides.dplus = v; }],
  ["ov-days", s => s.overrides.days, (s, v) => { s.overrides.days = v; }],
  ["ov-top", s => s.overrides.top, (s, v) => { s.overrides.top = v; }],
  ["palette", s => s.palette, (s, v) => { s.palette = v; }],
  ["map-zoom", s => Math.round((s.map.zoom || 1) * 100), (s, v) => { s.map.zoom = v / 100; }],
  ["map-dx", s => s.map.dx || 0, (s, v) => { s.map.dx = +v; }],
  ["map-dy", s => s.map.dy || 0, (s, v) => { s.map.dy = +v; }],
  ["attribution", s => s.attribution, (s, v) => { s.attribution = v; }],
  ["format", s => s.format, (s, v) => { s.format = v; s.dpi = FORMATS[v].dpi; $("dpi").value = s.dpi; }],
  ["output", s => s.output, (s, v) => { s.output = v; }],
  ["dpi", s => String(s.dpi), (s, v) => { s.dpi = +v; }],
];

function fillForm() {
  for (const [id, get] of bindings) $(id).value = get(state) ?? "";
  $("start-coords").checked = state.start.showCoords !== false;
  $("zoom-out").textContent = Math.round((state.map.zoom || 1) * 100) + " %";
  renderStages();
  renderRegions();
  routeStatus();
}

function setup() {
  $("palette").innerHTML = Object.entries(PALETTES).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join("");
  $("format").innerHTML = Object.entries(FORMATS).map(([k, f]) => `<option value="${k}">${f.label}</option>`).join("");
  for (const [id, , set] of bindings) {
    const el = $(id);
    const ev = el.tagName === "SELECT" || el.type === "date" ? "change" : "input";
    el.addEventListener(ev, () => {
      set(state, el.value);
      if (id === "map-zoom") $("zoom-out").textContent = el.value + " %";
      changed();
    });
  }
  $("start-coords").addEventListener("change", e => { state.start.showCoords = e.target.checked; changed(); });
  $("start-name").addEventListener("change", () => locateStart());
  $("btn-start-geo").addEventListener("click", () => locateStart());
  $("btn-route-search").addEventListener("click", doSearch);
  $("route-q").addEventListener("keydown", e => { if (e.key === "Enter") doSearch(); });
  $("btn-route-load").addEventListener("click", () => loadRoute(+$("route-results").value));
  $("route-results").addEventListener("dblclick", () => loadRoute(+$("route-results").value));
  $("file-gpx").addEventListener("change", e => importGpx([...e.target.files]));
  $("btn-stage-add").addEventListener("click", () => { state.stages.push(newStage()); renderStages(); changed(); });
  $("btn-stage-geo").addEventListener("click", () => locateStages(true));
  $("btn-stage-paste").addEventListener("click", () => { $("paste-box").hidden = !$("paste-box").hidden; });
  $("btn-paste-ok").addEventListener("click", pasteStages);
  $("btn-region-add").addEventListener("click", () => { state.regions.push({ t: "", lat: null, lon: null }); renderRegions(); });
  $("btn-export").addEventListener("click", exportHD);
  $("btn-new").addEventListener("click", () => { if (confirm("Effacer l'affiche en cours ?")) { state = blank(); fillForm(); changed(); } });
  $("btn-save").addEventListener("click", saveProject);
  $("file-project").addEventListener("change", e => e.target.files[0] && openProject(e.target.files[0]));
  $("preview").addEventListener("click", onPreviewClick);
  window.addEventListener("resize", () => schedulePreview());
}

let saveTimer;
function changed() {
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 500);
  schedulePreview();
}

// ------------------------------------------------------------------ itinéraire
function status(id, text, err = false) { const el = $(id); el.textContent = text; el.classList.toggle("err", err); }
function routeStatus() {
  const r = state.route;
  if (!r) return status("route-status", "Aucun itinéraire choisi.");
  const n = r.points?.length || 0;
  status("route-status", `${r.source === "gpx" ? "GPX" : "Itinéraire"} : ${r.name || "sans nom"}${n ? ` (${n.toLocaleString("fr-FR")} points)` : ""}`);
}

async function doSearch() {
  const q = $("route-q").value.trim(); if (!q) return;
  status("route-status", "Recherche…");
  try {
    const res = await searchRoutes(q);
    const sel = $("route-results");
    sel.innerHTML = res.map(r => `<option value="${r.id}">${esc(r.ref ? r.ref + " · " : "")}${esc(r.name)}${r.itinerary ? " — " + esc(r.itinerary) : ""}</option>`).join("");
    sel.hidden = $("btn-route-load").hidden = !res.length;
    if (res.length) sel.selectedIndex = 0;
    status("route-status", res.length ? `${res.length} résultat(s). Choisissez l'itinéraire complet plutôt qu'un tronçon.` : "Aucun résultat. Essayez « GR 70 » ou le nom du chemin.");
  } catch (e) { status("route-status", e.message, true); }
}

async function loadRoute(id) {
  if (!id) return;
  status("route-status", "Téléchargement du tracé…");
  try {
    const r = await fetchRoute(id);
    status("route-status", "Téléchargement des altitudes…");
    let cover = 0;
    try { cover = await fetchRouteElevation(id, r); } catch { cover = 0; }
    if (cover < 0.9) {
      r.points.forEach(p => { p[2] = null; });
      await fillElevationOpenMeteo(r.points, (a, b) => status("route-status", `Altitudes ${a}/${b}…`));
    }
    state.route = { source: "wmt", id, name: [r.ref, r.name].filter(Boolean).join(" · "), itinerary: r.itinerary,
      points: r.points.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]) };
    if (!state.title) state.title = suggestTitle(r);
    $("route-results").hidden = $("btn-route-load").hidden = true;
    fillForm(); changed();
  } catch (e) { status("route-status", e.message, true); }
}
function suggestTitle(r) {
  const ref = (r.ref || "").replace(/^GR\s*/i, "GR®");
  return [ref, r.name && !/part/i.test(r.name) ? r.name : ""].filter(Boolean).join(" : ");
}

async function importGpx(files) {
  if (!files.length) return;
  try {
    files.sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
    const parsed = [];
    for (const f of files) parsed.push(parseGpx(await f.text()));
    const { track, endKm } = mergeTracks(parsed);
    const pts = track.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
    if (pts.filter(p => p[2] != null).length < pts.length * 0.5) {
      pts.forEach(p => { p[2] = null; });
      await fillElevationOpenMeteo(pts, (a, b) => status("route-status", `Altitudes ${a}/${b}…`));
      pts.forEach(p => { if (p[2] != null) p[2] = Math.round(p[2]); });
    }
    state.route = { source: "gpx", name: parsed.map(p => p.name).filter(Boolean)[0] || files[0].name, points: pts };
    // plusieurs fichiers : une étape par fichier, placée à la fin de chaque fichier
    if (files.length > 1) {
      state.stages = endKm.map((km, i) => {
        const p = track.reduce((a, b) => Math.abs(b[3] - km) < Math.abs(a[3] - km) ? b : a);
        return { ...newStage(), name: parsed[i].name || files[i].name.replace(/\.gpx$/i, ""), lat: p[0], lon: p[1], found: "fin du fichier GPX" };
      });
    }
    if (!state.start.name) { state.start.lat = pts[0][0]; state.start.lon = pts[0][1]; }
    fillForm(); changed();
  } catch (e) { status("route-status", e.message, true); }
}

// ------------------------------------------------------------------ localisation des villes
function routeBBox() {
  const pts = state.route?.points; if (!pts?.length) return null;
  let a = 90, b = 180, c = -90, d = -180;
  for (const p of pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
  const m = 0.08;
  return [a - m, b - m, c + m, d + m];
}
function distToRoute(lat, lon) {
  const pts = state.route?.points; if (!pts) return 0;
  const cos = Math.cos(lat * Math.PI / 180); let best = Infinity;
  const step = Math.max(1, Math.floor(pts.length / 4000));
  for (let i = 0; i < pts.length; i += step) best = Math.min(best, (pts[i][0] - lat) ** 2 + ((pts[i][1] - lon) * cos) ** 2);
  return Math.sqrt(best) * 111.2;
}
async function findPlace(name) {
  let res = await geocode(name, routeBBox());
  if (!res.length) res = await geocode(name, null);
  if (!res.length) return null;
  return res.map(r => ({ ...r, d: distToRoute(r.lat, r.lon) })).sort((a, b) => a.d - b.d)[0];
}
async function locateStart() {
  const name = state.start.name.trim(); if (!name) return;
  status("start-status", "Recherche du lieu…");
  try {
    const p = await findPlace(name);
    if (!p) return status("start-status", "Lieu introuvable. Essayez avec le nom de la commune.", true);
    Object.assign(state.start, { lat: p.lat, lon: p.lon });
    status("start-status", `Trouvé : ${p.display}${state.route ? ` (à ${p.d.toFixed(1).replace(".", ",")} km du tracé)` : ""}`);
    changed();
  } catch (e) { status("start-status", e.message, true); }
}
async function locateStages(all = false) {
  const todo = state.stages.filter(s => s.name.trim() && (all || s.lat == null));
  for (let i = 0; i < todo.length; i++) {
    const s = todo[i];
    status("stages-status", `Localisation ${i + 1}/${todo.length} : ${s.name}…`);
    try {
      const p = await findPlace(s.name.trim());
      if (p) Object.assign(s, { lat: p.lat, lon: p.lon, found: p.display });
      else Object.assign(s, { lat: null, lon: null, found: "introuvable" });
    } catch (e) { s.found = e.message; }
    renderStages(); changed();
  }
  status("stages-status", todo.length ? "Étapes localisées. Survolez une ville pour voir le lieu retenu." : "");
}

// ------------------------------------------------------------------ étapes
const newStage = () => ({ name: "", km: "", date: "", side: "auto", dy: 0, lat: null, lon: null, found: "" });
function renderStages() {
  const tb = $("stages-body");
  tb.innerHTML = "";
  state.stages.forEach((s, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${i + 1}</td>
      <td class="${s.lat != null ? "ok" : s.name ? "ko" : ""}"><input class="name" title="${esc(s.found || "")}"></td>
      <td class="c-km"><input class="km" inputmode="decimal"></td>
      <td class="c-date"><input class="date" type="date"></td>
      <td class="c-side"><select class="side"><option value="auto">auto</option><option value="L">G</option><option value="R">D</option></select></td>
      <td class="c-dy"><input class="dy" type="number" step="5"></td>
      <td><button type="button" class="del" title="Supprimer">×</button></td>`;
    const q = c => tr.querySelector(c);
    q(".name").value = s.name; q(".km").value = s.km ?? ""; q(".date").value = s.date || "";
    q(".side").value = s.side || "auto"; q(".dy").value = s.dy || 0;
    q(".name").addEventListener("input", e => { s.name = e.target.value; });
    q(".name").addEventListener("change", () => { s.lat = s.lon = null; s.found = ""; locateStages(); });
    q(".km").addEventListener("input", e => { s.km = e.target.value; changed(); });
    q(".date").addEventListener("change", e => { s.date = e.target.value; changed(); });
    q(".side").addEventListener("change", e => { s.side = e.target.value; changed(); });
    q(".dy").addEventListener("input", e => { s.dy = +e.target.value || 0; changed(); });
    q(".del").addEventListener("click", () => { state.stages.splice(i, 1); renderStages(); changed(); });
    tb.appendChild(tr);
  });
}
function updateKmPlaceholders(model) {
  const rows = [...$("stages-body").children];
  let j = 0;
  state.stages.forEach((s, i) => {
    if (s.lat == null) return;
    const st = model.stops?.[j++]; const inp = rows[i]?.querySelector(".km");
    if (st && inp) inp.placeholder = st.computed.toFixed(1).replace(".", ",");
  });
  const st = model.stats || [];
  const calc = (id, v) => { $(id).placeholder = v || ""; };
  if (!model.empty) {
    const tmp = buildModel({ ...state, overrides: {} });
    calc("ov-distance", tmp.stats[0].v); calc("ov-dplus", tmp.stats[1].v); calc("ov-days", tmp.stats[2].v); calc("ov-top", tmp.stats[3].v);
    $("dates-text").placeholder = buildModel({ ...state, datesText: "" }).datesText;
  }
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
  $("paste-box").hidden = true;
  renderStages(); changed(); locateStages();
}
function toIsoDate(t) {
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = t.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return "";
}

// ------------------------------------------------------------------ régions
let placing = null;
function renderRegions() {
  const box = $("regions"); box.innerHTML = "";
  state.regions.forEach((r, i) => {
    const d = document.createElement("div"); d.className = "region";
    d.innerHTML = `<input placeholder="ex. CÉVENNES"><button type="button" class="pl">${r.lat == null ? "Placer" : "Déplacer"}</button><button type="button" class="del">×</button>`;
    d.querySelector("input").value = r.t;
    d.querySelector("input").addEventListener("input", e => { r.t = e.target.value; changed(); });
    d.querySelector(".pl").addEventListener("click", () => { placing = r; $("preview").classList.add("placing"); $("preview-info").textContent = "Cliquez sur la carte à l'endroit du nom."; });
    d.querySelector(".del").addEventListener("click", () => { state.regions.splice(i, 1); renderRegions(); changed(); });
    box.appendChild(d);
  });
}
function onPreviewClick(e) {
  if (!placing || !lastPage || !lastModel || lastModel.empty) return;
  const c = $("preview"), rect = c.getBoundingClientRect();
  const px = (e.clientX - rect.left) * c.width / rect.width, py = (e.clientY - rect.top) * c.height / rect.height;
  const { x, y, k } = lastPage.poster;
  const [lat, lon] = designToLatLon(lastModel, (px - x) / k, (py - y) / k);
  Object.assign(placing, { lat, lon });
  placing = null; $("preview").classList.remove("placing"); $("preview-info").textContent = "";
  renderRegions(); changed();
}

// ------------------------------------------------------------------ mise en page d'un format
export function pageLayout(formatKey, pxPerMm) {
  const f = FORMATS[formatKey] || FORMATS.A3;
  const kmm = Math.min((f.w - 2 * f.margin) / DESIGN.mmWidth, (f.h - 2 * f.margin) / DESIGN.mmHeight);
  const pw = DESIGN.mmWidth * kmm, ph = DESIGN.mmHeight * kmm;
  return {
    wMm: f.w, hMm: f.h,
    wPx: Math.round(f.w * pxPerMm), hPx: Math.round(f.h * pxPerMm),
    poster: { x: (f.w - pw) / 2 * pxPerMm, y: (f.h - ph) / 2 * pxPerMm, k: pw * pxPerMm / DESIGN.width },
  };
}

// ------------------------------------------------------------------ aperçu
let previewTimer, renderId = 0, lastPage = null, lastModel = null;
function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(renderPreview, 350); }

async function renderPreview() {
  const id = ++renderId;
  const model = buildModel(state);
  $("warnings").innerHTML = model.warnings.map(w => `<div>${esc(w)}</div>`).join("");
  updateKmPlaceholders(model);
  const c = $("preview");
  if (model.empty) { lastModel = null; const ctx = c.getContext("2d"); c.width = 707; c.height = 1000; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 707, 1000); return; }
  const wrap = c.parentElement;
  const f = FORMATS[state.format] || FORMATS.A3;
  const cssW = Math.min(wrap.clientWidth || 700, 900);
  const pxPerMm = cssW * Math.min(window.devicePixelRatio || 1, 2) / f.w;
  const page = pageLayout(state.format, pxPerMm);
  const off = document.createElement("canvas");
  $("preview-busy").hidden = false;
  try {
    const info = await renderPoster(off, model, page, { onProgress: (a, b) => { $("preview-busy").textContent = `Chargement de la carte… ${a}/${b}`; } });
    if (id !== renderId) return;
    c.width = off.width; c.height = off.height;
    c.getContext("2d").drawImage(off, 0, 0);
    wrap.style.aspectRatio = `${f.w} / ${f.h}`;
    lastPage = page; lastModel = model;
    if (!placing) $("preview-info").textContent = `Aperçu basse définition · ${f.label}` + (info.missingTiles ? ` · ${info.missingTiles} morceau(x) de carte non chargé(s)` : "");
  } catch (e) {
    if (id === renderId) $("preview-info").textContent = "Erreur d'aperçu : " + e.message;
  } finally { if (id === renderId) $("preview-busy").hidden = true; }
}

// ------------------------------------------------------------------ export HD
async function exportHD() {
  const model = buildModel(state);
  if (model.empty) return status("export-status", "Choisissez d'abord un itinéraire.", true);
  const btn = $("btn-export"); btn.disabled = true;
  const f = FORMATS[state.format], dpi = +state.dpi || f.dpi;
  const page = pageLayout(state.format, dpi / 25.4);
  status("export-status", `Préparation ${page.wPx} × ${page.hPx} px…`);
  try {
    const canvas = document.createElement("canvas");
    const info = await renderPoster(canvas, model, page, { onProgress: (a, b) => status("export-status", `Carte haute définition : ${a}/${b} morceaux…`) });
    status("export-status", "Compression de l'image…");
    const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.92));
    if (!blob) throw new Error("Image trop grande pour ce navigateur : choisissez une résolution plus basse ou utilisez un ordinateur.");
    const jpg = setJpegDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
    const name = fileName(dpi);
    let file;
    if (state.output === "pdf") {
      status("export-status", "Création du PDF…");
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [f.w, f.h], compress: true });
      pdf.setProperties({ title: `${model.title} — ${model.participants} — ${f.label}`, creator: "MyTrack" });
      pdf.addImage(jpg, "JPEG", 0, 0, f.w, f.h, undefined, "NONE");
      file = { blob: pdf.output("blob"), name: name + ".pdf" };
    } else file = { blob: new Blob([jpg], { type: "image/jpeg" }), name: name + ".jpg" };
    download(file.blob, file.name);
    try {
      await history.addEntry({ title: model.title, participants: model.participants, dates: model.datesText,
        format: f.label, output: state.output, dpi, size: `${page.wPx} × ${page.hPx} px`,
        fileName: file.name, project: projectCopy() });
      renderHistory();
    } catch (e) { console.warn("Historique non enregistré", e); }
    status("export-status", `Fichier créé : ${page.wPx} × ${page.hPx} px à ${dpi} dpi` + (info.missingTiles ? ` (attention : ${info.missingTiles} morceau(x) de carte manquant(s), réessayez)` : "."), !!info.missingTiles);
  } catch (e) { status("export-status", e.message, true); }
  finally { btn.disabled = false; }
}
function setJpegDpi(b, dpi) {
  // en-tête JFIF : unités = dpi, densité X et Y
  if (b[2] === 0xFF && b[3] === 0xE0 && b[6] === 0x4A && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46) {
    b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 255; b[16] = dpi >> 8; b[17] = dpi & 255;
  }
  return b;
}
const slug = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/®/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
function fileName(dpi) {
  const t = slug(state.title.split(":")[0]) || "affiche";
  return [t, slug(state.participants), state.format, dpi + "dpi"].filter(Boolean).join("-");
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ------------------------------------------------------------------ projets
function saveProject() {
  const blob = new Blob([JSON.stringify(state)], { type: "application/json" });
  download(blob, (slug(state.title.split(":")[0]) || "affiche") + "-" + (slug(state.participants) || "projet") + ".mytrack.json");
}
async function openProject(file) {
  try { await applyProject(JSON.parse(await file.text())); }
  catch (e) { alert("Projet illisible : " + e.message); }
}
async function applyProject(p) {
  state = Object.assign(blank(), p);
  for (const k of ["start", "quote", "overrides", "map"]) state[k] = Object.assign(blank()[k], p[k] || {});
  state.stages = (p.stages || []).map(s => Object.assign(newStage(), s));
  fillForm(); changed();
  if (state.route && !state.route.points?.length && state.route.id) await loadRoute(state.route.id);
}

// ------------------------------------------------------------------ historique
function renderAccount() {
  const box = $("account");
  if (!history.cloudAvailable()) { box.innerHTML = `<p class="hint">Historique gardé dans ce navigateur uniquement.</p>`; return; }
  const u = history.currentUser();
  box.innerHTML = u
    ? `<p class="hint">Historique personnel de <b></b>, retrouvé sur tous vos appareils. <button type="button" id="btn-signout">Se déconnecter</button></p>`
    : `<p class="hint">Connectez-vous pour retrouver votre historique sur tous vos appareils. Sans connexion, il reste dans ce navigateur.</p><button type="button" id="btn-signin">Se connecter avec Google</button>`;
  if (u) { box.querySelector("b").textContent = u.displayName || u.email || "vous"; $("btn-signout").addEventListener("click", () => history.signOut()); }
  else $("btn-signin").addEventListener("click", () => history.signIn().catch(e => alert("Connexion impossible : " + e.message)));
}
async function renderHistory() {
  const box = $("history");
  let items = [];
  try { items = await history.list(); } catch (e) { box.innerHTML = `<p class="hint">Historique indisponible : ${esc(e.message)}</p>`; return; }
  if (!items.length) { box.innerHTML = `<p class="hint">Aucune affiche téléchargée pour l'instant.</p>`; return; }
  box.innerHTML = "";
  for (const e of items) {
    const d = document.createElement("div"); d.className = "item";
    const when = new Date(e.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
    d.innerHTML = `<div class="meta"><b></b><br><span></span></div>
      <div class="actions"><button type="button" class="open">Rouvrir</button><button type="button" class="del">Supprimer</button></div>`;
    d.querySelector("b").textContent = [e.title, e.participants].filter(Boolean).join(" · ");
    d.querySelector("span").textContent = `${when} · ${e.format} · ${String(e.output).toUpperCase()} ${e.dpi} dpi`;
    d.querySelector(".open").addEventListener("click", async () => {
      if (confirm("Remplacer l'affiche en cours par celle-ci ?")) await applyProject(history.projectOf(e));
    });
    d.querySelector(".del").addEventListener("click", async () => { if (confirm("Supprimer cette entrée de l'historique ?")) { await history.remove(e.id); renderHistory(); } });
    box.appendChild(d);
  }
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ------------------------------------------------------------------ démarrage
setup();
(async () => {
  loadFonts();
  history.onChange(() => { renderAccount(); renderHistory(); });
  renderAccount(); renderHistory();
  history.init().catch(e => { $("account").innerHTML = `<p class="hint">Connexion indisponible : ${esc(e.message)}</p>`; });
  const saved = localStorage.getItem(STORE);
  let p = null;
  try { p = saved ? JSON.parse(saved) : null; } catch { p = null; }
  if (!p) { try { p = await (await fetch("exemples/gr70-stevenson.json")).json(); } catch { p = null; } }
  if (p) await applyProject(p); else { fillForm(); changed(); }
})();
