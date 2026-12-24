// Impression : tailles des feuilles, affiches réunies sur une même feuille, traits de coupe, PDF et images.

import { BLEED_MM } from "./config.js";

// Feuilles A proposées, en mm, de la plus courante à la plus grande (Julie, 24/12 : A4 d'abord, puis A3)
export const SHEETS = [["A4", 210, 297], ["A3", 297, 420], ["A2", 420, 594], ["A1", 594, 841], ["A0", 841, 1189]];
const MARGIN = 5;   // bord que les imprimantes laissent souvent blanc
const EPS = 1e-6;

// Rangées d'affiches droites, puis la bande restante remplie d'affiches tournées ; feuille debout ou couchée. m : marge en mm.
// Une affiche tournée (rot) a le haut à gauche. Les affiches se touchent : une seule coupe entre deux voisines.
function pack(sw, sh, w, h, m) {
  let best = { cells: [], rot: 99 };
  for (const [W, H] of [[sw, sh], [sh, sw]]) for (const [a, b, r0] of [[w, h, false], [h, w, true]]) {
    const iw = W - 2 * m, ih = H - 2 * m, c = Math.floor(iw / a + EPS), c2 = Math.floor(iw / b + EPS);
    for (let r = 0; r <= Math.floor(ih / b + EPS); r++) {
      if (r && !c) break;
      const r2 = Math.floor((ih - r * b) / a + EPS), cells = [];
      for (let y = 0; y < r; y++) for (let x = 0; x < c; x++) cells.push({ x: x * a, y: y * b, w: a, h: b, rot: r0 });
      for (let y = 0; y < r2; y++) for (let x = 0; x < c2; x++) cells.push({ x: x * b, y: r * b + y * a, w: b, h: a, rot: !r0 });
      const rot = cells.filter(k => k.rot).length;
      if (cells.length > best.cells.length || cells.length && cells.length === best.cells.length && rot < best.rot) best = { W, H, cells, rot };
    }
  }
  return best;
}
function centre(W, H, cells) {
  const w = Math.max(...cells.map(c => c.x + c.w)), h = Math.max(...cells.map(c => c.y + c.h));
  return cells.map(c => ({ ...c, x: c.x + (W - w) / 2, y: c.y + (H - h) / 2 }));
}

// Papiers possibles pour `total` affiches de f.w × f.h mm. Le premier est conseillé : la plus petite feuille qui convient.
// Les suivants ne sont proposés que s'ils demandent moins de feuilles. Dernier choix : le papier à la taille de l'affiche.
// { name, W, H, n (affiches par feuille), pages, cells, cut (il faut couper), exact }
export function plansFor(f, total) {
  const { w, h } = f, a = Math.min(w, h), b = Math.max(w, h), same = SHEETS.find(s => s[1] === a && s[2] === b), out = [];
  for (const [name, sw, sh] of SHEETS) {
    const p = pack(sw, sh, w, h, same ? 0 : MARGIN), n = p.cells.length;
    if (!n || out.length > 2) continue;
    const pages = Math.ceil(total / n);
    if (!out.length || pages < out.at(-1).pages) out.push({ name, W: p.W, H: p.H, n, pages, cells: centre(p.W, p.H, p.cells), cut: !(same && same[0] === name), exact: false });
  }
  if (!same) out.push({ name: "", W: w, H: h, n: 1, pages: total, cells: [{ x: 0, y: 0, w, h, rot: false }], cut: false, exact: true });
  return out;
}
// Emplacements utilisés sur la page i. Une affiche seule sur une grande feuille est posée droite, au milieu.
export function cellsOn(plan, i, total, f) {
  const left = total - i * plan.n;
  if (total === 1 && plan.n > 1) return centre(plan.W, plan.H, [{ x: 0, y: 0, w: f.w, h: f.h, rot: false }]);
  return plan.cells.slice(0, left);
}

const meets = (a, b) => a.x < b.x + b.w - .1 && a.x + a.w > b.x + .1 && a.y < b.y + b.h - .1 && a.y + a.h > b.y + .1;
// Fond perdu possible de chaque côté d'un emplacement : 3 mm, ou rien si une autre affiche est collée à celle-ci
function room(c, cells) {
  const side = r => cells.some(o => o !== c && meets(o, r)) ? 0 : BLEED_MM, B = BLEED_MM;
  return { l: side({ x: c.x - B, y: c.y, w: B, h: c.h }), r: side({ x: c.x + c.w, y: c.y, w: B, h: c.h }), t: side({ x: c.x, y: c.y - B, w: c.w, h: B }), b: side({ x: c.x, y: c.y + c.h, w: c.w, h: B }) };
}
// Traits de coupe, hors du fond perdu : [x1, y1, x2, y2] en mm
export function cutMarks(plan, cells) {
  const out = [], G = BLEED_MM + .2, LEN = 5;
  if (!plan.cut) return out;
  const free = (x, y) => x > 0 && y > 0 && x < plan.W && y < plan.H && !cells.some(d => x > d.x - .5 && x < d.x + d.w + .5 && y > d.y - .5 && y < d.y + d.h + .5);
  const seen = new Set(), add = (...l) => { const k = l.map(v => v.toFixed(1)).join(); if (!seen.has(k)) { seen.add(k); out.push(l); } };
  const lim = (v, max) => Math.max(0, Math.min(max, v));
  for (const c of cells) for (const [x, sx] of [[c.x, -1], [c.x + c.w, 1]]) for (const [y, sy] of [[c.y, -1], [c.y + c.h, 1]]) {
    if (free(x + sx * (G + .5), y)) add(x + sx * G, y, lim(x + sx * (G + LEN), plan.W), y);
    if (free(x, y + sy * (G + .5))) add(x, y + sy * G, x, lim(y + sy * (G + LEN), plan.H));
  }
  return out;
}

// Une page de PDF. items : une image par emplacement, { id, jpg, bleed } ; bleed : l'image déborde de 3 mm de chaque côté.
export function pdfPage(jsPDF, pdf, plan, cells, items, note = "") {
  const o = plan.W > plan.H ? "landscape" : "portrait", size = [plan.W, plan.H];
  if (pdf) pdf.addPage(size, o); else pdf = new jsPDF({ orientation: o, unit: "mm", format: size, compress: true });
  // « taille réelle » proposée par défaut à l'impression (les lecteurs PDF peuvent l'ignorer)
  pdf.viewerPreferences({ PrintScaling: "None" });
  cells.forEach((c, i) => {
    const it = items[i], e = it.bleed ? BLEED_MM : 0, x = c.x - e, y = c.y - e, w = c.w + 2 * e, h = c.h + 2 * e;
    if (e) { const r = room(c, cells); pdf.saveGraphicsState(); pdf.rect(c.x - r.l, c.y - r.t, c.w + r.l + r.r, c.h + r.t + r.b, null); pdf.clip(); pdf.discardPath(); }
    // tournée d'un quart de tour : jsPDF fait pivoter l'image autour de son coin bas gauche
    if (c.rot) pdf.addImage(it.jpg, "JPEG", x + w, y + h - w, h, w, it.id, "NONE", 90);
    else pdf.addImage(it.jpg, "JPEG", x, y, w, h, it.id, "NONE");
    if (e) pdf.restoreGraphicsState();
  });
  pdf.setDrawColor(0); pdf.setLineWidth(.1);
  for (const l of cutMarks(plan, cells)) pdf.line(...l);
  const low = Math.max(...cells.map(c => c.y + c.h));
  if (note && plan.cut && plan.H - low > 14) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(110); pdf.text(note, plan.W / 2, low + 12, { align: "center" }); }
  return pdf;
}

// Même page sur un canvas. k : pixels par mm. draw(i) rend la source de l'emplacement i : { img, bleed }, ou null si elle n'est pas prête.
export function startSheet(plan, k) {
  const c = document.createElement("canvas"); c.width = Math.round(plan.W * k); c.height = Math.round(plan.H * k);
  const g = c.getContext("2d");
  if (!g) throw new Error("Image trop grande pour ce navigateur");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high";
  return c;
}
export function putOnSheet(sheet, k, c, cells, img, bleed = 0) {   // bleed : pixels de fond perdu autour de l'image
  const g = sheet.getContext("2d"), r = bleed ? room(c, cells) : { l: 0, r: 0, t: 0, b: 0 }, R = Math.round;
  const x = R(c.x * k), y = R(c.y * k), w = R((c.x + c.w) * k) - x, h = R((c.y + c.h) * k) - y, e = bleed ? BLEED_MM * k : 0;
  g.save(); g.beginPath(); g.rect(R(x - r.l * k), R(y - r.t * k), R(w + (r.l + r.r) * k), R(h + (r.t + r.b) * k)); g.clip();
  // déjà à la bonne taille, au pixel d'arrondi près : posée telle quelle, sans être rééchantillonnée (plus net, PNG plus léger)
  const [W, H] = c.rot ? [h, w] : [w, h], same = Math.abs(img.width - 2 * e - W) < 3 && Math.abs(img.height - 2 * e - H) < 3;
  const box = same ? [-bleed, -bleed, img.width, img.height] : [-e, -e, W + 2 * e, H + 2 * e];
  if (c.rot) { g.translate(x, y + h); g.rotate(-Math.PI / 2); } else g.translate(x, y);
  g.drawImage(img, ...box);
  g.restore();
}
export function markSheet(sheet, k, plan, cells, width = .1) {
  const g = sheet.getContext("2d"); g.save(); g.strokeStyle = "#000"; g.lineWidth = Math.max(1, width * k); g.beginPath();
  for (const [a, b, c, d] of cutMarks(plan, cells)) { g.moveTo(a * k, b * k); g.lineTo(c * k, d * k); }
  g.stroke(); g.restore();
}

// Résolution inscrite dans le fichier : les logiciels l'ouvrent alors à la bonne taille
export function setJpegDpi(b, dpi) {
  if (b[2] === 0xFF && b[3] === 0xE0 && b[6] === 0x4A && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46) {
    b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 255; b[16] = dpi >> 8; b[17] = dpi & 255;
  }
  return b;
}
export function setPngDpi(b, dpi, crc32) {   // bloc pHYs, juste après l'en-tête (8 octets de signature, 25 d'IHDR)
  const v = new DataView(new ArrayBuffer(21)), ppm = Math.round(dpi / .0254);
  v.setUint32(0, 9); v.setUint32(4, 0x70485973); v.setUint32(8, ppm); v.setUint32(12, ppm); v.setUint8(16, 1);
  v.setUint32(17, crc32(new Uint8Array(v.buffer, 4, 13)));
  const out = new Uint8Array(b.length + 21); out.set(b.subarray(0, 33)); out.set(new Uint8Array(v.buffer), 33); out.set(b.subarray(33), 54);
  return out;
}
