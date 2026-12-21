// Lecture des fichiers GPX et calculs sur le tracé.
// Un point du tracé : [lat, lon, ele|null, km cumulés]

export function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Fichier GPX illisible");
  let nodes = [...doc.getElementsByTagName("trkpt")];
  if (!nodes.length) nodes = [...doc.getElementsByTagName("rtept")];
  if (!nodes.length) throw new Error("Aucun point de tracé (trkpt ou rtept) dans ce GPX");
  const pts = nodes.map(n => {
    const e = n.getElementsByTagName("ele")[0];
    const ele = e ? parseFloat(e.textContent) : NaN;
    return [parseFloat(n.getAttribute("lat")), parseFloat(n.getAttribute("lon")), Number.isFinite(ele) ? ele : null];
  }).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const nameEl = doc.querySelector("trk > name, rte > name, metadata > name");
  const time = doc.getElementsByTagName("time")[0];
  return { name: nameEl ? nameEl.textContent.trim() : "", points: pts, time: time ? time.textContent : null };
}

const R_EARTH = 6371.0088;
export function distKm(a, b) {
  const toR = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(s));
}

// Ajoute les km cumulés ; enlève les points en double.
export function withKm(points) {
  const out = [];
  let km = 0;
  for (const p of points) {
    if (out.length) {
      const d = distKm(out[out.length - 1], p);
      if (d < 0.001) continue;
      km += d;
    }
    out.push([p[0], p[1], p[2], km]);
  }
  return out;
}

// Plusieurs fichiers (un par jour) → un seul tracé + km de fin de chaque fichier.
export function mergeTracks(parsed) {
  const all = [];
  const ends = [];
  for (const g of parsed) {
    all.push(...g.points);
    ends.push(all.length - 1);
  }
  const track = withKm(all);
  const raw = withKmIndexMap(all);
  return { track, endKm: ends.map(e => raw[e]) };
}

function withKmIndexMap(points) {
  const km = [0];
  for (let i = 1; i < points.length; i++) km.push(km[i - 1] + distKm(points[i - 1], points[i]));
  return km;
}

// Point (lat, lon, ele) à un km donné, par interpolation.
export function pointAtKm(track, km) {
  if (km <= 0) return track[0];
  const last = track[track.length - 1];
  if (km >= last[3]) return last;
  let lo = 0, hi = track.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (track[m][3] < km) lo = m; else hi = m; }
  const a = track[lo], b = track[hi], t = (km - a[3]) / (b[3] - a[3] || 1);
  const ele = a[2] != null && b[2] != null ? a[2] + (b[2] - a[2]) * t : (a[2] ?? b[2]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ele, km];
}

// Profil rééchantillonné tous les `step` km : [[km, ele], ...]
export function profile(track, step = 0.25) {
  const total = track[track.length - 1][3];
  const out = [];
  for (let k = 0; k <= total + 1e-9; k += step) {
    const p = pointAtKm(track, k);
    if (p[2] != null) out.push([k, p[2]]);
  }
  const lastEle = track[track.length - 1][2];
  if (lastEle != null && (!out.length || out[out.length - 1][0] < total)) out.push([total, lastEle]);
  return out;
}

export function hasElevation(track) {
  return track.filter(p => p[2] != null).length > track.length * 0.5;
}

// Dénivelé positif estimé sur le profil rééchantillonné à 250 m
export function elevationGain(prof) {
  let g = 0;
  for (let i = 1; i < prof.length; i++) { const d = prof[i][1] - prof[i - 1][1]; if (d > 0) g += d; }
  return g;
}

export function maxElevation(track) {
  let m = -Infinity;
  for (const p of track) if (p[2] != null && p[2] > m) m = p[2];
  return Number.isFinite(m) ? m : null;
}
