// Styles « Manga », « Kawaii » et « Pop » : trois façons de dessiner la même carte.
// Vrai : le tracé, les étapes, le relief, l'emplacement des sommets, le profil. Décor : arbres, visages, nuages, personnages.

import { loadFonts } from "./polices.js";
import { onWheels } from "./config.js";

const FONTS = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Mochiy+Pop+One&family=Fredoka:wght@400..700&family=Bangers&family=Luckiest+Guy&family=Comic+Neue:wght@400;700&display=block";
const fonts = sample => loadFonts(FONTS, ['20px "Dela Gothic One"', '20px "Mochiy Pop One"', '600 20px Fredoka', '400 20px Fredoka', "20px Bangers", '20px "Luckiest Guy"', '700 20px "Comic Neue"'],
  sample + sample.toUpperCase() + "0123456789 AZaz旅ザッ完シャーブロタ");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

async function outils(c, d, { fit }) {
  await fonts([d.title, d.names, d.dates, ...d.stops.map(s => s.name + s.date), d.start.name, "ÉÈÀÇŒ’!"].join(""));
  const o = {};
  o.poly = (P, close = true) => { c.beginPath(); P.forEach((p, i) => i && !p[4] ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) P.some(p => p[4]) ? c.lineTo(P[0][0], P[0][1]) : c.closePath(); };   // p[4] : vide entre deux traces
  o.rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  o.disc = (x, y, r, col) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = col; c.fill(); };
  o.trait = (P, col, w, dash) => { c.save(); c.lineCap = c.lineJoin = "round"; c.strokeStyle = col; c.lineWidth = w; if (dash) c.setLineDash(dash); o.poly(P, d.loop); c.stroke(); c.restore(); };
  o.larg = (s, font) => { c.font = font; return c.measureText(s).width; };
  o.taille = (s, max, min, font, w) => { while (max > min && o.larg(s, font(max)) > w) max -= 1; return max; };
  // texte avec contours successifs [[couleur, épaisseur], …], du plus large au plus fin
  o.t = (s, x, y, font, col, { al = "left", bords = [], dx = 0, dy = 0 } = {}) => { c.save(); c.font = font; c.textAlign = al; c.lineJoin = "round"; for (const [k, w, a = 0, b = 0] of bords) { c.strokeStyle = k; c.lineWidth = w; c.strokeText(s, x + a, y + b); } c.fillStyle = col; c.fillText(s, x + dx, y + dy); c.restore(); };
  // trame de points : ton(x, y) de 0 à 1
  o.trame = (x0, y0, x1, y1, pas, col, ton, an = Math.PI / 4) => {
    const cs = Math.cos(an), sn = Math.sin(an), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2 / pas) + 1; c.fillStyle = col; c.beginPath();
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = cx + (i * cs - j * sn) * pas, y = cy + (i * sn + j * cs) * pas; if (x < x0 - pas || x > x1 + pas || y < y0 - pas || y > y1 + pas) continue; const v = ton(x, y); if (v < .02) continue; const r = pas * Math.sqrt(Math.min(v, .8) / Math.PI); c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
    c.fill();
  };
  // carte dans un cadre [x, y, w, h] : tracé, relief lissé, sommets
  o.carte = async (X, Y, w, h, [mx, my], flou = 3, ecart = 28, haut = 0) => {
    const P0 = d.samp(0, d.totalKm, d.totalKm / 1600, 5), f = fit(P0, X + w * mx, Y + my + haut, w * (1 - 2 * mx), h - 2 * my - haut), P = P0.map(f), g = 4, nx = Math.ceil(w / g) + 3, ny = Math.ceil(h / g) + 3;
    const ele = await d.relief([...f.inv(X - 8, Y - 8), ...f.inv(X + w + 12, Y + h + 12)], g / 2 / f.s); d.fillEle(ele);
    let E = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) E[j * nx + i] = ele(...f.inv(X + (i - 1) * g, Y + (j - 1) * g)) ?? 0;
    const lisse = (a, r) => { for (const [n, m, p, q] of [[ny, nx, nx, 1], [nx, ny, 1, nx]]) { const b = new Float32Array(a.length); for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { let s = 0, k = 0; for (let t = -r; t <= r; t++) if (i + t >= 0 && i + t < m) { s += a[j * p + (i + t) * q]; k++; } b[j * p + i * q] = s / k; } a = b; } return a; };
    const M = lisse(E.map(v => v <= 0 ? 1 : 0), 1); E = lisse(lisse(E, flou), flou);
    const lit = (A, x, y) => { const a = clamp((x - X) / g + 1, 0, nx - 1.01), b = clamp((y - Y) / g + 1, 0, ny - 1.01), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * nx + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + nx] * (1 - u) + A[k + nx + 1] * u) * v; };
    const S = Float32Array.from(E.filter((_, i) => M[i] < .5)).sort(), q = t => S[Math.floor((S.length - 1) * t)] ?? 0, lo = q(.02), hi = q(.985), D = Array.from({ length: 65 }, (_, i) => q(i / 64));
    const rang = v => { let a = 0; while (a < 64 && D[a + 1] < v) a++; return clamp((a + clamp((v - D[a]) / ((D[a + 1] ?? D[a]) - D[a] || 1), 0, 1)) / 64, 0, 1); };
    const Hn = E.map(v => .5 * rang(v) + .5 * clamp((v - lo) / (hi - lo || 1), 0, 1));   // hauteur relative, de 0 à 1
    const k = { X, Y, w, h, f, P, haut: (x, y) => lit(Hn, x, y), alt: (x, y) => lit(E, x, y), mer: (x, y) => lit(M, x, y) > .5 };
    k.ombre = (x, y) => ((k.haut(x - 5, y - 5) - k.haut(x + 5, y + 5)) * 6);   // > 0 : versant au sud-est, à l'ombre
    // aplats de couleur par tranches d'altitude, bords lissés
    k.aplats = (cols, mer, lignes) => {
      const z = Math.min(d.k, 3), a = Math.ceil(w * z), b = Math.ceil(h * z), im = new ImageData(a, b), rgb = cols.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), sea = [1, 3, 5].map(i => parseInt(mer.slice(i, i + 2), 16)), n = cols.length, L = lignes && [1, 3, 5].map(i => parseInt(lignes[0].slice(i, i + 2), 16));
      for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) {
        const px = X + x / z, py = Y + y / z, v = k.haut(px, py) * n, i = clamp(Math.floor(v), 0, n - 1), gr = Math.hypot(k.haut(px + 1, py) * n - v, k.haut(px, py + 1) * n - v) + 1e-6, u = i + 1 < n ? clamp((v - i - 1) / gr * z + 1, 0, 1) : 0, m = clamp((lit(M, px, py) - .5) * 5 * z + .5, 0, 1);
        const e = Math.abs(v - Math.round(v)) / gr, li = L && Math.round(v) > 0 && Math.round(v) < n ? clamp((lignes[1] / 2 - e) * z + .5, 0, 1) : 0, q = (y * a + x) * 4;
        for (let t = 0; t < 3; t++) { let r = rgb[i][t] * (1 - u) + (rgb[i + 1] || rgb[i])[t] * u; if (L) r = r * (1 - li) + L[t] * li; im.data[q + t] = r * (1 - m) + sea[t] * m; } im.data[q + 3] = 255;
      }
      const of = new OffscreenCanvas(a, b); of.getContext("2d").putImageData(im, 0, 0); c.drawImage(of, X, Y, a / z, b / z);
    };
    const R = Math.round(56 / g); k.sommets = [];
    for (let j = R; j < ny - R; j++) for (let i = R; i < nx - R; i++) { const v = E[j * nx + i]; if (Hn[j * nx + i] < .7) continue; let top = true; for (let b = -R; b <= R && top; b += 2) for (let a = -R; a <= R; a += 2) if (E[(j + b) * nx + i + a] > v) { top = false; break; } if (top) k.sommets.push([X + (i - 1) * g, Y + (j - 1) * g, v]); }
    k.pt = s => f(d.at(s.km)); k.its = [d.zero, ...d.shown].slice(d.loop ? 1 : 0).map(s => ({ s, p: k.pt(s).slice(0, 2) })); k.pris = [];
    // étapes très proches : les repères s'écartent de quelques millimètres pour que tous les numéros se lisent
    for (let t = 0; t < 80; t++) for (let i = 0; i < k.its.length; i++) for (let j = 0; j < i; j++) { const a = k.its[i].p, b = k.its[j].p, D = Math.hypot(a[0] - b[0], a[1] - b[1]) || .01; if (D < ecart) { const m = (ecart - D) / 4 / D, u = (a[0] - b[0]) * m, v = (a[1] - b[1]) * m; a[0] += u; a[1] += v; b[0] -= u; b[1] -= v; } }
    const T = d.sansTrait ? [] : P.filter((_, i) => i % 4 === 0); k.T = T; if (d.sansTrait) k.P = [];
    k.sur = (b, m = 14) => T.some(t => t[0] > b[0] - m && t[0] < b[2] + m && t[1] > b[1] - m && t[1] < b[3] + m);
    k.pose = (b, m = 6) => b[0] > Math.max(X + 8, d.cote) && b[1] > Y + 8 + haut && b[2] < Math.min(X + w - 8, d.W - d.cote) && b[3] < Y + h - 8 && !k.pris.some(r => b[0] < r[2] + m && b[2] > r[0] - m && b[1] < r[3] + m && b[3] > r[1] - m);
    // noms : boîte (largeur, hauteur) donnée par mesure(s), à la place libre la plus proche du repère
    k.noms = (mesure, r0, rep) => {
      k.pris.push(...k.its.map(({ p }) => [p[0] - rep, p[1] - rep, p[0] + rep, p[1] + rep])); const out = [];
      for (const { s, p } of d.handFirst(k.its, i => i.s)) {
        if (!s.name) continue; const [bw, bh] = mesure(s); let b = null;
        // côté et hauteur choisis à la main d'abord ; s'il n'y a pas la place, n'importe où autour
        for (const libre of [false, true]) if (!b) for (const sd of libre || !s.side || s.side === "auto" ? [1, -1] : [s.side === "L" ? -1 : 1]) for (const dy of s.dy && !libre ? [s.dy] : [0, 10, -10, 22, -22, 36, -36, 52, -52, 72, -72, 96, -96, 124, -124]) for (let r = libre && Math.abs(dy) > 50 ? -bw * .7 : r0; r < r0 + 190; r += 7) {
          const x = sd > 0 ? p[0] + r : p[0] - r - bw, y = p[1] - bh / 2 + dy, bx = [x, y, x + bw, y + bh]; if (!k.pose(bx) || k.sur(bx)) continue;
          const lx = sd > 0 ? [p[0] + 18, x] : [x + bw, p[0] - 18], co = Math.abs(r) + Math.abs(dy) * .9 + T.filter(t => t[0] > lx[0] && t[0] < lx[1] && Math.abs(t[1] - p[1] - dy / 2) < 8 + Math.abs(dy) / 2).length * 3; if (!b || co < b.co) b = { co, bx, sd, s, p, bw, bh }; break;
        }
        if (!b) { d.issues.push(`Pas de place libre pour « ${s.name} » : décochez « Carte » pour une étape voisine, ou raccourcissez le nom.`); continue; }
        k.pris.push(b.bx); out.push(b);
      }
      return out;
    };
    k.arbres = (pas, seuil, taille) => { const out = []; for (let y = Y + 20; y < Y + h - 6; y += pas) for (let x = X + 14; x < X + w - 14; x += pas * 1.1) { const a = x + hash(x, y) * pas * .8, b = y + hash(y, x) * pas * .7, v = Math.sin(a * .0145 + 1.3) + Math.sin(b * .019 + a * .006) + Math.sin((a - b) * .011 + 2) + hash(a, b) * 1.2, bx = [a - taille, b - taille * 1.8, a + taille, b + 3]; if (v < seuil || k.mer(a, b) || !k.pose(bx, 3) || k.sur(bx, 16)) continue; out.push([a, b, k.alt(a, b)]); } return out; };
    return k;
  };
  o.profil = (n) => { const p = d.samp(0, d.totalKm, d.totalKm / n), a = p.map(q => q[2] ?? 0), lo = Math.min(...a), hi = Math.max(...a); return { p, v: a.map(x => (x - lo) / Math.max(hi - lo, 150)) }; };
  o.liste = d.bouts || d.shown;
  o.sous = s => s.sub || d.info(s);
  o.gens = d.names.split(/\s*(?:,|&|\+|\bet\b|\band\b|\by\b)\s*/i).filter(Boolean);
  // colonnes d'étapes à la largeur de leur contenu
  // libre [w, h] : coin en bas à droite laissé vide, pour le logo ; hl : hauteur d'une étape ; plus : rangées en plus
  o.colonnes = (x0, x1, cols, fNom, fSous, retrait, seule, libre, hl, plus = 0) => { const l = o.liste, n = Math.ceil(l.length / cols) + plus, g = []; for (let i = 0; i < l.length; i += n) g.push(l.slice(i, i + n)); const w = g.map(a => retrait + Math.max(...a.map(s => Math.max(o.larg(s.name, fNom), o.larg(o.sous(s), fSous))))), e = g.length > 1 ? (x1 - x0 - w.reduce((a, v) => a + v, 0)) / (g.length - 1) : 0; let x = x0; if (seule ? w[0] > x1 - x0 : e < 10) return null; const xs = w.map(v => { const r = x; x += v + Math.min(e, 90); return r; }); if (libre && xs.some((a, i) => a + w[i] + 14 > x1 - libre[0] && (n - g[i].length) * hl < libre[1])) return null; return { n, xs, w }; };
  // la liste ne dépasse jamais sa part de l'affiche : sinon, texte plus petit ou plus de colonnes
  const haut = d.H * (d.large ? .42 : .27);
  o.etapes = (x0, x1, max, z, fam, poids, retrait, limite = haut, libre = null) => { for (let q = z; ; q -= .5) for (let co = max; co >= (q > z - 5 ? max : 1); co--) for (const plus of libre ? [0, 1, 2] : [0]) { const r = o.colonnes(x0, x1, co, `${poids} ${q}px ${fam}`, `${poids} ${q * .82}px ${fam}`, retrait * Math.min(1, q / 15), max === 1, libre, q * 2.3, plus); if (r && r.n * q * 2.4 < limite || q < 6) return { ...(r || { n: o.liste.length, xs: [x0], w: [x1 - x0] }), z: q }; } };
  // en paysage : une seule colonne en grands caractères, ou deux quand il y a beaucoup d'étapes
  o.colonne = (x0, x1, fam, poids, retrait) => { const e = o.etapes(x0, x1, 1, 28, fam, poids, retrait, d.H * .5); return e.z >= 19 ? e : o.etapes(x0, x1, 2, 25, fam, poids, retrait); };
  return o;
}

// ================================================================== MANGA : une planche en noir et blanc
export async function manga(c, d, choix, aide) {
  const o = await outils(c, d, aide), { W, H, WF, lg } = d, M = 38, G = 13, N = "#0B0B0D", BL = "#FFFFFF", R = choix === "rouge" ? "#E4002B" : N, TI = '"Dela Gothic One"', TX = '700 {}px "Comic Neue"', tx = z => TX.replace("{}", z), ane = aide.picto === "ane" && !onWheels(d.mode);
  // en paysage : le titre, la marche et les étapes à gauche, la carte à droite sur toute la hauteur
  const gd = d.large, X0 = M, X1 = gd ? W * .4 : W - M, L1 = X1 - X0, mil = (X0 + X1) / 2;
  c.fillStyle = BL; c.fillRect(0, d.y0, WF, H - d.y0);
  // logo : dans la dernière case en portrait ; en paysage, dans un cartouche au coin de la carte
  const e = gd ? o.colonne(X0 + 26, X1 - 26, '"Comic Neue"', 700, 38) : o.etapes(X0 + 26, X1 - 26, d.small ? 2 : 3, d.small ? 25 : 20, '"Comic Neue"', 700, 38, undefined, [lg.w, lg.h - 24]), LH = e.z * 2.35, hD = e.n * LH + 56, hC = d.plat ? -G : 150, yD = H - M - hD, xL = W - M - 18 - lg.w; lg.a(xL, H - M - 14 - lg.h); const yC = yD - G - hC, hA = gd ? yC - M - 2 : H * .205, yB = M + hA + G;
  const cadre = (P, dessin) => { c.save(); o.poly(P); c.clip(); dessin(); c.restore(); o.poly(P); c.strokeStyle = N; c.lineWidth = 6; c.lineJoin = "miter"; c.stroke(); };
  // ---- case 1 : le titre, sur des lignes de vitesse
  const st = d.y0 < 0, HA = st ? d.y0 - 12 : M, A = [[X0, HA], [X1, HA], [X1, M + hA - (gd ? 22 : 34)], [X0, M + hA + 8]], cx = mil, cy = M + hA * .46;
  cadre(A, () => {
    c.fillStyle = BL; c.fillRect(0, d.y0, W, H - d.y0); c.fillStyle = N;
    for (let i = 0; i < 150; i++) { const a = i / 150 * TAU + hash(i, 3) * .03, r = .62 + hash(i, 9) * .5, w = .004 + hash(i, 5) * .013, q = [cx + Math.cos(a) * L1 * .43 * r, cy + Math.sin(a) * hA * .52 * r]; o.poly([q, [cx + Math.cos(a - w) * W, cy + Math.sin(a - w) * W], [cx + Math.cos(a + w) * W, cy + Math.sin(a + w) * W]]); c.fill(); }
    const T = (d.rest ? d.ref : d.title).toUpperCase(), mots = T.split(" "); let li = [T];   // titre sans sigle : deux lignes équilibrées
    if (!d.rest && mots.length > 1) li = mots.slice(1).map((_, i) => [mots.slice(0, i + 1).join(" "), mots.slice(i + 1).join(" ")]).sort((a, b) => Math.max(...a.map(t => t.length)) - Math.max(...b.map(t => t.length)))[0];
    const z = Math.min(...li.map(t => o.taille(t, d.rest ? 170 : li.length > 1 ? 108 : 130, 30, z => `${z}px ${TI}`, L1 * .79))), y = cy + (d.rest ? z * .28 : li.length > 1 ? -z * .1 : z * .4);
    c.save(); c.translate(cx, y); c.transform(1, -.045, -.12, 1, 0, 0); for (const b of [[[N, z * .26, 5, 7]], [[BL, z * .16]], []]) li.forEach((t, i) => o.t(t, 0, i * z * 1.08, `${z}px ${TI}`, R === N ? N : R, { al: "center", bords: b }));
    if (d.rest) { const t = d.rest.toUpperCase(), z2 = o.taille(t, 40, 14, z => `${z}px ${TI}`, L1 * .75), w = o.larg(t, `${z2}px ${TI}`); c.fillStyle = N; c.fillRect(-w / 2 - 22, z * .2, w + 44, z2 * 1.45); o.t(t, 0, z * .2 + z2 * 1.08, `${z2}px ${TI}`, BL, { al: "center" }); } c.restore();
  });
  // ---- case 2 : la carte, à l'encre et à la trame
  const hB = yC - G - yB, B = gd ? [[X1 + G, M], [W - M, M], [W - M, H - M], [X1 + G, H - M]] : [[M, yB + 10], [W - M, yB - 32], [W - M, yC - G - (d.plat ? 0 : 22)], [M, yC - G + (d.plat ? 0 : 8)]], k = await o.carte(...(gd ? [X1 + G, M, W - M - X1 - G, H - 2 * M] : [M, yB - 32, W - 2 * M, hB + 42]), [.17, 78], 2, 31);
  if (gd) k.pris.push(lg.b);
  cadre(B, () => {
    c.fillStyle = BL; c.fillRect(0, 0, W, H); k.aplats(["#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF"], "#FFFFFF", [N, 1.3]);
    o.trame(k.X, k.Y, k.X + k.w, k.Y + k.h, 6.4, N, (x, y) => k.mer(x, y) ? 0 : clamp(k.ombre(x, y) * .55 - .03, 0, .72) + (k.haut(x, y) < .2 ? .1 : 0));
    c.strokeStyle = N; c.lineWidth = 1.4; for (let y = k.Y + 6; y < k.Y + k.h; y += 9) { c.beginPath(); let on = false; for (let x = k.X; x < k.X + k.w; x += 6) { const m = k.mer(x, y) && hash(x >> 6, y) > .25; if (m) { on ? c.lineTo(x, y) : c.moveTo(x, y); } on = m; } c.stroke(); }
    const bu = k.noms(s => { const z = s.name.length > 20 ? 17 : 19; c.font = tx(z); return [Math.max(74, c.measureText(s.name.toUpperCase()).width + 44), 50]; }, 34, 17);
    // sommets à l'encre
    for (const [x, y, v] of k.sommets) { const w = 40, h = 52, bx = [x - w, y - h, x + w, y + 8]; if (!k.pose(bx, 2) || k.sur(bx, 12)) continue; k.pris.push(bx); const s = [[x - w, y + 6], [x - w * .55, y - h * .42], [x - w * .32, y - h * .36], [x, y - h], [x + w * .28, y - h * .55], [x + w * .46, y - h * .6], [x + w, y + 6]]; o.poly(s); c.fillStyle = BL; c.fill(); c.save(); o.poly(s); c.clip(); c.fillStyle = N; o.poly([[x, y - h], [x + 5, y - h * .6], [x - 4, y - h * .38], [x + 12, y - h * .1], [x + 5, y + 9], [x + w + 5, y + 9], [x + w, y - h]]); c.fill(); c.strokeStyle = BL; c.lineWidth = 1.6; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x + 9 + i * 7, y - h * .55 + i * 8); c.lineTo(x + 18 + i * 6, y + 8); c.stroke(); } c.restore(); o.poly(s, false); c.strokeStyle = N; c.lineWidth = 3; c.lineJoin = "round"; c.stroke(); }
    for (const [x, y] of k.arbres(27, 1.75, 9)) { o.poly([[x, y - 24], [x + 9, y - 2], [x - 9, y - 2]]); c.fillStyle = N; c.fill(); c.strokeStyle = BL; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 2, y - 17); c.lineTo(x - 5, y - 6); c.stroke(); c.fillStyle = N; c.fillRect(x - 1.2, y - 3, 2.4, 6); }
    o.trait(k.P, BL, 22); o.trait(k.P, N, 13); if (R !== N) o.trait(k.P, R, 7);
    // bulles
    for (const b of bu) {
      const [x, y] = b.bx, bw = b.bw, bh = b.bh, mx = x + bw / 2, my = y + bh / 2, z = b.s.name.length > 20 ? 17 : 19, dir = Math.atan2(b.p[1] - my, b.p[0] - mx), ex = b.p[0] - Math.cos(dir) * 17, ey = b.p[1] - Math.sin(dir) * 17, an = clamp(b.p[0], x + 20, x + bw - 20);
      const ov = () => { c.beginPath(); c.ellipse(mx, my, bw / 2, bh / 2, 0, 0, TAU); }, qu = () => o.poly([[an, my - 10], [ex, ey], [an, my + 10]]);
      c.strokeStyle = BL; c.lineWidth = 9; ov(); c.stroke(); qu(); c.stroke(); c.strokeStyle = N; c.lineWidth = 5; ov(); c.stroke(); qu(); c.stroke(); c.fillStyle = BL; ov(); c.fill(); qu(); c.fill();
    }
    for (const b of bu) {   // par-dessus les queues des autres bulles
      const [x, y] = b.bx, bw = b.bw, bh = b.bh, mx = x + bw / 2, my = y + bh / 2, z = b.s.name.length > 20 ? 17 : 19;
      c.fillStyle = BL; c.beginPath(); c.ellipse(mx, my, bw / 2 - 1, bh / 2 - 1, 0, 0, TAU); c.fill();
      o.t(b.s.name.toUpperCase(), mx, my + z * .34, tx(z), N, { al: "center" });
    }
    for (const s of d.many ? d.stops.filter(s => s.onMap === false) : []) { const p = k.pt(s); o.disc(...p, 6, N); o.disc(...p, 3, BL); }
    for (const { s, p } of k.its) { o.disc(...p, 16, BL); o.disc(...p, 13.5, s.n ? R : N); if (s.n && !d.day) o.t(String(s.n), p[0], p[1] + 5.5, `15px ${TI}`, BL, { al: "center" }); else o.disc(...p, 5, BL); }
  });
  // ---- case 3 : le regard ; case 4 : la marche, sur le vrai profil. Sans altitudes, la carte prend leur place.
  if (!d.plat) {
  const xs = X0 + L1 * .39, zo = Math.min(1, L1 / 1047 * 1.12), C1 = [[M, yC + 2 + 18], [xs + 12, yC], [xs - 32, yC + hC], [M, yC + hC]], C2 = [[xs + 12 + G, yC - 1], [X1, yC - 9], [X1, yC + hC], [xs - 32 + G, yC + hC]];
  cadre(C1, () => {
    c.fillStyle = BL; c.fillRect(0, 0, W, H); o.trame(M, yC, xs + 20, yC + 60, 7, N, (x, y) => clamp(.5 - (y - yC) / 110, 0, .6));
    for (const s of [-1, 1]) { const x = (M + xs) / 2 - 8 + s * 88 * zo, y = yC + 92; c.save(); c.translate(x, y); c.scale(s * zo, zo);   // œil vu de face, dessiné une fois puis retourné
      c.beginPath(); c.moveTo(-44, 4); c.quadraticCurveTo(-24, -34, 14, -32); c.quadraticCurveTo(42, -28, 52, -6); c.quadraticCurveTo(34, 24, 0, 25); c.quadraticCurveTo(-28, 24, -44, 4); c.closePath(); c.fillStyle = BL; c.fill(); c.save(); c.clip(); o.disc(3, -4, 27, N); c.save(); c.beginPath(); c.arc(3, -4, 24, 0, TAU); c.clip(); o.trame(-24, 0, 30, 26, 4.6, BL, (a, b) => clamp((b - 2) / 34, 0, .7)); c.restore(); o.disc(3, -4, 10, N); c.restore();
      c.save(); c.scale(s, 1); o.disc(3 * s - 9, -14, 7.5, BL); o.disc(3 * s + 9, 6, 3.5, BL); c.restore();
      c.fillStyle = N; c.beginPath(); c.moveTo(-50, 8); c.quadraticCurveTo(-26, -42, 14, -41); c.quadraticCurveTo(48, -38, 66, -14); c.lineTo(54, -8); c.lineTo(63, 0); c.quadraticCurveTo(50, -4, 46, -12); c.quadraticCurveTo(36, -28, 12, -30); c.quadraticCurveTo(-22, -30, -44, 6); c.closePath(); c.fill();
      c.strokeStyle = N; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(-20, 27); c.quadraticCurveTo(12, 33, 36, 18); c.stroke();
      c.beginPath(); c.moveTo(-56, -30); c.quadraticCurveTo(0, -66, 62, -60); c.lineTo(64, -53); c.quadraticCurveTo(4, -52, -48, -20); c.closePath(); c.fill(); c.restore(); }
  });
  cadre(C2, () => {
    c.fillStyle = BL; c.fillRect(0, 0, W, H); c.strokeStyle = N; for (let i = 0; i < 26; i++) { const y = yC - 6 + hash(i, 1) * hC * .62, x = xs + hash(i, 2) * L1 * .5; c.lineWidth = .8 + hash(i, 4) * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 90 + hash(i, 6) * 260, y); c.stroke(); }
    const { v } = o.profil(260), xa = xs - 40, xb = X1, Y = i => yC + hC - 20 - v[clamp(Math.round(i), 0, v.length - 1)] * hC * .5, L = v.map((_, i) => [xa + (xb - xa) * i / (v.length - 1), Y(i)]); o.poly([[xa, yC + hC + 9], ...L, [xb, yC + hC + 9]]); c.strokeStyle = BL; c.lineWidth = 9; c.stroke(); c.fillStyle = N; c.fill();
    const nb = clamp(o.gens.length - (ane && o.gens.length > 1 ? 1 : 0), 1, 5), sol = x => Y((x - xa) / (xb - xa) * (v.length - 1)); let x = xs + 60;
    const pente = (x, l) => Math.atan2(sol(x + l) - sol(x - l), 2 * l), bruit = { velo: ["シャー", "シャー"], road: ["ブロロ", "ブロロ"], run: ["タッ", "タッ"] }[d.mode] || ["ザッ", "ザッ"];
    if (d.mode === "road") { silAuto(c, x + 45, (sol(x + 5) + sol(x + 85)) / 2 + 5, 1.12, N, BL, o.gens.length || 1, pente(x + 45, 40)); x += 125; }
    else if (d.mode === "velo") { const q = clamp((X1 - (gd ? 20 : 175) - x) / nb / 82, .55, 1); for (let i = 0; i < nb; i++) { silVelo(c, x + 8, (sol(x + 8 - 22 * q) + sol(x + 8 + 22 * q)) / 2 + 4, (1.05 - (i % 2) * .08) * q, N, BL, pente(x + 8, 22 * q)); x += 82 * q; } }   // plus petits s'ils sont nombreux
    else { if (ane) { silAne(c, x, sol(x) + 3, 1.05, N, BL); x += 64; } for (let i = 0; i < nb; i++) { (d.mode === "run" ? silRun : silMarche)(c, x, sol(x) + 4, 1.05 - (i % 2) * .1, N, BL); x += d.mode === "run" ? 54 : 44; } }
    if (!gd || d.mode === "marche" || x < X1 - 215) { c.save(); c.translate(X1 - 142, yC + 50); c.rotate(-.12); o.t(bruit[0], bruit[0].length > 2 ? -72 : 0, 0, `44px ${TI}`, R, { bords: [[BL, 12]] }); o.t(bruit[1], bruit[1].length > 2 ? 4 : 62, 26 + (bruit[1].length > 2 ? 8 : 0), `30px ${TI}`, R, { bords: [[BL, 10]] }); c.restore(); }   // bruit de pas sur les cailloux, de roue libre ou de moteur
  });
  }
  // ---- case 5 : les étapes
  cadre([[X0, yD], [X1, yD], [X1, yD + hD], [X0, yD + hD]], () => {
    c.fillStyle = BL; c.fillRect(0, 0, W, H);
    o.liste.forEach((s, i) => { const x = M + 26 + e.xs[Math.floor(i / e.n)] - e.xs[0], y = yD + 18 + (i % e.n) * LH; if (!d.day) { c.fillStyle = N; o.disc(x + 13, y + e.z * .75, 13, i === o.liste.length - 1 ? R : N); o.t(String(s.n), x + 13, y + e.z * .75 + 5, `13px ${TI}`, BL, { al: "center" }); } o.t(s.name, x + 38, y + e.z * .85, tx(e.z), N); o.t(o.sous(s), x + 38, y + e.z * 1.78, tx(e.z * .82), "#44444A"); });
    const t = [d.names, d.dates, d.dist].filter(Boolean).join("  /  "); c.fillStyle = N; const x2 = gd ? X1 : xL - 18; c.fillRect(M, yD + hD - 32, x2 - M, 40); const z = o.taille(t, 19, 9, tx, x2 - M - 30); o.t(t, (M + x2) / 2, yD + hD - 10, tx(z), BL, { al: "center" });
  });
  if (gd) { const [x, y] = lg.b, q = [[x, y], [W - M, y], [W - M, H - M], [x, H - M]]; o.poly(q); c.fillStyle = BL; c.fill(); c.strokeStyle = N; c.lineWidth = 6; c.stroke(); }
  return {};
}
// silhouettes de marche : de profil, vers la droite ; (x, y) = pieds
function silMarche(c, x, y, z, col, clair) {
  c.save(); c.translate(x, y); c.scale(z, z); c.lineCap = c.lineJoin = "round";
  for (const [k, e] of [[clair, 7], [col, 0]]) { c.fillStyle = c.strokeStyle = k; const l = (P, w) => { c.lineWidth = w + e; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); };
    l([[-9, -1], [-5, -13], [1, -26]], 7); l([[12, -1], [8, -14], [1, -26]], 7); l([[-9, -1], [-5, 0]], 5); l([[12, -1], [17, 0]], 5); l([[1, -26], [4, -45]], 13); l([[4, -44], [13, -34], [19, -37]], 5); l([[20, -44], [24, 0]], 2.4); c.beginPath(); c.arc(9, -58, 8 + e / 2, 0, TAU); c.fill(); l([[-2, -62], [20, -61]], 3); c.beginPath(); c.arc(8, -63, 8 + e / 2, Math.PI, TAU); c.fill(); c.beginPath(); c.roundRect(-16 - e / 2, -52 - e / 2, 15 + e, 26 + e, 6); c.fill(); l([[-15, -55], [-3, -55]], 5); }
  c.restore();
}
function silAne(c, x, y, z, col, clair) {
  c.save(); c.translate(x, y); c.scale(z, z); c.lineCap = c.lineJoin = "round";
  for (const [k, e] of [[clair, 7], [col, 0]]) { c.fillStyle = c.strokeStyle = k; const l = (P, w) => { c.lineWidth = w + e; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); };
    l([[-18, -30], [12, -30]], 18); l([[-22, -26], [-25, -12], [-22, 0]], 5); l([[-15, -24], [-13, -10], [-16, 0]], 5); l([[9, -24], [7, -10], [11, 0]], 5); l([[16, -24], [18, -12], [16, 0]], 5); l([[14, -32], [24, -48]], 11); l([[24, -49], [36, -41]], 9); l([[22, -52], [17, -67]], 4.5); l([[26, -53], [26, -69]], 4.5); l([[-26, -33], [-31, -18]], 3); c.beginPath(); c.roundRect(-14 - e / 2, -52 - e / 2, 22 + e, 16 + e, 5); c.fill(); }
  c.strokeStyle = clair; c.lineWidth = 2; c.beginPath(); c.moveTo(-14, -36); c.lineTo(9, -36); c.moveTo(-3, -36); c.lineTo(-3, -22); c.stroke(); c.restore();
}

// même dessin deux fois : le contour clair, puis la silhouette. `f(l, e, k)` : l = trait, e = épaisseur en plus, k = couleur
function silhouette(c, x, y, z, a, col, clair, f) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(z, z); c.lineCap = c.lineJoin = "round";
  for (const [k, e] of [[clair, 7], [col, 0]]) { c.fillStyle = c.strokeStyle = k; f((P, w) => { c.lineWidth = w + e; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); }, e); }
}
const rond = (c, x, y, r, a = 0, b = TAU) => { c.beginPath(); c.arc(x, y, r, a, b); };
function silRun(c, x, y, z, col, clair) {
  silhouette(c, x, y, z, 0, col, clair, (l, e) => { l([[0, -27], [-9, -17], [-22, -20]], 7); l([[0, -27], [13, -21], [11, -6]], 7); l([[-22, -20], [-24, -15]], 5); l([[11, -6], [17, -4]], 5); l([[0, -28], [7, -46]], 12); l([[7, -45], [-4, -40], [-9, -46]], 5); l([[7, -45], [15, -36], [23, -42]], 5); rond(c, 13, -59, 8 + e / 2); c.fill(); l([[6, -62], [-2, -59]], 3); }); c.restore();
}
function silVelo(c, x, y, z, col, clair, a) {
  silhouette(c, x, y, z, a, col, clair, (l, e) => {
    for (const s of [-23, 23]) { rond(c, s, -15, 14); c.lineWidth = 3.6 + e; c.stroke(); }
    l([[-23, -15], [-9, -34], [15, -36], [0, -15], [-23, -15]], 3); l([[-9, -38], [0, -15]], 3); l([[23, -15], [15, -41], [22, -44]], 3); l([[-15, -40], [-4, -40]], 4);
    c.beginPath(); c.roundRect(-39 - e / 2, -36 - e / 2, 17 + e, 16 + e, 4); c.fill();
    l([[-8, -43], [6, -33], [1, -13], [6, -13]], 6); l([[-8, -44], [8, -61]], 12); l([[8, -60], [13, -50], [21, -46]], 5); rond(c, 17, -72, 8 + e / 2); c.fill(); rond(c, 16, -74, 9.5 + e / 2, Math.PI * .95, TAU); c.fill(); l([[7, -74], [27, -73]], 3);
  });
  c.strokeStyle = clair; c.lineWidth = 1.2; for (const s of [-23, 23]) for (let i = 0; i < 4; i++) { const t = i * Math.PI / 4 + .3; c.strokeStyle = col; c.beginPath(); c.moveTo(s - Math.cos(t) * 13, -15 - Math.sin(t) * 13); c.lineTo(s + Math.cos(t) * 13, -15 + Math.sin(t) * 13); c.stroke(); } c.restore();
}
function silAuto(c, x, y, z, col, clair, gens, a) {
  silhouette(c, x, y, z, a, col, clair, (l, e) => {
    c.beginPath(); c.roundRect(-64 - e / 2, -36 - e / 2, 128 + e, 26 + e, [10, 14, 6, 6]); c.fill();
    c.beginPath(); c.moveTo(-50 - e / 2, -34); c.lineTo(-40 - e / 2, -64 - e / 2); c.lineTo(20 + e / 2, -64 - e / 2); c.lineTo(42 + e / 2, -34); c.closePath(); c.fill();
    c.beginPath(); c.roundRect(-32 - e / 2, -79 - e / 2, 27 + e, 13 + e, 3); c.fill(); c.beginPath(); c.roundRect(-3 - e / 2, -83 - e / 2, 17 + e, 17 + e, 3); c.fill();
    for (const s of [-38, 38]) { rond(c, s, -10, 13 + e / 2); c.fill(); }
  });
  c.fillStyle = clair; for (const P of [[[-43, -37], [-36, -58], [-13, -58], [-13, -37]], [[-8, -37], [-8, -58], [17, -58], [33, -37]]]) { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill(); }
  c.fillStyle = col; for (const t of [14, -24, 1, -35].slice(0, clamp(gens, 1, 4))) { rond(c, t, -47, 5.4); c.fill(); c.beginPath(); c.roundRect(t - 6, -42, 12, 6, 2); c.fill(); }
  c.strokeStyle = clair; c.lineWidth = 2; for (const s of [-38, 38]) { rond(c, s, -10, 15, Math.PI, TAU); c.stroke(); c.fillStyle = clair; rond(c, s, -10, 5.5); c.fill(); }
  c.beginPath(); c.moveTo(-10, -33); c.lineTo(-10, -14); c.moveTo(-3, -28); c.lineTo(5, -28); c.moveTo(-32, -72); c.lineTo(-5, -72); c.stroke(); c.beginPath(); c.roundRect(55, -31, 7, 8, 3); c.fill(); c.restore();
}

// ================================================================== KAWAII : pastel, rondeurs et petits visages
const DOUX = {
  rose: { sol: ["#D9F4E3", "#C3EBD6", "#AEE0CD", "#C9D8F5", "#DCD0F6", "#F1D9F3"], mer: "#BFE6FB", fond: "#FFDCE8", fond2: "#FFCBDD", carte: "#FFFFFF", trace: "#FF7FA8", texte: "#7A4B6B", fort: "#F2588C", pastilles: ["#FF9DBB", "#FFC36B", "#7FD3B4", "#8EC3F5", "#C3A2F0"], mont: ["#B9A6EC", "#FFFFFF"], arbre: "#7FD0A6" },
  menthe: { sol: ["#FFF3CF", "#FDE6C0", "#FBD8BC", "#F9CBC4", "#F3C3D6", "#E7C5EC"], mer: "#BCE9EE", fond: "#CFF1E4", fond2: "#BCE9D9", carte: "#FFFFFF", trace: "#FF8A6B", texte: "#3F5F66", fort: "#1F9F88", pastilles: ["#FF9E8A", "#FFC96B", "#66C7AE", "#7DB9EE", "#B79CEB"], mont: ["#8FCFC0", "#FFFFFF"], arbre: "#8CCB8A" },
};
export async function kawaii(c, d, choix, aide) {
  const o = await outils(c, d, aide), { W, H, WF, HF, lg } = d, A = DOUX[choix] || DOUX.rose, TI = '"Mochiy Pop One"', fr = (z, p = 600) => `${p} ${z}px Fredoka`, ane = aide.picto === "ane" && !onWheels(d.mode);
  const visage = (x, y, z, { col = A.texte, joue = "#FF9DBB", dort = false } = {}) => { c.save(); c.translate(x, y); c.scale(z, z); c.lineCap = "round"; c.strokeStyle = col; c.lineWidth = 2.4; for (const s of [-1, 1]) { if (dort) { c.beginPath(); c.arc(s * 9, -2, 3.6, .15, Math.PI - .15); c.stroke(); } else { o.disc(s * 9, -1, 3.1, col); o.disc(s * 9 - 1, -2.3, 1.1, "#FFFFFF"); } c.globalAlpha = .75; c.beginPath(); c.ellipse(s * 15, 5, 4.2, 2.7, 0, 0, TAU); c.fillStyle = joue; c.fill(); c.globalAlpha = 1; } c.beginPath(); c.arc(-2.3, 2.5, 2.3, .1, Math.PI); c.stroke(); c.beginPath(); c.arc(2.3, 2.5, 2.3, 0, Math.PI - .1); c.stroke(); c.restore(); };
  const nuage = (x, y, z, face) => { c.fillStyle = "#FFFFFF"; c.beginPath(); for (const [a, b, r] of [[-34, 0, 18], [-14, -13, 23], [14, -10, 21], [35, 1, 16], [0, 4, 20]]) { c.moveTo(x + (a + r) * z, y + b * z); c.arc(x + a * z, y + b * z, r * z, 0, TAU); } c.fill(); if (face) visage(x, y - 1 * z, z * .95, { dort: true }); };
  // montagne ronde, bonnet de neige
  const mont = (x, y, w, h, face, coul = A.mont[0]) => { const f = () => { c.beginPath(); c.moveTo(x - w, y); c.bezierCurveTo(x - w * .62, y - h * .2, x - w * .42, y - h, x, y - h); c.bezierCurveTo(x + w * .42, y - h, x + w * .62, y - h * .2, x + w, y); c.quadraticCurveTo(x, y + h * .14, x - w, y); c.closePath(); }; f(); c.strokeStyle = "#FFFFFF"; c.lineWidth = 7; c.stroke(); c.fillStyle = coul; c.fill(); c.save(); f(); c.clip(); c.fillStyle = "#FFFFFF"; c.beginPath(); c.moveTo(x - w, y - h * 1.1); c.lineTo(x + w, y - h * 1.1); c.lineTo(x + w, y - h * .66); for (let i = 5; i >= -5; i--) c.quadraticCurveTo(x + (i + .5) * w / 5, y - h * (i & 1 ? .5 : .56), x + i * w / 5, y - h * .68); c.closePath(); c.fill(); c.restore(); if (face) visage(x, y - h * .27, w / 34); };
  // fond vichy
  c.fillStyle = "#FFFFFF"; c.fillRect(0, d.y0, WF, HF - d.y0); const v = 26, v0 = -Math.ceil(-d.y0 / v / 2) * v * 2; c.fillStyle = A.fond2; c.globalAlpha = .5; for (let x = 0; x < WF; x += v * 2) c.fillRect(x, d.y0, v, HF - d.y0); for (let y = v0; y < HF; y += v * 2) c.fillRect(0, y, WF, v); c.globalAlpha = 1;
  if (d.y0) for (const [x, y, z, f] of [[.2, .62, 1.7, 1], [.72, .4, 1.3], [.9, .8, .9]]) { nuage(W * x, d.y0 * y, z, f); }   // Story : nuages dans la bande du haut
  const M = 44, gd = d.large, X0 = M, X1 = gd ? W * .41 : W - M, mil = (X0 + X1) / 2, e = gd ? o.colonne(X0 + 30, X1 - 30, "Fredoka", 500, 42) : o.etapes(X0 + 30, X1 - 30, d.small ? 2 : 3, d.small ? 25 : 20, "Fredoka", 500, 42, undefined, [lg.w - 10, lg.h + 4]), LH = e.z * 2.4, hL = e.n * LH + 34, yL = H - 34 - hL, hP = d.plat ? 40 : 118, T = d.rest ? d.ref : d.title, z = o.taille(T, d.rest ? 118 : 84, 26, z => `${z}px ${TI}`, X1 - X0 - (gd ? 30 : d.rest ? 150 : 40)), y = (d.rest ? 34 + z * .86 : 40 + z) + (gd ? 20 : 0),
    z2 = d.rest ? o.taille(d.rest, d.small ? 32 : 38, 14, z => `${z}px ${TI}`, X1 - X0 - (gd ? 30 : 250)) : 0, yM = gd ? M : Math.max(H * .15, y + z2 * 1.5 + 44), hM = gd ? H - 2 * M : yL - hP + 14 - yM, xM = gd ? X1 + 34 : M, wM = W - M - xM;
  let yP = yM;   // hauteur du bandeau des marcheurs
  // ---- titre
  { if (gd) yP = y + z2 * 1.5 + 62; const yn = gd ? yP + (yL - hP - yP) * .5 : d.rest ? 96 : yM - 62; if (!gd || yL - hP - yP > 120) { nuage(X0 + 74, yn + 4, 1.15, true); nuage(X1 - 74, yn - 4, 1.05, true); }
    o.t(T, mil, y, `${z}px ${TI}`, A.fort, { al: "center", bords: [[A.fond2, 30, 0, 5], ["#FFFFFF", 20]] });
    if (d.rest) { o.t(d.rest, mil, y + z2 * 1.5, `${z2}px ${TI}`, A.texte, { al: "center", bords: [["#FFFFFF", 14]] }); }
    const t = d.join(d.names, d.dates, d.dist), z3 = o.taille(t, 23, 10, z => fr(z, 500), X1 - X0 - (gd ? 48 : 90)), w = o.larg(t, fr(z3, 500)); d.pilule = () => { c.strokeStyle = "#FFFFFF"; c.lineWidth = 9; o.rr(mil - w / 2 - 24, yP - 20, w + 48, 42, 21); c.stroke(); c.fillStyle = A.fort; c.fill(); o.t(t, mil, yP + 1 + z3 * .35, fr(z3, 500), "#FFFFFF", { al: "center" }); }; }
  // ---- carte
  c.strokeStyle = "#FFFFFF"; c.lineWidth = 22; o.rr(xM, yM, wM, hM, 54); c.stroke(); c.strokeStyle = A.fond2; c.lineWidth = 5; c.setLineDash([1, 13]); c.lineCap = "round"; o.rr(xM - 6, yM - 6, wM + 12, hM + 12, 58); c.stroke(); c.setLineDash([]);
  c.save(); o.rr(xM, yM, wM, hM, 54); c.clip();
  const k = await o.carte(xM, yM, wM, hM, [.18, 74], 5, 34); k.aplats(A.sol, A.mer); lg.a(X1 - 16 - lg.w, yL + hL - 16 - lg.h); if (gd) { lg.a(W - M - 24 - lg.w, yM + hM - 22 - lg.h); k.pris.push(lg.b); } if (!gd) k.pris.push([W / 2 - 330, yM, W / 2 + 330, yM + 30]);
  const n = k.noms(s => [o.larg(s.name, fr(21)) + 34, 38], 32, 20);
  if (k.its.length) for (let y = k.Y + 12; y < k.Y + hM; y += 34) for (let x = k.X + 14 + (Math.round((y - k.Y) / 34) % 2) * 26; x < k.X + k.w; x += 52) if (k.mer(x, y) && k.mer(x + 14, y)) { c.strokeStyle = "#FFFFFF"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.arc(x, y, 5, 0, Math.PI); c.arc(x + 10, y, 5, Math.PI, TAU, true); c.stroke(); }
  for (const [x, y] of k.sommets) for (const w of [44, 32]) { const bx = [x - w, y - w * 1.15, x + w, y + 10]; if (!k.pose(bx, 3) || k.sur(bx, 13)) continue; k.pris.push(bx); mont(x, y + 6, w, w * 1.25, true); break; }
  for (const [x, y] of k.arbres(40, 1.6, 15)) { const r = 13 + hash(x, y) * 4; c.fillStyle = "#C99A7A"; o.rr(x - 3.5, y - 10, 7, 17, 3); c.fill(); o.disc(x, y - 18, r + 3, "#FFFFFF"); o.disc(x, y - 18, r, A.arbre); o.disc(x - 5, y - 23, 3.4, "#FFFFFF88"); if (hash(y, x) > .55) visage(x, y - 17, .56, { col: "#3F6B5A" }); }
  o.trait(k.P, "#FFFFFF", 27); o.trait(k.P, A.trace, 16); o.trait(k.P, "#FFFFFF", 3, [3, 12]);
  for (const s of d.many ? d.stops.filter(s => s.onMap === false) : []) o.disc(...k.pt(s), 6, "#FFFFFF");
  const coeur = (x, y, z, col) => { c.beginPath(); c.moveTo(x, y + z * .95); c.bezierCurveTo(x - z * 1.7, y - z * .1, x - z * .95, y - z * 1.35, x, y - z * .45); c.bezierCurveTo(x + z * .95, y - z * 1.35, x + z * 1.7, y - z * .1, x, y + z * .95); c.closePath(); c.strokeStyle = "#FFFFFF"; c.lineWidth = 8; c.lineJoin = "round"; c.stroke(); c.fillStyle = col; c.fill(); };
  const past = s => A.pastilles[(s.n + 4) % 5];
  for (const b of n) { const [x, y, x1, y1] = b.bx, ex = b.sd > 0 ? x + 6 : x1 - 6; c.strokeStyle = "#FFFFFF"; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(...b.p); c.lineTo(ex, (y + y1) / 2); c.stroke(); }
  for (const { s, p } of k.its) { coeur(p[0], p[1], s.n ? 19 : 17, s.n ? past(s) : A.fort); if (s.n && !d.day) o.t(String(s.n), p[0], p[1] + 5, fr(18, 700), A.texte, { al: "center" }); }
  for (const b of n) { const [x, y] = b.bx; c.fillStyle = "#FFFFFF"; o.rr(x, y, b.bw, b.bh, 19); c.fill(); o.t(b.s.name, x + b.bw / 2, y + 26, fr(21), A.texte, { al: "center" }); }
  if (gd) { const [x, y, x1, y1] = lg.b; c.fillStyle = "#FFFFFF"; o.rr(x - 6, y, x1 - x + 12, y1 - y, 30); c.fill(); }
  c.restore(); d.pilule();
  // ---- profil : une chaîne de collines, et les marcheurs
  c.save(); c.beginPath(); c.rect(0, 0, gd ? xM - 17 : WF, H); c.clip();
  if (!d.plat) { const { v: V } = o.profil(200), xa = 0, LH2 = gd ? xM - 17 : WF, xb = LH2, yb = yL + 60, Y = i => yL - 18 - V[clamp(Math.round(i), 0, V.length - 1)] * (hP - 52), L = V.map((_, i) => [xa + (xb - xa) * i / (V.length - 1), Y(i)]); o.poly([[xa, yb], ...L, [xb, yb]]); c.strokeStyle = "#FFFFFF"; c.lineWidth = 16; c.lineJoin = "round"; c.stroke(); c.fillStyle = A.arbre; c.fill();
    const sol = x => Y(x / LH2 * (V.length - 1)); let x = 82; const nb = clamp(o.gens.length - (ane && o.gens.length > 1 ? 1 : 0), 1, 5);
    if (d.mode === "road") { mimiAuto(c, x + 32, (sol(x - 14) + sol(x + 78)) / 2 + 5, 1.12, A, visage, o, o.gens.length || 1); x += 132; }
    else if (d.mode === "velo") { const q = clamp((LH2 - x + 30) / nb / 92, .55, 1); for (let i = 0; i < nb; i++) { mimiVelo(c, x, (sol(x - 26 * q) + sol(x + 26 * q)) / 2 + 5, 1.05 * q, A.pastilles[i], A.pastilles[(i + 2) % 5], A.texte, visage, o); x += 92 * q; } }
    else { for (let i = 0; i < nb; i++) { mimi(c, x, sol(x) + 4, 1.12, A.pastilles[i], A.texte, visage, o, d.mode === "run" ? "run" : ""); x += 66; } if (ane) { mimiAne(c, x + 14, sol(x + 14) + 4, 1.12, A.texte, visage, o); x += 66; } }
    const fin = x + 20; for (const s of d.shown) { const x = s.km / d.totalKm * (LH2 - 64) + 24; if (x < fin) continue; c.strokeStyle = "#FFFFFF"; c.lineWidth = 4; c.beginPath(); c.moveTo(x, sol(x)); c.lineTo(x, sol(x) - 26); c.stroke(); coeur(x, sol(x) - 32, 8, past(s)); } }
  c.restore();
  // ---- étapes
  c.fillStyle = "#FFFFFF"; o.rr(X0 - 10, yL, X1 - X0 + 20, hL, 40); c.fill();
  o.liste.forEach((s, i) => { const x = e.xs[Math.floor(i / e.n)], y = yL + 20 + (i % e.n) * LH; if (!d.day) { o.disc(x + 15, y + e.z * .95, 16, past(s)); o.t(String(s.n), x + 15, y + e.z * .95 + 6, fr(18, 700), A.texte, { al: "center" }); } o.t(s.name, x + 42, y + e.z * .86, fr(e.z, 600), A.texte); o.t(o.sous(s), x + 42, y + e.z * 1.8, fr(e.z * .82, 400), A.texte); });
  return { sign: [mil, H - 20, A.texte, "center"] };
}
function mimi(c, x, y, z, col, tx, visage, o, tenue = "") {   // tenue : « run » = bandeau, sans sac ; « velo » = casque, sans sac
  c.save(); c.translate(x, y); c.scale(z, z); for (const e of [6, 0]) { const f = k => { c.fillStyle = e ? "#FFFFFF" : k; c.fill(); }; for (const s of [-1, 1]) { o.rr(s * 9 - 6 - e / 2, -12 - e / 2, 12, 12 + e, 5); f(tx); } if (!tenue) { o.rr(-26 - e, -44 - e, 52 + 2 * e, 32 + 2 * e, 12); f("#FFC36B"); } o.rr(-18 - e, -42 - e, 36 + 2 * e, 34 + 2 * e, 14); f(col); c.beginPath(); c.arc(0, -58, 25 + e, 0, TAU); f("#FFE3CF"); c.beginPath(); c.arc(0, -63, 26 + e, Math.PI, TAU); c.closePath(); f(tenue === "run" ? "#8A5A44" : col); if (!tenue) { o.rr(-33 - e, -68 - e, 66 + 2 * e, 9 + 2 * e, 5); f(col); } if (tenue === "run") { o.rr(-26 - e, -71 - e, 52 + 2 * e, 9 + 2 * e, 4); f(col); } if (tenue === "velo" && !e) for (const s of [-13, 0, 13]) { o.rr(s - 2.5, -84 + Math.abs(s) * .25, 5, 14, 2.5); f("#FFFFFF"); } } visage(0, -51, .92, {}); c.restore(); }
function mimiVelo(c, x, y, z, col, cadre, tx, visage, o) {
  mimi(c, x - 4 * z, y - 21 * z, z, col, tx, visage, o, "velo"); c.save(); c.translate(x, y); c.scale(z, z); c.lineCap = c.lineJoin = "round";
  for (const e of [10, 0]) { const l = (P, w, k) => { c.strokeStyle = e ? "#FFFFFF" : k; c.lineWidth = w + e; c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); };
    for (const s of [-26, 26]) { c.beginPath(); c.arc(s, -14, 13, 0, TAU); c.strokeStyle = e ? "#FFFFFF" : tx; c.lineWidth = 5 + e; c.stroke(); } l([[-26, -14], [-12, -29], [18, -29], [0, -13], [-26, -14]], 5, cadre); l([[26, -14], [19, -40], [28, -43]], 5, cadre); o.rr(24 - e / 2, -41 - e / 2, 20 + e, 14 + e, 5); c.fillStyle = e ? "#FFFFFF" : "#FFC36B"; c.fill(); }
  for (const s of [-26, 26]) o.disc(s, -14, 4, cadre); o.disc(0, -13, 4.5, tx); c.restore();
}
function mimiAuto(c, x, y, z, A, visage, o, gens) {
  c.save(); c.translate(x, y); c.scale(z, z); const cab = e => { c.beginPath(); c.moveTo(-50 - e, -36); c.quadraticCurveTo(-46 - e, -82 - e, -20, -82 - e); c.lineTo(14, -82 - e); c.quadraticCurveTo(38 + e, -80 - e, 48 + e, -36); c.closePath(); };
  for (const e of [6, 0]) { const f = k => { c.fillStyle = e ? "#FFFFFF" : k; c.fill(); }; o.rr(-34 - e, -98 - e, 30 + 2 * e, 17 + 2 * e, 6); f("#FFC36B"); o.rr(0 - e, -94 - e, 20 + 2 * e, 13 + 2 * e, 5); f(A.pastilles[2]); cab(e); f(A.pastilles[0]); o.rr(-62 - e, -48 - e, 124 + 2 * e, 38 + 2 * e, 18); f(A.pastilles[0]); for (const s of [-34, 34]) { c.beginPath(); c.arc(s, -11, 13 + e, 0, TAU); f(A.texte); } }
  c.save(); c.beginPath(); c.moveTo(-42, -46); c.quadraticCurveTo(-39, -75, -20, -75); c.lineTo(12, -75); c.quadraticCurveTo(30, -74, 39, -46); c.closePath(); c.fillStyle = "#E4F6FF"; c.fill(); c.clip();
  const n = clamp(gens, 1, 4), P = [[18], [18, -20], [22, -1, -24], [25, 7, -11, -29]][n - 1], r = n > 2 ? 9.5 : 13; P.forEach((t, i) => { o.disc(t, -55, r, "#FFE3CF"); c.beginPath(); c.arc(t, -58, r + .6, Math.PI, TAU); c.closePath(); c.fillStyle = A.pastilles[(i + 1) % 5]; c.fill(); visage(t, -52.5, r / 27, {}); }); c.restore();
  for (const s of [-34, 34]) o.disc(s, -11, 5.5, "#FFFFFF"); o.disc(56, -34, 4.5, "#FFF3B0"); visage(0, -30, .8, { joue: "#FFFFFF" }); c.restore();
}
function mimiAne(c, x, y, z, tx, visage, o) { const G = "#A9A3BE"; c.save(); c.translate(x, y); c.scale(z, z); for (const e of [6, 0]) { const f = k => { c.fillStyle = e ? "#FFFFFF" : k; c.fill(); }; for (const s of [-24, -10, 10, 24]) { o.rr(s - 5 - e / 2, -16 - e / 2, 10 + e / 2, 16 + e, 5); f("#8C86A3"); } o.rr(-33 - e, -46 - e, 66 + 2 * e, 36 + 2 * e, 18); f(G); o.rr(-18 - e, -52 - e, 32 + 2 * e, 20 + 2 * e, 8); f("#FF9DBB"); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(30 + s * 11, -88, 6.5 + e, 17 + e, s * .22, 0, TAU); f(G); } c.beginPath(); c.ellipse(30, -58, 26 + e, 22 + e, 0, 0, TAU); f(G); if (!e) { for (const s of [-1, 1]) { c.beginPath(); c.ellipse(30 + s * 11, -87, 3, 11, s * .22, 0, TAU); c.fillStyle = "#FFC9D8"; c.fill(); } c.beginPath(); c.ellipse(30, -48, 17, 10, 0, 0, TAU); c.fillStyle = "#F3EEF8"; c.fill(); } } visage(30, -55, .92, {}); c.restore(); }

// ================================================================== POP : trame de points, aplats vifs et contours noirs
const POPS = {
  classique: { sol: ["#FFD400", "#FFD400", "#FFE45C", "#FFFFFF", "#FFFFFF"], points: "#F0243C", mer: "#12A5E8", haut: "#12A5E8", hautP: "#0A63C9", trace: "#FFFFFF", etoile: "#F0243C", titre: "#FFD400", bas: "#F0243C", duos: [["#FF3D9A", "#FFE600", "#12A5E8"], ["#00C2A8", "#FF3D3D", "#FFE600"], ["#FFE600", "#5B2DE0", "#FF3D9A"], ["#12A5E8", "#FFFFFF", "#F0243C"]] },
  acide: { sol: ["#FF8AD1", "#FF8AD1", "#FFC4E8", "#FFFFFF", "#FFFFFF"], points: "#6A2BE8", mer: "#00D1C1", haut: "#6A2BE8", hautP: "#4412AE", trace: "#EFFF3A", etoile: "#FF4B1F", titre: "#EFFF3A", bas: "#00B8A9", duos: [["#EFFF3A", "#6A2BE8", "#FF8AD1"], ["#FF4B1F", "#EFFF3A", "#6A2BE8"], ["#6A2BE8", "#FF8AD1", "#EFFF3A"], ["#00D1C1", "#FF4B1F", "#FFFFFF"]] },
};
export async function pop(c, d, choix, aide) {
  const o = await outils(c, d, aide), { W, H, WF, lg } = d, A = POPS[choix] || POPS.classique, N = "#0E0E12", BA = "Bangers", LU = '"Luckiest Guy"', tx = z => `700 ${z}px "Comic Neue"`, LG = 9;
  const eclat = (x, y, r1, r0, n, ry = 1) => { const P = []; for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, r = (i & 1 ? r0 : r1 * (.88 + .12 * hash(i, n))); P.push([x + Math.cos(a) * r, y + Math.sin(a) * r * ry]); } return P; };
  // la carte occupe au moins les deux tiers de l'affiche ; le titre puis les étapes se partagent le reste, dessous (à gauche en paysage)
  const gd = d.large, X1 = gd ? W / 3 : WF, XT = gd ? X1 : W, liste = (max, q) => o.etapes(44, XT - 34, max, q, '"Comic Neue"', 700, 42, gd ? H * .6 - 62 : H * .2 - 40, gd ? null : [lg.w + 24, lg.h - 4]), q0 = d.small || gd ? 27 : 21;
  let e = gd ? liste(1, q0) : liste(d.small && o.liste.length <= 8 ? 2 : 3, q0); if (gd && e.z < 15) e = liste(2, q0);
  const LH = e.z * 2.3, hL = e.n * LH + (gd || d.rest ? 44 : 62), yL = H - hL, hT = gd ? yL : Math.min(H * .165, H / 3 - hL), yT = yL - hT, cX = gd ? X1 : 0, cH = gd ? H : yT;
  // ---- carte
  c.save(); c.beginPath(); c.rect(cX, d.y0, WF - cX, cH - d.y0); c.clip();
  const k = await o.carte(cX, d.y0, WF - cX, cH - d.y0, [.2, 78], 4, 38, -d.y0); lg.a(W - Math.max(30, d.cote) - lg.w, H - 22 - lg.h); k.pris.push([W, 0, WF, cH]); if (gd) k.pris.push(lg.b); k.aplats(A.sol, A.mer, [N, 3.2]);
  o.trame(cX, d.y0, WF, cH, 17, A.points, (x, y) => k.mer(x, y) ? 0 : clamp(.5 - k.haut(x, y) * .78 + k.ombre(x, y) * .3, 0, .62), Math.PI / 4);
  o.trame(cX, d.y0, WF, cH, 17, A.haut, (x, y) => k.mer(x, y) ? 0 : clamp((k.haut(x, y) - .62) * 1.25 + (k.haut(x, y) > .62 ? k.ombre(x, y) * .4 : 0), 0, .6), Math.PI / 4);
  c.strokeStyle = "#FFFFFF"; c.lineWidth = 5; c.lineCap = "round"; for (let y = 20 - Math.ceil(-d.y0 / 88) * 88; y < cH; y += 44) for (let x = cX + 20 + (Math.round(y / 44) % 2) * 40; x < WF; x += 80) if (k.mer(x, y) && k.mer(x + 26, y) && k.mer(x, y - 20)) { c.beginPath(); c.arc(x, y, 9, Math.PI, 0); c.arc(x + 18, y, 9, Math.PI, 0); c.stroke(); }
  const n = k.noms(s => [o.larg(s.name.toUpperCase(), `27px ${BA}`) + 28, 40], 36, 24);
  let re = 31; k.its.forEach((a, i) => k.its.slice(i + 1).forEach(b => { re = Math.min(re, Math.max(21, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) * .62)); }));   // étapes proches : étoiles plus petites
  const P2 = k.P.map(p => [p[0] + 6, p[1] + 8, , , p[4]]); o.trait(P2, N, 27); o.trait(k.P, N, 27); o.trait(k.P, A.trace, 15);
  for (const s of d.many ? d.stops.filter(s => s.onMap === false) : []) o.disc(...k.pt(s), 6, N);
  for (const b of n) { const [x, y, x1, y1] = b.bx; c.strokeStyle = N; c.lineWidth = 5; c.beginPath(); c.moveTo(...b.p); c.lineTo(b.sd > 0 ? x : x1, (y + y1) / 2); c.stroke(); }
  for (const { s, p } of k.its) { const P = eclat(p[0], p[1], re, re * .66, 11); c.lineJoin = "round"; o.poly(P); c.strokeStyle = N; c.lineWidth = 7; c.stroke(); c.fillStyle = s.n ? A.etoile : N; c.fill(); if (s.n && !d.day) o.t(String(s.n), p[0], p[1] + re * .3, `${re * .74}px ${LU}`, "#FFFFFF", { al: "center" }); else o.disc(...p, 7, "#FFFFFF"); }
  for (const b of n) { const [x, y] = b.bx; c.fillStyle = N; c.fillRect(x + 5, y + 6, b.bw, b.bh); c.fillStyle = "#FFFFFF"; c.fillRect(x, y, b.bw, b.bh); c.strokeStyle = N; c.lineWidth = 4; c.lineJoin = "miter"; c.strokeRect(x, y, b.bw, b.bh); o.t(b.s.name.toUpperCase(), x + b.bw / 2, y + 30, `27px ${BA}`, N, { al: "center" }); }
  if (gd) { const [x, y] = lg.b; c.fillStyle = N; c.fillRect(x + 7, y + 8, lg.w + 28, lg.h + 24); c.fillStyle = "#FFFFFF"; c.fillRect(x, y, lg.w + 28, lg.h + 24); c.strokeStyle = N; c.lineWidth = 5; c.lineJoin = "miter"; c.strokeRect(x, y, lg.w + 28, lg.h + 24); }
  c.restore();
  // ---- titre
  c.save(); c.translate(0, yT); c.beginPath(); c.rect(0, 0, X1, hT); c.clip(); c.fillStyle = A.haut; c.fillRect(0, 0, X1, hT); o.trame(0, 0, X1, hT, 15, A.hautP, (x, y) => clamp(.62 - (gd ? y / hT : x / X1) * .7, 0, .6));
  { const T = (d.rest ? d.ref : d.title).toUpperCase() + "!", mots = T.split(" ");
    // colonne étroite et titre sans sigle : deux lignes équilibrées
    const li = gd && !d.rest && mots.length > 1 ? mots.slice(1).map((_, i) => [mots.slice(0, i + 1).join(" "), mots.slice(i + 1).join(" ")]).sort((a, b) => Math.max(...a.map(t => t.length)) - Math.max(...b.map(t => t.length)))[0] : [T];
    const z = Math.min(...li.map(t => o.taille(t, Math.min(d.rest ? 172 : 130, hT * .74), 30, z => `${z}px ${LU}`, gd ? X1 - 104 : d.rest ? W * .5 : W - 120))), w = o.larg(li[0], `${z}px ${LU}`), x = 52, y1 = gd ? Math.min(hT * .3, 60 + z * .5) + z * .36 : hT / 2 + z * .36, y = y1 + (li.length - 1) * z * 1.12;
    c.save(); c.translate(x, y1); c.transform(1, -.05, -.14, 1, 0, 0); c.lineJoin = "round"; c.font = `${z}px ${LU}`; c.strokeStyle = c.fillStyle = N; c.lineWidth = 14; for (let i = 14; i > 0; i--) li.forEach((t, l) => c.strokeText(t, i, i + l * z * 1.12)); li.forEach((t, l) => o.t(t, 0, l * z * 1.12, `${z}px ${LU}`, A.titre, { bords: [[N, 14]] })); c.restore();
    if (d.rest || gd) { const xg = gd ? 44 : x + w + 58, wr = XT - xg - (gd ? 52 : 40), txt = [[d.rest.toUpperCase(), 48, 1], [d.names, 25], [d.dates, 23], [d.dist, 23]].filter(l => l[0]), red = Math.min(1, (hT - 78) / txt.reduce((a, l) => a + l[1] * 1.22, 0)), lig = txt.map(([t, m, b]) => { const q = z => b ? `${z}px ${BA}` : tx(z); return [t, o.taille(t, m * red, 10, q, wr - 44), q]; }), hh = lig.reduce((a, l) => a + l[1] * 1.22, 0) + 34, y0 = gd ? y + (hT - y - hh) / 2 : (hT - hh) / 2; c.fillStyle = N; c.fillRect(xg + 8, y0 + 9, wr, hh); c.fillStyle = "#FFFFFF"; c.fillRect(xg, y0, wr, hh); c.strokeStyle = N; c.lineWidth = 6; c.strokeRect(xg, y0, wr, hh); let yy = y0 + 12; for (const [t, z, q] of lig) { yy += z * 1.18; o.t(t, xg + 22, yy - z * .18, q(z), N); } } }
  c.restore();
  // ---- étapes
  c.fillStyle = "#FFFFFF"; c.fillRect(0, yL, X1, hL);
  o.liste.forEach((s, i) => { const x = e.xs[Math.floor(i / e.n)], y = yL + 24 + (i % e.n) * LH; if (!d.day) o.t(String(s.n), x + 14, y + e.z * 1.45, `${e.z * 1.5}px ${LU}`, A.etoile, { al: "center", bords: [] }); o.t(s.name, x + 42, y + e.z * .86, tx(e.z), N); o.t(o.sous(s), x + 42, y + e.z * 1.76, tx(e.z * .84), "#44444A"); });
  if (!d.rest && !gd) o.t(d.join(d.names, d.dates, d.dist), 44, H - 17, tx(17), N);
  c.strokeStyle = N; c.lineWidth = LG; for (const y of gd ? [yL] : [yT, yL]) { c.beginPath(); c.moveTo(0, y); c.lineTo(X1, y); c.stroke(); } if (gd) { c.beginPath(); c.moveTo(X1, 0); c.lineTo(X1, H); c.stroke(); }
  return { sign: [44, H - 16, N, "left"] };
}
