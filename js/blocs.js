// Style « Blocs » : le vrai relief construit en cubes, comme dans un jeu de construction. Textures et objets dessinés ici.
// Vrai : le relief (exagéré), le tracé, les étapes. Décor : arbres, maisons, minerais, nuages, personnages.

import { pixelFonts } from "./pixel.js";
import { onWheels } from "./config.js";

const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TEMPS = {
  jour: { ciel: ["#6FB4F2", "#CDE9FB"], nuage: "#FFFFFF", astre: "#FFF3B0", herbe: ["#6DB33F", "#7CC24A", "#5FA338"], feuille: ["#3E8E34", "#2F7429", "#4FA341"], sapin: ["#2F6B4A", "#245639", "#3B7D58"], jourK: 1 },
  couchant: { ciel: ["#5B4A9C", "#FF9E6B"], nuage: "#FFD9C2", astre: "#FFE08A", herbe: ["#C9A13B", "#D9B24A", "#B58C30"], feuille: ["#D9632B", "#B84A22", "#EE8238"], sapin: ["#3B6B48", "#2C5437", "#4A7E57"], jourK: .96 },
  neige: { ciel: ["#7F9FD6", "#E3EEFA"], nuage: "#FFFFFF", astre: "#FFFBE0", herbe: ["#F2F8FD", "#FFFFFF", "#E2EDF7"], feuille: ["#E8F1F8", "#C9DBEA", "#FFFFFF"], sapin: ["#3A6E60", "#E8F1F8", "#2C574B"], jourK: 1 },
};
// objets de l'inventaire, un par étape (décor)
const OBJ = [
  ["...vv...", "...n....", ".rrrrrr.", "rRrrrrrr", "rRrrrrrr", "rrrrrrrr", ".rrrrrr.", "..rr.rr."], ["........", "......jj", "...jjjjj", ".jjjjjjj", "ooooooog", "jjgjjjjj", "jjjjjgjj", "jjjjjjjj"],
  ["........", "..tttt..", ".tTTTTt.", "tTtTTtTt", "tTTtTTtt", "nttttttn", ".nnnnnn.", "........"], ["...jj...", "..jooj..", "..joOj..", "...nn...", "...tn...", "...tn...", "...tn...", "...tn..."],
  ["..nnn...", "..ntn...", "..ntn...", "..nttn..", "..ntttn.", ".gnttttn", ".gggnnnn", "........"], ["...gg...", "...bb...", "..bbbb..", ".bBbbbb.", ".bBbbbb.", ".bbbbbb.", ".bbbbbb.", "..bbbb.."],
];
const OC = { v: "#4FA341", n: "#5B3A22", r: "#D93A32", R: "#FF8A7A", j: "#FFCF4A", o: "#E8962E", O: "#FFF3B0", g: "#8A8A92", t: "#C98A4B", T: "#E8B26E", b: "#3C7FD1", B: "#A9D2FF" };

export async function blocs(c, d, choix, { fit, picto }) {
  const A = TEMPS[choix] || TEMPS.jour, { W, H, WF, lg } = d, ane = picto === "ane" && !onWheels(d.mode);
  await pixelFonts([d.title, d.names, d.dates, ...d.stops.map(s => s.name + s.date), d.start.name, "ÉÈÀÇŒ"].join(""));
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), ton = (h, k) => `rgb(${rgb(h).map(v => Math.round(clamp(v * k, 0, 255))).join(",")})`;
  // ---- textures de 8 × 8 pixels, en trois éclairages : dessus, face sud, face est
  const T = {}, tex = (nom, f) => { T[nom] = [1, .8, .6].map(k => { const o = new OffscreenCanvas(8, 8), g = o.getContext("2d"); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ton(f(x, y), k * A.jourK); g.fillRect(x, y, 1, 1); } return o; }); };
  const gr = (P, n) => (x, y) => P[Math.floor(hash(x + n * 13, y + n * 7) * P.length)];
  const TERRE = ["#8A5F3C", "#7A5233", "#966A45", "#8A5F3C"], PIERRE = ["#8B8D93", "#7D7F86", "#999BA1", "#8B8D93"];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) tex("herbe" + i + j, gr(A.herbe.map(h => "#" + rgb(h).map((v, q) => Math.round(clamp(v * (1.13 - i * .105) + (q === 2 ? i * 7 : 0), 0, 255)).toString(16).padStart(2, "0")).join("")), i * 2 + j)); tex("terre", gr(TERRE, 4)); tex("bord", (x, y) => y < (choix === "neige" ? 5 : 2) + Math.floor(hash(x, 5) * 2) ? gr(A.herbe, 1)(x, y) : gr(TERRE, 5)(x, y));
  tex("pierre", gr(PIERRE, 6)); for (const [n, k] of [["or", "#F5C842"], ["bleu", "#4FD6DC"], ["rouge", "#E04A3A"], ["charbon", "#35363B"]]) tex(n, (x, y) => (x % 4 === 1 || x % 4 === 2) && (y + (x >> 2) * 3) % 5 < 2 ? k : gr(PIERRE, 8)(x, y));
  tex("neige", gr(["#FFFFFF", "#F1F6FB", "#FFFFFF"], 9)); tex("bordneige", (x, y) => y < 3 + Math.floor(hash(x, 8) * 2) ? "#FFFFFF" : gr(PIERRE, 5)(x, y)); tex("sable", gr(["#EAD9A0", "#DFCB8E", "#F2E4B4"], 10));
  tex("alpage", gr(["#9DAA5A", "#ADB868", "#8E9A4E"], 14)); tex("bordalpage", (x, y) => y < 2 + Math.floor(hash(x, 5) * 2) ? "#9DAA5A" : gr(TERRE, 5)(x, y));
  tex("eau", (x, y) => (y === 2 && x < 4) || (y === 6 && x > 3) ? "#6FAEF0" : "#3F7FDB"); const CH = choix === "neige" ? ["#E8603C", "#D9502E", "#F27650"] : ["#FFE59A", "#F7D67E", "#FFF0BC"]; tex("chemin", gr(CH, 11)); tex("bordchemin", (x, y) => y < 2 ? CH[0] : gr(TERRE, 12)(x, y));
  tex("tronc", (x, y) => x % 3 === 0 ? "#5B3F26" : "#73512F"); tex("feuille", gr(A.feuille, 15)); tex("sapin", gr(A.sapin, 16)); tex("planche", (x, y) => y % 4 === 3 ? "#A67C48" : gr(["#D0A263", "#C79857"], 17)(x >> 2, y)); tex("toit", (x, y) => (y % 4 === 3) || (x + (y >> 2) * 4) % 8 === 7 ? "#8E2A22" : "#C9402F"); tex("mur", (x, y) => (y % 4 === 3) || (x + (y >> 2) * 4) % 8 === 7 ? "#B9B3A6" : "#E9E3D3");
  tex("porte", (x, y) => x > 1 && x < 6 && y > 0 ? "#6B3F22" : "#E9E3D3"); tex("fenetre", (x, y) => x > 1 && x < 6 && y > 1 && y < 6 ? "#8FD0F5" : "#E9E3D3"); tex("balise", (x, y) => x > 1 && x < 6 && y > 1 && y < 6 ? "#E8FFFF" : "#6FE0E8"); tex("pavé", (x, y) => (x % 4 === 3 || y % 4 === 3) ? "#75777D" : "#A3A5AB");

  // ---- texte
  const runs = s => String(s).replace(/’/g, "'").split(/(\d+)/).filter(Boolean).map(t => [t, /\d/.test(t)]), police = (n, u) => n ? `${11 * u}px "Micro 5"` : `${8 * u}px Tiny5`;
  const large = (s, u) => runs(s).reduce((a, [t, n]) => { c.font = police(n, u); return a + c.measureText(t).width; }, 0);   // u : taille d'un pixel de lettre
  const ecrire = (s, x, y, u, col, { al = "l", ombre } = {}) => { x -= al === "r" ? large(s, u) : al === "c" ? large(s, u) / 2 : 0; for (const [t, n] of runs(s)) { c.font = police(n, u); if (ombre) { c.fillStyle = ombre; c.fillText(t, x + u, y + u); } c.fillStyle = col; c.fillText(t, x, y); x += c.measureText(t).width; } };
  const tient = (s, u, w) => { while (u > 1.2 && large(s, u) > w) u -= .1; return u; };

  // ---- composition
  // logo : dans une case libre de l'inventaire s'il y en a une, sinon sur la terre, sous l'inventaire
  const l = d.bouts || d.shown, M = 40, base = Math.min(l.length, d.large ? 4 : d.small && l.length <= 8 ? 2 : 3), libre = co => { const ro = Math.ceil(l.length / co); return (ro - (l.length - (co - 1) * ro)) * Math.min(56, H * .28 / ro) >= lg.h + 6 && (W - 2 * M - 36) / co > lg.w + 4; };
  const dedans = [base, base + 1].find(libre), cols = dedans || base, rows = Math.ceil(l.length / cols), LH = Math.min(56, H * .28 / rows), hI = rows * LH + 34, yI = H - hI - (dedans ? 26 : lg.h + 26), yX = yI - 62;
  dedans ? lg.a(W - M - 18 - lg.w, yI + hI - 20 - lg.h) : lg.a(W - M - lg.w, H - 12 - lg.h);
  { const g = c.createLinearGradient(0, d.y0, 0, yX); g.addColorStop(0, A.ciel[0]); g.addColorStop(1, A.ciel[1]); c.fillStyle = g; c.fillRect(0, d.y0, WF, H - d.y0); }
  c.fillStyle = A.astre; c.fillRect(W - 190, 208, 84, 84); c.globalAlpha = .35; c.fillRect(W - 206, 192, 116, 116); c.globalAlpha = 1;
  const nuage = (x, y, u, P) => { for (const [k, q] of [[8, .55], [0, .92]]) { c.globalAlpha = q; c.fillStyle = k ? ton(A.nuage, .86) : A.nuage; P.forEach((r, j) => [...r].forEach((v, i) => { if (v === "#") c.fillRect(x + i * u, y + j * u + k, u + .5, u + .5); })); } c.globalAlpha = 1; };
  if (d.y0) { nuage(60, d.y0 * .72, 24, ["..###..", "#######.", ".#######"]); nuage(W * .62, d.y0 * .45, 28, [".####..", "#######"]); }   // Story
  nuage(-30, 235, 24, ["..###...", "#######.", ".#######"]); nuage(W * .56, 262, 20, [".####..", "#######"]); nuage(W - 130, yX - 180, 22, ["..####", "######", ".#####"]); nuage(-20, yX - 90, 22, [".###..", "######"]);

  // ---- terrain : une grille de cubes, tournée de 15° pour montrer deux faces (le nord reste vers le haut)
  const an = 15 * Math.PI / 180, cs = Math.cos(an), sn = Math.sin(an), ti = .64, up = .77, BASE = 5, HMAX = 13, yT = d.large ? 160 : d.rest ? 246 : 190, larg = Math.min(W - 44, (yX - yT) * (d.large ? 2 : 1.55)), s = d.small ? 13 : 11.5;
  const n1 = larg / s, n2 = ((yX - 18 - yT) / s - (BASE + HMAX * .8) * up) / ti, ny = Math.max(20, Math.floor((n2 * cs - n1 * sn) / (cs * cs - sn * sn))), nx = Math.max(20, Math.floor((n1 - ny * sn) / cs));
  const ox = (W - (nx * cs - ny * sn) * s) / 2, oy = yT + HMAX * .8 * up * s, pr = (x, y, z) => [ox + (x * cs - y * sn) * s, oy + ((x * sn + y * cs) * ti - z * up) * s];
  const P0 = d.samp(0, d.totalKm, d.totalKm / 3000, 3), mx = .16, my = .08, f = fit(P0, nx * mx, ny * my, nx * (1 - 2 * mx), ny * (1 - 2 * my));
  const ele = await d.relief([...f.inv(-1, -1), ...f.inv(nx + 1, ny + 1)], .4 / f.s); d.fillEle(ele);
  let E = new Float32Array(nx * ny), mer = new Uint8Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let a = 0, m = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = ele(...f.inv(x + (i + .5) / 4, y + (j + .5) / 4)) ?? 0; a += v; if (v <= 0) m++; } E[y * nx + x] = a / 16; mer[y * nx + x] = m > 8 ? 1 : 0; }
  const brut = E.slice(); E = E.map((_, k) => { const x = k % nx, y = (k / nx) | 0; let a = 0, w = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (x + i >= 0 && x + i < nx && y + j >= 0 && y + j < ny) { const p = i || j ? 1 : 2; a += brut[(y + j) * nx + x + i] * p; w += p; } return a / w; });
  const tri = Float32Array.from(E.filter((_, i) => !mer[i])).sort(), lo = tri[Math.floor(tri.length * .01)] ?? 0, hi = tri[Math.floor(tri.length * .995)] ?? 1;
  const Z = E.map((v, i) => mer[i] ? 0 : 1 + Math.round(clamp((v - lo) / Math.max(hi - lo, 200), 0, 1) * (HMAX - 1))), h = (x, y) => x < 0 || y < 0 || x >= nx || y >= ny ? -BASE : Z[y * nx + x];
  // cases du chemin (reliées par un côté)
  const route = new Set(); let av = null;
  for (const p of P0.map(f).concat(d.loop ? [f(P0[0])] : [])) { if (p[4]) av = null; const q = [Math.floor(p[0]), Math.floor(p[1])]; if (av && (q[0] !== av[0] || q[1] !== av[1])) { if (q[0] !== av[0] && q[1] !== av[1]) route.add(av[1] * nx + q[0]); } route.add(q[1] * nx + q[0]); av = q; }
  for (const k of [...route]) if (k % nx < nx - 1) route.add(k + 1);   // deux cubes de large, pour bien le voir
  if (d.sansTrait) { route.clear(); for (const q of [d.zero, ...d.shown]) { const p = f(d.at(q.km)); route.add(clamp(Math.floor(p[1]), 2, ny - 3) * nx + clamp(Math.floor(p[0]), 2, nx - 3)); } }   // les maisons restent sur la terre ferme
  for (const k of route) if (mer[k]) { mer[k] = 0; Z[k] = 1; }
  if (d.sansTrait) route.clear();
  // faces : carré de la grille transformé en parallélogramme
  const J = .35 / s, face = (img, x, y, z, ax, ay) => { c.save(); const p = pr(x, y, z), a = pr(...ax), b = pr(...ay); c.transform((a[0] - p[0]) / 8, (a[1] - p[1]) / 8, (b[0] - p[0]) / 8, (b[1] - p[1]) / 8, p[0], p[1]); c.drawImage(img, 0, 0, 8, 8, -J * 8, -J * 8, 8 + J * 16, 8 + J * 16); c.restore(); };
  const cube = (x, y, z, t, w = 1, { sud = t, est = t, dessus = true } = {}) => { if (sud) face(T[sud][1], x, y + w, z + w, [x + w, y + w, z + w], [x, y + w, z]); if (est) face(T[est][2], x + w, y + w, z + w, [x + w, y, z + w], [x + w, y + w, z]); if (dessus) face(T[t][0], x, y, z + w, [x + w, y, z + w], [x, y + w, z + w]); };
  // ---- objets posés sur le terrain, dessinés avec leur case
  const objets = new Map(), pose = (x, y, g) => { const k = y * nx + x; (objets.get(k) || objets.set(k, []).get(k)).push(g); }, occ = new Set();
  const its = [d.zero, ...d.shown].slice(d.loop ? 1 : 0).map(q => { const p = f(d.at(q.km)); return { s: q, x: clamp(Math.floor(p[0]), 2, nx - 3), y: clamp(Math.floor(p[1]), 2, ny - 3) }; }), fin = d.shown.at(-1);
  for (const k of route) for (let j = -1; j <= 4; j++) for (let i = -1; i <= 2; i++) occ.add(k + j * nx + i);
  for (const o of its) {
    const z = h(o.x, o.y); o.p = pr(o.x + .5, o.y + .5, z + 2.2); for (let j = -2; j <= 5; j++) for (let i = -2; i <= 3; i++) occ.add((o.y + j) * nx + o.x + i);
    pose(o.x, o.y, () => {
      const X = o.x - .5, Y = o.y - .5, q = 1;
      if (!o.s.n) { for (let i = 0; i < 3; i++) cube(X + i * .2 + .1, Y + .1 + i * .3, z + i * .55, "toit", 1.7 - i * .6); return; }   // départ : la tente
      if (o.s === fin) { for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) cube(X + i * q, Y + j * q, z + k * q, "pavé", q); cube(o.x, o.y, z + 2, "balise", 1); return; }   // arrivée : la balise
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) cube(X + i, Y + j, z, "mur", 1, { sud: j ? i ? "fenetre" : "porte" : "mur", est: i && j ? "fenetre" : "mur" });
      for (let i = 0; i < 3; i++) { const e = .25 - i * .4; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const w = (2 + 2 * e) / 2; cube(X - e + b * w, Y - e + a * w, z + 1 + i * .42 - (w - .42), "toit", w, {}); } }
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (j || i) cube(X + i, Y + j, z, "mur", 1, { sud: j ? i ? "fenetre" : "porte" : null, est: i ? "fenetre" : null, dessus: false });
    });
  }
  for (let y = 2; y < ny - 2; y++) for (let x = 2; x < nx - 2; x++) {
    const k = y * nx + x, m = E[k], b = Math.sin(x * .22 + 1.3) + Math.sin(y * .27 + x * .08) + Math.sin((x - y) * .15 + 2) + hash(x, y) * 1.4; if (b < 1.9 || mer[k] || occ.has(k) || m > 2100) continue;
    let pris = false; for (let j = -2; j <= 2 && !pris; j++) for (let i = -2; i <= 2; i++) if (objets.has(k + j * nx + i)) { pris = true; break; } if (pris) continue;
    const z = h(x, y), sap = m > 950; pose(x, y, () => {
      cube(x + .3, y + .3, z, "tronc", .4); cube(x + .3, y + .3, z + .4, "tronc", .4);
      if (sap) for (const [w, a] of [[1.5, .7], [1.05, 1.5], [.6, 2.2]]) cube(x + .5 - w / 2, y + .5 - w / 2, z + a, "sapin", w); else { cube(x - .3, y - .3, z + .8, "feuille", 1.6); cube(x + .05, y + .05, z + 1.7, "feuille", .9); }
    });
  }
  // ---- dessin, du fond vers l'avant
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const k = y * nx + x, z = Z[k], m = E[k], ch = route.has(k), sol = mer[k] ? "eau" : ch ? "chemin" : m > 2900 ? "neige" : m > 2200 ? "pierre" : m > 1700 ? "alpage" : m < 6 && lo < 5 ? "sable" : "herbe" + Math.min(3, Math.floor((z - 1) / HMAX * 4.2)) + Math.floor(hash(x, y) * 2);
    const cote = q => { if (q === z - 1) return sol === "chemin" ? "bordchemin" : sol === "neige" ? "bordneige" : sol === "alpage" ? "bordalpage" : sol.startsWith("herbe") ? "bord" : sol; if (sol === "eau" && q >= -1) return "eau"; if (q >= Math.min(z - 3, 0) && m < 2200) return "terre"; const r = hash(x * 3 + q, y * 5 + q * 7); return r > .985 ? "bleu" : r > .96 ? "or" : r > .94 ? "rouge" : r > .9 ? "charbon" : "pierre"; };
    for (let q = h(x, y + 1); q < z; q++) face(T[cote(q)][1], x, y + 1, q + 1, [x + 1, y + 1, q + 1], [x, y + 1, q]);
    for (let q = h(x + 1, y); q < z; q++) face(T[cote(q)][2], x + 1, y + 1, q + 1, [x + 1, y, q + 1], [x + 1, y + 1, q]);
    face(T[sol][0], x, y, z, [x + 1, y, z], [x, y + 1, z]);
    // ombre au pied des cubes plus hauts, à l'ouest et au nord
    if (h(x - 1, y) > z || h(x, y - 1) > z) { c.fillStyle = "rgba(10,16,40,.17)"; const a = pr(x, y, z), b = pr(x + 1, y, z), e = pr(x + 1, y + 1, z), g = pr(x, y + 1, z); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...e); c.lineTo(...g); c.fill(); }
    // un objet déborde sur les cases voisines : dessiné deux rangs plus tard
    const vieux = (y - 1) * nx + x - 1; if (y > 0 && x > 0) objets.get(vieux)?.forEach(g => g());
  }
  // chemin et maisons cachés derrière une montagne : visibles en transparence, puis maisons redessinées
  c.globalAlpha = .5; for (const k of route) { const x = k % nx, y = (k / nx) | 0; face(T.chemin[0], x, y, Z[k], [x + 1, y, Z[k]], [x, y + 1, Z[k]]); } c.globalAlpha = 1;
  [...its].sort((a, b) => a.y - b.y || a.x - b.x).forEach(o => objets.get(o.y * nx + o.x)?.forEach(g => g()));
  { const o = its.at(-1), [x, y] = pr(o.x + .5, o.y + .5, h(o.x, o.y) + 3), g = c.createLinearGradient(0, yT - 60, 0, y); g.addColorStop(0, "rgba(190,250,255,0)"); g.addColorStop(1, "rgba(190,250,255,.8)"); if (o.s === fin) { c.fillStyle = g; const t = Math.max(yT - 60, y - 190); const G = c.createLinearGradient(0, t, 0, y); G.addColorStop(0, "rgba(190,250,255,0)"); G.addColorStop(1, "rgba(190,250,255,.85)"); c.fillStyle = G; c.fillRect(x - 5, t, 10, y - t); c.fillRect(x - 2.5, t, 5, y - t); } }

  // ---- étiquettes
  const U = d.small ? 2.7 : 2.45, tr = [...route].map(k => pr(k % nx + .5, ((k / nx) | 0) + .5, Z[k])), pris = its.map(o => [o.p[0] - 17, o.p[1] - 8, o.p[0] + 17, o.p[1] + 34]), tags = [];
  for (const o of d.handFirst(its, i => i.s)) {
    const q = o.s; if (!q.name) continue; const num = q.n && !d.day ? `${q.n}` : "", wn = num ? large(num, U) + 9 : 0, w = wn + large(q.name, U) + 14, hh = 27; let b = null;
    for (const sd of q.side === "L" ? [-1] : q.side === "R" ? [1] : [1, -1]) for (const dy of q.dy ? [q.dy] : [0, -14, 14, -28, 28, -44, 44, -62, 62, -84, 84, -110, 110]) for (let r = 24; r < 230; r += 8) { const x = sd > 0 ? o.p[0] + r : o.p[0] - r - w, y = o.p[1] - 6 + dy, bx = [x, y, x + w, y + hh]; if (x < Math.max(16, d.cote) || x + w > W - Math.max(24, d.cote) || y < yT - 14 || y + hh > yX - 8 || pris.some(e => bx[0] < e[2] + 4 && bx[2] > e[0] - 4 && bx[1] < e[3] + 4 && bx[3] > e[1] - 4) || tr.some(t => t[0] > bx[0] - 9 && t[0] < bx[2] + 9 && t[1] > bx[1] - 7 && t[1] < bx[3] + 7)) continue; const lx = sd > 0 ? [o.p[0] + 14, x] : [x + w, o.p[0] - 14], tq = pris.slice(its.length).some(e => { for (let t = 0; t <= 1; t += .05) { const a = o.p[0] + sd * 13 + ((sd > 0 ? x : x + w) - o.p[0] - sd * 13) * t, b = o.p[1] + 8 + (y + hh / 2 - o.p[1] - 8) * t; if (a > e[0] && a < e[2] && b > e[1] && b < e[3]) return true; } return false; }), co = r + (tq ? 400 : 0) + Math.abs(dy) * .9 + 4 * tr.filter(t => t[0] > lx[0] && t[0] < lx[1] && Math.abs(t[1] - o.p[1] - 7 - dy / 2) < 8 + Math.abs(dy) / 2).length; if (!b || co < b.co) b = { co, bx, sd, o, num, wn }; break; }
    if (!b) { d.issues.push(`Pas de place libre pour « ${q.name} » : décochez « Carte » pour une étape voisine, ou raccourcissez le nom.`); continue; } pris.push(b.bx); tags.push(b);
  }
  for (const { bx: [x, y, x1, y1], sd, o, num, wn } of tags) {
    for (const [k, e] of [["rgba(20,18,30,.9)", 5], ["#FFFFFF", 2]]) { c.strokeStyle = k; c.lineWidth = e; c.beginPath(); c.moveTo(o.p[0] + sd * 13, o.p[1] + 8); c.lineTo(sd > 0 ? x : x1, (y + y1) / 2); c.stroke(); }
    c.fillStyle = "rgba(20,18,30,.86)"; c.fillRect(x, y, x1 - x, y1 - y); ecrire(num, x + 7, y + 20, U, "#FFE14D", { ombre: "#5A4A10" }); ecrire(o.s.name, x + 7 + wn, y + 20, U, "#FFFFFF", { ombre: "#3A3A44" });
  }
  // ---- marcheurs cubiques, sur leur îlot
  { const bx = (X, Y, u, x, y, z, w, p, t, col, vis) => { const q = (a, b, e) => [X + (a * cs - b * sn) * u, Y + ((a * sn + b * cs) * ti - e * up) * u], F = (P, k) => { c.fillStyle = ton(col, k); c.strokeStyle = c.fillStyle; c.lineWidth = .6; c.beginPath(); P.forEach((v, i) => i ? c.lineTo(...v) : c.moveTo(...v)); c.closePath(); c.fill(); c.stroke(); }; F([q(x, y + p, z), q(x + w, y + p, z), q(x + w, y + p, z + t), q(x, y + p, z + t)], .86); F([q(x + w, y + p, z), q(x + w, y, z), q(x + w, y, z + t), q(x + w, y + p, z + t)], .66); F([q(x, y, z + t), q(x + w, y, z + t), q(x + w, y + p, z + t), q(x, y + p, z + t)], 1); if (vis) for (const [a, e, w2, h2, k] of vis) { c.fillStyle = k; const P = [q(x + a, y + p, z + e), q(x + a + w2, y + p, z + e), q(x + a + w2, y + p, z + e + h2), q(x + a, y + p, z + e + h2)]; c.beginPath(); P.forEach((v, i) => i ? c.lineTo(...v) : c.moveTo(...v)); c.fill(); } };
    const gens = d.names.split(/\s*(?:,|&|\+|\bet\b|\band\b|\by\b)\s*/i).filter(Boolean), nb = clamp(gens.length - (ane && gens.length > 1 ? 1 : 0), 1, 4), u = 4.6, X0 = M + 34, Y0 = yX - 58, CH = ["#2FA39A", "#D9483B", "#8656C9", "#E8A32E"], CV = ["#4A2E1C", "#22202A", "#B5652B", "#6B3F22"], velo = d.mode === "velo", auto = d.mode === "road", tot = auto ? 32 : velo ? nb * 19 : nb * 11 + (ane ? 20 : 0);
    const S0 = [X0, Y0 - Math.max(0, tot - 44) * sn * ti * u];   // l'îlot descend vers la droite : plus haut s'il est long
    for (let i = 0; i < Math.ceil(tot / 8); i++) { bx(...S0, u, i * 8 - 1, -3, -8, 8, 9, 6.2, "#8A5F3C"); bx(...S0, u, i * 8 - 1, -3, -1.8, 8, 9, 1.8, A.herbe[0]); }
    const tete = (x, z, i, casque) => { bx(...S0, u, x, -.4, z, 6.4, 6, 6, "#EDB98F", [[1, 2.6, 1.4, 1.2, "#2A2430"], [4, 2.6, 1.4, 1.2, "#2A2430"], [2, .9, 2.4, .8, "#B0705A"]]); bx(...S0, u, x - .3, -.7, z + 4.2, 7, 6.6, 2.4, casque ? CH[(i + 1) % 4] : CV[i]); };
    // vélos : deux roues carrées, un cadre, une sacoche ; la personne regarde vers nous
    if (velo) for (let i = 0; i < nb; i++) { const x = i * 19, K = "#26242C", C = CH[(i + 2) % 4], roue = a => { bx(...S0, u, a + 1, 2, 0, 4.4, 1.2, 1.3, K); bx(...S0, u, a, 2, 1, 1.3, 1.2, 4.4, K); bx(...S0, u, a + 5.1, 2, 1, 1.3, 1.2, 4.4, K); bx(...S0, u, a + 1, 2, 5.1, 4.4, 1.2, 1.3, K); bx(...S0, u, a + 2.5, 2, 2.5, 1.4, 1.2, 1.4, "#C9C9CC"); };
      roue(x); roue(x + 11); bx(...S0, u, x + 3, 2, 3, 6, 1.2, 1.2, C); bx(...S0, u, x + 5.4, 2, 3, 1.2, 1.2, 5, C); bx(...S0, u, x + 6, 2, 6.6, 8, 1.2, 1.2, C); bx(...S0, u, x + 13.4, 2, 5, 1.2, 1.2, 6, C); bx(...S0, u, x - .6, 1.2, 6.6, 4.6, 3, 3.6, "#B5803F");
      bx(...S0, u, x + 4, 1, 8.2, 5.4, 3, 6.6, CH[i]); bx(...S0, u, x + 13, .2, 10.8, 1.6, 5, 1.2, K); bx(...S0, u, x + 6, 3.2, 6.6, 4.6, 2, 2.4, "#3A4A8C"); bx(...S0, u, x + 8.4, 3.2, 2.2, 2.2, 2, 4.6, "#3A4A8C"); bx(...S0, u, x + 7.4, 3.6, 11.4, 6.4, 1.8, 2, CH[i]); tete(x + 3.6, 14.8, i, true); }
    // voiture : carrosserie, habitacle vitré avec les voyageurs, valises sur le toit
    if (auto) { const R = CH[1], K = "#26242C", V = "#BFE6F7", n = clamp(gens.length, 1, 4), vis = [[1.2, .8, 6.6, 4.2, V], [9, .8, 6.6, 4.2, V]]; for (const [i, a] of [12.4, 4.4, 9.4, 1.6].slice(0, n).entries()) vis.push([a, .8, 2.6, 2.8, "#EDB98F"], [a, 3, 2.6, 1.1, CV[i]]);
      for (const a of [3.4, 18.6]) bx(...S0, u, a, -2.4, 0, 5, 2, 5, K); bx(...S0, u, 0, -2, 2, 28, 7.4, 6, R, [[13.6, 1, .5, 4.6, "#8E2A22"], [15, 3.8, 2, .7, "#F3EFE6"], [0, 2.6, 1, 1.6, "#FFB23E"]]); bx(...S0, u, 27.6, -1.2, 4, 1, 1.6, 1.8, "#FFF3B0"); bx(...S0, u, 27.6, 3, 4, 1, 1.6, 1.8, "#FFF3B0"); bx(...S0, u, 27.8, -2.2, 1.6, 1, 7.8, 1.2, "#D9D9DE");
      bx(...S0, u, 4, -1.6, 8, 16.8, 6.6, 6, R, vis); bx(...S0, u, 20.6, -1, 8.8, .4, 5.4, 4.2, V); bx(...S0, u, 5.6, -1, 14, 7, 5, 3.4, "#B5803F", [[3, 1.4, 1, 1.2, "#FFE14D"]]); bx(...S0, u, 13.4, -.6, 14, 5, 4.4, 4.6, CH[0]);
      for (const a of [3.4, 18.6]) { bx(...S0, u, a, 4.4, 0, 5, 1.6, 5, K, [[1.6, 1.6, 1.8, 1.8, "#D9D9DE"]]); } }
    if (!velo && !auto) for (let i = 0; i < nb; i++) { const x = i * 11; bx(...S0, u, x + 1, 1, 0, 2.8, 3, 6, "#3A4A8C"); bx(...S0, u, x + 4.2, 1, 0, 2.8, 3, 6, "#34427E"); if (d.mode !== "run") bx(...S0, u, x + 1, -1.6, 6, 6, 2.6, 6.5, "#B5803F"); bx(...S0, u, x - 1.2, 1, 6, 2.2, 3, 7, CH[i]); bx(...S0, u, x + 1, 1, 6, 6, 3, 7, CH[i]); bx(...S0, u, x + 7, 1, 6, 2.2, 3, 7, CH[i]); bx(...S0, u, x + .8, -.4, 13, 6.4, 6, 6, "#EDB98F", [[1, 2.6, 1.4, 1.2, "#2A2430"], [4, 2.6, 1.4, 1.2, "#2A2430"], [2, .9, 2.4, .8, "#B0705A"]]); bx(...S0, u, x + .5, -.7, 17.2, 7, 6.6, 2.4, CV[i]); }
    if (ane) { const x = nb * 11 + 1, G = "#8E8798"; for (const [a, b] of [[0, 0], [9, 0], [0, 3.4], [9, 3.4]]) bx(...S0, u, x + a, b - .6, 0, 2, 2, 5, "#6F687A"); bx(...S0, u, x - .5, -1, 5, 12, 6.4, 6, G); bx(...S0, u, x + 2, -1.8, 8, 6, 8, 4, "#C9402F"); bx(...S0, u, x + 10, .4, 9, 3, 3.6, 6, G); bx(...S0, u, x + 10, -.2, 13, 7, 4.8, 4.6, G, [[2.6, 2.4, 1.2, 1.2, "#22202A"]]); bx(...S0, u, x + 15.4, -.4, 12.8, 2.6, 5.2, 3, "#E9E3EE"); bx(...S0, u, x + 10.6, 0, 17.6, 1.4, 1.2, 4, G); bx(...S0, u, x + 10.6, 3, 17.6, 1.4, 1.2, 4, G); } }

  // ---- titre : des lettres en blocs d'herbe et de terre
  const titre = (t, xm, y, max, wmax) => { const o = new OffscreenCanvas(t.length * 8 + 4, 14), g = o.getContext("2d"); const ACC = { "\u0301": ["...#.", "..#.."], "\u0300": [".#...", "..#.."], "\u0302": ["..#..", ".#.#."], "\u0308": [".#.#.", "....."], "\u0303": [".#.#.", "#.#.."] };
    g.font = '8px "Press Start 2P"'; let q0 = 1; for (const ch of t) { if (/\s/.test(ch)) { q0 += 5; continue; } const [b, a] = ch.normalize("NFD"); g.fillText(ACC[a] ? b : ch, q0, 12); ACC[a]?.forEach((l, j) => [...l].forEach((v, i) => { if (v === "#") g.fillRect(q0 + 1 + i, j + 1, 1, 1); })); q0 += 8; }
    const im = g.getImageData(0, 0, o.width, 14).data, on = (i, j) => i >= 0 && j >= 0 && i < o.width && j < 14 && im[(j * o.width + i) * 4 + 3] > 110; let w = 0; for (let j = 0; j < 14; j++) for (let i = 0; i < o.width; i++) if (on(i, j)) w = Math.max(w, i + 1); const u = Math.min(max, wmax / (w - 1)), x0 = xm - (w + 1) * u / 2, e = u * .55, P = []; for (let j = 0; j < 14; j++) for (let i = 0; i < w; i++) if (on(i, j)) P.push([i, j]);
    c.fillStyle = "#241A16"; for (const [i, j] of P) c.fillRect(x0 + i * u - u * .32, y + (j - 5) * u - u * .32, u * 1.64 + e, u * 1.64 + e); for (let q = 6; q > 0; q--) { c.fillStyle = "#4B3121"; for (const [i, j] of P) c.fillRect(x0 + i * u + e * q / 6, y + (j - 5) * u + e * q / 6, u + .4, u + .4); }
    c.imageSmoothingEnabled = false; for (const [i, j] of P) { const a = x0 + i * u, b = y + (j - 5) * u; for (let v = 0; v < 4; v++) for (let q = 0; q < 4; q++) { const vert = !on(i, j - 1) && v < 2 + (hash(i * 4 + q, j) > .5 ? 1 : 0); c.fillStyle = vert ? A.herbe[Math.floor(hash(i * 4 + q, j * 4 + v) * 3)] : ["#C98F5C", "#BA7F4D", "#D69D6B"][Math.floor(hash(i * 4 + q + 9, j * 4 + v) * 3)]; c.fillRect(a + q * u / 4, b + v * u / 4, u / 4 + .4, u / 4 + .4); } } return 8 * u; };
  c.imageSmoothingEnabled = false;
  { const gros = (d.rest ? d.ref : d.title).toUpperCase(), ht = titre(gros, W / 2, 34, d.large ? 9 : 14, W - 2 * M - 20); let y = 34 + ht + 34;
    if (d.rest) { const u = tient(d.rest, 5, W - 2 * M); ecrire(d.rest, W / 2, y + u * 3, u, "#FFFFFF", { al: "c", ombre: "rgba(20,18,30,.75)" }); y += u * 3 + 32; } else y += 6;
    const t = d.join(d.names, d.dates), u = tient(t, 2.9, W - 2 * M); ecrire(t, W / 2, y, u, "#FFF6C9", { al: "c", ombre: "rgba(20,18,30,.75)" }); }
  // ---- barre d'expérience : la distance
  { const n = 20, w = W - 2 * M, y = yX + 26; c.fillStyle = "#17161C"; c.fillRect(M - 4, y - 4, w + 8, 22); for (let i = 0; i < n; i++) { c.fillStyle = "#7EE04A"; c.fillRect(M + i * w / n + 1.5, y, w / n - 3, 14); c.fillStyle = "#B6F58A"; c.fillRect(M + i * w / n + 1.5, y, w / n - 3, 4); c.fillStyle = "#4FA32B"; c.fillRect(M + i * w / n + 1.5, y + 11, w / n - 3, 3); }
    const t = d.dist, U2 = Math.min(5, tient(t, 5, W - 2 * M - 20)); for (const [a, b] of [[-U2, 0], [U2, 0], [0, -U2], [0, U2]]) ecrire(t, W / 2 + a, y + 16 + b, U2, "#17161C", { al: "c" }); ecrire(t, W / 2, y + 16, U2, "#9CF26A", { al: "c" }); }
  // ---- inventaire : une case par étape
  const cadre = (x, y, w, hh, e, a, b, fd) => { c.fillStyle = a; c.fillRect(x, y, w, hh); c.fillStyle = b; c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w, y + hh); c.lineTo(x, y + hh); c.lineTo(x + e, y + hh - e); c.lineTo(x + w - e, y + e); c.fill(); c.fillStyle = fd; c.fillRect(x + e, y + e, w - 2 * e, hh - 2 * e); };
  c.fillStyle = "#4F3825"; c.fillRect(0, yI - 6, WF, H - yI + 6); for (let y = yI - 6, j = 0; y < H; y += 6, j++) for (let x = 0, i = 0; x < WF; x += 6, i++) { const r = hash(i, j); if (r > .6) { c.fillStyle = r > .8 ? "#5C432E" : "#443020"; c.fillRect(x, y, 6, 6); } }
  c.fillStyle = "#17161C"; c.fillRect(M - 5, yI + 1, W - 2 * M + 10, hI - 2); cadre(M, yI + 6, W - 2 * M, hI - 12, 6, "#FFFFFF", "#6A6A6E", "#C9C9CC");
  const x0 = M + 22, wc = (W - 2 * M - 36) / cols, CA = LH - 10; let u1 = 2.55; for (const q of l) u1 = Math.min(u1, tient(q.name, u1, wc - CA - 18), tient(q.sub || d.info(q), u1 / .88, wc - CA - 18) * .88 + .3);
  l.forEach((q, i) => { const x = x0 + Math.floor(i / rows) * wc, y = yI + 19 + (i % rows) * LH; cadre(x, y, CA, CA, 4, "#55555A", "#FFFFFF", "#8F8F94"); const g = OBJ[i % OBJ.length], v = 4; g.forEach((r, b) => [...r].forEach((k, a) => { if (k !== ".") { c.fillStyle = OC[k]; c.fillRect(x + 6 + a * v, y + 6 + b * v, v + .3, v + .3); } })); if (!d.day) { for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3], [3, 3], [-3, 3], [3, -3], [-3, -3]]) ecrire(`${q.n}`, x + CA - 3 + a, y + CA - 6 + b, 3, "#1E1E24", { al: "r" }); ecrire(`${q.n}`, x + CA - 3, y + CA - 6, 3, "#FFFFFF", { al: "r" }); } ecrire(q.name, x + CA + 10, y + 20, u1, "#26262B"); ecrire(q.sub || d.info(q), x + CA + 10, y + 39, u1 * .88, "#55555C"); });
  c.imageSmoothingEnabled = true;
  return { sign: [M, H - 14, "#E9D9C4", "left"] };
}
