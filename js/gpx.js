// Lecture des fichiers GPX et calculs sur le tracé.
// Un point du tracé : [lat, lon, ele|null, km cumulés]
// Un point brut (avant withKm) peut porter GAP en 4e place : la trace s'arrête au point d'avant et reprend ici.
// Le saut ne compte pas dans les km et n'est pas dessiné ; withKm le signale par `true` en 5e place.
export const GAP = "gap";

export function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Fichier GPX illisible");
  let nodes = [...doc.getElementsByTagName("trkpt")];
  if (!nodes.length) nodes = [...doc.getElementsByTagName("rtept")];
  if (!nodes.length) throw new Error("Aucun point de tracé (trkpt ou rtept) dans ce GPX");
  // heure du premier point ; celle de l'en-tête (metadata) est souvent la date d'export, on ne s'y fie pas
  const read = (list, nameEl) => {
    const points = list.map(n => {
      const e = n.getElementsByTagName("ele")[0];
      const ele = e ? parseFloat(e.textContent) : NaN;
      return [parseFloat(n.getAttribute("lat")), parseFloat(n.getAttribute("lon")), Number.isFinite(ele) ? ele : null];
    }).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    const t = list[0]?.getElementsByTagName("time")[0]?.textContent.trim();
    return { name: nameEl ? nameEl.textContent.trim() : "", points, time: t && Number.isFinite(Date.parse(t)) ? t : null };
  };
  // un même fichier peut contenir plusieurs sorties datées (export groupé) : une trace pour chacune
  const trks = [...doc.getElementsByTagName("trk")].map(t => read([...t.getElementsByTagName("trkpt")], t.querySelector(":scope > name"))).filter(t => t.points.length > 1);
  const whole = read(nodes, doc.querySelector("trk > name, rte > name, metadata > name"));
  return { ...whole, parts: trks.length > 1 && trks.every(t => t.time) ? trks : [whole] };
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
  let km = 0, gap = false;
  for (const p of points) {
    if (p[3] === GAP) gap = true;
    if (out.length) {
      const d = distKm(out[out.length - 1], p);
      if (d < 0.001) continue;
      if (!gap) km += d;
    }
    out.push(gap && out.length ? [p[0], p[1], p[2], km, true] : [p[0], p[1], p[2], km]);
    gap = false;
  }
  return out;
}
// Point brut correspondant à un point de withKm
export const rawPoint = p => p[4] ? [p[0], p[1], p[2], GAP] : [p[0], p[1], p[2]];

// Garde les points bruts choisis par `keep(point, i)` sans perdre les coupures
export function sift(points, keep) {
  const out = [];
  let gap = false;
  points.forEach((p, i) => {
    if (p[3] === GAP) gap = true;
    if (!keep(p, i)) return;
    out.push(gap && out.length ? [p[0], p[1], p[2], GAP] : [p[0], p[1], p[2]]);
    gap = false;
  });
  return out;
}
// Un point sur `step`, avec les extrémités, le bord des coupures et les étapes (`pins`)
export function thin(points, step, pins = []) {
  const at = new Set(pins.filter(s => s?.lat != null).map(s => s.lat + "," + s.lon));
  return sift(points, (p, i) => i % step === 0 || i === points.length - 1 || p[3] === GAP || points[i + 1]?.[3] === GAP || at.has(p[0] + "," + p[1]));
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

// Profil rééchantillonné tous les `step` km : [[km, ele], ...], avec `true` en plus juste après une coupure
export function profile(track, step = 0.25) {
  const total = track[track.length - 1][3];
  const out = [], gaps = track.filter(p => p[4]).map(p => p[3]);
  const add = (k, e) => { const a = out.at(-1)?.[0]; out.push(gaps.some(g => a <= g && g < k) ? [k, e, true] : [k, e]); };
  for (let k = 0; k <= total + 1e-9; k += step) {
    const p = pointAtKm(track, k);
    if (p[2] != null) add(k, p[2]);
  }
  const lastEle = track[track.length - 1][2];
  if (lastEle != null && (!out.length || out[out.length - 1][0] < total)) add(total, lastEle);
  return out;
}

export function hasElevation(track) {
  return track.filter(p => p[2] != null).length > track.length * 0.5;
}

// Dénivelé positif estimé sur le profil rééchantillonné à 250 m
export function elevationGain(prof) {
  let g = 0;
  for (let i = 1; i < prof.length; i++) { if (prof[i][2]) continue; const d = prof[i][1] - prof[i - 1][1]; if (d > 0) g += d; }
  return g;
}

export function maxElevation(track) {
  let m = -Infinity;
  for (const p of track) if (p[2] != null && p[2] > m) m = p[2];
  return Number.isFinite(m) ? m : null;
}
