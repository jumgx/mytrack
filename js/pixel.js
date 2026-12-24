// Style « Pixel » : la carte d'un jeu d'aventure. Tout est dessiné sur une petite image (360 px de petit côté),
// agrandie ensuite sans lissage : chaque pixel de l'affiche fait donc la même taille, texte compris.
// Vrai : le relief (terrasses et sommets), le tracé, le profil, les étapes. Décor : arbres, nuages, maisons, marcheurs.

const N = 360;
const FONTS = "https://fonts.googleapis.com/css2?family=Tiny5&family=Micro+5&family=Press+Start+2P&display=block";
let sheet = null;
async function fonts(sample) {
  sheet ??= new Promise(res => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONTS; l.onload = res; l.onerror = () => { sheet = null; res(); }; document.head.appendChild(l); });
  await sheet;
  await Promise.all(["8px Tiny5", '11px "Micro 5"', '8px "Press Start 2P"'].map(f => document.fonts.load(f, sample + sample.toUpperCase() + "0123456789 AZaz").catch(() => null)));
}

// sol : du plus bas au plus haut (moins de 1 500 m) ; alpage, roche, neige : au-dessus de 1 500, 2 200 et 2 900 m
const BASE = {
  encre: "#22203A", creme: "#FFF4D6", mer: "#3C8FD9", mer2: "#6DB8EE", ecume: "#D9F3FF", sable: "#F0D693",
  chemin: "#FFE9A8", cheminB: "#7A4326", toit: "#E2473B", toitB: "#A82A37", mur: "#FFF1D0", murB: "#D9B98A", porte: "#6B3A2A",
  roche: "#A9A3B5", rocheB: "#6F6A86", neige: "#FFFFFF", tronc: "#6B3F2A", feuille: "#2F8F4E", feuilleB: "#1C6146", feuilleH: "#6CC257", sapin: "#1F7355", sapinB: "#124A45", sapinH: "#3FA067",
  ciel: ["#6EC6F2", "#93D6F5", "#BDE8F8"], nuage: "#FFFFFF", nuageB: "#D6EEF9", terre: "#B0703F", terreB: "#8A4F30", herbe: "#5DB84B", herbeB: "#3A8B43",
  fond: "#262457", cadre: "#FFF4D6", titre: "#FFD34E", texte: "#FFF4D6", doux: "#AEB6EC", num: "#FF7A5C", tente: "#4FA3F0", tenteB: "#2458A8", ane: "#8E8798", aneB: "#5F586E",
  sol: ["#A8DB6A", "#8FCE5E", "#77BF55", "#61AF4F", "#4F9E4C", "#418C4A", "#377A48"], alpage: ["#B9C46A", "#CDBB78"], falaise: 0.62,
};
export const PIXELS = {
  ete: BASE,
  automne: { ...BASE, sol: ["#E9C767", "#E0B457", "#D69F4B", "#C98A43", "#B8763D", "#A5653A", "#925638"], alpage: ["#B99A5E", "#C6AE7C"], feuille: "#D9542B", feuilleB: "#96302B", feuilleH: "#F79A3C", herbe: "#D9A441", herbeB: "#A8702F", ciel: ["#F2A56E", "#F7BF8A", "#FBDDB0"], nuage: "#FFF3DF", nuageB: "#F9D9B6", mer: "#2F7C9E", mer2: "#5CA9C2", fond: "#4A1F33", doux: "#E9B9A0", num: "#FFB03B", chemin: "#FFF3C9", cheminB: "#5B2A26" },
  hiver: { ...BASE, sol: ["#F4FAFF", "#E6F2FC", "#D6E8F8", "#C5DDF3", "#B4D0EC", "#A3C2E3", "#93B3D8"], alpage: ["#DCE6F2", "#CFDCEB"], feuille: "#8FB4CF", feuilleB: "#56799B", feuilleH: "#FFFFFF", sapinH: "#FFFFFF", sapin: "#2F6F78", sapinB: "#1D4657", herbe: "#FFFFFF", herbeB: "#B9D3EA", ciel: ["#8D9BDB", "#AEBBEA", "#D3DCF6"], chemin: "#F2643D", cheminB: "#7A2430", mer: "#39649E", mer2: "#6C93C6", sable: "#DCE9F5", falaise: .7, fond: "#1C2D55" },
  // quatre tons seulement, tramés, comme sur un petit écran de poche
  poche: { ...BASE, quatre: ["#12372A", "#3C6E47", "#8DB255", "#DDE8A3"] },
  nuit: { ...BASE, quatre: ["#1A1440", "#5A3E9E", "#F07A8C", "#FFE7B8"] },
};

const SP = {
  maison: ["....R......", "...RRR.....", "..RRRRR.C..", ".RRRRRRRC..", "RRRRRRRRRr.", "rrrrrrrrrrr", ".MMMMMMMMm.", ".MBMMPPMBm.", ".MMMMPPMMm.", ".MMMMPPMMm."],
  chateau: ["......DRR......", "......DRRRR....", "......DRR......", "......D........", "M.M.M.M.M.M.M..", "MMMMMMMMMMMMm..", "MMBMMMMMMMBMm..", "MMMMMMMMMMMMm..", "MMMMMPPPMMMMm..", "MMMMPPPPPMMMm..", "MMMMPPPPPMMMm.."],
  camp: ["....J......", "...JJj.....", "..JJJjj....", ".JJJJjjj...", ".JJPPjjjj..", "JJJPPPjjjj.", "JJPPPPjjjjj"],
  arbre: ["..HHF..", ".HHFFF.", "HHFFFFf", "HFFFFff", ".FFfff.", "...T...", "...T..."],
  sapin: ["...H...", "..HSs..", "..HSs..", ".HSSss.", "..SSs..", ".HSSSs.", "HSSSsss", "...T..."],
  roc: ["..K..", ".KKk.", "KKkkk"],
  mont: ["......N......", ".....NNN.....", "....NNKNk....", "....NKKkk....", "...KKKKkkk...", "..KKKKkkkkk..", ".KKKKKKkkkkk.", "KKKKKKkkkkkkk"],
  nuage: ["....WWWW......", "..WWWWWWWWW...", ".WWWWWWWWWWWW.", "WWWWWWWWWWWWWW", ".wwwwwwwwwwww."],
  marcheur: ["..EEEE...", ".EEEEEE..", "...GGG...", "...GGG..C", "SS1111..C", "SS11111GC", "SS1111..C", ".S1111..C", "..2222..C", "..2..2..C", ".DD..DD.C"],
  ane: ["..........A.A..", "..........AAA..", "...........AAAA", "..RRRR.AAAAADAA", ".aRRRRAAAAAAAww", "aAMMMMAAAA.....", ".AAAAAAAAA.....", ".AAAAAAAAA.....", ".A.a...A.a.....", ".A.a...A.a.....", ".D.D...D.D....."],
  drapeau: ["D......", "DRRRRR.", "DRRRRRR", "DRRRRR.", "D......", "D......", "D......"],
};
const CHEMISES = ["#E2473B", "#2F7FD6", "#F2B632", "#37A05B", "#9B56C9", "#F07BA8"], CHAPEAUX = ["#8A4F30", "#22203A", "#C98A43", "#4B5FA8", "#7A2430", "#2F6F78"];

export async function pixel(c, d, choix, { fit, contraste, picto, cadrer }) {
  const A = PIXELS[choix] || BASE, L = Math.round, z = Math.min(d.W, d.H) / (N * (d.small ? .8 : 1)), W = Math.ceil(d.WF / z), H = Math.ceil(d.H / z), RD = Math.max(0, Math.ceil((d.WF - d.W) / z));   // RD : place des crédits, à droite
  await fonts([d.title, d.names, d.dates, ...d.stops.map(s => s.name + s.date), d.start.name, "Départ ÉÈÀÇœŒ’'"].join(""));
  const buf = new Uint8ClampedArray(W * H * 4), memo = {};
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = h => memo[h] ??= [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lum = h => { const [r, g, b] = rgb(h); return (r * .3 + g * .59 + b * .11) / 255; };
  const sombre = (h, k) => "#" + rgb(h).map((v, i) => L(v * (k + (i === 2 ? .1 : 0))).toString(16).padStart(2, "0")).join("");
  // v : clarté voulue (0 à 1) quand l'affiche n'a que quatre tons ; tr : tramée
  const ton = (v, x, y, tr) => A.quatre[clamp(Math.floor(v * 3 + (tr ? (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16 : .5)), 0, 3)];
  const px = (x, y, h, v, tr) => { x = L(x); y = L(y); if (x < 0 || y < 0 || x >= W || y >= H) return; if (A.quatre) h = ton(v ?? lum(h), x, y, tr); const q = rgb(h), i = (y * W + x) * 4; buf[i] = q[0]; buf[i + 1] = q[1]; buf[i + 2] = q[2]; buf[i + 3] = 255; };
  const rect = (x, y, w, h, col, v, tr) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, col, v, tr); };
  const KEY = { R: "toit", r: "toitB", M: "mur", m: "murB", P: "porte", B: "encre", C: "tronc", D: "encre", J: "tente", j: "tenteB", H: "feuilleH", F: "feuille", f: "feuilleB", S: "sapin", s: "sapinB", T: "tronc", K: "roche", k: "rocheB", N: "neige", W: "nuage", w: "nuageB", A: "ane", a: "aneB" };
  const sprite = (s, x, y, { o = {}, bord = true } = {}) => {   // x : centre, y : pied
    const g = SP[s], w = g[0].length, h = g.length, x0 = L(x - w / 2), y0 = L(y) - h, on = (i, j) => g[j]?.[i] && g[j][i] !== ".";
    if (bord) for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!on(i, j) && (on(i + 1, j) || on(i - 1, j) || on(i, j + 1) || on(i, j - 1))) px(x0 + i, y0 + j, A.encre, 0);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (on(i, j)) { const k = g[j][i]; px(x0 + i, y0 + j, o[k] || A[KEY[k]]); }
    return [x0 - 1, y0 - 1, x0 + w + 1, y0 + h + 1];
  };
  // texte : lettres « Tiny5 », chiffres « Micro 5 » (plus lisibles), titre « Press Start 2P »
  const o = new OffscreenCanvas(W * 2, 24).getContext("2d", { willReadFrequently: true });
  const runs = (s, gros) => gros ? [[s, '8px "Press Start 2P"']] : String(s).replace(/[’]/g, "'").split(/(\d+)/).filter(Boolean).map(t => [t, /\d/.test(t) ? '11px "Micro 5"' : "8px Tiny5"]);
  const large = (s, gros) => runs(s, gros).reduce((a, [t, f]) => { o.font = f; return a + L(o.measureText(t).width); }, 0);
  const ACC = { "\u0301": ["...#.", "..#.."], "\u0300": [".#...", "..#.."], "\u0302": ["..#..", ".#.#."], "\u0308": [".#.#.", "....."], "\u0303": [".#.#.", "#.#.."] };   // « Press Start 2P » rapetisse les capitales accentuées
  const ecrire = (s, x, y, col, { al = "l", k = 1, gros = false, ombre } = {}) => {   // y : ligne de base
    const w = large(s, gros); x = L(al === "r" ? x - w * k : al === "c" ? x - w * k / 2 : x); y = L(y);
    const signes = [];
    if (gros) { s = [...s].map((ch, i) => { const [b, a] = ch.normalize("NFD"); if (!ACC[a] || b === b.toLowerCase()) return ch; signes.push([i * 8, ACC[a]]); return b; }).join(""); }
    o.clearRect(0, 0, W * 2, 24); let u = 1; for (const [t, f] of runs(s, gros)) { o.font = f; o.fillText(t, u, 16); u += L(o.measureText(t).width); }
    const t = o.getImageData(0, 0, w + 3, 24).data;
    for (const [dd, cc] of ombre ? [[k, ombre], [0, col]] : [[0, col]]) for (let j = 0; j < 24; j++) for (let i = 0; i < w + 3; i++) if (t[(j * (w + 3) + i) * 4 + 3] > 110) rect(x + (i - 1) * k + dd, y + (j - 16) * k + dd, k, k, cc);
    for (const [u0, g] of signes) g.forEach((l, j) => [...l].forEach((v, i) => { if (v === "#") rect(x + (u0 + 1 + i) * k, y + (j - 10) * k, k, k, col); }));
    return w * k;
  };
  const coupe = (s, w, gros) => { if (large(s, gros) <= w) return s; d.issues.push(`« ${s} » est trop long pour ce style : il est coupé.`); while (s.length > 2 && large(s + ".", gros) > w) s = s.slice(0, -1); return s.trimEnd() + "."; };

  // ---------------------------------------------------------------- composition
  const l = d.bouts || d.shown, cols = Math.max(1, Math.floor((W - RD - 30) / (l.length > 12 && !d.small ? 84 : 108))), rows = Math.ceil(l.length / cols);
  const ref = d.rest ? d.ref : "", nom = d.rest || d.title, PH = 66 + rows * 17 + (d.names ? 9 : 0), SH = d.large ? 48 : 62, MH = H - PH - SH;

  // ---------------------------------------------------------------- terrain
  const P0 = d.samp(0, d.totalKm, .05, 1.5, 9000), lg = d.lg.b.map(v => L(v / z)), f = cadrer(P0, (W - RD) * (d.large ? .22 : .2), 22, (W - RD) * (d.large ? .56 : .6), MH - 38, lg, 8), P = P0.map(f);
  const ele = await d.relief([...f.inv(-4, -4), ...f.inv(W + 4, MH + 4)], 1 / f.s); d.fillEle(ele);
  let E = new Float32Array(W * MH); for (let y = 0; y < MH; y++) for (let x = 0; x < W; x++) E[y * W + x] = ele(...f.inv(x + .5, y + .5)) ?? 0;
  const mer = E.map(v => v <= 0 ? 1 : 0);
  const flou = (a, r) => { for (const [n, m, p, q] of [[MH, W, W, 1], [W, MH, 1, W]]) { const b = new Float32Array(a.length); for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { let s = 0, k = 0; for (let t = -r; t <= r; t++) if (i + t >= 0 && i + t < m) { s += a[j * p + (i + t) * q]; k++; } b[j * p + i * q] = s / k; } a = b; } return a; };
  E = flou(flou(E, 3), 2);
  const tri = Float32Array.from(E.filter((_, i) => !mer[i])).sort(), q = t => tri[Math.floor((tri.length - 1) * t)] ?? 0, lo = q(.02), hi = q(.98), NB = 7;
  const rang = v => { let a = 0, b = tri.length; while (a < b) { const m = (a + b) >> 1; tri[m] < v ? a = m + 1 : b = m; } return a / (tri.length || 1); };
  const niv = new Int8Array(W * MH); for (let i = 0; i < niv.length; i++) niv[i] = mer[i] ? -1 : clamp(Math.floor((.5 * rang(E[i]) + .5 * clamp((E[i] - lo) / (hi - lo || 1), 0, 1)) * NB), 0, NB - 1);
  const n = (x, y) => niv[clamp(y, 0, MH - 1) * W + clamp(x, 0, W - 1)], sol = (v, m) => m > 2900 ? A.neige : m > 2200 ? A.roche : m > 1700 ? A.alpage[v > 4 ? 1 : 0] : A.sol[v], clair = v => .5 + v * .075;
  for (let y = 0; y < MH; y++) for (let x = 0; x < W; x++) {
    const v = n(x, y), m = E[y * W + x], h = hash(x, y);
    if (v < 0) { let cote = false; for (let t = 1; t <= 3 && !cote; t++) cote = n(x, y - t) >= 0 || n(x + t, y) >= 0 || n(x - t, y) >= 0 || n(x, y + t) >= 0; const vague = y % 8 === 3 && (x + (y >> 3) * 11) % 24 < 5; px(x, y, cote ? A.ecume : vague ? A.mer2 : A.mer, cote ? 1 : vague ? .66 : .33); continue; }
    let col = sol(v, m), cl = clair(v), haut = 0; for (let t = 1; t <= 3; t++) if (n(x, y - t) > v) { haut = t; break; }
    if (haut) { col = sombre(sol(Math.min(v + 1, NB - 1), m), haut === 1 ? A.falaise + .12 : A.falaise); px(x, y, col, haut === 1 ? .33 : .1); continue; }   // pied de terrasse, face au sud
    if (n(x + 1, y) > v || n(x - 1, y) > v || n(x, y + 1) > v) { px(x, y, sombre(col, .8), .34); continue; }
    if (h > .985) { col = sombre(col, .86); cl -= .2; }
    px(x, y, col, cl, true);
  }
  // ---------------------------------------------------------------- chemin
  const pres = new Uint8Array(W * MH), tr = [];
  for (let i = 1; i < P.length; i++) { if (P[i][4]) continue; const [a, b] = [P[i - 1], P[i]], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) || 1; for (let t = 0; t < k; t++) { const p = [L(a[0] + (b[0] - a[0]) * t / k), L(a[1] + (b[1] - a[1]) * t / k)], e = tr.at(-1); if (!e || e[0] !== p[0] || e[1] !== p[1]) tr.push(p); } }
  for (const [x, y] of tr) for (let j = -7; j <= 9; j++) for (let i = -6; i <= 6; i++) if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < MH) pres[(y + j) * W + x + i] = 1;
  for (const [x, y] of tr) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (i * i + j * j <= 9) px(x + i, y + j, A.cheminB, 0);
  for (const [x, y] of tr) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) px(x + i, y + j, A.chemin, 1);

  // ---------------------------------------------------------------- noms : place libre la plus proche, à gauche ou à droite
  const pt = s => f(d.at(s.km)).slice(0, 2).map(L), its = [d.zero, ...d.shown].slice(d.loop ? 1 : 0).map(s => ({ s, p: pt(s) })), fin = d.shown.at(-1);
  const pris = its.map(({ p }) => [p[0] - 9, p[1] - 10, p[0] + 9, p[1] + 5]).concat([lg]), poses = [];
  const touche = (b, m = 1) => b[0] < 4 || b[1] < 4 || b[2] > W - RD - 8 || b[3] > MH - 5 || pris.some(r => b[0] < r[2] + m && b[2] > r[0] - m && b[1] < r[3] + m && b[3] > r[1] - m) || tr.some(t => t[0] > b[0] - 4 && t[0] < b[2] + 4 && t[1] > b[1] - 4 && t[1] < b[3] + 4);
  for (const { s, p } of d.handFirst(its, i => i.s)) {
    if (!s.name) continue;
    const num = s.n && !d.day ? String(s.n) : "", wn = num ? large(num) + 4 : 0, w = wn + large(s.name) + 6, h = 11; let b = null;
    const cotes = s.side === "L" ? [-1] : s.side === "R" ? [1] : [1, -1], dys = s.dy ? [L(s.dy / z)] : [0, -4, 4, -8, 8, -12, 12, -17, 17, -22, 22, -30, 30, -40, 40];
    for (const dy of dys) for (const sd of cotes) for (let r = 11; r < 60; r += 3) { const x = sd > 0 ? p[0] + r : p[0] - r - w, y = p[1] - 8 + dy, bx = [x, y, x + w, y + h]; if (touche(bx)) continue; const lx = sd > 0 ? [p[0] + 7, x] : [x + w, p[0] - 7], ly = [Math.min(p[1] - 3, y + 5) - 2, Math.max(p[1] - 3, y + 5) + 2], co = r + Math.abs(dy) * .9 + 1.5 * tr.filter(t => t[0] > lx[0] && t[0] < lx[1] && t[1] >= ly[0] && t[1] <= ly[1]).length; if (!b || co < b.co) b = { co, bx, sd, r, dy }; break; }
    if (!b) { d.issues.push(`Pas de place libre pour « ${s.name} » : décochez « Carte » pour une étape voisine, ou raccourcissez le nom.`); continue; }
    pris.push(b.bx); poses.push({ ...b, s, p, num, wn });
  }
  // ---------------------------------------------------------------- décor : sommets aux vrais points hauts, arbres au hasard
  const deco = [], libre = (x, y, w, h) => { if (x - w / 2 < 1 || x + w / 2 > W - 1 || y - h < 1 || y > MH - 2) return false; for (let j = -h; j <= 0; j += 2) for (let i = -w / 2; i <= w / 2; i += 2) { const k = clamp(L(y + j), 0, MH - 1) * W + clamp(L(x + i), 0, W - 1); if (pres[k] || niv[k] < 0) return false; } return !pris.some(r => x - w / 2 < r[2] + 2 && x + w / 2 > r[0] - 2 && y - h < r[3] + 2 && y > r[1] - 2); };
  const R = 15; for (let y = R; y < MH - R; y += 1) for (let x = R; x < W - R; x += 1) { const v = E[y * W + x]; if (rang(v) < .72) continue; let top = true; for (let j = -R; j <= R && top; j += 3) for (let i = -R; i <= R; i += 3) if (E[(y + j) * W + x + i] > v) { top = false; break; } if (top && libre(x, y + 4, 15, 10) && !deco.some(t => Math.hypot(t.x - x, t.y - y - 4) < 18)) deco.push({ x, y: y + 4, s: "mont", m: v }); }
  for (let y = 9; y < MH; y += 7) for (let x = 4; x < W; x += 8) {
    const X = x + L(hash(x, y) * 5), Y = y + L(hash(y, x) * 4), m = E[clamp(Y, 0, MH - 1) * W + clamp(X, 0, W - 1)];
    const bois = Math.sin(X * .045 + 1.3) + Math.sin(Y * .06 + X * .02) + Math.sin((X - Y) * .035 + 2) + hash(X, Y) * 1.3;
    if (bois < 1.75 || !libre(X, Y, 8, 8) || deco.some(t => t.s === "mont" && Math.abs(t.x - X) < 11 && Math.abs(t.y - Y - 1) < 9)) continue;
    if (m > 2200) { if (hash(Y, X + 3) > .75) deco.push({ x: X, y: Y, s: "roc" }); } else deco.push({ x: X, y: Y, s: m > 950 ? "sapin" : "arbre" });
  }
  deco.sort((a, b) => a.y - b.y).forEach(t => sprite(t.s, t.x, t.y, t.s === "mont" && t.m < 2500 && choix !== "hiver" ? { o: { N: A.roche } } : t.s === "sapin" ? { o: { H: A.sapinH } } : {}));
  // ---------------------------------------------------------------- étapes
  for (const s of d.many ? d.stops.filter(s => s.onMap === false) : []) { const [x, y] = pt(s); rect(x - 2, y - 2, 5, 5, A.encre, 0); rect(x - 1, y - 1, 3, 3, A.toit); }
  for (const { p, bx, sd } of poses) { const x1 = sd > 0 ? bx[0] : bx[2], y1 = clamp(p[1] - 3, bx[1] + 2, bx[3] - 3), k = Math.max(Math.abs(x1 - p[0]), Math.abs(y1 - p[1] + 3)); for (const [e, col, v] of [[1, A.encre, 0], [0, A.creme, 1]]) for (let t = 0; t <= k; t++) rect(p[0] + (x1 - p[0]) * t / k, p[1] - 3 + (y1 - p[1] + 3) * t / k - e, 1, 1 + 2 * e, col, v); }
  if (d.loop) sprite("chateau", pt(d.zero)[0], pt(d.zero)[1] + 4);
  for (const { s, p } of [...its].sort((a, b) => a.p[1] - b.p[1])) if (!(d.loop && s === fin)) sprite(!s.n ? "camp" : s === fin ? "chateau" : "maison", p[0], p[1] + 4);
  for (const { bx: [x, y, x1, y1], s, num, wn } of poses) {
    rect(x, y + 1, x1 - x, y1 - y - 2, A.encre, 0); rect(x + 1, y, x1 - x - 2, y1 - y, A.encre, 0); rect(x + 1, y + 1, x1 - x - 2, y1 - y - 2, A.creme, 1);
    if (num) { rect(x + 1, y + 1, wn, y1 - y - 2, A.toitB, .33); ecrire(num, x + 3, y + 8, "#FFFFFF"); }
    ecrire(s.name, x + wn + 3, y + 8, A.encre);
  }
  // ---------------------------------------------------------------- profil : le niveau à parcourir
  const Y0 = MH, base = Y0 + SH; for (let y = Y0; y < base; y++) for (let x = 0; x < W; x++) { const t = (y - Y0) / SH; px(x, y, A.ciel[t < .3 ? 0 : t < .6 ? 1 : 2], .72 + t * .28, true); }
  rect(0, Y0 - 1, W, 1, A.encre, 0);
  const noms = d.names.split(/\s*(?:,|&|\+|\bet\b|\band\b|\by\b)\s*/i).filter(Boolean), ane = picto === "ane", nbM = clamp(noms.length - (ane && noms.length > 1 ? 1 : 0), 1, 6), xa = 12 + nbM * 12 + (ane ? 18 : 0), xb = W - RD - 26, K = 6;
  const prof = d.samp(0, d.totalKm, d.totalKm / (xb - xa)), alt = prof.map(p => p[2] ?? 0), mi = Math.min(...alt), ma = Math.max(...alt), sommet = alt.indexOf(ma);
  const hx = x => { const i = clamp(L((x - xa) / (xb - xa) * (alt.length - 1)), 0, alt.length - 1); return L(K + (alt[i] - mi) / Math.max(ma - mi, 150) * (SH - 30)); };
  for (const [x, y] of d.large ? [[.12, 14], [.36, 9], [.61, 13], [.86, 8]] : [[.36, 12], [.9, 11]]) sprite("nuage", W * x, Y0 + y, { bord: false });
  for (let x = 0; x < W; x++) { const h = hx(x); for (let j = 0; j < h; j++) { const y = base - 1 - j, p = h - 1 - j; px(x, y, p < 1 ? A.encre : p < 4 ? (p === 3 && x % 4 < 2 ? A.herbeB : A.herbe) : (hash(x >> 1, y >> 1) > .86 ? A.terreB : A.terre), p < 1 ? 0 : p < 4 ? .72 : hash(x >> 1, y >> 1) > .86 ? 0 : .33); } }
  const xk = km => xa + km / d.totalKm * (xb - xa);
  for (const s of d.stops) { const x = L(xk(s.km)), y = base - hx(x); if (s === d.stops.at(-1)) { sprite("chateau", x + 9, y); continue; } if (s.onMap === false && d.many) continue; rect(x, y - 10, 1, 10, A.encre, 0); rect(x + 1, y - 10, 6, 4, A.encre, 0); rect(x + 1, y - 9, 5, 2, A.toit, .66); }
  for (let i = 0; i < nbM; i++) { const x = 9 + (ane ? 18 : 0) + i * 12; sprite("marcheur", x, base - hx(x), { o: { 1: A.quatre ? A.quatre[i % 2 ? 2 : 3] : CHEMISES[i], 2: "#3A4A8C", E: CHAPEAUX[i], G: "#F5C79A", S: "#7A4326" } }); }
  if (ane) sprite("ane", 10, base - hx(10));
  { const x = clamp(xk(prof[sommet][3]), 40, W - 60), t = `${d.num(L(ma))} m`; if (d.hasEle) ecrire(t, x, base - hx(x) - 13, A.encre, { al: "c" }); }
  // ---------------------------------------------------------------- panneau
  rect(0, base, W, PH, A.fond, .02); rect(0, base, W, 1, A.encre, 0);
  const B = [8, base + 6, W - RD - 16, PH - 13]; for (const [e, ep] of [[0, 2], [3, 1]]) { const [x, y, w, h] = [B[0] + e, B[1] + e, B[2] - 2 * e, B[3] - 2 * e]; rect(x + 1, y, w - 2, ep, A.cadre, 1); rect(x + 1, y + h - ep, w - 2, ep, A.cadre, 1); rect(x, y + 1, ep, h - 2, A.cadre, 1); rect(x + w - ep, y + 1, ep, h - 2, A.cadre, 1); }
  const x0 = 17, x1 = W - RD - 18; let y = base + 32;
  const faits = [d.names, d.dates, d.dist].filter(Boolean), wf = Math.max(0, ...faits.map(t => large(t)));
  if (ref) {
    let kt = 3; while (kt > 1 && large(ref.toUpperCase(), true) * kt > x1 - x0 - wf - 10) kt--;
    ecrire(coupe(ref.toUpperCase(), (x1 - x0 - wf - 10) / kt, true), x0, base + 16 + kt * 7, A.titre, { gros: true, k: kt, ombre: A.encre });
    faits.forEach((t, i) => ecrire(t, x1, base + 21 + i * 9, i ? A.doux : A.texte, { al: "r" })); y = base + 16 + Math.max(kt * 7 + 7, faits.length * 9);
    ecrire(coupe(nom.toUpperCase(), x1 - x0, true), x0, y + 9, A.texte, { gros: true }); y += 14;
  } else {
    const t = nom.toUpperCase(), k = large(t, true) * 2 <= x1 - x0 ? 2 : 1; ecrire(coupe(t, x1 - x0, true), x0, base + 20 + k * 7, A.titre, { gros: true, k, ombre: A.encre }); y = base + 27 + k * 7;
    if (d.names) { ecrire(coupe(d.names, x1 - x0), x0, y + 5, A.texte); y += 9; } ecrire(d.join(d.dates, d.dist), x0, y + 5, A.doux); y += 11;
  }
  // colonnes à la largeur de leur contenu, l'espace restant réparti entre elles
  y += 9; const m = d.day ? 0 : 12, sous = s => s.sub || d.info(s), larg = Array.from({ length: Math.ceil(l.length / rows) }, (_, i) => m + Math.max(...l.slice(i * rows, (i + 1) * rows).map(s => Math.max(large(s.name), large(sous(s)))))), reste = x1 - x0 - larg.reduce((a, v) => a + v, 0), ecart = Math.min(larg.length > 1 ? reste / (larg.length - 1) : 0, 46), cw = (x1 - x0) / larg.length;
  l.forEach((s, i) => { const q = Math.floor(i / rows), x = L(ecart < 5 ? x0 + q * cw : x0 + larg.slice(0, q).reduce((a, v) => a + v + ecart, 0)), yy = y + (i % rows) * 17, lm = ecart < 5 ? cw - m - 4 : 1e4; if (m) ecrire(`${s.n}`, x, yy, A.num); ecrire(coupe(s.name, lm), x + m, yy, A.texte); ecrire(coupe(sous(s), lm), x + m, yy + 7, A.doux); });

  const im = new OffscreenCanvas(W, H); im.getContext("2d").putImageData(new ImageData(buf, W, H), 0, 0);
  // agrandi d'un nombre entier de fois, puis ajusté : des pixels égaux à toutes les tailles
  const e = Math.max(1, Math.ceil(z * d.k)), g = new OffscreenCanvas(W * e, H * e), gx = g.getContext("2d"); gx.imageSmoothingEnabled = false; gx.drawImage(im, 0, 0, W * e, H * e);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.drawImage(g, 0, 0, W * z, H * z);
  return { logo: { blanc: true, contour: A.encre } };   // carte très chargée : logo blanc cerné, comme les étiquettes du jeu
}
