// Génération automatique d'une première version à partir de quatre infos :
// premier jour, dernier jour, départ, arrivée.

import { geocode, routesNear, fetchRoute, fetchRouteElevation, fillElevationOpenMeteo, placesAlong } from "./sources.js";
import { withKm, distKm } from "./gpx.js";

const GROUP_RANK = { INT: 0, NAT: 1, REG: 2, LOC: 3 };

function nearest(track, lat, lon) {
  let best = 0, bd = Infinity;
  const c = Math.cos(lat * Math.PI / 180);
  for (let i = 0; i < track.length; i++) {
    const d = (track[i][0] - lat) ** 2 + ((track[i][1] - lon) * c) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return { i: best, km: Math.sqrt(bd) * 111.2 };
}

export async function findPlace(name) {
  const res = await geocode(name, null);
  if (!res.length) throw new Error(`Lieu introuvable : « ${name} ». Essayez le nom de la commune.`);
  // on préfère une commune à un lieu-dit ou une rue
  const rank = r => ["city", "town", "village", "municipality", "administrative"].includes(r.type) ? 0 : r.type === "hamlet" ? 1 : 2;
  return res.slice().sort((a, b) => rank(a) - rank(b))[0];
}

// Itinéraires (GR…) qui passent près des deux points
export async function commonRoutes(a, b) {
  const [ra, rb] = await Promise.all([routesNear(a.lat, a.lon, 2500), routesNear(b.lat, b.lon, 2500)]);
  const ids = new Set(rb.map(r => r.id));
  return ra.filter(r => ids.has(r.id))
    .sort((x, y) => (GROUP_RANK[x.group] ?? 9) - (GROUP_RANK[y.group] ?? 9) || (/part|tron|liaison|variante/i.test(x.name) ? 1 : 0) - (/part|tron|liaison|variante/i.test(y.name) ? 1 : 0));
}

// Tracé orienté du départ vers l'arrivée, avec altitudes
export async function loadOrientedRoute(id, a, b, onStatus = () => {}) {
  onStatus("Téléchargement du tracé…");
  const r = await fetchRoute(id);
  onStatus("Altitudes…");
  let cover = 0;
  try { cover = await fetchRouteElevation(id, r); } catch { cover = 0; }
  if (cover < 0.9) {
    r.points.forEach(p => { p[2] = null; });
    await fillElevationOpenMeteo(r.points, (x, y) => onStatus(`Altitudes ${x}/${y}…`));
  }
  let pts = r.points.map(p => [+p[0].toFixed(6), +p[1].toFixed(6), p[2] == null ? null : Math.round(p[2])]);
  const ia = nearest(pts, a.lat, a.lon), ib = nearest(pts, b.lat, b.lon);
  if (ia.i > ib.i) pts = pts.reverse();
  return { id, name: [r.ref, r.name].filter(Boolean).join(" · "), ref: r.ref, rawName: r.name, points: pts, offStart: ia.km, offEnd: ib.km };
}

// Villages le long du tronçon parcouru, avec leur km depuis le départ
export async function placesForTrack(points, a, b, onStatus = () => {}) {
  const ia = nearest(points, a.lat, a.lon).i, ib = nearest(points, b.lat, b.lon).i;
  const seg = withKm(points.slice(Math.min(ia, ib), Math.max(ia, ib) + 1));
  const sparse = [];
  let last = -Infinity;
  for (const p of seg) if (p[3] - last >= 1.5) { sparse.push(p); last = p[3]; }
  sparse.push(seg.at(-1));
  onStatus("Recherche des villages et des hébergements…");
  let places = [], lodging = [], warning = "";
  try { ({ places, lodging } = await placesAlong(sparse)); }
  catch (e) { warning = e.message + " : étapes placées au kilomètre, renommez-les à la main."; }
  const out = [];
  for (const pl of places) {
    const n = nearest(seg, pl.lat, pl.lon);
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
    if (best) { stages.push({ name: best.name, lat: best.lat, lon: best.lon, auto: true }); prev = best.km; }
    else { stages.push({ name: `Km ${Math.round(target)}`, lat: null, lon: null, kmTarget: target, auto: true }); prev = target; }
  }
  stages.push({ name: endPlace.name, lat: endPlace.lat, lon: endPlace.lon, auto: true });
  return stages;
}

// Tout enchaîner
export async function generateDraft({ from, to, startDate, endDate }, onStatus = () => {}) {
  onStatus("Localisation du départ et de l'arrivée…");
  const a = await findPlace(from), b = await findPlace(to);
  onStatus("Recherche du chemin…");
  const routes = await commonRoutes(a, b);
  if (!routes.length) throw new Error("Aucun GR ou chemin balisé ne relie ces deux lieux dans OpenStreetMap. Vérifiez les noms, ou importez votre tracé GPX.");
  const route = await loadOrientedRoute(routes[0].id, a, b, onStatus);
  const { places, totalKm } = await placesForTrack(route.points, a, b, onStatus);
  const d0 = new Date(startDate), d1 = new Date(endDate);
  const days = Math.max(1, Math.round((d1 - d0) / 864e5) + 1);
  return {
    a: { ...a, name: from.trim() }, b: { ...b, name: to.trim() }, routes, route, places, totalKm, days,
    stages: splitStages(places, totalKm, days, { ...b, name: to.trim() }),
  };
}
