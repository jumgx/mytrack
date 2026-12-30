// Carte en relief, vue 3D (choix du 30/12) : le terrain est dessiné à partir des altitudes réelles, éclairé depuis le nord-ouest.
// Vue de biais, depuis le sud, en projection parallèle : l'échelle est-ouest reste juste partout.
// Les hauteurs sont accentuées (exag) pour que le relief se voie : jusqu'à 2,5 fois.
import { loadRelief } from "./relief.js";

const INCL = 36 * Math.PI / 180;   // hauteur du regard au-dessus de l'horizon
const H = Math.PI * 6378137, uv = (x, y) => [(x + H) / 2 / H, (H - y) / 2 / H];
const lat = y => 2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2;
const mix = (a, b, t) => a + (b - a) * t, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// Teintes selon l'altitude, étalées entre le point le plus bas et le plus haut de la carte ; blanc seulement en haute montagne
function teintes(lo, hi, mono) {
  const c = mono ? ["#c9c9c9", "#d6d6d6", "#e2e2e2", "#eeeeee", "#ffffff"] : ["#a3c48d", "#bfd3a0", "#dcd9b4", "#e6dfcd", "#ffffff"];
  const pas = [lo, mix(lo, hi, .3), mix(lo, hi, .58), Math.min(2700, mix(lo, hi, .85)), 3400], t = c.map(hex);
  return e => { let i = 0; while (i < 3 && e > pas[i + 1]) i++; const f = Math.max(0, Math.min(1, (e - pas[i]) / (pas[i + 1] - pas[i] || 1))); return t[i].map((v, j) => mix(v, t[i + 1][j], f)); };
}

// Altitudes autour du chemin et projection : d'abord en gros, pour cadrer (preparer), puis au détail utile, pour la partie visible (affiner)
export async function preparer(pts, V) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const d = Math.max(x1 - x0, y1 - y0, 1000), charger = (a, b, unit, o) => loadRelief([...uv(...a), ...uv(...b)], unit / 2 / H, o);
  let G = await charger([x0 - d, y1 + d], [x1 + d, y0 - d], d / 600, { maxTiles: 40 }), F = null;
  const lire = (x, y) => { const p = uv(x, y); return F?.ele(...p) ?? G.ele(...p) ?? 0; };
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i <= 80; i++) for (let j = 0; j <= 80; j++) { const e = lire(mix(x0 - d * .2, x1 + d * .2, i / 80), mix(y0 - d * .2, y1 + d * .2, j / 80)); lo = Math.min(lo, e); hi = Math.max(hi, e); }
  lo = Math.max(0, lo); hi = Math.max(hi, lo + 100);
  const m = 1 / Math.cos(lat((y0 + y1) / 2));   // un mètre au sol, en mètres Mercator
  const exag = Math.round(Math.max(1, Math.min(2.5, .17 * d / (hi - lo) / m)) * 10) / 10, S = Math.sin(INCL), C = Math.cos(INCL) * m * exag;
  const haut = e => (Math.max(lo, e) - lo) * C, nordSud = (Y0, Y1) => [Y0 / S, (Y1 - (hi - lo) * C * 1.4) / S];
  return {
    ele: lire, lo, hi, m, exag, S, haut, nordSud, manque: G.missing,
    proj: (x, y) => [x, y * S + haut(lire(x, y))],
    async affiner(f, k, [a, b, w, h]) {
      const [X0, Y0] = f.fromPx(a, b), [X1, Y1] = f.fromPx(a + w, b + h), [n, s] = nordSud(Y0, Y1), t = (X1 - X0) * .04;
      F = await charger([X0 - t, n + t], [X1 + t, s - t], f.mpp / k, { maxTiles: 220, maxZoom: 13 });
      this.manque = F.missing;
    },
    // point du sol visible à la hauteur Y de l'image : le premier rencontré en venant du sud
    auSol(x, Y) { const [n, s] = nordSud(Y, Y), p = (n - s) / 1500; for (let y = s; y < n; y += p) if (y * S + haut(lire(x, y)) >= Y) return y; return n; },
  };
}

// Dessine le terrain à la taille de out (px de sortie), par bandes : la mémoire reste limitée en haute définition, et la page respire entre deux.
// from(px, py) : px de sortie → coordonnées projetées ; k : px de sortie par px de maquette.
export async function peindre(R, out, k, from, eau, { mono, bleu }) {
  const Ht = out.h, image = document.createElement("canvas"); image.width = out.w; image.height = Ht;
  const c = image.getContext("2d"); if (!c) throw new Error("Image trop grande pour ce navigateur");
  const u = Math.max(1, Math.round(k)), L = 384, g = Math.max(1, Math.round(out.w / 1000)), vw = Math.ceil(out.w / g), vu = new Float32Array(vw * Math.ceil(Ht / g));
  const [X0, Y0] = from(out.x, out.y), [X1, Y1] = from(out.x + out.w, out.y + Ht), px = (X1 - X0) / out.w;
  for (let x = 0; x < out.w; x += L) {
    bande(c, R, { x, w: Math.min(L, out.w - x), Ht, X0, Y0, Y1, px, u, g, vw, vu }, eau, { mono, bleu });
    await new Promise(r => setTimeout(r));
  }
  // un point du sol est caché quand le terrain visible à cet endroit est nettement plus proche de nous
  const cache = (X, Y, a, b) => { const i = Math.round((a - out.x) / g), j = Math.round((b - out.y) / g); return i >= 0 && j >= 0 && i < vw && j * g < Ht && Y - vu[j * vw + i] > 12 * px * u; };
  return { image, cache };
}
function bande(ctx, R, { x: bx, w: W, Ht, X0, Y0, Y1, px, u, g, vw, vu }, eau, { mono, bleu }) {
  const ray = 26 * u, av = ray + 12 * u, w = W + av + 12 * u;   // av : marge à gauche, pour les ombres et la moyenne
  const [sy0, sy1] = R.nordSud(Y0, Y1), pas = px * .7, nb = Math.ceil((sy0 - sy1) / pas);
  // altitudes sur une grille au sol, puis lumière
  const E = new Float32Array(w * nb);
  for (let j = 0; j < nb; j++) for (let i = 0; i < w; i++) E[j * w + i] = R.ele(X0 + (bx + i - av) * px, sy1 + j * pas);
  const flou = (src, r) => {   // moyenne glissante : grandes formes, sans le grain
    const t = new Float32Array(src.length), o = new Float32Array(src.length);
    for (let j = 0; j < nb; j++) { let s = 0, n = 0; for (let i = -r; i < w; i++) { if (i + r < w) { s += src[j * w + i + r]; n++; } if (i - r - 1 >= 0) { s -= src[j * w + i - r - 1]; n--; } if (i >= 0) t[j * w + i] = s / n; } }
    for (let i = 0; i < w; i++) { let s = 0, n = 0; for (let j = -r; j < nb; j++) { if (j + r < nb) { s += t[(j + r) * w + i]; n++; } if (j - r - 1 >= 0) { s -= t[(j - r - 1) * w + i]; n--; } if (j >= 0) o[j * w + i] = s / n; } }
    return o;
  };
  const G = flou(E, 7 * u), z = R.m * R.exag;
  const pente = (A, i, j, d, f) => {
    const k = j * w + i, l = Math.min(d, i), r = Math.min(d, w - 1 - i), b = Math.min(d, j), t = Math.min(d, nb - 1 - j);
    const gx = (A[k + r] - A[k - l]) / ((r + l) * px) * f, gy = (A[k + t * w] - A[k - b * w]) / ((t + b) * pas) * f, n = Math.hypot(gx, gy, 1);
    return (.5 * gx - .5 * gy + .707) / n;   // lumière du nord-ouest, à 45°
  };
  const T = teintes(R.lo, R.hi, mono), B = hex(bleu), im = ctx.createImageData(W, Ht), D = im.data, F = Math.max(1.1, Math.min(z, 2) * .8);
  for (let i = 0; i < W; i++) {
    let plus = Ht;
    for (let j = 0; j < nb && plus > 0; j++) {
      const k = j * w + i + av, e = E[k], Y = sy1 + j * pas;
      const sy = Math.floor((Y0 - (Y * R.S + R.haut(e))) / px);
      if (sy >= plus) continue;
      let c, X = X0 + (bx + i) * px;
      const wa = eau ? eau(X, Y) : 0;
      let l = .62 * pente(E, i + av, j, u, F) + .38 * pente(G, i + av, j, 4 * u, F * 1.5);
      let om = 0;   // ombre portée douce
      for (let s = 2 * u; s < ray; s += 2 * u) { const a = i + av - s, q = j + Math.round(s * px / pas); if (a < 0 || q >= nb) break; om = Math.max(om, (E[q * w + a] - e) * Math.min(z, 2) / (s * px * 1.414) - .75); }
      const creux = Math.max(-1, Math.min(1, (e - G[k]) * z / (px * 14 * u)));
      l = (l - .707) * 1.05 - Math.min(.16, Math.max(0, om) * .4) + creux * .1;
      c = T(e);
      const s = l < 0 ? Math.max(-.62, l) : 0, h = l > 0 ? Math.min(.55, l * 1.3) : 0, O = mono ? [40, 40, 40] : [38, 58, 62];   // ombres bleu-vert, jamais noires
      c = c.map((v, n) => mix(mix(v, O[n], -s), 255, h));
      if (wa) c = c.map((v, n) => mix(v, B[n], wa));
      const bas = Math.min(plus, Ht), t = Math.max(0, sy);
      for (let y = t; y < bas; y++) { const q = (y * W + i) * 4; D[q] = c[0]; D[q + 1] = c[1]; D[q + 2] = c[2]; D[q + 3] = 255; if (y % g === 0 && (bx + i) % g === 0) vu[y / g * vw + (bx + i) / g] = Y; }
      plus = Math.min(plus, Math.max(0, sy));
    }
  }
  ctx.putImageData(im, bx, 0);
}
