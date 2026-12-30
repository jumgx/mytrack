// Dessin de l'affiche sur un <canvas>.
// Le même code sert à l'aperçu (basse définition) et à l'export (haute définition) :
// seule l'échelle change, et les tuiles de carte sont prises au zoom adapté.

import { DESIGN, COLORS, FONTS, TILES, LAYOUT, layoutFor, fitFrame } from "./config.js";
import { drawPicto, PICTO_IDS } from "./pictos.js";
import { creditText, printBand, screenBand, loadBand, drawCredits, drawLogo } from "./credits.js";
import { loadFonts } from "./polices.js";

// Mise en page en cours : portrait ou paysage, taille des textes, rando à la journée. Choisie par mettreEnPage() au début de chaque partie synchrone du dessin
// (deux affiches peuvent se calculer en même temps, l'aperçu et le fichier HD par exemple).
let L = LAYOUT, FW = DESIGN.width, FH = DESIGN.height;
function mettreEnPage(model) {
  ({ L, FW, FH } = layoutFor(model));
}

const R = 6378137, HALF = Math.PI * R;
const merc = (lat, lon) => [R * lon * Math.PI / 180, R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];

// ------------------------------------------------------------------ polices
export const posterFonts = () => loadFonts(FONTS.sheet, FONTS.toLoad);
const font = (weight, size, family, italic = false) =>
  `${italic ? "italic " : ""}${weight} ${size}px "${family}"`;

// Texte avec espacement des lettres (dessiné lettre par lettre, partout compatible)
function spacedWidth(ctx, text, spacing) {
  if (!spacing) return ctx.measureText(text).width;
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + spacing;
  return w - spacing;
}
function drawSpaced(ctx, text, x, y, spacing, align = "left", mode = "fill") {
  const w = spacedWidth(ctx, text, spacing);
  let cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const saved = ctx.textAlign; ctx.textAlign = "left";
  if (!spacing) { mode === "stroke" ? ctx.strokeText(text, cx, y) : ctx.fillText(text, cx, y); }
  else for (const ch of text) {
    mode === "stroke" ? ctx.strokeText(ch, cx, y) : ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = saved;
  return w;
}
// Texte blanc détouré puis texte plein (lisible sur la carte)
function haloText(ctx, text, x, y, { halo = 4, color = "#111", spacing = 0, align = "left" } = {}) {
  ctx.lineJoin = "round"; ctx.strokeStyle = "#fff"; ctx.lineWidth = halo;
  drawSpaced(ctx, text, x, y, spacing, align, "stroke");
  ctx.fillStyle = color;
  drawSpaced(ctx, text, x, y, spacing, align, "fill");
}
let ISSUES = [];
function wrap(ctx, text, maxW) {
  // coupe aux espaces et après les traits d'union, comme un navigateur
  const out = [];
  for (const para of String(text).split("\n")) {
    const tokens = para.split(/(?<=-)|(?= )/).filter(Boolean);
    let line = "";
    for (const tok of tokens) {
      const t = line + tok;
      if (line && ctx.measureText(t.trim()).width > maxW) { out.push(line.trim()); line = tok.trimStart(); } else line = t;
    }
    out.push(line.trim());
  }
  return out;
}

// ------------------------------------------------------------------ tuiles
const tileCache = new Map();
function loadTile(url) {
  if (!tileCache.has(url)) {
    tileCache.set(url, new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => { tileCache.delete(url); resolve(null); };
      img.src = url;
    }));
  }
  return tileCache.get(url);
}
async function loadAll(urls, onProgress) {
  const res = new Array(urls.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      res[i] = await loadTile(urls[i]);
      done++; onProgress && onProgress(done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  return res;
}

// ------------------------------------------------------------------ géométrie de la carte
// Vue en relief : le même terrain à plat, à la même largeur, assez loin vers le sud pour les sommets du bas ; sert à y lire l'eau
function cadreEau(f, RL, [, v, , h]) {
  const [y0, y1] = RL.nordSud(f.fromPx(0, v)[1], f.fromPx(0, v + h)[1]), q = (y0 - y1) / h;
  return { mpp: Math.max(q, f.mpp), toPx: (x, y) => [f.toX(x), v + (y0 - y) / q], fromPx: (px, py) => [f.fromPx(px, 0)[0], y0 - (py - v) * q] };
}
function mapFrame(model, proj) {
  mettreEnPage(model);
  const M = L.map;
  let pts = model.track.map(p => p[4] ? [...merc(p[0], p[1]), true] : merc(p[0], p[1])), brut = pts;   // true : la trace reprend après un vide
  if (proj) pts = pts.map(p => proj(p[0], p[1]));
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const [x, y] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  const availH = M.h - M.padTop - M.padBottom, availW = M.w - 2 * M.padSide;
  const zoom = model.map?.zoom || 1;
  const mpp = Math.max((maxy - miny) / availH, (maxx - minx) / availW, 1) / zoom;
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  const ox = M.w / 2 + (model.map?.dx || 0), oy = M.padTop + availH / 2 + (model.map?.dy || 0);
  const f = cadre(model, { pts, cx, cy, mpp, ox, oy, availH, bas: maxy - miny, large: maxx - minx, zoom });
  return proj ? { ...f, pts: brut, toX: x => f.toPx(x, 0)[0], toPx: (x, y) => f.toPx(...proj(x, y)) } : f;
}
function cadre(model, { pts, cx, cy, mpp, ox, oy, availH, bas, large, zoom }) {
  const M = L.map, libre = !(zoom !== 1 || model.map?.dx || model.map?.dy);   // cadrage choisi à la main : on n'y touche pas
  if (libre && model.coin) ({ mpp, ox, oy } = eviterCoin(pts, { cx, cy, mpp, ox, oy, bas, large }, [LOGO_M + model.coin[0] + 38, LOGO_M + model.coin[1] + 38], M));
  const toPx = (x, y) => [(x - cx) / mpp + ox, (cy - y) / mpp + oy];
  const fromPx = (px, py) => [(px - ox) * mpp + cx, cy - (py - oy) * mpp];
  return { pts, mpp, toPx, fromPx, merc };
}
const LOGO_M = 20;   // logo : distance aux bords de la carte
// Le logo est en haut à gauche de la carte : si le tracé passe dessous, la carte descend, ou glisse à droite, en rétrécissant le moins possible
function eviterCoin(pts, f, [bx, by], M) {
  const touche = g => pts.some(p => (p[0] - f.cx) / g.mpp + g.ox < bx && (f.cy - p[1]) / g.mpp + g.oy < by);
  if (!touche(f)) return f;
  const essais = [];
  for (let t = 1; t < 40; t++) {
    const top = M.padTop + t * 6, h = M.h - top - M.padBottom, a = { ...f, mpp: Math.max(f.bas / h, f.large / (M.w - 2 * M.padSide)), oy: top + h / 2 };
    const gauche = M.padSide + t * 8, w = M.w - gauche - M.padSide * .8, b = { ...f, mpp: Math.max(f.mpp, f.large / w), ox: gauche + w / 2 };
    essais.push(...[a, b].filter(g => g.mpp > 0 && !touche(g)));
    if (essais.length > 6) break;
  }
  return essais.sort((a, b) => a.mpp - b.mpp)[0] || f;
}
// Conversion d'un point de la carte (px de maquette) en lat/lon : pour placer les libellés au clic
export function designToLatLon(model, px, py) {
  const f = mapFrame(model, model.sol?.proj);
  let [x, y] = f.fromPx(px - L.map.x, py - L.map.y);
  if (model.sol) y = model.sol.auSol(x, y);
  return [(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI, x / R * 180 / Math.PI];
}

function tileJobs(frame, k, mapOut, layer, V = [0, 0, L.map.w, L.map.h], fin = 0) {
  // V : partie de la carte à couvrir, en px de maquette depuis son coin
  // mapOut : rectangle de la carte en pixels de sortie ; k : px de sortie par px de maquette
  const mppOut = frame.mpp / k;
  const z = Math.max(0, Math.min(layer.maxZoom, Math.round(Math.log2(2 * HALF / 256 / mppOut) + fin)));
  const ts = 2 * HALF / 2 ** z;
  const [wx0, wy0] = frame.fromPx(V[0], V[1]), [wx1, wy1] = frame.fromPx(V[0] + V[2], V[1] + V[3]);
  const x0 = Math.floor((wx0 + HALF) / ts), x1 = Math.floor((wx1 + HALF) / ts);
  const y0 = Math.floor((HALF - wy0) / ts), y1 = Math.floor((HALF - wy1) / ts);
  const n = 2 ** z, jobs = [];
  const dev = (wx, wy) => { const [px, py] = frame.toPx(wx, wy); return [mapOut.x + px * k, mapOut.y + py * k]; };
  for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
    if (ty < 0 || ty >= n) continue;
    const [ax, ay] = dev(tx * ts - HALF, HALF - ty * ts), [bx, by] = dev((tx + 1) * ts - HALF, HALF - (ty + 1) * ts);
    const l = Math.round(ax), t = Math.round(ay);
    jobs.push({ url: layer.url.replace("{z}", z).replace("{x}", ((tx % n) + n) % n).replace("{y}", ty),
      x: l, y: t, w: Math.round(bx) - l, h: Math.round(by) - t });
  }
  return { z, jobs };
}

// ------------------------------------------------------------------ rendu
// page : { wMm, hMm, wPx, hPx, margin, poster } (voir pageLayout dans app.js). page.poster = { x, y, k } est rempli ici :
// cadre de l'affiche, pour situer un clic sur l'aperçu (k = px de sortie par px de maquette).
// L'affiche occupe toute la feuille. Les mentions tiennent sur une ligne en bas, le logo dans un coin laissé libre par chaque style.
// band "screen" : crédits à la taille d'un écran de téléphone, où l'image fait screenW mm de large.
// page.plein : le décor va jusqu'aux bords de l'image (Instagram). page.haut (mm) : bande du haut où rien d'important n'est écrit (Story, voir js/styles.js).
export async function renderPoster(canvas, model, page, { onProgress, band = true, screenW = page.wMm } = {}) {
  const logos = await loadBand();
  const probe = document.createElement("canvas").getContext("2d"), text = creditText(model), k = page.wPx / page.wMm;
  const m = band === "screen" ? screenBand(probe, text, screenW, page.wMm) : printBand(probe, text, page.wMm, page.hMm);
  const carte = !model.style || model.style === "carte", T = page.haut || 0;
  if (carte) {
    const f = fitFrame({ w: page.wMm, h: page.hMm - T, landscape: model.landscape, bas: m.bas, libre: !!page.plein }), z = f.k * (model.textScale || 1);
    model.frameH = f.frameH; page.poster = { x: f.x * k, y: (T + f.y) * k, k: f.k * k };
    model.coin = [m.logo / z, m.logoH / z];   // place du logo dans la carte, en px de maquette
  }
  // autres styles que « Carte » : module chargé seulement quand on en choisit un
  const info = carte ? await renderCarte(canvas, model, page, { onProgress }) : await (await import("./styles.js")).renderStyle(canvas, model, { ...page, set poster(p) { page.poster = p; }, get poster() { return page.poster; }, bas: m.bas, logo: [m.logo, m.logoH] }, { onProgress });
  if (canvas.height === page.hPx) {
    const c = canvas.getContext("2d");
    drawCredits(c, m, { w: page.wPx, h: page.hPx, k, text: creditText(model, !!info.relief) });
    if (info.logo) drawLogo(c, logos, { ...info.logo, mono: !!model.mono });
  }
  return info;
}
// Images Instagram : l'affiche est recomposée pour remplir l'image, toujours debout (model.landscape doit être faux).
// Story, 1080 × 1920 : en haut, 14 % (270 px) ne portent que du décor, l'appli y pose le nom du compte ; le contenu descend jusqu'en bas (choix du 26/12).
// Publication, 1080 × 1350 : rien n'est posé dessus, mais la grille du profil (3:4) rogne 34 px de chaque côté : noms et logo restent en dedans (cote, en px de maquette).
// Les styles qui ont de la place écrivent un peu plus gros : l'image se regarde sur un téléphone.
export function renderInsta(canvas, model, h) {
  if (["minimal", "partir", "pleine"].includes(model.style)) model.textScale = Math.max(1.17, model.textScale || 1);
  else if (!["recit", "frontiere", "pop"].includes(model.style)) model.textScale = Math.min(1, model.textScale || 1);   // ailleurs, des textes agrandis feraient disparaître des noms d'étapes
  const w = 1080, wMm = 210, mm = wMm / w, haut = h > 1500 ? Math.round(h * .14 + 1) * mm : 0;
  return renderPoster(canvas, model, { wMm, hMm: h * mm, wPx: w, hPx: h, margin: 0, plein: true, haut, cote: haut ? 0 : 38 }, { band: "screen" });
}
async function renderCarte(canvas, model, page, { onProgress } = {}) {
  await posterFonts();
  canvas.width = page.wPx; canvas.height = page.hPx;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image trop grande pour ce navigateur");
  page.poster = { ...page.poster, k: page.poster.k * (model.textScale || 1) };
  const { x: OX, y: OY, k } = page.poster;
  const accent = model.palette.accent, accentDark = model.palette.accentDark;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, page.wPx, page.hPx);
  const design = () => ctx.setTransform(k, 0, 0, k, OX, OY);
  const device = () => ctx.setTransform(1, 0, 0, 1, 0, 0);

  // ---------------- carte
  const plein0 = page.plein ? [-(OX + L.map.x * k) / k, -(OY + L.map.y * k) / k, page.wPx / k, page.hPx / k] : [0, 0, L.map.w, L.map.h];
  let frame = mapFrame(model), RL = null, CR = null, cache = null;
  if (model.vue3d) {   // terrain en relief, vu de biais (30/12)
    CR = await import("./carte-relief.js");
    RL = await CR.preparer(frame.pts, plein0);
    frame = mapFrame(model, RL.proj);
    await RL.affiner(frame, k, plein0);
    frame = mapFrame(model, RL.proj);
    model.sol = RL;   // pour situer un clic sur l'aperçu (designToLatLon)
  }
  const coin = { x: OX + L.map.x * k, y: OY + L.map.y * k }, plein = !!page.plein;
  // Instagram : le fond de carte couvre toute l'image, et un voile blanc porte les textes
  const mapOut = plein ? { x: 0, y: 0, w: page.wPx, h: page.hPx } : { ...coin, w: L.map.w * k, h: L.map.h * k }, V = plein ? [-coin.x / k, -coin.y / k, page.wPx / k, page.hPx / k] : undefined;
  // En relief, le fond Esri ne sert qu'à reconnaître l'eau : une image réduite du même terrain à plat suffit
  const plat = RL && cadreEau(frame, RL, plein0), ke = RL && Math.min(k, 1600 / plein0[2]);
  const base = RL ? tileJobs(plat, ke, { x: -plein0[0] * ke, y: -plein0[1] * ke }, TILES.base, plein0, 1) : tileJobs(frame, k, coin, TILES.base, V);
  const relief = RL ? { jobs: [] } : tileJobs(frame, k, coin, TILES.relief, V);
  const imgs = await loadAll([...base.jobs, ...relief.jobs].map(j => j.url), onProgress);
  const baseImgs = imgs.slice(0, base.jobs.length), reliefImgs = imgs.slice(base.jobs.length);
  const missing = imgs.filter(i => !i).length;
  let terrain = null;
  if (RL) {
    const we = plein0[2] * ke, he = plein0[3] * ke, blur = "filter" in ctx;
    let m = waterLayer(base.jobs, baseImgs, { x: 0, y: 0, w: we, h: he }, "#000000"), a = null;
    if (m) {   // lacs et mer sans marches d'escalier, petits points isolés effacés
      const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
      c.width = m.width; c.height = m.height; if (blur) g.filter = `blur(${(ke * 2.6).toFixed(1)}px)`; g.drawImage(m, 0, 0);
      a = g.getImageData(0, 0, c.width, c.height).data; m = c.width;
    }
    const eau = a && ((x, y) => {
      const [u, v] = plat.toPx(x, y), i = Math.round((u - plein0[0]) * ke), j = Math.round((v - plein0[1]) * ke), n = (j * m + i) * 4 + 3;
      const t = i < 0 || j < 0 || i >= m || n >= a.length ? 0 : a[n] / 255; return blur ? Math.max(0, Math.min(1, (t - .45) * 5)) : t;
    });
    terrain = await CR.peindre(RL, { x: Math.round(mapOut.x), y: Math.round(mapOut.y), w: Math.ceil(mapOut.w), h: Math.floor(mapOut.h) - (plein ? 0 : 1) }, k,
      (X, Y) => frame.fromPx((X - coin.x) / k, (Y - coin.y) / k), eau, { mono: !!model.mono, bleu: model.mono ? COLORS.monoWater : COLORS.water });
    cache = terrain.cache;
  }
  mettreEnPage(model);
  ISSUES = [];   // contrôle qualité : rempli pendant le dessin (tout ce qui suit est synchrone)

  device();
  ctx.save();
  ctx.beginPath(); ctx.rect(mapOut.x, mapOut.y, mapOut.w, mapOut.h); ctx.clip();
  const mono = !!model.mono, gray = mono ? " grayscale(1)" : "";
  ctx.fillStyle = mono ? COLORS.monoBackground : COLORS.mapBackground; ctx.fillRect(mapOut.x, mapOut.y, mapOut.w, mapOut.h);
  const hasFilter = "filter" in ctx;
  // Les morceaux sont assemblés à part, puis réglés d'un coup : un filtre par morceau prenait plusieurs minutes en grand format
  const rl = document.createElement("canvas"), rx = Math.round(mapOut.x), ry = Math.round(mapOut.y);
  rl.width = Math.ceil(mapOut.w) + 2; rl.height = Math.ceil(mapOut.h) + 2;
  const rctx = rl.getContext("2d");
  if (!rctx) throw new Error("Image trop grande pour ce navigateur");
  const layer = (jobs, list, filter) => {
    rctx.clearRect(0, 0, rl.width, rl.height);
    jobs.forEach((j, i) => list[i] && rctx.drawImage(list[i], j.x - rx, j.y - ry, j.w, j.h));
    if (hasFilter) ctx.filter = filter + gray;
    ctx.drawImage(rl, rx, ry);
    if (hasFilter) ctx.filter = "none";
  };
  if (RL) {
    rl.width = rl.height = 0;
    ctx.drawImage(terrain.image, rx, ry); terrain.image.width = terrain.image.height = 0;
  } else {
  layer(base.jobs, baseImgs, TILES.base.filter);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = mono ? COLORS.monoTint : COLORS.mapTint; ctx.fillRect(mapOut.x, mapOut.y, mapOut.w, mapOut.h);
  ctx.globalAlpha = TILES.relief.opacity;
  layer(relief.jobs, reliefImgs, TILES.relief.filter);
  rl.width = rl.height = 0;   // libère la mémoire tout de suite (téléphone)
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  // mer, lacs et fleuves en bleu : sur le fond Esri « Light Gray », l'eau est le seul gris bleuté (208,207,212)
  const water = waterLayer(base.jobs, baseImgs, mapOut, mono ? COLORS.monoWater : COLORS.water);
  if (water) {
    // léger flou : côtes sans marches d'escalier quand les tuiles sont agrandies
    if (hasFilter) ctx.filter = `blur(${Math.max(0.6, k * 0.9).toFixed(2)}px)`;
    ctx.drawImage(water, Math.round(mapOut.x), Math.round(mapOut.y));
    if (hasFilter) ctx.filter = "none";
  }
  }
  ctx.restore();
  if (plein) {   // blanc sous la carte, d'un bord à l'autre
    const y = coin.y + (L.map.h - L.map.fade) * k, F = L.map.fade * k, g = ctx.createLinearGradient(0, y, 0, y + F);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.55, "rgba(255,255,255,.75)"); g.addColorStop(1, "#fff");
    ctx.fillStyle = g; ctx.fillRect(0, y, page.wPx, page.hPx - y);
  }

  // ---------------- surimpressions de la carte (en px de maquette)
  design();
  ctx.save();
  ctx.beginPath(); ctx.rect(L.map.x, L.map.y, L.map.w, L.map.h); ctx.clip();
  ctx.translate(L.map.x, L.map.y);
  // tracé allégé : on saute les points à moins d'un tiers de px de maquette du précédent
  // (invisible même en 50 × 70 ; Compostelle passe de ~58 000 à quelques milliers de points)
  const P = [];
  frame.pts.forEach((p, i) => {
    const q = frame.toPx(p[0], p[1]), last = P[P.length - 1];
    if (p[2]) q[2] = true;
    if (cache) q[3] = cache(p[0], p[1], coin.x + q[0] * k, coin.y + q[1] * k);
    if (!last || i === frame.pts.length - 1 || p[2] || Math.abs(q[0] - last[0]) + Math.abs(q[1] - last[1]) > 0.33) P.push(q);
  });


  // tracé
  const path = new Path2D();
  P.forEach(([x, y, gap], i) => i && !gap ? path.lineTo(x, y) : path.moveTo(x, y));
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  if (!model.noLine) {
    const trait = p => {
      ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = L.track.halo; ctx.stroke(p);
      ctx.strokeStyle = accent; ctx.lineWidth = L.track.width; ctx.stroke(p);
    };
    if (!cache) trait(path);
    else {   // en relief : pointillé quand le chemin passe derrière une montagne
      const vus = new Path2D(), caches = new Path2D();
      P.forEach((q, i) => { if (!i || q[2]) return; const a = P[i - 1], t = q[3] && a[3] ? caches : vus; t.moveTo(a[0], a[1]); t.lineTo(q[0], q[1]); });
      ctx.save(); ctx.setLineDash([1, 7]); ctx.strokeStyle = accent; ctx.lineWidth = L.track.width; ctx.stroke(caches); ctx.restore();
      trait(vus);
    }
  }
  const vu = model.noLine ? P.slice(0, 1) : P;   // trait retiré : noms et photo n'ont plus à l'éviter

  // étapes
  const stops = model.stops.map(s => {
    const [x, y] = frame.toPx(...merc(s.lat, s.lon));
    return { ...s, x, y };
  });
  ctx.font = font(600, L.marker.labelSize, FONTS.title);
  const reserved = [];
  const comp = compassGeometry(frame);
  reserved.push(comp.box);
  const lg = model.coin && [LOGO_M, LOGO_M, LOGO_M + model.coin[0], LOGO_M + model.coin[1]];
  if (lg) reserved.push([lg[0] - 8, lg[1] - 8, lg[2] + 10, lg[3] + 8]);
  const free = placeLabels(ctx, stops, vu, model, reserved);

  // régions : celles trouvées automatiquement s'écartent du tracé et des noms d'étapes ;
  // celles placées à la main restent où on les a mises
  ctx.save();
  ctx.font = font(500, 19, FONTS.title); ctx.fillStyle = COLORS.regionLabel; ctx.textBaseline = "alphabetic";
  for (const r of model.regions || []) {
    if (!r.t || r.lat == null) continue;
    let [x, y] = frame.toPx(...merc(r.lat, r.lon));
    const text = r.t.toUpperCase(), w = spacedWidth(ctx, text, 19 * 0.45);
    if (r.auto) {
      let best = null;
      for (const dy of [0, -26, 26, -52, 52, -78, 78, -110, 110, -150, 150]) for (const dx of [0, -60, 60, -120, 120, -180, 180]) {
        const box = [x + dx - w / 2 - 6, y + dy - 18, x + dx + w / 2 + 6, y + dy + 6];
        let cost = Math.hypot(dx, dy) / 30;
        if (box[0] < 6 || box[2] > L.map.w - 6 || box[1] < 6 || box[3] > L.map.h - (L.column ? 20 : 60)) cost += 1000;
        if (free.hitsTrack(...box)) cost += 500;
        if (free.taken.some(t => free.overlap(t, box))) cost += 300;
        if (!best || cost < best.cost) best = { cost, x: x + dx, y: y + dy, box };
      }
      if (best.cost >= 300) continue;   // aucune place libre : mieux vaut ne pas l'afficher
      ({ x, y } = best); free.taken.push(best.box);
    } else free.taken.push([x - w / 2 - 6, y - 18, x + w / 2 + 6, y + 6]);
    if (RL) {
      ctx.fillStyle = "rgba(22,38,28,.78)"; ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 4;
      drawSpaced(ctx, text, x, y, 19 * 0.45, "center", "stroke");
    }
    drawSpaced(ctx, text, x, y, 19 * 0.45, "center");
  }
  ctx.restore();
  ctx.font = font(600, L.marker.labelSize, FONTS.title);
  for (const s of stops) {
    if (!s._label) continue;
    const { lx, ly, dir } = s._label;
    ctx.strokeStyle = "#444"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(s.x + dir * L.marker.r, s.y); ctx.lineTo(lx - dir * 20, ly); ctx.lineTo(lx - dir * 6, ly); ctx.stroke();
  }
  stops.forEach((s, i) => {
    if (!s.onMap) {   // étape secondaire : simple point, sans numéro ni nom
      ctx.beginPath(); ctx.arc(s.x, s.y, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = accent; ctx.lineWidth = 2.2; ctx.stroke();
      return;
    }
    ctx.beginPath(); ctx.arc(s.x, s.y, L.marker.r, 0, Math.PI * 2);
    ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = accent; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.font = font(600, 13, FONTS.title); ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    if (model.day) { ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = accent; ctx.fill(); }
    else ctx.fillText(String(i + 1), s.x, s.y + 4.6);
    ctx.font = font(600, L.marker.labelSize, FONTS.title);
    if (s._label) haloText(ctx, s.name, s._label.lx, s._label.ly + 5.5, { align: s._label.dir < 0 ? "right" : "left" });
    if (s._label && s.gps) {   // rando à la journée : coordonnées de l'arrivée
      ctx.font = font(500, 11.5, FONTS.body);
      haloText(ctx, s.gps, s._label.lx, s._label.ly + 21, { halo: 3.5, color: "#333", spacing: 11.5 * 0.06, align: s._label.dir < 0 ? "right" : "left" });
    }
  });
  ctx.textAlign = "left";

  // départ : épingle + libellés
  if (P.length) {
    const [x, y] = P[0];
    const pin = new Path2D(`M${x} ${y} C${x - 3} ${y - 7} ${x - 11} ${y - 14} ${x - 11} ${y - 22} A11 11 0 1 1 ${x + 11} ${y - 22} C${x + 11} ${y - 14} ${x + 3} ${y - 7} ${x} ${y} Z`);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.stroke(pin);
    ctx.fillStyle = accent; ctx.fill(pin);
    ctx.beginPath(); ctx.arc(x, y - 22, 4.2, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
    const st = free.start;
    if (st) {
      const lx = st.lx, ly = st.ly, align = st.dir > 0 ? "left" : "right";
      if (st.leader) {
        ctx.strokeStyle = "#444"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + st.dir * 6, y - 4); ctx.lineTo(lx - st.dir * 4, ly - 4); ctx.stroke();
      }
      if (model.start.label) {
        ctx.font = font(600, 11.5, FONTS.body);
        haloText(ctx, model.start.label.toUpperCase(), lx, ly - 30, { halo: 3.5, color: accentDark, spacing: 11.5 * 0.08, align });
      }
      ctx.font = font(600, 19, FONTS.title);
      haloText(ctx, model.start.name, lx, ly - 10, { halo: 4, align });
      if (model.start.coords) {
        ctx.font = font(500, 11.5, FONTS.body);
        haloText(ctx, model.start.coords.toUpperCase(), lx, ly + 6, { halo: 3.5, color: "#333", spacing: 11.5 * 0.06, align });
      }
    }
  }
  // photo facultative (Polaroid ou médaillon rond), dans un coin libre de la carte
  let photoInfo = null;
  if (model.photo?.img) { if (mono && hasFilter) ctx.filter = "grayscale(1)"; photoInfo = drawPhoto(ctx, model.photo, vu, stops, free, k); ctx.filter = "none"; }

  // nord et échelle (en haut à droite)
  drawCompass(ctx, comp);

  // fondu bas de carte
  if (!plein) {
  const g = ctx.createLinearGradient(0, L.map.h - L.map.fade, 0, L.map.h);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.55, "rgba(255,255,255,0.75)"); g.addColorStop(1, "#fff");
  ctx.fillStyle = g; ctx.fillRect(0, L.map.h - L.map.fade, L.map.w, L.map.fade);
  }
  ctx.restore();

  // ---------------- citation
  ctx.textBaseline = "middle"; ctx.textAlign = "left";
  if (L.column) drawColumn(ctx, model, accent);
  else if (model.quote?.text) {
    const Q = L.quote, maxW = FW - 2 * Q.side;
    ctx.font = font(500, Q.size, FONTS.quote, true);
    const lines = wrap(ctx, "\u201C" + model.quote.text.trim() + "\u201D", maxW);
    ctx.fillStyle = "#1d211c";
    // la citation est ancrée par le bas : plus elle est longue, plus elle remonte
    if (lines.length > 4) ISSUES.push(`La citation fait ${lines.length} lignes : elle risque de chevaucher la carte, raccourcissez-la.`);
    const top = Q.top - (lines.length - 2) * Q.lineHeight;
    lines.forEach((ln, i) => { ctx.textAlign = "center"; ctx.fillText(ln, FW / 2, top + Q.lineHeight * (i + 0.5)); });
    const byY = top + lines.length * Q.lineHeight + 8 + 18;
    drawByline(ctx, model.quote, byY, model.palette);
  }


  // ---------------- titre (en paysage : dans la colonne de droite)
  ctx.textBaseline = "middle"; ctx.fillStyle = COLORS.ink;
  if (!L.column) {
    drawTitle(ctx, model.title, FW / 2, L.title.top + L.title.size / 2, model.quote?.icon, accent);
    ctx.font = font(400, L.subtitle.size, FONTS.body); ctx.fillStyle = COLORS.muted;
    if (model.subtitle) drawSpaced(ctx, model.subtitle.toUpperCase(), FW / 2, L.subtitle.top + 10, L.subtitle.size * L.subtitle.spacing, "center");
  }

  // ---------------- profil
  if (L.profile) drawProfile(ctx, model, accent);

  // ---------------- chiffres clés
  if (!L.column) drawStats(ctx, model, L.stats);

  // ---------------- bandeau des étapes
  if (L.stages) drawStages(ctx, model, accent);

  device();
  return { relief: !!RL, exag: RL?.exag, missingTiles: missing + (RL?.manque || 0), totalTiles: imgs.length, zoom: base.z, photo: photoInfo, issues: ISSUES, logo: lg && { x: OX + (L.map.x + lg[0]) * k, y: OY + (L.map.y + lg[1]) * k, w: model.coin[0] * k, fondu: true } };
}

// Placement des étiquettes : jamais sur le tracé, ni sur une autre étiquette ou un repère.
// Pour chaque étape, on essaie gauche/droite, plusieurs écarts et décalages verticaux, et on garde
// la position libre la plus proche ; le côté et le décalage choisis à la main sont respectés.
function waterLayer(jobs, imgs, out, color) {
  try {
    const c = document.createElement("canvas");
    c.width = Math.ceil(out.w) + 2; c.height = Math.ceil(out.h) + 2;
    const g = c.getContext("2d", { willReadFrequently: true });
    jobs.forEach((j, i) => imgs[i] && g.drawImage(imgs[i], j.x - Math.round(out.x), j.y - Math.round(out.y), j.w, j.h));
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    const [wr, wg, wb] = hexRgb(color);
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      // bleuté = bleu au-dessus du rouge et du vert ; le gris neutre des terres donne 0
      const t = Math.min(1, Math.max(0, (d[i + 2] - (d[i] + d[i + 1]) / 2 - 0.5) / 2.5)) * (d[i + 3] / 255);
      d[i] = wr; d[i + 1] = wg; d[i + 2] = wb; d[i + 3] = Math.round(t * 255);
      if (t > 0.5) n++;
    }
    if (!n) return null;
    g.putImageData(im, 0, 0);
    return c;
  } catch { return null; }   // tuiles sans CORS : on garde la mer d'origine
}
function hexRgb(h) { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }

function placeLabels(ctx, stops, P, model, reserved = []) {
  const segs = [];
  for (let i = 1; i < P.length; i++) {
    if (P[i][2]) continue;
    const [x1, y1] = P[i - 1], [x2, y2] = P[i];
    segs.push([x1, y1, x2, y2, Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]);
  }
  const pad = 3 + L.track.halo / 2;
  const hitsTrack = (x0, y0, x1, y1) => {
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    for (const g of segs) {
      if (g[6] < x0 || g[4] > x1 || g[7] < y0 || g[5] > y1) continue;
      if (segRect(g[0], g[1], g[2], g[3], x0, y0, x1, y1)) return true;
    }
    return false;
  };
  const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  // le trait qui relie un rond à son nom ne doit pas couper le tracé
  const cross = (ax, ay, bx, by, cx, cy, dx, dy) => {
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return false;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    return t > 0 && t < 1 && u >= 0 && u <= 1;
  };
  const leaderCuts = (x0, y0, x1, y1) => segs.some(g => !(g[6] < Math.min(x0, x1) || g[4] > Math.max(x0, x1) || g[7] < Math.min(y0, y1) || g[5] > Math.max(y0, y1)) && cross(x0, y0, x1, y1, g[0], g[1], g[2], g[3]));
  const taken = stops.map(s => { const r = s.onMap === false ? 6 : L.marker.r + 2; return [s.x - r, s.y - r, s.x + r, s.y + r]; }).concat(reserved);
  const edge = box => box[0] < 6 || box[2] > L.map.w - 6 || box[1] < 6 || box[3] > L.map.h - (L.column ? 20 : 60);
  // départ : épingle, puis le bloc « kilomètre zéro / nom / coordonnées », posé là où il ne touche pas le tracé
  let start = null;
  if (P.length) {
    const [x, y] = P[0];
    taken.push([x - 13, y - 36, x + 13, y + 2]);   // épingle
  }
  if (P.length && model.start.onMap !== false) {
    const [x, y] = P[0];
    const ws = [];
    ctx.save();
    ctx.font = font(600, 19, FONTS.title); ws.push(ctx.measureText(model.start.name).width);
    ctx.font = font(600, 11.5, FONTS.body);
    if (model.start.label) ws.push(spacedWidth(ctx, model.start.label.toUpperCase(), 11.5 * 0.08));
    ctx.font = font(500, 11.5, FONTS.body);
    if (model.start.coords) ws.push(spacedWidth(ctx, model.start.coords.toUpperCase(), 11.5 * 0.06));
    ctx.restore();
    const W = Math.max(...ws), top = model.start.label ? 43 : 26, bottom = model.start.coords ? 12 : 0;
    const forced = model.start.side === "L" ? -1 : model.start.side === "R" ? 1 : 0;   // côté choisi dans Étapes
    const prefer = forced || (x + 19 + W < L.map.w - 10 ? 1 : -1);
    let best = null;
    for (const dir of forced ? [forced] : [prefer, -prefer]) for (const dx of [19, 40, 70]) for (const dy of model.start.dy ? [model.start.dy] : [0, -24, 24, -48, 48, -72, 72, -100, 100, -130, 130]) {
      const lx = x + dir * dx, ly = model.start.dy ? Math.max(top + 6, y + dy) : y + dy;   // un décalage choisi ne sort pas de la feuille
      const box = dir > 0 ? [lx - 4, ly - top, lx + W + 4, ly + bottom + 3] : [lx - W - 4, ly - top, lx + 4, ly + bottom + 3];
      let cost = Math.abs(dy) / 24 + (dx - 19) / 25 + (dir === prefer ? 0 : 0.6);
      if (edge(box)) cost += 1000;
      if (hitsTrack(...box)) cost += 500;
      if (taken.some(t => overlap(t, box))) cost += 300;
      if (!best || cost < best.cost) best = { cost, lx, ly, dir, box, leader: dy !== 0 || dx > 19 };
    }
    start = best;
    taken.push(best.box);
    if (best.cost >= 300) ISSUES.push("Le nom du départ touche le tracé ou un autre nom : choisissez un côté ou un décalage dans Étapes (jour 0), ou un autre zoom de carte.");
  }
  const dys = [0, -16, 16, -32, 32, -48, 48, -64, 64, -84, 84];
  const dxs = [L.marker.labelDx, L.marker.labelDx + 30, L.marker.labelDx + 70];
  const norm = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
  for (const s of stops) {
    // étape posée sur le départ (boucle, ou étape 1 = ville de départ) : le nom est déjà écrit au départ
    if (s.onMap === false) { s._label = null; continue; }
    if (start && Math.hypot(s.x - P[0][0], s.y - P[0][1]) < 2 * L.marker.r && (s.km < 1 || norm(s.name) === norm(model.start.name))) { s._label = null; continue; }
    let w = ctx.measureText(s.name).width; const low = s.gps ? 26 : 11;
    if (s.gps) { ctx.save(); ctx.font = font(500, 11.5, FONTS.body); w = Math.max(w, spacedWidth(ctx, s.gps, 11.5 * 0.06)); ctx.restore(); }
    const dirs = s.side === "L" ? [-1] : s.side === "R" ? [1] : (s.x > L.map.w / 2 ? [1, -1] : [-1, 1]);
    const dyList = s.dy ? [s.dy] : dys;
    let best = null;
    for (const dir of dirs) for (const dx of dxs) for (const dy of dyList) {
      const lx = s.x + dir * dx, ly = s.y + dy;
      const box = dir > 0 ? [lx - 4, ly - 11, lx + w + 4, ly + low] : [lx - w - 4, ly - 11, lx + 4, ly + low];
      let cost = Math.abs(dy) / 16 + (dx - L.marker.labelDx) / 20 + (dir === dirs[0] ? 0 : 0.5);
      if (edge(box)) cost += 1000;
      if (hitsTrack(...box)) cost += 500;
      if (taken.some(t => overlap(t, box))) cost += 300;
      // trait du rond (bord droit ou gauche) jusqu'au nom
      const x0 = s.x + dir * (L.marker.r + 3), x1 = lx - dir * 20;
      if (leaderCuts(x0, s.y, x1, ly) || leaderCuts(x1, ly, lx - dir * 6, ly)) cost += 60;
      if (taken.some(t => segRect(x0, s.y, x1, ly, ...t))) cost += 80;   // ni sur un autre nom ou rond
      if (!best || cost < best.cost) best = { cost, lx, ly, dir, box };
      if (best.cost < 0.01) break;
    }
    s._label = { lx: best.lx, ly: best.ly, dir: best.dir };
    if (best.cost >= 300) ISSUES.push(`Le nom « ${s.name} » touche ${best.cost >= 1000 ? "le bord de la carte" : best.cost >= 500 ? "le tracé" : "un autre nom"} : choisissez un côté ou un décalage dans Étapes.`);
    taken.push(best.box);
  }
  return { taken, hitsTrack, overlap, start };
}
// ---------------------------------------------------------------- photo
// Taille en px de maquette : côté de l'image (Polaroid) ou diamètre (rond)
export function photoBox(photo) {
  const size = 230 * (+photo.size || 1);
  return photo.style === "rond"
    ? { w: size + 16, h: size + 16, imgW: size, imgH: size }
    : { w: size + 28, h: size * 0.8 + 28 + 46, imgW: size, imgH: size * 0.8 };
}
// area : largeur et bas de la zone où la photo peut se placer toute seule
export function drawPhoto(ctx, photo, P, stops, free, k, area = { w: L.map.w, h: L.map.h - L.map.fade }) {
  const b = photoBox(photo);
  let cx = photo.x, cy = photo.y;
  if (cx == null || cy == null) {
    // place libre : loin du tracé, sans toucher un nom ; on préfère le haut de la carte
    const pts = P.filter((_, i) => i % 4 === 0);
    let best = null;
    for (let y = b.h / 2 + 20; y <= area.h - b.h / 2; y += 30) for (let x = b.w / 2 + 20; x <= area.w - b.w / 2 - 20; x += 30) {
      const box = [x - b.w / 2, y - b.h / 2, x + b.w / 2, y + b.h / 2];
      if (free.hitsTrack(...box) || free.taken.some(t => free.overlap(t, box))) continue;
      let dmin = Infinity;
      for (const [px, py] of pts) { const dx = Math.max(box[0] - px, 0, px - box[2]), dy = Math.max(box[1] - py, 0, py - box[3]); dmin = Math.min(dmin, Math.hypot(dx, dy)); }
      const score = Math.min(dmin, 120) - y / 40;   // assez loin suffit ; ensuite, le plus haut
      if (!best || score > best.score) best = { score, x, y };
    }
    if (!best) best = { x: area.w - b.w / 2 - 24, y: b.h / 2 + 24 };   // aucune place libre : coin haut droit
    cx = best.x; cy = best.y;
  }
  const img = photo.img, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  // recadrage centré (« cover »)
  const crop = (w, h) => { const r = Math.max(w / iw, h / ih); const sw = w / r, sh = h / r; return [(iw - sw) / 2, (ih - sh) / 2, sw, sh]; };
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = "rgba(0,0,0,0.28)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  if (photo.style === "rond") {
    const r = b.imgW / 2;
    ctx.beginPath(); ctx.arc(0, 0, r + 8, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(img, ...crop(b.imgW, b.imgH), -r, -r, b.imgW, b.imgH); ctx.restore();
  } else {
    ctx.rotate(-4 * Math.PI / 180);
    ctx.fillStyle = "#fff"; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.shadowColor = "transparent";
    const ix = -b.imgW / 2, iy = -b.h / 2 + 14;
    ctx.drawImage(img, ...crop(b.imgW, b.imgH), ix, iy, b.imgW, b.imgH);
    if (photo.caption) {
      ctx.font = font(500, 19, FONTS.quote, true); ctx.fillStyle = "#333"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      let t = photo.caption; while (t.length > 1 && ctx.measureText(t).width > b.w - 24) t = t.slice(0, -2) + "…";
      ctx.fillText(t, 0, iy + b.imgH + 23);
    }
  }
  ctx.restore();
  free.taken.push([cx - b.w / 2, cy - b.h / 2, cx + b.w / 2, cy + b.h / 2]);
  // résolution effective : pixels de la photo par pixel imprimé
  return { x: cx, y: cy, drawnPx: b.imgW * k, srcPx: Math.min(iw, ih * b.imgW / b.imgH) };
}

// Le segment [(x1,y1),(x2,y2)] touche-t-il le rectangle ?
function segRect(x1, y1, x2, y2, rx0, ry0, rx1, ry1) {
  const inside = (x, y) => x >= rx0 && x <= rx1 && y >= ry0 && y <= ry1;
  if (inside(x1, y1) || inside(x2, y2)) return true;
  const cross = (ax, ay, bx, by, cx, cy, dx, dy) => {
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (!d) return false;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  };
  return cross(x1, y1, x2, y2, rx0, ry0, rx1, ry0) || cross(x1, y1, x2, y2, rx1, ry0, rx1, ry1)
    || cross(x1, y1, x2, y2, rx0, ry1, rx1, ry1) || cross(x1, y1, x2, y2, rx0, ry0, rx0, ry1);
}

// Morceaux d'un titre : le ® est plus petit et en exposant
function titlePieces(ctx, title, size) {
  const parts = String(title || "").split("®");
  const big = font(500, size, FONTS.title), small = font(400, size * 0.38, FONTS.title);
  let total = 0;
  const pieces = [];
  parts.forEach((p, i) => {
    ctx.font = big; pieces.push({ t: p, f: big, w: ctx.measureText(p).width, dy: 0 }); total += pieces.at(-1).w;
    if (i < parts.length - 1) {
      ctx.font = small; const w = ctx.measureText("®").width + 1;
      pieces.push({ t: "®", f: small, w, dy: -size * 0.13, pad: 1 }); total += w;
    }
  });
  return { pieces, total };
}
// Paysage : pictogramme, titre, sous-titre, marcheurs et chiffres en haut de la colonne ; citation en bas
function drawColumn(ctx, model, accent) {
  const C = L.column;
  let y = C.top;
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  if (PICTO_IDS.includes(model.quote?.icon)) { drawPicto(ctx, model.quote.icon, C.x, y, 72, accent); y += 72 + 20; }
  // « GR®70 : Chemin de Stevenson » : le numéro en grand, le nom en dessous
  const [head, ...rest] = String(model.title || "").split(/\s+:\s+/), name = rest.join(" : ");
  const bloc = (text, size, min, max) => {   // au plus `max` lignes ; le corps diminue si besoin
    let lines;
    for (; ; size -= 2) {
      ctx.font = font(500, size, FONTS.title); lines = wrap(ctx, text, C.w);
      if (size <= min || (lines.length <= max && lines.every(l => titlePieces(ctx, l, size).total <= C.w))) break;
    }
    if (lines.length > max) ISSUES.push("Le titre est long pour une affiche en paysage : raccourcissez-le.");
    ctx.fillStyle = COLORS.ink;
    for (const l of lines) {
      let x = C.x; y += size * 0.62;
      for (const p of titlePieces(ctx, l, size).pieces) { ctx.font = p.f; ctx.fillText(p.t, x + (p.pad || 0), y + p.dy); x += p.w; }
      y += size * 0.62;
    }
  };
  if (name) { bloc(head, 84, 36, 1); y += 4; bloc(name, 46, 24, 4); } else bloc(head, 62, 26, 4);
  if (model.subtitle) {
    const sp = 13 * 0.14;
    y += 14; ctx.font = font(400, 13, FONTS.body); ctx.fillStyle = COLORS.muted;
    for (const l of wrap(ctx, model.subtitle.toUpperCase(), C.w / 1.28)) { drawSpaced(ctx, l, C.x, y + 10, sp); y += 20; }
  }
  y += 24; ctx.fillStyle = COLORS.ink; ctx.fillRect(C.x, y, C.w, 1.5); y += 22;
  drawStats(ctx, model, { x: C.x, y: y + (model.participants ? 0 : 16), w: C.w });
  y += (model.participants ? 170 : 154) + 26;
  if (!model.quote?.text) return;
  // citation : corps réduit si elle est longue
  const text = "\u201C" + model.quote.text.trim() + "\u201D", by = model.quote.author ? 34 : 0;
  let size = 36, lines;
  for (; ; size -= 1) { ctx.font = font(500, size, FONTS.quote, true); lines = wrap(ctx, text, C.w); if (size <= 17 || y + lines.length * size * 1.2 + by <= C.bottom) break; }
  if (y + lines.length * size * 1.2 + by > C.bottom + 4) ISSUES.push("La citation est trop longue pour la colonne de droite : raccourcissez-la.");
  ctx.fillStyle = "#1d211c"; ctx.textAlign = "left";
  let q = C.bottom - by - lines.length * size * 1.2;
  for (const l of lines) { ctx.fillText(l, C.x, q + size * 0.6); q += size * 1.2; }
  if (by) drawByline(ctx, model.quote, q + 22, model.palette, C.x);
}

function drawTitle(ctx, title, cx, cy, icon, color) {
  const size = L.title.size;
  const hasIcon = PICTO_IDS.includes(icon), iconS = size * 0.86, iconW = hasIcon ? iconS + size * 0.26 : 0;
  let { pieces, total } = titlePieces(ctx, title, size);
  // pictogramme du chemin devant le titre
  total += iconW;
  // réduit le titre s'il dépasse la largeur
  // au-delà de ~80 % de la largeur, le titre rétrécit : il reste une ligne aérée (21/12)
  const maxW = (FW - 80) * 0.8, s = Math.min(1, maxW / total);
  if (s < 0.6) ISSUES.push(`Le titre est long : il est réduit à ${Math.round(s * 100)} %.`);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  let x = -total / 2;
  if (hasIcon) { drawPicto(ctx, icon, x, -iconS / 2 - size * 0.04, iconS, color); x += iconW; }
  ctx.textAlign = "left";
  for (const p of pieces) { ctx.font = p.f; ctx.fillText(p.t, x + (p.pad || 0), p.dy); x += p.w; }
  ctx.restore();
}

function drawByline(ctx, quote, y, palette, left = null) {   // left : bord gauche ; sinon, centré
  let size = L.quote.bySize, spacing = size * 0.2;
  const raw = (quote.author || "").toUpperCase();
  // _texte_ = italique
  const segs = raw.split("_").map((t, i) => ({ t, it: i % 2 === 1 }));
  let w = 0;
  for (;;) {
    w = 0; for (const s of segs) { ctx.font = font(400, size, FONTS.body, s.it); s.w = spacedWidth(ctx, s.t, spacing); w += s.w; }
    if (left == null || w <= L.column.w || size <= 7) break;
    size -= 0.5; spacing = size * 0.2;
  }
  let x = left ?? FW / 2 - w / 2;   // le pictogramme est devant le titre
  ctx.fillStyle = COLORS.muted; ctx.textBaseline = "middle";
  for (const s of segs) { ctx.font = font(400, size, FONTS.body, s.it); drawSpaced(ctx, s.t, x, y, spacing, "left"); x += s.w + (s.t ? spacing : 0); }
}

// Pictogrammes des chemins : disque plein + dessin en blanc (js/pictos.js), dans un carré de 46 px de maquette
export function drawIcon(ctx, name, x, y, color = "#111") { return drawPicto(ctx, name, x, y, 46, color); }

function drawProfile(ctx, model, accent) {
  const Pf = L.profile, prof = model.profile || [];
  ctx.save(); ctx.translate(Pf.x, Pf.y);
  const PW = Pf.w, base = Pf.h - 6, ptop = Pf.top;
  const total = model.totalKm || (prof.length ? prof.at(-1)[0] : 1);
  const px = k => k / total * PW;
  if (prof.length > 1) {
    const emax = Math.max(...prof.map(p => p[1])), elo = Math.min(...prof.map(p => p[1]));
    // base à 0 m, sauf sur les plateaux (Larzac, Aubrac…) où le relief serait écrasé
    const emin = Math.max(0, elo - (emax - elo) * 0.8);
    const py = e => base - (e - emin) / (emax - emin || 1) * (base - ptop);
    ctx.beginPath(); ctx.moveTo(0, base);
    prof.forEach(p => ctx.lineTo(px(p[0]), py(p[1])));
    ctx.lineTo(PW, base); ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
    model.stops.forEach((s, i) => {
      const x = px(Math.min(s.km, total));
      const near = prof.reduce((a, b) => Math.abs(b[0] - s.km) < Math.abs(a[0] - s.km) ? b : a);
      if (s.onMap === false) { ctx.beginPath(); ctx.arc(x, py(near[1]) - 1, 2.6, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill(); return; }
      if (!model.day) marker(ctx, x, py(near[1]) - 4, i, accent);
    });
  } else {
    ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, base); ctx.lineTo(PW, base); ctx.stroke();
    model.stops.forEach((s, i) => !model.day && s.onMap !== false && marker(ctx, px(Math.min(s.km, total)), base - 2, i, accent));
  }
  ctx.restore();
}
function marker(ctx, x, yLine, i, accent) {
  ctx.strokeStyle = "#111"; ctx.lineWidth = 0.8; ctx.setLineDash([2, 2]);
  ctx.beginPath(); ctx.moveTo(x, yLine); ctx.lineTo(x, 10); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(x, 10, 8.5, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.font = font(600, 10.5, FONTS.title); ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(String(i + 1), x, 13.7);
}

// Sans profil : marcheurs et dates à gauche, chiffres à droite, sur une seule ligne de toute la largeur
function drawRang(ctx, model, S) {
  const st = (model.stats || []).slice(0, 4).filter(v => v.v !== ""), G = 40;
  ctx.save(); ctx.translate(S.x, S.y); ctx.textAlign = "left"; ctx.textBaseline = "middle";
  const large = z => st.map(v => { ctx.font = font(400, 12 * z, FONTS.body); const a = spacedWidth(ctx, v.k.toUpperCase(), 12 * z * .06); ctx.font = font(500, 27 * z, FONTS.title); return Math.max(a, ctx.measureText(v.v).width); });
  let z = 1, w; for (; ; z -= .05) { w = large(z); if (z <= .6 || w.reduce((a, v) => a + v + G, 0) < S.w * .62) break; }
  let x = S.w - w.reduce((a, v) => a + v, 0) - G * (st.length - 1);
  const room = x - G, texte = (t, y, size, poids, col) => { if (!t) return; ctx.font = font(poids, size, poids > 400 ? FONTS.title : FONTS.body); const l = ctx.measureText(t).width; if (l > room) ctx.font = font(poids, Math.max(8, size * room / l), poids > 400 ? FONTS.title : FONTS.body); ctx.fillStyle = col; ctx.fillText(t, 0, y); };
  texte(model.participants, 16, 27, 500, COLORS.ink); texte(model.datesText, model.participants ? 44 : 28, 15, 400, COLORS.muted);
  st.forEach((v, i) => {
    ctx.font = font(400, 12 * z, FONTS.body); ctx.fillStyle = COLORS.muted; drawSpaced(ctx, v.k.toUpperCase(), x, 9, 12 * z * .06);
    ctx.font = font(500, 27 * z, FONTS.title); ctx.fillStyle = COLORS.ink; ctx.fillText(v.v, x, 37);
    x += w[i] + G;
  });
  ctx.restore();
}
function drawStats(ctx, model, S) {
  if (S.rang) return drawRang(ctx, model, S);
  // sans nom de marcheur : pas de ligne vide en tête, le bloc remonte et se centre face au profil
  const lift = model.participants ? 0 : (28.6 + 4) / 2;
  ctx.save(); ctx.translate(S.x, S.y - lift); ctx.textAlign = "left"; ctx.textBaseline = "middle";
  let size = 26;
  ctx.font = font(500, size, FONTS.title);
  const w = ctx.measureText(model.participants || "").width;
  if (w > S.w) size = Math.max(14, size * S.w / w);
  ctx.font = font(500, size, FONTS.title); ctx.fillStyle = COLORS.ink;
  ctx.fillText(model.participants || "", 0, 14.3);
  if (!model.participants) ctx.translate(0, -(28.6 + 4) / 2);
  ctx.font = font(400, 14, FONTS.body); ctx.fillStyle = COLORS.muted;
  drawSpaced(ctx, model.datesText || "", 0, 28.6 + 4 + 9.1, 14 * 0.02);
  const gy = 28.6 + 4 + 18.2 + 14, colW = (S.w - 18) / 2;
  (model.stats || []).slice(0, 4).filter(st => st.v !== "").forEach((st, i) => {
    const x = (i % 2) * (colW + 18), y = gy + Math.floor(i / 2) * (40.75 + 12);
    ctx.font = font(400, 11, FONTS.body); ctx.fillStyle = COLORS.muted;
    drawSpaced(ctx, st.k.toUpperCase(), x, y + 7.15, 11 * 0.06);
    ctx.font = font(500, 23, FONTS.title); ctx.fillStyle = COLORS.ink;
    ctx.fillText(st.v, x, y + 14.3 + 13.2);
  });
  ctx.restore();
}

function drawStages(ctx, model, accent) {
  const S = L.stages;
  // beaucoup d'étapes : la frise ne montre que les étapes nommées, avec leur kilomètre depuis le départ
  const some = model.stops.some(s => s.onMap === false);
  const shown = model.stops.map((s, i) => ({ s, i })).filter(o => !some || o.s.onMap !== false);
  const n = shown.length;
  if (!n) return;
  ctx.save(); ctx.translate(S.x, S.y);
  ctx.fillStyle = COLORS.ink; ctx.fillRect(0, -0.75, S.w, 1.5);
  const colW = S.w / n, f = Math.min(1, 11 / n);   // au-delà de 11 étapes, le texte rétrécit
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  shown.forEach(({ s, i }, c) => {
    const x = c * colW; let y = 9;
    ctx.font = font(600, 19 * Math.max(f, 0.7), FONTS.title); ctx.fillStyle = accent;
    ctx.fillText(String(i + 1).padStart(2, "0"), x, y + 9.5); y += 19 + 3;
    ctx.font = font(400, 10.5 * f, FONTS.body); ctx.fillStyle = COLORS.muted;
    drawSpaced(ctx, (s.dayLabel || "").toUpperCase(), x, y + 6.8 * f, 10.5 * 0.04 * f); y += 13.65 * f + 5;
    ctx.font = font(500, 13.5 * f, FONTS.title); ctx.fillStyle = COLORS.ink;
    let lines = wrap(ctx, s.name, colW - 6);
    for (let z = 13.5 * f; z > 8.5 && (lines.length > 3 || lines.some(l => ctx.measureText(l).width > colW - 4)); lines = wrap(ctx, s.name, colW - 6)) ctx.font = font(500, z -= .5, FONTS.title);   // nom trop long : il rétrécit
    if (lines.length > 3 || lines.some(l => ctx.measureText(l).width > colW - 2)) ISSUES.push(`Le nom « ${s.name} » dépasse de sa colonne dans la frise du bas.`);
    lines.slice(0, 3).forEach((ln, j) => ctx.fillText(ln, x, y + 15.12 * f * (j + 0.5)));
    y += 15.12 * f * Math.min(lines.length, 3) + 4;   // km juste sous le nom, sans ligne vide
    ctx.font = font(400, 11.5 * f, FONTS.body); ctx.fillStyle = COLORS.ink;
    const dec = model.lang === "en" ? "." : ",";
    if (some) ctx.fillText("km " + Math.round(s.km).toLocaleString("fr-FR").replace(/\u202f/g, " "), x, y + 7.5 * f);
    else if (s.dist != null) ctx.fillText(s.dist.toFixed(1).replace(".", dec) + " km", x, y + 7.5 * f);
  });
  ctx.restore();
}

// ---------------------------------------------------------------- nord et échelle
// Échelle juste au centre de la carte (la projection Mercator l'étire vers les pôles : quelques % d'écart
// d'un bord à l'autre sur un GR, sans conséquence pour une affiche).
function compassGeometry(frame) {
  const W = L.map.w, right = W - 22, top = 18;
  const [, my] = frame.fromPx(W / 2, L.map.h / 2);
  const lat = (2 * Math.atan(Math.exp(my / R)) - Math.PI / 2);
  const mPerPx = frame.mpp * Math.cos(lat);      // mètres réels par px de maquette
  const target = 120 * mPerPx;                   // une barre d'environ 120 px
  const p = 10 ** Math.floor(Math.log10(target)), m = [1, 2, 5, 10].map(f => f * p).filter(v => v <= target * 1.25).at(-1) || p;
  const len = m / mPerPx;
  const label = m >= 1000 ? `${(m / 1000).toLocaleString("fr-FR")} km` : `${m} m`;
  return { right, top, len, label, box: [right - Math.max(len, 60) - 34, top - 4, right + 6, top + 104] };
}
function drawCompass(ctx, c) {
  ctx.save();
  // flèche du nord
  const ax = c.right - 16, ay = c.top + 22;
  ctx.font = font(600, 15, FONTS.title); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  haloText(ctx, "N", ax, ay - 4, { halo: 4, align: "center" });
  ctx.lineJoin = "round";
  const arrow = new Path2D(`M${ax} ${ay} L${ax + 10} ${ay + 30} L${ax} ${ay + 23} L${ax - 10} ${ay + 30} Z`);
  ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 4; ctx.stroke(arrow);
  ctx.fillStyle = "#1a1c19"; ctx.fill(arrow);
  // barre d'échelle, deux moitiés noir / blanc
  const y = c.top + 76, x1 = c.right, x0 = x1 - c.len, h = 6;
  ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(x0 - 3, y - 3, c.len + 6, h + 6);
  ctx.fillStyle = "#1a1c19"; ctx.fillRect(x0, y, c.len / 2, h);
  ctx.strokeStyle = "#1a1c19"; ctx.lineWidth = 1.2; ctx.strokeRect(x0, y, c.len, h);
  ctx.font = font(500, 11.5, FONTS.body);
  haloText(ctx, "0", x0, y + h + 15, { halo: 3.5, color: "#333", align: "center" });
  haloText(ctx, c.label, x1, y + h + 15, { halo: 3.5, color: "#333", align: "right" });
  ctx.restore();
}
