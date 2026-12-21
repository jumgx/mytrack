// Données en ligne (gratuites, sans clé) :
//  - Waymarked Trails (OpenStreetMap) : recherche d'un GR, tracé ordonné, altitudes
//  - Nominatim (OpenStreetMap) : position des villes d'étape
//  - Open-Meteo : altitudes de secours (tracé importé sans altitude)

const WMT = "https://hiking.waymarkedtrails.org/api/v1";
const R = 6378137;
const unmerc = (x, y) => [(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI, x / R * 180 / Math.PI];

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Service indisponible (${r.status}) : ${new URL(url).host}`);
  return r.json();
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

// --------------------------------------------------------------- tracé ordonné
export async function fetchRoute(id) {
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
  // orientation : chaque tronçon part de la fin du précédent
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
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
  const pts = [];
  for (const w of ways) for (const c of w.c) {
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

// Altitudes Waymarked (échantillons tous les ~50 m), rapprochées du tracé
export async function fetchRouteElevation(id, route) {
  const e = await getJson(`${WMT}/details/relation/${id}/way-elevation`);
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

// Altitudes Open-Meteo (modèle Copernicus 90 m), par lots de 100 points
export async function fillElevationOpenMeteo(points, onProgress) {
  const idx = points.map((p, i) => i).filter(i => points[i][2] == null);
  // pour limiter les appels : un point sur n, puis interpolation
  const step = Math.max(1, Math.ceil(idx.length / 2000));
  const pick = idx.filter((_, j) => j % step === 0 || j === idx.length - 1);
  for (let b = 0; b < pick.length; b += 100) {
    const batch = pick.slice(b, b + 100);
    const lat = batch.map(i => points[i][0].toFixed(5)).join(","), lon = batch.map(i => points[i][1].toFixed(5)).join(",");
    const r = await getJson(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`);
    batch.forEach((i, j) => { points[i][2] = r.elevation[j]; });
    onProgress && onProgress(Math.min(b + 100, pick.length), pick.length);
  }
  // interpolation des points restants
  let prev = -1;
  for (let i = 0; i < points.length; i++) {
    if (points[i][2] == null) continue;
    if (prev >= 0 && i - prev > 1) for (let k = prev + 1; k < i; k++)
      points[k][2] = points[prev][2] + (points[i][2] - points[prev][2]) * (k - prev) / (i - prev);
    prev = i;
  }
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
async function overpass(q) {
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

export async function placesAlong(points) {
  // Requête par petites boîtes le long du tracé : bien plus rapide qu'un « around » sur une longue polyligne.
  // Le tri fin (distance au tracé) est fait ensuite dans le navigateur.
  const pad = 0.02, boxes = [];
  for (let i = 0; i < points.length; i += 12) {
    const chunk = points.slice(i, i + 13);
    const la = chunk.map(p => p[0]), lo = chunk.map(p => p[1]);
    boxes.push([Math.min(...la) - pad, Math.min(...lo) - pad, Math.max(...la) + pad, Math.max(...lo) + pad].map(v => v.toFixed(3)).join(","));
  }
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
    if (e.tags?.place) places.push({ name: e.tags.name, type: e.tags.place, lat, lon });
    else lodging.push([lat, lon]);
  }
  return { places, lodging };
}
