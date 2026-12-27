// Génération automatique d'une première version à partir de quatre infos :
// premier jour, dernier jour, départ, arrivée.

import { routeBetween, geocode, routesNear, fetchRoute, fetchRouteElevation, fetchElevationRaw, fillElevationOpenMeteo, interpolateElevation, placesAlong, spotsAlong, regionsAt, searchRoutes } from "./sources.js";
import { withKm, distKm } from "./gpx.js";

const TOWNS = ["city", "town", "village", "municipality", "administrative"];
const GROUP_RANK = { INT: 0, NAT: 1, REG: 2, LOC: 3 };

export function nearest(track, lat, lon) {
  let best = 0, bd = Infinity;
  const c = Math.cos(lat * Math.PI / 180);
  for (let i = 0; i < track.length; i++) {
    const d = (track[i][0] - lat) ** 2 + ((track[i][1] - lon) * c) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, km: Math.sqrt(bd) * 111.2 };
}

// Faut-il prolonger jusqu'au bout du chemin ? Oui si le lieu est à l'écart du tracé et que le chemin finit tout près
// (Saint-Jacques : la commune est repérée à 2 km du Francés, qui finit à la cathédrale). Un lieu posé sur le chemin
// reste où il est : un hameau 4 km après le bout du chemin compterait sinon 4 km jamais marchés.
export function goesToEnd(points, end, p) {
  const d = distKm(end, [p.lat, p.lon]);
  if (d >= 5) return false;
  const off = nearest(points, p.lat, p.lon).km;
  return off > 1 || (off > 0.3 && d < 1);
}

// `picked` : lieu choisi dans les suggestions pendant la saisie (coordonnées déjà connues, aucun appel)
export async function findPlace(name, picked) {
  if (picked && picked.name && bare(picked.name) === bare(name)) return { name: picked.name, display: picked.where, lat: picked.lat, lon: picked.lon, type: picked.type };
  const res = await geocode(name, null);
  if (!res.length) throw new Error(`Lieu introuvable : « ${name} ». Essayez le nom de la commune.`);
  // on préfère une commune à un lieu-dit ou une rue
  const rank = r => TOWNS.includes(r.type) ? 0 : r.type === "hamlet" ? 1 : 2;
  return res.slice().sort((a, b) => rank(a) - rank(b))[0];
}

// Étape saisie à la main : à défaut d'un choix dans la liste, un lieu du même nom près du voyage passe avant un homonyme lointain
export async function findStep(name, picked, around) {
  if (!picked && around.length > 1) {
    const la = around.map(p => p.lat), lo = around.map(p => p.lon), a = Math.min(...la), b = Math.max(...la), c = Math.min(...lo), d = Math.max(...lo), m = Math.max(0.5, (b - a) / 2, (d - c) / 2);
    const near = await geocode(name, [a - m, c - m, b + m, d + m]);
    const hit = near.find(r => bare(r.name) && bare(r.name) === bare(name) && TOWNS.includes(r.type));
    if (hit) return hit;
  }
  return findPlace(name, picked);
}

// Sans chemin balisé : les étapes reliées en ligne droite. Des points intermédiaires (droits sur la carte, en projection
// Mercator) servent aux styles qui suivent le tracé pas à pas ; chaque étape est exactement un point du tracé.
export function straightLine(places) {
  const P = places.filter(p => p?.lat != null).map(p => [+(+p.lat).toFixed(6), +(+p.lon).toFixed(6)]);
  const legs = P.slice(1).map((p, i) => distKm(P[i], p)), step = Math.max(0.5, legs.reduce((s, v) => s + v, 0) / 1000);
  const y = la => Math.asinh(Math.tan(la * Math.PI / 180)), la = v => Math.atan(Math.sinh(v)) * 180 / Math.PI;
  const out = P.length ? [[...P[0], null]] : [];
  legs.forEach((km, i) => {
    const a = P[i], b = P[i + 1], n = Math.max(1, Math.round(km / step));
    if (km < 0.001) return;
    for (let k = 1; k < n; k++) out.push([+la(y(a[0]) + (y(b[0]) - y(a[0])) * k / n).toFixed(6), +(a[1] + (b[1] - a[1]) * k / n).toFixed(6), null]);
    out.push([...b, null]);
  });
  return out;
}

// Mêmes étapes, reliées par la route : à pied, à vélo ou en voiture (mode). Renvoie { points, gaps, highway } ; highway : autoroute impossible à éviter ; gaps : les étapes sans route entre elles
// (« A → B »), reliées en ligne droite. Chaque étape reste exactement un point du tracé.
const MAX_ROUTE = 12000, LOIN = 5;   // points gardés ; km entre un lieu et la route au-delà desquels on n'y croit plus
export async function roadLine(places, mode) {
  const MAX = mode === "road" ? 19 : 60, route = p => routeBetween(p, mode); let highway = false;   // étapes par demande : 20 lieux au plus en voiture
  const L = places.filter(p => p?.lat != null).map(p => ({ name: p.name, at: [+(+p.lat).toFixed(6), +(+p.lon).toFixed(6)] })).filter((p, i, a) => !i || distKm(p.at, a[i - 1].at) >= .001);
  if (L.length < 2) return { points: straightLine(places), gaps: [] };
  const legs = [], pairs = L.slice(1).map((b, i) => [L[i], b]);
  // tout le voyage en une demande ; s'il manque une route quelque part, on cherche étape par étape
  for (let i = 0; i < L.length - 1; i += MAX) {
    const part = L.slice(i, i + MAX + 1), r = await route(part.map(p => p.at));
    if (r && r.off.every(d => d < LOIN)) { legs.push(...(r.parts || cutLegs(r))); highway ||= !!r.highway; continue; }
    for (const [a, b] of pairs.slice(i, i + MAX)) { const q = part.length > 2 ? await route([a.at, b.at]) : r, ok = q && q.off.every(d => d < LOIN); legs.push(ok ? q.line || q.parts[0] : null); if (ok) highway ||= !!q.highway; }
  }
  const gaps = [], pts = [[...L[0].at, null]], total = legs.reduce((s, l) => s + (l || []).reduce((k, p, i) => i ? k + distKm(l[i - 1], p) : 0, 0), 0), min = Math.max(.01, total / MAX_ROUTE);
  pairs.forEach(([a, b], i) => {
    const n0 = pts.length;
    if (!legs[i]) { gaps.push(`${a.name || "?"} → ${b.name || "?"}`); pts.push(...straightLine([a, b].map(p => ({ lat: p.at[0], lon: p.at[1] }))).slice(1)); return; }
    for (const p of legs[i]) if (distKm(pts.at(-1), p) >= min) pts.push([p[0], p[1], null]);
    if (pts.length > n0 && distKm(pts.at(-1), b.at) < min) pts.pop();
    pts.push([...b.at, null]);
  });
  return { points: pts, gaps, highway };
}
// Coupe la route aux étapes : le point dont la distance parcourue est celle annoncée par le service
function cutLegs({ line, legs }) {
  const km = [0]; for (let i = 1; i < line.length; i++) km.push(km[i - 1] + distKm(line[i - 1], line[i]));
  const k = km.at(-1) / (legs.reduce((a, v) => a + v, 0) || 1), out = []; let from = 0, sum = 0;
  legs.forEach((d, n) => {
    sum += d * k; let to = from;
    if (n === legs.length - 1) to = line.length - 1; else while (to < line.length - 1 && Math.abs(km[to + 1] - sum) <= Math.abs(km[to] - sum)) to++;
    out.push(line.slice(from, to + 1)); from = to;
  });
  return out;
}

// Nom propre d'un lieu : « saint guilhem le désert » → « Saint-Guilhem-le-Désert » (nom OSM) quand c'est le même lieu
const bare = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
export function properName(typed, found) {
  typed = (typed || "").trim();
  if (found?.name && bare(found.name) === bare(typed)) return found.name;
  if (typed && typed === typed.toLowerCase()) {
    // tout en minuscules et pas reconnu tel quel : majuscule aux mots, sauf les petits mots
    const small = /^(de|du|des|la|le|les|en|sur|sous|et|aux?|d'|l')$/;
    return typed.split(/(\s+|-)/).map((w, i) => i && small.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join("");
  }
  return typed;
}

// Numéro de GR d'un chemin qui n'en porte pas dans OSM (ex. la relation internationale « Voie d'Arles »,
// doublée par la relation nationale « GR 653 · La voie d'Arles ») : on cherche un itinéraire balisé GR au même nom
const sameName = (x, y) => { x = bare(x).replace(/^(la|le|les)/, ""); y = bare(y).replace(/^(la|le|les)/, ""); return !!x && !!y && (x.includes(y) || y.includes(x)); };
export async function grRefFor(route, nearby = []) {
  if (/^GR/i.test(route.ref || "")) return route.ref;
  const name = route.rawName || route.name;
  if (!name) return "";
  const hit = nearby.find(r => /^GR/i.test(r.ref) && sameName(r.name, name));
  if (hit) return hit.ref;
  try {
    const found = await searchRoutes(name);
    return found.find(r => /^GR/i.test(r.ref) && sameName(r.name, name))?.ref || "";
  } catch { return ""; }
}

// Itinéraires (GR…) qui passent près des deux points
export async function commonRoutes(a, b) {
  const [ra, rb] = await Promise.all([routesNear(a.lat, a.lon, 2500), routesNear(b.lat, b.lon, 2500)]);
  const ids = new Set(rb.map(r => r.id));
  // les GR d'abord (demande du 21/12), puis le plus grand réseau, l'itinéraire complet avant ses tronçons
  const notGR = r => /^GR/i.test(r.ref) ? 0 : 1, minor = r => /part|tron|liaison|variante/i.test(r.name) ? 1 : 0;
  const list = ra.filter(r => ids.has(r.id))
    .sort((x, y) => notGR(x) - notGR(y) || (GROUP_RANK[x.group] ?? 9) - (GROUP_RANK[y.group] ?? 9) || minor(x) - minor(y));
  return isLoop(a, b) ? loopsFirst(list, a) : list;
}

// Départ et arrivée au même endroit : les vrais tours d'abord (aux Houches, le Tour du Mont-Blanc avant le GR 5, qui ne fait
// que passer). OpenStreetMap ne dit pas toujours qu'un chemin est une boucle : on le vérifie sur le tracé.
const TOUR = /\b(tours?|boucles?|circuit|ronde)\b/i;
async function loopsFirst(list, a) {
  // écartés sans les télécharger : grandes traversées internationales, et chemins qui vont d'une ville à une autre
  const open = r => { const v = r.itinerary.split(" → "); return v.length > 1 && bare(v[0]) !== bare(v.at(-1)); };
  const maybe = list.filter(r => !open(r) && (TOUR.test(r.name) || r.group !== "INT" && !/^E\s?\d/.test(r.ref)));
  const big = maybe.filter(r => r.group === "NAT" || r.group === "REG" || r.group === "INT"), local = maybe.filter(r => r.group === "LOC");
  for (const group of [big, local]) {
    const tried = [...group].sort((x, y) => TOUR.test(y.name) - TOUR.test(x.name)).slice(0, 6);
    const closed = new Set((await Promise.all(tried.map(async r => await isClosed(r.id, a) ? r.id : null))).filter(Boolean));
    // entre plusieurs tours : les GR d'abord, puis ceux qui s'appellent « Tour… » (Tour du Mont-Blanc avant AlpTrekking)
    const rank = r => /^GR/i.test(r.ref) ? 0 : TOUR.test(r.name) ? 1 : 2;
    if (closed.size) return [...list.filter(r => closed.has(r.id)).sort((x, y) => rank(x) - rank(y)), ...list.filter(r => !closed.has(r.id))];
  }
  return list;
}
// Le tracé revient-il à son point de départ, sans grand trou, en passant près du lieu choisi ?
async function isClosed(id, a) {
  try {
    const p = (await fetchRoute(id, { loop: true })).points, end = distKm(p[0], p.at(-1));
    return end < Math.min(2.5, withKm(p).at(-1)[3] * 0.1) && p.length > 10 && nearest(p, a.lat, a.lon).km < 3 && !p.some((q, i) => i && distKm(p[i - 1], q) > 2.5);
  } catch { return false; }   // service indisponible : on garde l'ordre habituel
}

// ------------------------------------------------------------------ chemins enchaînés
// Quand aucun chemin ne relie les deux points, on cherche à les enchaîner par un carrefour connu
// des grandes voies (vérifié sur Waymarked Trails le 21/12/2026) :
//  - Saint-Jean-Pied-de-Port : GR 65 (Le Puy), voies de Vézelay et de Tours → Camino Francés (relation 2163573)
//  - Arzúa : Camino del Norte et Camino Primitivo rejoignent le Camino Francés
//  - Irun / Hendaye : voies du littoral français → Camino del Norte (relation 19001007, départ d'Irun)
const JUNCTIONS = [
  { name: "Saint-Jean-Pied-de-Port", lat: 43.1631, lon: -1.2376 },
  { name: "Arzúa", lat: 42.9265, lon: -8.1636 },
  { name: "Irun", lat: 43.3390, lon: -1.7890 },
];
const nearCache = new Map();
const near = p => { const k = p.lat.toFixed(4) + "," + p.lon.toFixed(4); if (!nearCache.has(k)) { const q = routesNear(p.lat, p.lon, 2500); q.catch(() => nearCache.delete(k)); nearCache.set(k, q); } return nearCache.get(k); };
const RANK = r => (/^GR/i.test(r.ref) ? 0 : 10) + (GROUP_RANK[r.group] ?? 9) + (/part|tron|liaison|variante|alternative|\d{2}$/i.test(r.name) ? 5 : 0);
// Un ou deux carrefours ; renvoie des « chemins » { id: "a+b", legs: [{ id, from, to }], ref, name }
export async function chainedRoutes(a, b) {
  const [ra, rb, ...rj] = await Promise.all([near(a), near(b), ...JUNCTIONS.map(near)]);
  const best = (list, ids) => list.filter(r => ids.has(r.id)).sort((x, y) => RANK(x) - RANK(y))[0];
  const set = l => new Set(l.map(r => r.id));
  const out = [];
  const make = legs => ({
    id: legs.map(l => l.r.id).join("+"),
    ref: legs.map(l => l.r.ref).find(r => /^GR/i.test(r)) || legs[0].r.ref || "",
    name: legs.map(l => /^GR/i.test(l.r.ref || "") ? l.r.ref : l.r.name || l.r.ref).join(" puis "),   // « CdN » → « Chemin du Nord »
    itinerary: [a.name, ...legs.slice(1).map(l => "par " + l.from.name), b.name].join(" → "),
    legs: legs.map(l => ({ id: l.r.id, ref: l.r.ref, name: l.r.name, from: { lat: l.from.lat, lon: l.from.lon, name: l.from.name }, to: { lat: l.to.lat, lon: l.to.lon, name: l.to.name } })),
  });
  JUNCTIONS.forEach((J, i) => {
    const r1 = best(ra, set(rj[i])), r2 = best(rb, set(rj[i]));
    if (r1 && r2 && r1.id !== r2.id) out.push(make([{ r: r1, from: a, to: J }, { r: r2, from: J, to: b }]));
  });
  if (!out.length) JUNCTIONS.forEach((J1, i) => JUNCTIONS.forEach((J2, j) => {
    if (i === j) return;
    const r1 = best(ra, set(rj[i])), rm = best(rj[i], set(rj[j])), r2 = best(rb, set(rj[j]));
    if (r1 && rm && r2 && new Set([r1.id, rm.id, r2.id]).size === 3)
      out.push(make([{ r: r1, from: a, to: J1 }, { r: rm, from: J1, to: J2 }, { r: r2, from: J2, to: b }]));
  }));
  // le plus direct d'abord (Irun → Saint-Jacques : le Norte par Arzúa plutôt que le GR 10 puis le Francés)
  const len = c => c.legs.reduce((s, l) => s + distKm([l.from.lat, l.from.lon], [l.to.lat, l.to.lon]), 0);
  return out.sort((x, y) => len(x) - len(y));
}
// Tracé d'un chemin enchaîné : chaque tronçon coupé entre ses deux bouts, mis bout à bout
export async function loadChain(chain, onStatus = () => {}) {
  const legs = await Promise.all(chain.legs.map((l, k) => loadOrientedRoute(l.id, l.from, l.to, t => onStatus(`Tronçon ${k + 1}/${chain.legs.length} : ${t}`))));
  // bouts de chaque tronçon, calculés une fois : les altitudes arrivent ensuite sur les mêmes points
  const cuts = legs.map((r, k) => {
    const l = chain.legs[k];
    let i0 = nearest(r.points, l.from.lat, l.from.lon).i, i1 = nearest(r.points, l.to.lat, l.to.lon).i;
    // au départ, le chemin peut commencer à son tout début (voir goesToEnd). Le dernier tronçon garde la suite du chemin
    // après l'arrivée, comme un chemin seul : on peut ainsi ajouter des étapes au bout (23/12)
    const n = r.points.length - 1;
    if (k === 0 && goesToEnd(r.points, r.points[0], l.from)) i0 = 0;
    if (k === chain.legs.length - 1) i1 = i0 <= i1 ? n : 0;
    return [i0, i1];
  });
  const join = tracks => tracks.flatMap((points, k) => {
    const [i0, i1] = cuts[k];
    const seg = points.slice(Math.min(i0, i1), Math.max(i0, i1) + 1);
    if (i0 > i1) seg.reverse();
    return k ? seg.slice(1) : seg;
  });
  const ref = legs.map(r => r.ref).find(x => /^GR/i.test(x || "")) || legs[0].ref || "";
  const rawName = legs.map(r => r.rawName || r.ref).filter(Boolean).join(" puis ");
  // un tronçon peut avoir déjà ses altitudes (en cache) : on attend qu'ils les aient tous, pour ne pas montrer un demi-profil
  const late = legs.some(r => r.elevation), points = join(legs.map(r => r.points));
  const route = { id: chain.id, legs: chain.legs, name: [ref, rawName].filter(Boolean).join(" · "), ref, rawName, points: late ? points.map(p => [p[0], p[1], null]) : points };
  return withLateElevation(route, Promise.all(legs.map(r => r.elevation || r.points)).then(join));
}

// Tracé orienté du départ vers l'arrivée
// Départ et arrivée au même endroit (moins d'un km) : c'est une boucle
export const isLoop = (a, b) => !!a && !!b && distKm([a.lat, a.lon], [b.lat, b.lon]) < 1;

// Le tracé (environ 1 s) est rendu dès qu'il arrive, sans altitudes. Waymarked met ~15 s à calculer celles
// d'un long chemin : elles suivent dans `elevation`, une promesse (jamais en échec) qui donne le même tracé,
// point pour point, avec les altitudes. Une fois tenue, `points` est remplacé et `elevation` vaut null.
function withLateElevation(route, job) {
  route.elevation = job.catch(() => route.points).then(pts => { route.points = pts; route.elevation = null; return pts; });
  return route;
}
export async function loadOrientedRoute(id, a, b, onStatus = () => {}) {
  onStatus("Téléchargement du tracé…");
  // tracé et altitudes demandés en même temps
  const ele = fetchElevationRaw(id); ele.catch(() => {});
  const r = await fetchRoute(id, { loop: isLoop(a, b) });
  const raw = r.points.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]);
  let order = raw.map((_, i) => i);   // ordre des points dans le sens de la marche
  const ia = nearest(raw, a.lat, a.lon), ib = nearest(raw, b.lat, b.lon);
  if (isLoop(a, b)) {
    // boucle : le tracé commence et finit au point le plus proche du départ
    order = order.slice(ia.i).concat(order.slice(0, ia.i));
    if (distKm(raw[order[0]], raw[order.at(-1)]) > 0.05) order.push(order[0]);
  } else if (ia.i > ib.i) order.reverse();
  const build = ele => order.map(i => [raw[i][0], raw[i][1], ele(i)]);
  const route = { id, name: [r.ref, r.name].filter(Boolean).join(" · "), ref: r.ref, rawName: r.name, points: build(() => null), offStart: ia.km, offEnd: ib.km };
  return withLateElevation(route, (async () => {
    let cover = 0;
    try { cover = await fetchRouteElevation(id, r, ele); } catch { cover = 0; }
    // Waymarked couvre presque tout : on comble les trous par interpolation, sans autre appel
    if (cover >= 0.6) interpolateElevation(r.points);
    else {
      r.points.forEach(p => { p[2] = null; });
      await fillElevationOpenMeteo(r.points);
    }
    return build(i => r.points[i][2] == null ? null : Math.round(r.points[i][2]));
  })());
}

// Villages le long du tronçon parcouru, avec leur km depuis le départ
export async function placesForTrack(points, a, b, onStatus = () => {}) {
  let ia = nearest(points, a.lat, a.lon).i, ib = nearest(points, b.lat, b.lon).i;
  // le chemin peut aller jusqu'à son terme (voir goesToEnd)
  const n = points.length - 1;
  if (!isLoop(a, b) && ia < ib) {
    if (goesToEnd(points, points[0], a)) ia = 0;
    if (goesToEnd(points, points[n], b)) ib = n;
  }
  const seg = withKm(isLoop(a, b) ? points : points.slice(Math.min(ia, ib), Math.max(ia, ib) + 1));
  const sparse = [];
  let last = -Infinity;
  for (const p of seg) if (p[3] - last >= 1.5) { sparse.push(p); last = p[3]; }
  sparse.push(seg.at(-1));
  onStatus("Recherche des villages et des hébergements…");
  let places = [], lodging = [], warning = "";
  try { ({ places, lodging } = await placesAlong(sparse)); }
  catch (e) { warning = e.message + " : étapes placées au kilomètre, renommez-les à la main."; }
  const out = [];
  // grille de 0,03° sur le tracé : on ne compare chaque village qu'aux points voisins (au lieu de tout le tracé)
  const G = 0.03, grid = new Map(), gk = (a, b) => a + "," + b;
  seg.forEach((p, i) => { const k = gk(Math.floor(p[0] / G), Math.floor(p[1] / G)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const near = (lat, lon) => {
    const gy = Math.floor(lat / G), gx = Math.floor(lon / G), c = Math.cos(lat * Math.PI / 180);
    let best = -1, bd = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of grid.get(gk(gy + a, gx + b)) || []) {
      const d = (seg[i][0] - lat) ** 2 + ((seg[i][1] - lon) * c) ** 2; if (d < bd) { bd = d; best = i; }
    }
    return { i: best, km: best < 0 ? Infinity : Math.sqrt(bd) * 111.2 };
  };
  for (const pl of places) {
    const n = near(pl.lat, pl.lon);
    if (n.km > 1.5) continue;
    const lodgingNear = lodging.some(l => distKm([pl.lat, pl.lon], l) < 1.2);
    out.push({ ...pl, km: +seg[n.i][3].toFixed(2), off: +n.km.toFixed(2), lodging: lodgingNear });
  }
  out.sort((x, y) => x.km - y.km);
  // un seul village par nom (le plus proche du tracé)
  const seen = new Map();
  for (const p of out) { const k = p.name; if (!seen.has(k) || seen.get(k).off > p.off) seen.set(k, p); }
  return { places: [...seen.values()].sort((x, y) => x.km - y.km), totalKm: seg.at(-1)[3], warning };
}

// Découpage en `days` journées régulières, arrêtées sur un village (avec hébergement si possible)
// Lieux nommés à moins de 2 km du tracé, entre deux km comptés sur `full` (tracé avec ses km cumulés)
export async function spotsBetween(full, kmA, kmB) {
  const seg = full.filter(p => p[3] >= kmA && p[3] <= kmB);
  if (seg.length < 2) return [];
  const sparse = []; let last = -Infinity;
  for (const p of seg) if (p[3] - last >= 1.5) { sparse.push(p); last = p[3]; }
  sparse.push(seg.at(-1));
  const out = [];
  for (const s of await spotsAlong(sparse)) {
    const n = nearest(seg, s.lat, s.lon);
    if (n.km > 2) continue;
    // un même lieu est souvent dessiné deux fois (point et bâtiment) : on garde le premier
    if (out.some(o => bare(o.name) === bare(s.name) && distKm([o.lat, o.lon], [s.lat, s.lon]) < 1)) continue;
    out.push({ ...s, km: seg[n.i][3], off: n.km });
  }
  return out;
}

export function splitStages(places, totalKm, days, endPlace) {
  const stages = [];
  let prev = 0;
  for (let k = 1; k < days; k++) {
    // la cible se recalcule sur ce qui reste à parcourir : un jour court est compensé par les suivants
    const avg = (totalKm - prev) / (days - k + 1);
    const target = prev + avg;
    const cands = places.filter(p => p.km > prev + avg * 0.4 && p.km < Math.min(totalKm - avg * 0.3, target + avg * 0.4));
    let best = null, bs = Infinity;
    for (const p of cands) {
      const s = Math.abs(p.km - target) / avg + (p.type === "hamlet" ? 0.25 : 0) + (p.lodging ? 0 : 0.35) + p.off / 4;
      if (s < bs) { bs = s; best = p; }
    }
    if (best) { stages.push({ name: best.name, lat: best.lat, lon: best.lon, auto: true, type: best.type, pop: best.pop || 0, wd: best.wd || 0 }); prev = best.km; }
    else { stages.push({ name: `Km ${Math.round(target)}`, lat: null, lon: null, kmTarget: target, auto: true }); prev = target; }
  }
  stages.push({ name: endPlace.name, lat: endPlace.lat, lon: endPlace.lon, auto: true, type: endPlace.type || "city" });
  return stages;
}

// Régions naturelles traversées (à défaut, départements, provinces…), placées à côté du tracé, au milieu de chaque traversée
// a, b : départ et arrivée ({ lat, lon }) ; seul le tronçon parcouru compte
export async function autoRegions(points, a, b) {
  let pts = points;
  if (a?.lat != null && b?.lat != null && !isLoop(a, b)) {
    const ia = nearest(points, a.lat, a.lon).i, ib = nearest(points, b.lat, b.lon).i;
    pts = points.slice(Math.min(ia, ib), Math.max(ia, ib) + 1);
  }
  const t = withKm(pts.map(p => [p[0], p[1], null, p[3]]));
  const total = t.at(-1)?.[3];
  if (!total) return [];
  // un échantillon tous les ~6 km (extrémités comprises), 30 au plus
  const n = Math.min(30, Math.max(5, Math.round(total / 6) + 1));
  const idx = Array.from({ length: n }, (_, k) => {
    const km = total * k / (n - 1);
    let i = t.findIndex(p => p[3] >= km); return i < 0 ? t.length - 1 : i;
  });
  const found = await regionsAt(idx.map(i => t[i]));
  // Régions naturelles d'abord. Celles qui couvrent presque tout le tracé (Massif central, Alpes…)
  // sont trop vagues : on les écarte s'il en reste d'autres.
  const occ = new Map();   // nom → { names, ks: [indices d'échantillon] }
  found.forEach((f, k) => f.natural.forEach(n => {
    if (!occ.has(n.fr)) occ.set(n.fr, { names: n, ks: [] });
    occ.get(n.fr).ks.push(k);
  }));
  let list = [...occ.values()];
  const specific = list.filter(o => o.ks.length < n * 0.8);
  if (specific.length) list = specific;
  list = list.sort((x, y) => y.ks.length - x.ks.length).slice(0, 6);
  let best = list.map(o => ({ t: o.names.fr, names: o.names, start: o.ks[0], end: o.ks.at(-1), mid: o.ks[Math.floor(o.ks.length / 2)] }));
  // régions naturelles trop rares sur ce tracé (moins de la moitié des points) : les départements décrivent mieux le chemin
  const covered = found.filter(f => f.natural.length).length;
  if (covered < n * 0.5) best = [];
  if (!best.length) {
    // aucune région naturelle connue d'OpenStreetMap ici : départements (ou provinces, cantons…)
    const runs = [];
    found.forEach((f, k) => {
      if (!f.admin) return;
      const last = runs.at(-1);
      if (last && last.t === f.admin.fr && last.end === k - 1) last.end = k; else runs.push({ t: f.admin.fr, names: f.admin, start: k, end: k });
    });
    const m = new Map();
    for (const r of runs) if (!m.has(r.t) || r.end - r.start > m.get(r.t).end - m.get(r.t).start) m.set(r.t, r);
    best = [...m.values()].map(r => ({ ...r, mid: Math.round((r.start + r.end) / 2) }));
  }
  // décalage perpendiculaire au tracé : 7 % de la plus grande dimension du tracé
  const la = t.map(p => p[0]), lo = t.map(p => p[1]);
  const c = Math.cos((Math.min(...la) + Math.max(...la)) / 2 * Math.PI / 180);
  const span = Math.max(Math.max(...la) - Math.min(...la), (Math.max(...lo) - Math.min(...lo)) * c);
  const off = span * 0.07;
  return best.sort((x, y) => x.mid - y.mid).map((r, k) => {
    const i = idx[r.mid];
    const a = t[Math.max(0, i - 5)], b = t[Math.min(t.length - 1, i + 5)];
    let dx = (b[1] - a[1]) * c, dy = b[0] - a[0];
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const side = k % 2 ? 1 : -1;      // un coup à gauche, un coup à droite
    // perpendiculaire (−dy, dx) dans le plan (lon·cos, lat)
    return { t: r.t, names: r.names, lat: +(t[i][0] + side * dx * off).toFixed(5), lon: +(t[i][1] + side * -dy * off / c).toFixed(5), auto: true };
  });
}

