// Relief des styles d'affiche : altitudes du terrain autour du chemin (tuiles « Terrarium », jeu Terrain Tiles
// d'AWS Open Data). Chaque pixel code une altitude : rouge × 256 + vert + bleu / 256 − 32768 (en mètres).
// Conditions : usage libre, sources à citer (voir RELIEF.credit dans config.js et le README).
// Coordonnées : Mercator ramené entre 0 et 1 (x vers l'est, y vers le sud).

import { RELIEF } from "./config.js";

const VIDE = -32768, MAX = 420;      // tuiles décodées gardées en mémoire (128 Ko chacune)
const cache = new Map();
async function decode(z, x, y) {
  const url = RELIEF.url.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status);
  const img = await createImageBitmap(await r.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, 256, 256).data, out = new Int16Array(65536);
  for (let i = 0; i < 65536; i++) out[i] = Math.max(-32767, Math.round(d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768));
  return out;
}
function tile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (p) { cache.delete(key); cache.set(key, p); return p; }
  p = decode(z, x, y).catch(() => decode(z, x, y)).catch(() => { cache.delete(key); return null; });
  cache.set(key, p);
  if (cache.size > MAX) cache.delete(cache.keys().next().value);
  return p;
}

// Altitudes du rectangle [x0, y0, x1, y1] ; `unit` : taille du plus petit détail utile (même unité) ;
// maxTiles : au-delà, on prend un zoom plus large. Renvoie { ele(x, y) → mètres ou null, z, missing, total }.
export async function loadRelief([x0, y0, x1, y1], unit, { maxTiles = 80, maxZoom = 12, onProgress } = {}) {
  let z = Math.max(3, Math.min(maxZoom, Math.ceil(-Math.log2(unit * 256) - 0.4))), b;
  for (;; z--) {
    const n = 2 ** z, cl = v => Math.max(0, Math.min(n - 1, Math.floor(v * n)));
    const m = 1 / 256 / n;             // un pixel de plus autour, pour l'interpolation
    b = { n, tx0: cl(x0 - m), tx1: cl(x1 + m), ty0: cl(y0 - m), ty1: cl(y1 + m) };
    if (z <= 3 || (b.tx1 - b.tx0 + 1) * (b.ty1 - b.ty0 + 1) <= maxTiles) break;
  }
  const w = (b.tx1 - b.tx0 + 1) * 256, h = (b.ty1 - b.ty0 + 1) * 256, g = new Int16Array(w * h).fill(VIDE), jobs = [];
  for (let ty = b.ty0; ty <= b.ty1; ty++) for (let tx = b.tx0; tx <= b.tx1; tx++) jobs.push([tx, ty]);
  let next = 0, done = 0, missing = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (next < jobs.length) {
      const [tx, ty] = jobs[next++], t = await tile(z, tx, ty);
      if (!t) missing++;
      else for (let j = 0; j < 256; j++) g.set(t.subarray(j * 256, j * 256 + 256), ((ty - b.ty0) * 256 + j) * w + (tx - b.tx0) * 256);
      onProgress?.(++done, jobs.length);
    }
  }));
  const N = b.n * 256, X0 = b.tx0 * 256 + 0.5, Y0 = b.ty0 * 256 + 0.5;
  const ele = (mx, my) => {
    const x = mx * N - X0, y = my * N - Y0;
    if (!(x >= 0 && y >= 0 && x < w - 1 && y < h - 1)) return null;
    const i = x | 0, j = y | 0, a = x - i, c = y - j, k = j * w + i, p = g[k], q = g[k + 1], r = g[k + w], s = g[k + w + 1];
    if (p === VIDE || q === VIDE || r === VIDE || s === VIDE) return null;
    return (p * (1 - a) + q * a) * (1 - c) + (r * (1 - a) + s * a) * c;
  };
  return { ele, z, missing, total: jobs.length };
}
