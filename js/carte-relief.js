// Carte en relief (prototype) : le terrain est dessiné à partir des altitudes réelles, éclairé depuis le nord-ouest.
// incl : inclinaison de la vue en degrés (90 = vu du dessus, 45 = vue en 3D). La projection est parallèle : l'échelle est-ouest reste juste.
// exag : hauteurs multipliées par ce nombre, pour que le relief se voie (à annoncer sur l'affiche).
import { loadRelief } from "./relief.js";

const H = Math.PI * 6378137, uv = (x, y) => [(x + H) / 2 / H, (H - y) / 2 / H];
const lat = y => 2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2;
const mix = (a, b, t) => a + (b - a) * t, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// Teintes selon l'altitude, étalées entre le point le plus bas et le plus haut de la carte ; blanc seulement en haute montagne
function teintes(lo, hi, mono) {
  const c = mono ? ["#c9c9c9", "#d6d6d6", "#e2e2e2", "#eeeeee", "#ffffff"] : ["#a3c48d", "#bfd3a0", "#dcd9b4", "#e6dfcd", "#ffffff"];
  const pas = [lo, mix(lo, hi, .3), mix(lo, hi, .58), Math.min(2700, mix(lo, hi, .85)), 3400], t = c.map(hex);
  return e => { let i = 0; while (i < 3 && e > pas[i + 1]) i++; const f = Math.max(0, Math.min(1, (e - pas[i]) / (pas[i + 1] - pas[i] || 1))); return t[i].map((v, j) => mix(v, t[i + 1][j], f)); };
}

// Altitudes autour du chemin et projection inclinée
export async function preparer(pts, mppPx, { incl = 90, exag = 0 }) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const d = Math.max(x1 - x0, y1 - y0), a = uv(x0 - d, y1 + d * 1.3), b = uv(x1 + d, y0 - d * 1.3);
  const R = await loadRelief([...a, ...b], mppPx / 2 / H, { maxTiles: 200, maxZoom: 13 });
  const ele = (x, y) => R.ele(...uv(x, y)) ?? 0;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 80; i++) for (let j = 0; j <= 80; j++) { const e = ele(mix(x0 - d * .2, x1 + d * .2, i / 80), mix(y0 - d * .2, y1 + d * .2, j / 80)); lo = Math.min(lo, e); hi = Math.max(hi, e); }
  lo = Math.max(0, lo);
  const m = 1 / Math.cos(lat((y0 + y1) / 2));   // un mètre au sol, en mètres Mercator
  exag ||= Math.round(Math.max(1, Math.min(2.5, (incl < 80 ? .17 : .11) * d / (hi - lo) / m)) * 10) / 10;
  const r = incl * Math.PI / 180, S = Math.sin(r), C = Math.cos(r) * m * exag;
  const proj = (x, y) => [x, y * S + (Math.max(lo, ele(x, y)) - lo) * C];
  return { ele, lo, hi, m, exag, S, C, proj, incl, manque: R.missing };
}

// Dessine le terrain dans le rectangle out (px de sortie). from(px, py) : px de sortie → coordonnées projetées.
export function peindre(ctx, R, out, from, eau, { mono, bleu }) {
  const W = Math.round(out.w), Ht = Math.round(out.h), [X0, Y0] = from(out.x, out.y), [X1, Y1] = from(out.x + W, out.y + Ht);
  const px = (X1 - X0) / W, haut = (R.hi - R.lo) * R.C * 1.4;
  const sy0 = Y0 / R.S, sy1 = (Y1 - haut) / R.S, pas = px * (R.C > 1e-6 ? .7 : 1), nb = Math.ceil((sy0 - sy1) / pas), w = W + 2;
  // altitudes sur une grille au sol, puis lumière
  const E = new Float32Array(w * nb);
  for (let j = 0; j < nb; j++) for (let i = 0; i < w; i++) E[j * w + i] = R.ele(X0 + (i - 1) * px, sy1 + j * pas);
  const flou = (src, r) => {   // moyenne glissante : grandes formes, sans le grain
    const t = new Float32Array(src.length), o = new Float32Array(src.length);
    for (let j = 0; j < nb; j++) { let s = 0, n = 0; for (let i = -r; i < w; i++) { if (i + r < w) { s += src[j * w + i + r]; n++; } if (i - r - 1 >= 0) { s -= src[j * w + i - r - 1]; n--; } if (i >= 0) t[j * w + i] = s / n; } }
    for (let i = 0; i < w; i++) { let s = 0, n = 0; for (let j = -r; j < nb; j++) { if (j + r < nb) { s += t[(j + r) * w + i]; n++; } if (j - r - 1 >= 0) { s -= t[(j - r - 1) * w + i]; n--; } if (j >= 0) o[j * w + i] = s / n; } }
    return o;
  };
  const u = Math.max(1, Math.round(W / 1035)), G = flou(E, 7 * u), z = R.m * R.exag;
  const pente = (A, i, j, d, f) => {
    const k = j * w + i, l = Math.min(d, i), r = Math.min(d, w - 1 - i), b = Math.min(d, j), t = Math.min(d, nb - 1 - j);
    const gx = (A[k + r] - A[k - l]) / ((r + l) * px) * f, gy = (A[k + t * w] - A[k - b * w]) / ((t + b) * pas) * f, n = Math.hypot(gx, gy, 1);
    return (.5 * gx - .5 * gy + .707) / n;   // lumière du nord-ouest, à 45°
  };
  const T = teintes(R.lo, R.hi, mono), B = hex(bleu), im = ctx.createImageData(W, Ht), D = im.data, vu = new Float32Array(W * Ht), F = Math.max(1.1, Math.min(z, 2) * .8);
  const ray = 26 * u;
  for (let i = 0; i < W; i++) {
    let plus = Ht;
    for (let j = 0; j < nb && plus > 0; j++) {
      const k = j * w + i + 1, e = E[k], Y = sy1 + j * pas;
      const sy = Math.floor((Y0 - (Y * R.S + (Math.max(R.lo, e) - R.lo) * R.C)) / px);
      if (sy >= plus) continue;
      let c, X = X0 + i * px;
      const wa = eau ? eau(X, Y) : 0;
      let l = .62 * pente(E, i + 1, j, u, F) + .38 * pente(G, i + 1, j, 4 * u, F * 1.5);
      let om = 0;   // ombre portée douce
      for (let s = 2 * u; s < ray; s += 2 * u) { const a = i + 1 - s, q = j + Math.round(s * px / pas); if (a < 0 || q >= nb) break; om = Math.max(om, (E[q * w + a] - e) * Math.min(z, 2) / (s * px * 1.414) - .75); }
      const creux = Math.max(-1, Math.min(1, (e - G[k]) * z / (px * 14 * u)));
      l = (l - .707) * 1.05 - Math.min(.16, Math.max(0, om) * .4) + creux * .1;
      c = T(e);
      const s = l < 0 ? Math.max(-.62, l) : 0, h = l > 0 ? Math.min(.55, l * 1.3) : 0, O = mono ? [40, 40, 40] : [38, 58, 62];   // ombres bleu-vert, jamais noires
      c = c.map((v, n) => mix(mix(v, O[n], -s), 255, h));
      if (wa) c = c.map((v, n) => mix(v, B[n], wa));
      const bas = Math.min(plus, Ht), t = Math.max(0, sy);
      for (let y = t; y < bas; y++) { const q = (y * W + i) * 4; D[q] = c[0]; D[q + 1] = c[1]; D[q + 2] = c[2]; D[q + 3] = 255; vu[y * W + i] = Y; }
      plus = Math.min(plus, Math.max(0, sy));
    }
  }
  const cv = document.createElement("canvas"); cv.width = W; cv.height = Ht; cv.getContext("2d").putImageData(im, 0, 0);
  ctx.drawImage(cv, Math.round(out.x), Math.round(out.y));
  // un point du sol est caché quand le terrain visible à cet endroit est nettement plus proche de nous
  return (X, Y, a, b) => { const i = Math.round(a - out.x), j = Math.round(b - out.y); return i >= 0 && j >= 0 && i < W && j < Ht && Y - vu[j * W + i] > 12 * px * u; };
}
