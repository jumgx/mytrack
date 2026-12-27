// Données en ligne (gratuites, sans clé) :
//  - Waymarked Trails (OpenStreetMap) : recherche d'un GR, tracé ordonné, altitudes
//  - Nominatim (OpenStreetMap) : position des villes d'étape
//  - OSRM à pied et à vélo, Valhalla en voiture ou à moto (serveurs FOSSGIS, OpenStreetMap) : route entre deux étapes
//  - Open-Meteo, puis Open-Elevation : altitudes de secours (tracé importé sans altitude)

import { distKm } from "./gpx.js";

const WMT = "https://hiking.waymarkedtrails.org/api/v1";
const R = 6378137;
const unmerc = (x, y) => [(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI, x / R * 180 / Math.PI];

// Réponses gardées dans le navigateur (Cache Storage, 30 jours) : regénérer le même chemin,
// ou y revenir, ne retélécharge ni le tracé, ni les altitudes, ni les villages.
const CACHE = "mytrack-data-v1", TTL = 30 * 864e5, mem = new Map();
async function cacheKey(text) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return "https://cache.mytrack.local/" + [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function cached(key, fetcher) {
  if (mem.has(key)) return mem.get(key);
  const job = (async () => {
    let cache = null, req = null;
    try { cache = await caches.open(CACHE); req = new Request(await cacheKey(key)); } catch { cache = null; }
    if (cache) {
      try {
        const hit = await cache.match(req);
        if (hit && Date.now() - +hit.headers.get("x-saved") < TTL) return await hit.json();
      } catch { /* cache illisible : on retélécharge */ }
    }
    const data = await fetcher();
    if (cache) cache.put(req, new Response(JSON.stringify(data), { headers: { "content-type": "application/json", "x-saved": String(Date.now()) } })).catch(() => {});
    return data;
  })();
  mem.set(key, job);
  job.catch(() => mem.delete(key));
  return job;
}
function getJson(url, timeout = 0) {
  return cached(url, async () => {
    const r = await fetch(url, timeout ? { signal: AbortSignal.timeout(timeout) } : undefined);
    if (!r.ok) throw new Error(`Service indisponible (${r.status}) : ${new URL(url).host}`);
    return r.json();
  });
}

// --------------------------------------------------------------- recherche d'un itinéraire
export async function searchRoutes(query) {
  const s = await getJson(`${WMT}/list/search?query=${encodeURIComponent(query)}&limit=20`);
  const res = (s.results || []).map(r => ({
    id: r.id, ref: r.ref || "", name: r.name || "", itinerary: (r.itinerary || []).join(" → "),
  }));
  // l'itinéraire complet d'abord, les tronçons (« Part », « Liaison », « Variante ») ensuite
  const minor = r => /part|tron[cç]on|liaison|variante|étape|etape|section/i.test(r.name) ? 1 : 0;
  return res.sort((a, b) => minor(a) - minor(b));
}

const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
// orientation : chaque tronçon part de la fin du précédent
function orient(ways) {
  for (let i = 0; i < ways.length; i++) {
    const w = ways[i].c;
    if (i === 0 && ways.length > 1) {
      const n = ways[1].c, endBest = Math.min(d2(w.at(-1), n[0]), d2(w.at(-1), n.at(-1)));
      const startBest = Math.min(d2(w[0], n[0]), d2(w[0], n.at(-1)));
      if (startBest < endBest) w.reverse();
    } else if (i > 0) {
      const prev = ways[i - 1].c.at(-1);
      if (d2(prev, w.at(-1)) < d2(prev, w[0])) w.reverse();
    }
  }
}
// Mètres réels entre deux points de la carte (projection Mercator)
const metres = (a, b) => Math.sqrt(d2(a, b)) * Math.cos(unmerc(...a)[0] * Math.PI / 180);
// Un tour dont les tronçons ne se suivent pas dans OpenStreetMap donnerait de fausses lignes droites :
//  - GR 400 : cinq petites boucles accolées. Les tronçons communs à deux boucles sont à l'intérieur ; sans eux, il reste le grand tour.
//  - Tour du Beaufortain : morceaux dans le désordre.
// On part du plus long morceau et on ajoute chaque fois celui qui commence (ou finit) le plus près, jusqu'à revenir au début.
// Rend null si le tracé se suit déjà, ou si on ne parvient pas à fermer le tour proprement.
const HOLE = 200, JOIN = 1000;
function closeLoop(ways) {
  const holes = list => list.slice(1).some((w, i) => metres(list[i].c.at(-1), w.c[0]) > HOLE);
  if (!holes(ways)) return null;
  const count = new Map();
  for (const w of ways) count.set(w.id, (count.get(w.id) || 0) + 1);
  const frags = [];
  for (const w of ways) {
    if (count.get(w.id) % 2 === 0) continue;
    const last = frags.at(-1), c = w.c.slice();
    if (last && metres(last.at(-1), c[0]) <= 20) last.push(...c); else frags.push(c);
  }
  if (!frags.length) return null;
  const size = c => c.reduce((s, p, i) => i ? s + metres(c[i - 1], p) : 0, 0);
  frags.sort((a, b) => size(b) - size(a));
  const out = [frags.shift()], head = out[0][0];
  for (;;) {
    const tail = out.at(-1).at(-1);
    let best = null, bd = metres(tail, head);
    for (const f of frags) for (const flip of [false, true]) {
      const d = metres(tail, flip ? f.at(-1) : f[0]);
      if (d <= bd) { bd = d; best = { f, flip }; }
    }
    if (bd > JOIN) return null;
    if (!best) break;
    frags.splice(frags.indexOf(best.f), 1);
    out.push(best.flip ? best.f.reverse() : best.f);
  }
  // les restes doivent être des miettes : sinon ce n'est pas le tour entier
  const kept = out.reduce((s, c) => s + size(c), 0), left = frags.reduce((s, c) => s + size(c), 0);
  return left > kept * 0.1 ? null : out.map(c => ({ c }));
}

// --------------------------------------------------------------- tracé ordonné
// `loop` : la personne part et revient au même endroit ; un tour dessiné en plusieurs morceaux est alors remis bout à bout
export async function fetchRoute(id, { loop = false } = {}) {
  const d = await getJson(`${WMT}/details/relation/${id}`);
  const ways = [];
  const walk = n => {
    if (!n) return;
    if (Array.isArray(n)) return n.forEach(walk);
    switch (n.route_type) {
      case "route": return walk(n.main);          // les « appendices » (accès, liaisons) sont ignorés
      case "linear": return walk(n.ways);
      case "split": return walk(n.forward);       // variante : on suit le sens aller
      case "base": if (n.geometry?.coordinates) ways.push({ id: n.id, c: n.geometry.coordinates.slice() }); return;
    }
  };
  walk(d.route);
  if (!ways.length) throw new Error("Aucun tracé trouvé pour cet itinéraire");
  orient(ways);
  const parts = loop && closeLoop(ways) || ways;
  const pts = [];
  for (const w of parts) for (const c of w.c) {
    const last = pts.at(-1);
    if (last && last.x === c[0] && last.y === c[1]) continue;
    pts.push({ x: c[0], y: c[1] });
  }
  return {
    id, name: d.name || "", ref: d.ref || "",
    itinerary: (d.itinerary || []).join(" → "),
    officialKm: d.official_length ? d.official_length / 1000 : null,
    points: pts.map(p => [...unmerc(p.x, p.y), null]),
    mercator: pts,
  };
}

// Altitudes Waymarked (échantillons tous les ~50 m), rapprochées du tracé.
// `pre` : réponse déjà demandée (téléchargée en même temps que le tracé, pour gagner du temps)
export const fetchElevationRaw = id => getJson(`${WMT}/details/relation/${id}/way-elevation`, 120000);   // au-delà de 2 min : altitudes de secours
export async function fetchRouteElevation(id, route, pre) {
  const e = await (pre || fetchElevationRaw(id));
  const samples = [];
  for (const seg of Object.values(e.segments || {})) for (const s of seg.elevation || []) samples.push(s);
  if (!samples.length) throw new Error("Pas d'altitudes");
  // grille de 200 m pour retrouver l'échantillon le plus proche
  const G = 200, grid = new Map(), key = (x, y) => `${Math.floor(x / G)},${Math.floor(y / G)}`;
  for (const s of samples) { const k = key(s.x, s.y); (grid.get(k) || grid.set(k, []).get(k)).push(s); }
  let found = 0;
  route.points.forEach((p, i) => {
    const { x, y } = route.mercator[i];
    const gx = Math.floor(x / G), gy = Math.floor(y / G);
    let best = null, bd = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const s of grid.get(`${gx + a},${gy + b}`) || []) {
        const d = (s.x - x) ** 2 + (s.y - y) ** 2; if (d < bd) { bd = d; best = s; }
      }
    }
    if (best) { p[2] = best.ele; found++; }
  });
  return found / route.points.length;
}

// Altitudes de secours : Open-Meteo (modèle Copernicus 90 m), puis Open-Elevation si Open-Meteo
// refuse (erreur 429 « trop de requêtes »). Les altitudes déjà obtenues sont gardées en cache
// dans le navigateur ; au pire on continue sans altitudes plutôt que de bloquer l'affiche.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EKEY = "mytrack.elev.v1";
let ecache = null;
const ek = p => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
function elevCache() {
  if (!ecache) { try { ecache = JSON.parse(localStorage.getItem(EKEY) || "{}"); } catch { ecache = {}; } }
  return ecache;
}
function saveElevCache() {
  try {
    const k = Object.keys(ecache);
    if (k.length > 40000) k.slice(0, k.length - 30000).forEach(x => delete ecache[x]);
    localStorage.setItem(EKEY, JSON.stringify(ecache));
  } catch { /* stockage plein : tant pis pour le cache */ }
}
async function openMeteo(batch) {
  const lat = batch.map(p => p[0].toFixed(5)).join(","), lon = batch.map(p => p[1].toFixed(5)).join(",");
  for (const wait of [0, 2000, 6000]) {
    if (wait) await sleep(wait);
    const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`);
    if (r.ok) return (await r.json()).elevation;
    if (r.status !== 429 && r.status < 500) break;
  }
  throw new Error("open-meteo");
}
async function openElevation(batch) {
  const r = await fetch("https://api.open-elevation.com/api/v1/lookup", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locations: batch.map(p => ({ latitude: +p[0].toFixed(5), longitude: +p[1].toFixed(5) })) }),
  });
  if (!r.ok) throw new Error("open-elevation");
  return (await r.json()).results.map(x => x.elevation);
}
export async function fillElevationOpenMeteo(points, onProgress) {
  const idx = points.map((p, i) => i).filter(i => points[i][2] == null);
  if (!idx.length) return { ok: true };
  // pour limiter les appels : 800 points au plus, puis interpolation (un point tous les ~300 m sur 250 km)
  const step = Math.max(1, Math.ceil(idx.length / 800));
  const pick = idx.filter((_, j) => j % step === 0 || j === idx.length - 1);
  const cache = elevCache();
  const todo = [];
  for (const i of pick) { const v = cache[ek(points[i])]; if (v != null) points[i][2] = v; else todo.push(i); }
  let useMeteo = true, failed = 0;
  for (let b = 0; b < todo.length; b += 100) {
    const batch = todo.slice(b, b + 100), ps = batch.map(i => points[i]);
    let el = null;
    if (useMeteo) { try { el = await openMeteo(ps); } catch { useMeteo = false; } }
    if (!el) { try { el = await openElevation(ps); } catch { el = null; } }
    if (el) batch.forEach((i, j) => { if (el[j] != null) { points[i][2] = el[j]; cache[ek(points[i])] = Math.round(el[j]); } });
    else failed += batch.length;
    onProgress && onProgress(Math.min(b + 100, todo.length), todo.length);
  }
  saveElevCache();
  interpolateElevation(points);
  return { ok: failed < todo.length * 0.5 || !todo.length };
}
export function interpolateElevation(points) {
  let prev = -1;
  for (let i = 0; i < points.length; i++) {
    if (points[i][2] == null) continue;
    if (prev >= 0 && i - prev > 1) for (let k = prev + 1; k < i; k++)
      points[k][2] = points[prev][2] + (points[i][2] - points[prev][2]) * (k - prev) / (i - prev);
    prev = i;
  }
  // extrémités sans valeur : on prolonge la plus proche
  const first = points.findIndex(p => p[2] != null);
  if (first > 0) for (let k = 0; k < first; k++) points[k][2] = points[first][2];
  if (prev >= 0) for (let k = prev + 1; k < points.length; k++) points[k][2] = points[prev][2];
}

// --------------------------------------------------------------- route entre des lieux
// À pied et à vélo : OSRM (les vélos n'ont jamais accès aux autoroutes). En voiture ou à moto : Valhalla, car OSRM refuse l'option « sans autoroute ».
// Valhalla à vélo s'arrête à 150 km par demande, trop court pour un voyage (essais du 27/12/2026).
// Deux serveurs de l'association FOSSGIS. Conditions (lues le 27/12/2026, https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/) :
// une requête par seconde au plus, 10 par minute en moyenne pour tout le site, OpenStreetMap cité avec un lien vers openstreetmap.org/fixthemap.
const OSRM = { pied: "https://routing.openstreetmap.de/routed-foot/route/v1/foot/", velo: "https://routing.openstreetmap.de/routed-bike/route/v1/bike/" };
const CAR = "https://valhalla1.openstreetmap.de/route?json=";
const PANNE = "Le calcul de route ne répond pas pour l'instant.";
let lastRoute = Promise.resolve();
function routeJson(url, read, headers) {
  return cached(url, async () => {
    const turn = lastRoute; let free; lastRoute = new Promise(ok => { free = ok; });
    await turn;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers });
      return read(await r.json().catch(() => null), r.ok);
    } finally { setTimeout(free, 1100); }
  });
}
// `pts` : [[lat, lon], …] ; `mode` : voir MODES dans config.js. Renvoie { line: [[lat, lon], …], legs: [km de chaque étape], off: [km entre chaque lieu et la route] },
// ou null s'il n'y a pas de route (île, mer…). Une panne du service lève une erreur.
export function routeBetween(pts, mode) {
  if (mode === "road") return carRoute(pts);
  const url = (mode === "velo" ? OSRM.velo : OSRM.pied) + pts.map(p => `${(+p[1]).toFixed(5)},${(+p[0]).toFixed(5)}`).join(";") + "?overview=full&geometries=polyline&steps=false";
  return routeJson(url, (j, ok) => {
    if (j?.code === "NoRoute" || j?.code === "NoSegment") return null;
    if (!ok || j?.code !== "Ok") throw new Error(PANNE);
    const w = j.routes[0];
    return { line: polyline(w.geometry), legs: w.legs.map(l => l.distance / 1000), off: j.waypoints.map(p => p.distance / 1000) };
  });
}
// Le plus court en km, sans autoroute. Le service prévient qu'il ne garantit pas « exclude_highways » : on lit donc dans sa réponse
// s'il reste une autoroute (has_highway) ; dans ce cas, second essai qui les évite autrement, et sinon l'écran le dit (highway).
// Même réponse que routeBetween, sauf que chaque étape a déjà sa ligne : { parts: [[[lat, lon], …], …], off, highway }
async function carRoute(pts) {
  let r = null;
  for (const auto of [{ shortest: true, exclude_highways: true }, { use_highways: 0 }]) {
    const q = { locations: pts.map(p => ({ lat: +(+p[0]).toFixed(5), lon: +(+p[1]).toFixed(5) })), costing: "auto", costing_options: { auto }, directions_type: "none" };
    const s = await routeJson(CAR + encodeURIComponent(JSON.stringify(q)), (j, ok) => {
      if ([154, 170, 171, 442].includes(j?.error_code)) return null;   // plus de 1 500 km, pas de route proche, ou aucune route entre les deux
      if (!ok || !j?.trip?.legs) throw new Error(PANNE);
      const parts = j.trip.legs.map(l => polyline(l.shape, 1e6)), ends = [parts[0][0], ...parts.map(l => l.at(-1))];
      return { parts, off: pts.map((p, i) => distKm(p, ends[i])), highway: !!j.trip.summary.has_highway };
    }, { "X-Client-Id": "mytrackeditions.com" });   // demandé par Valhalla aux sites publics
    if (!s) return r;
    if (!s.highway) return s;
    r ||= s;
  }
  return r;
}
// format « polyline » : écarts successifs, en 1e-5 degré (1e-6 pour Valhalla)
function polyline(s, z = 1e5) {
  const out = []; let i = 0, la = 0, lo = 0;
  const next = () => { let b, v = 0, k = 0; do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << k; k += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
  while (i < s.length) { la += next(); lo += next(); out.push([la / z, lo / z]); }
  return out;
}

// --------------------------------------------------------------- villes d'étape
let lastCall = 0;
const geoCache = new Map();
// Nominatim : 1 requête par seconde au plus (règle d'usage d'OpenStreetMap)
export async function geocode(name, bbox) {
  const k = name + "|" + (bbox || []).map(v => v.toFixed(2)).join(",");
  if (geoCache.has(k)) return geoCache.get(k);
  const wait = lastCall + 1100 - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastCall = Date.now();
  let url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&accept-language=fr&q=${encodeURIComponent(name)}`;
  if (bbox) url += `&viewbox=${bbox[1]},${bbox[2]},${bbox[3]},${bbox[0]}&bounded=1`;
  const res = (await getJson(url)).map(r => ({ name: r.name || r.display_name, display: r.display_name, lat: +r.lat, lon: +r.lon, type: r.type }));
  geoCache.set(k, res);
  return res;
}

// --------------------------------------------------------------- suggestions pendant la saisie
// Photon (komoot, données OpenStreetMap) est fait pour la saisie semi-automatique ; Nominatim l'interdit
// dans ses règles d'usage. Recherche limitée aux lieux habités (place=*), priorité à la France.
const KEEP = ["city", "town", "village", "hamlet", "locality", "isolated_dwelling", "municipality", "suburb", "neighbourhood", "quarter"];
const suggCache = new Map();
// `near` : point autour duquel chercher d'abord (étape à changer), au lieu de toute la France
export async function suggestPlaces(q, signal, near) {
  q = q.trim();
  const bias = near ? `lat=${near.lat.toFixed(2)}&lon=${near.lon.toFixed(2)}&zoom=9&location_bias_scale=0.1` : "lat=46.6&lon=2.4&location_bias_scale=0.3", ck = q + "|" + bias;
  if (suggCache.has(ck)) return suggCache.get(ck);
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=fr&limit=20&osm_tag=place&${bias}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`Suggestions indisponibles (${r.status})`);
  const j = await r.json();
  const seen = new Set(), out = [];
  for (const f of j.features || []) {
    const p = f.properties || {};
    if (!p.name || (p.osm_value && !KEEP.includes(p.osm_value))) continue;
    const where = [p.county || p.city, p.state, p.country].filter((v, i, a) => v && v !== p.name && a.indexOf(v) === i).join(", ");
    const key = p.name + "|" + where;
    if (seen.has(key)) continue; seen.add(key);
    out.push({ name: p.name, where, type: p.osm_value || "", lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] });
  }
  const res = out.slice(0, near ? 20 : 7);   // ordre de Photon (pertinence), déjà bon pour les communes
  suggCache.set(ck, res);
  return res;
}

// --------------------------------------------------------------- itinéraires passant par un point
const merc3857 = (lat, lon) => [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
export async function routesNear(lat, lon, radiusM = 2000) {
  const [x, y] = merc3857(lat, lon);
  const k = 1 / Math.cos(lat * Math.PI / 180);   // mètres Mercator par mètre réel
  const r = radiusM * k;
  const s = await getJson(`${WMT}/list/by_area?limit=50&bbox=${[x - r, y - r, x + r, y + r].map(v => v.toFixed(0)).join(",")}`);
  return (s.results || []).map(r => ({ id: r.id, ref: r.ref || "", name: r.name || "", group: r.group || "", itinerary: (r.itinerary || []).join(" → ") }));
}

// --------------------------------------------------------------- villages et hébergements le long du tracé
// points : [[lat, lon], ...] (tracé raréfié, ~1 point tous les 1-2 km)
// Serveurs Overpass publics, essayés dans l'ordre : le serveur d'OSM France répond vite (testé le 21/12/2026,
// couvre aussi l'Espagne) ; overpass-api.de est souvent saturé (502) ; une réponse non JSON compte comme un échec.
const OVERPASS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
function overpass(q) { return cached("overpass:" + q, () => overpassFetch(q)); }
async function overpassFetch(q) {
  let last = "";
  for (const url of OVERPASS) {
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 60000);
      const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(q), signal: ctl.signal });
      clearTimeout(timer);
      if (r.ok) return await r.json();
      last = `${r.status} ${new URL(url).host}`;
    } catch (e) { last = `${e.name === "AbortError" ? "délai dépassé" : e.message} ${new URL(url).host}`; }
  }
  throw new Error(`Service de cartes OpenStreetMap indisponible (${last})`);
}

// Petites boîtes le long du tracé : bien plus rapide qu'un « around » sur une longue polyligne.
// Le tri fin (distance au tracé) est fait ensuite dans le navigateur.
function boxesAlong(points) {
  const pad = 0.02, boxes = [];
  for (let i = 0; i < points.length; i += 12) {
    const chunk = points.slice(i, i + 13);
    const la = chunk.map(p => p[0]), lo = chunk.map(p => p[1]);
    boxes.push([Math.min(...la) - pad, Math.min(...lo) - pad, Math.max(...la) + pad, Math.max(...lo) + pad].map(v => v.toFixed(3)).join(","));
  }
  return boxes;
}

export async function placesAlong(points) {
  const boxes = boxesAlong(points);
  const q = `[out:json][timeout:60];
(${boxes.map(b => `node["place"~"^(city|town|village|hamlet)$"]["name"](${b});`).join("")})->.p;
.p out;
(${boxes.map(b => `nwr["tourism"~"^(hotel|guest_house|hostel|alpine_hut|chalet|camp_site|wilderness_hut)$"](${b});`).join("")});
out center;`;
  const j = await overpass(q);
  const places = [], lodging = [];
  for (const e of j.elements || []) {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (lat == null) continue;
    if (e.tags?.place) places.push({ name: e.tags.name, type: e.tags.place, lat, lon, pop: +e.tags.population || 0, wd: e.tags.wikidata ? 1 : 0 });
    else lodging.push([lat, lon]);
  }
  return { places, lodging };
}

// Villes et villages autour de quelques points (bouts des traces importées)
export async function placesAround(points) {
  const boxes = points.map(([la, lo]) => { const c = 0.055 / Math.max(0.2, Math.cos(la * Math.PI / 180)); return [la - 0.055, lo - c, la + 0.055, lo + c].map(v => v.toFixed(3)).join(","); });
  const j = await overpass(`[out:json][timeout:30];(${[...new Set(boxes)].map(b => `node["place"~"^(city|town|village|hamlet)$"]["name"](${b});`).join("")});out;`);
  return (j.elements || []).filter(e => e.lat != null && e.tags?.name).map(e => ({ name: e.tags.name, type: e.tags.place, lat: e.lat, lon: e.lon, pop: +e.tags.population || 0, wd: e.tags.wikidata ? 1 : 0 }));
}

// Tous les lieux nommés où l'on peut s'arrêter (saisie d'une étape hors de la liste des villages) :
// hébergements, stations de ski, cols, abris, gares, lieux-dits… avec leur nature en clair.
const SPOTS = [
  ['node["place"~"^(city|town|village|hamlet|isolated_dwelling|locality|farm)$"]', t => t.place && ({ city: "ville", town: "ville", village: "village", hamlet: "hameau" }[t.place] || "lieu-dit")],
  ['nwr["tourism"~"^(hotel|guest_house|hostel|alpine_hut|chalet|camp_site|wilderness_hut|apartment|motel)$"]', t => ({ hotel: "hôtel", motel: "hôtel", guest_house: "gîte ou chambre d'hôtes", hostel: "gîte d'étape", alpine_hut: "refuge", wilderness_hut: "cabane", chalet: "gîte", apartment: "gîte", camp_site: "camping" })[t.tourism]],
  ['nwr["landuse"="winter_sports"]', t => t.landuse === "winter_sports" && "station de ski"],
  ['node["natural"~"^(saddle|peak)$"]', t => ({ saddle: "col", peak: "sommet" })[t.natural]],
  ['node["mountain_pass"="yes"]', t => t.mountain_pass === "yes" && "col"],
  ['nwr["amenity"~"^(shelter|monastery)$"]', t => ({ shelter: "abri", monastery: "monastère" })[t.amenity]],
  ['nwr["railway"~"^(station|halt)$"]', t => /^(station|halt)$/.test(t.railway || "") && "gare"],
  ['node["tourism"="information"]["information"!~"^(board|map|route_marker)$"]', t => t.tourism === "information" && "point repère"],
];
export async function spotsAlong(points) {
  const boxes = boxesAlong(points);
  const j = await overpass(`[out:json][timeout:60];(${SPOTS.map(([f]) => boxes.map(b => `${f}["name"](${b});`).join("")).join("")});out center;`);
  const out = [];
  for (const e of j.elements || []) {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, t = e.tags || {};
    const rank = SPOTS.findIndex(([, kind]) => kind(t));
    if (lat == null || !t.name || rank < 0) continue;
    out.push({ name: t.name.replace(/\s+/g, " ").trim(), kind: SPOTS[rank][1](t), rank, type: t.place || "", pop: +t.population || 0, wd: t.wikidata ? 1 : 0, lat, lon });
  }
  return out;
}

// --------------------------------------------------------------- régions traversées
// Pour chaque point : les régions naturelles qui le contiennent (OSM place=region, ex. Velay, Margeride,
// Aubrac, Cévennes, Larzac, Massif du Mont-Blanc ; ou natural=plateau|massif|mountain_range),
// et, en secours, le département / la province (France, Espagne) ou la région / le canton ailleurs.
export async function regionsAt(points) {
  const q = `[out:json][timeout:60];` + points.map((p, i) =>
    `is_in(${p[0].toFixed(5)},${p[1].toFixed(5)})->.a${i};make sep i=${i};out;` +
    `area.a${i}["boundary"="administrative"]["admin_level"~"^(2|4|6)$"];out tags;` +
    `area.a${i}["place"="region"];out tags;area.a${i}["natural"~"^(plateau|massif|mountain_range)$"];out tags;`).join("");
  const j = await overpass(q);
  const res = points.map(() => ({ natural: [] }));
  let cur = -1;
  for (const e of j.elements || []) {
    if (e.type === "sep") { cur = +e.tags.i; continue; }
    if (cur < 0) continue;
    const t = e.tags || {};
    // nom dans chaque langue de l'affiche (à défaut, le nom local)
    const names = { fr: t["name:fr"] || t.name, en: t["name:en"] || t.name, es: t["name:es"] || t.name };
    if (!names.fr) continue;
    if (t.boundary === "administrative") {
      if (t.admin_level === "2") res[cur].country = t["ISO3166-1"] || t["ISO3166-1:alpha2"] || "";
      else res[cur]["l" + t.admin_level] = names;
    } else if (!res[cur].natural.some(n => n.fr === names.fr)) res[cur].natural.push(names);
  }
  return res.map(r => ({ natural: r.natural, admin: (["FR", "ES"].includes(r.country) ? r.l6 || r.l4 : r.l4 || r.l6) || null }));
}
