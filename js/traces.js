// Assemblage de plusieurs traces GPX : ordre, jours, vides, étapes. Calculs seuls, sans réseau.
// Une trace : { id, name, file, time (ISO ou null), day ("2026-06-03" ou ""), points, km }
import { distKm, withKm, GAP } from "./gpx.js";

export const GAP_KM = 0.5;    // en dessous, deux traces se touchent
const JOIN_KM = 20;           // au-delà, un vide est plutôt un transfert (train, voiture) : laissé vide au départ
const MAX_POINTS = 40000;     // au-delà, l'affiche ne tient plus dans la mémoire du navigateur

const pad = n => String(n).padStart(2, "0");
// Jour local de la sortie. Les GPX donnent l'heure universelle ; loin de chez soi, le fuseau vient de la longitude.
export function dayOf(time, lon) {
  if (!time) return "";
  const t = new Date(time), here = -t.getTimezoneOffset(), there = Math.round(lon / 15) * 60;
  const d = new Date(+t + (Math.abs(here - there) > 180 ? there : here) * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
let nextId = 1;
export function toPiece(part, file) {
  const track = withKm(part.points);
  if (track.length < 2) return null;
  const points = track.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
  return { id: "t" + nextId++, name: part.name || file.replace(/\.gpx$/i, ""), file, time: part.time, day: dayOf(part.time, points[0][1]), points, km: track.at(-1)[3] };
}
const last = t => t.points.at(-1), first = t => t.points[0];
// Le même fichier choisi deux fois
export const same = (a, b) => a.time === b.time && a.points.length === b.points.length && String(first(a)) === String(first(b)) && String(last(a)) === String(last(b));

const jumps = L => L.reduce((s, t, i) => i ? s + distKm(last(L[i - 1]), first(t)) : 0, 0);
export const byDate = L => [...L].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
// Ordre proposé → { list, how: "date" | "proche" | "nom" }
export function sortPieces(list) {
  if (list.every(t => t.time)) return { list: byDate(list), how: "date" };
  const named = [...list].sort((a, b) => a.file.localeCompare(b.file, "fr", { numeric: true }));
  // sans date : l'ordre des noms, sauf si un autre ordre met bien mieux les traces bout à bout
  let best = named, bd = jumps(named);
  for (const s of named) {
    const L = [s], rest = new Set(named); rest.delete(s);
    while (rest.size) {
      let n = null, d = Infinity;
      for (const t of rest) { const x = distKm(last(L.at(-1)), first(t)); if (x < d) { d = x; n = t; } }
      L.push(n); rest.delete(n);
    }
    const d = jumps(L);
    if (d < bd - 0.001) { bd = d; best = L; }
  }
  return best !== named && bd < jumps(named) / 2 ? { list: best, how: "proche" } : { list: named, how: "nom" };
}
export const outOfOrder = L => L.every(t => t.time) && L.some((t, i) => i && Date.parse(L[i - 1].time) > Date.parse(t.time));

const key = (a, b) => a.id + "-" + b.id;
// Raccord avant chaque trace : null pour la première, sinon { key, km, gap, join }
export function links(L, choices = {}) {
  return L.map((t, i) => {
    if (!i) return null;
    const k = key(L[i - 1], t), km = distKm(last(L[i - 1]), first(t));
    return { key: k, km, gap: km >= GAP_KM, join: km < GAP_KM || (choices[k] ?? km < JOIN_KM) };
  });
}
// Numéro d'étape de chaque trace. mode : "jour" | "sortie" | "trait"
export function stageNumbers(L, mode) {
  let n = 0;
  return L.map((t, i) => {
    if (mode === "trait") return 1;
    if (!i || mode === "sortie" || !t.day || t.day !== L[i - 1].day) n++;
    return n;
  });
}
const addDays = (day, n) => { const [y, m, d] = day.split("-").map(Number), x = new Date(Date.UTC(y, m - 1, d + n)); return x.toISOString().slice(0, 10); };

// Trace allégée quand il y a trop de points : on enlève ceux qui s'écartent de moins de `tol` mètres (Douglas-Peucker,
// altitude comprise)
function simplify(pts, tol) {
  const c = Math.cos(pts[0][0] * Math.PI / 180), X = pts.map(p => [p[1] * 111320 * c, p[0] * 111195, (p[2] ?? 0) / 2]);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const todo = [[0, pts.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), A = X[a], u = X[b].map((v, k) => v - A[k]), uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2;
    let far = -1, fd = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const v = X[i].map((w, k) => w - A[k]), t = uu ? Math.max(0, Math.min(1, (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / uu)) : 0;
      const d = (v[0] - t * u[0]) ** 2 + (v[1] - t * u[1]) ** 2 + (v[2] - t * u[2]) ** 2;
      if (d > fd) { fd = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; todo.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Tout mettre bout à bout → { points, stages: [{ lat, lon, atKm, date, piece, restAfter }], start, startDate, km }
// `piece` : la dernière trace de l'étape, celle dont l'arrivée donne son nom
export function assemble(L, { mode = "jour", choices = {} } = {}) {
  const J = links(L, choices), N = stageNumbers(L, mode);
  let parts = L.map(t => t.points);
  for (let tol = 1; tol <= 64 && parts.reduce((s, p) => s + p.length, 0) > MAX_POINTS; tol *= 2) parts = L.map(t => simplify(t.points, tol));
  const points = [], stages = [];
  parts.forEach((pts, i) => {
    pts.forEach((p, k) => points.push(!k && i && !J[i].join ? [p[0], p[1], p[2], GAP] : [p[0], p[1], p[2]]));
    if (i === L.length - 1 || N[i + 1] !== N[i]) stages.push({ lat: pts.at(-1)[0], lon: pts.at(-1)[1], day: L[i].day, piece: L[i], restAfter: false, n: points.length });
  });
  const track = withKm(points), kms = [0];   // km de chaque étape, comptés comme sur l'affiche
  points.forEach((p, i) => { if (i) kms.push(kms[i - 1] + (p[3] === GAP ? 0 : distKm(points[i - 1], p))); });
  for (const s of stages) { s.atKm = +kms[s.n - 1].toFixed(2); delete s.n; }
  const startDate = L[0]?.day || "";
  // une date n'est écrite que si elle ne suit pas simplement la veille ; un seul jour sauté = un jour de repos
  let next = startDate;
  for (const [i, s] of stages.entries()) {
    const prev = stages[i - 1];
    if (prev && s.day && prev.day && s.day === addDays(prev.day, 2)) { prev.restAfter = true; next = s.day; }
    s.date = s.day && s.day !== next ? s.day : "";
    if (s.day || next) next = addDays(s.day || next, 1);
  }
  return { points, stages, start: points[0], startDate, km: track.at(-1)?.[3] || 0 };
}

// Village le plus proche d'un bout de trace : une ville compte de plus loin qu'un hameau
const REACH = { city: 6, town: 4, village: 2.5, hamlet: 1 };
export function placeNear([lat, lon], places) {
  let best = null, bs = 1;
  for (const p of places) {
    const s = distKm([lat, lon], [p.lat, p.lon]) / (REACH[p.type] || 1);
    if (s < bs) { bs = s; best = p; }
  }
  return best;
}
