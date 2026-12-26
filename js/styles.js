// Les styles d'affiche autres que « Carte » : le récit, la frontière, les horizons, écrit à pied, la mosaïque,
// la ligne de crête, minimaliste. Tout est dessiné dans le navigateur, à partir du même modèle (js/model.js).
//
// Contrairement au style « Carte », ces affiches vont jusqu'au bord et s'adaptent aux proportions du format :
// chaque style reçoit la taille de la feuille en px de maquette (W, H) et se compose en fonction d'elle.

import { STYLES, STYLE_FONTS, RELIEF, FORMATS, DUO_MIN, contraste, styleOf, styleColor, hsl, hex } from "./config.js";
import { drawPhoto } from "./poster.js";
import { drawPicto, PICTO_IDS } from "./pictos.js";
import { loadRelief } from "./relief.js";
import { pixel } from "./pixel.js";
import { manga, kawaii, pop } from "./bd.js";
import { blocs } from "./blocs.js";
import { partir, pleine } from "./photos.js";

// ================================================================== textes, dans les trois langues
const elide = n => /^[AEIOUYÉÈÊÀÂÎÔÛŒ]/i.test(n);
const deFr = n => /^Le /.test(n) ? "du " + n.slice(3) : /^Les /.test(n) ? "des " + n.slice(4) : elide(n) ? "d'" + n : "de " + n;
const auFr = n => /^Le /.test(n) ? "au " + n.slice(3) : /^Les /.test(n) ? "aux " + n.slice(4) : "à " + n;
const TXT = {
  fr: {
    locale: "fr-FR", day: "Jour", start: "Départ", by: "par", from: n => "départ " + deFr(n), climb: v => `${v} de montée`, top: v => `${v} au plus haut`,
    foot: "Écrit à pied", lines: "Une ligne par jour : le vrai tracé de chaque étape, tourné pour tenir dans la ligne.", linesDirect: "Une ligne par jour : la direction de chaque étape, à vol d’oiseau, tournée pour tenir dans la ligne.", lineDay: "Le vrai tracé de la journée, tourné pour tenir dans la page.", end: "Arrivée", both: "Départ et arrivée", oneHorizon: "L’horizon du jour",
    seen: (km, m) => `vu du km ${km}, à ${m} m`, horizons: (d, h) => `${d}, ${h} horizon${h > 1 ? "s" : ""}`, real: "Le relief réel, vu du point le plus ouvert de chaque étape.", realDay: "Le relief réel, vu du point le plus ouvert de la journée. Reliefs accentués.", realMany: "Le relief réel, vu du point le plus ouvert de chaque tronçon.",
    high2: "Plus l’étape est longue, plus la bande est haute. Reliefs accentués.", high2Many: "Plus le tronçon est long, plus la bande est haute. Reliefs accentués.", track: "Tracé", stageOf: "km",
  },
  en: {
    locale: "en-GB", day: "Day", start: "Start", by: "by", from: n => "from " + n, climb: v => `${v} climbed`, top: v => `${v} at the highest`,
    foot: "Written on foot", lines: "One line per day: the real track of each stage, turned to fit the line.", linesDirect: "One line per day: each stage in a straight line, turned to fit.", lineDay: "The real track of the day, turned to fit the page.", end: "Finish", both: "Start and finish", oneHorizon: "Today’s horizon",
    seen: (km, m) => `seen from km ${km}, at ${m} m`, horizons: (d, h) => `${d}, ${h} horizon${h > 1 ? "s" : ""}`, real: "The real skyline, seen from the most open point of each stage.", realDay: "The real skyline, seen from the most open point of the day. Relief exaggerated.", realMany: "The real skyline, seen from the most open point of each section.",
    high2: "The longer the stage, the taller the band. Relief exaggerated.", high2Many: "The longer the section, the taller the band. Relief exaggerated.", track: "Route",
  },
  es: {
    locale: "es-ES", day: "Día", start: "Salida", by: "por", from: n => "desde " + n, climb: v => `${v} de subida`, top: v => `${v} en lo más alto`,
    foot: "Escrito a pie", lines: "Una línea por día: el trazado real de cada etapa, girado para caber en la línea.", linesDirect: "Una línea por día: cada etapa en línea recta, girada para caber.", lineDay: "El trazado real del día, girado para caber en la página.", end: "Llegada", both: "Salida y llegada", oneHorizon: "El horizonte del día",
    seen: (km, m) => `visto desde el km ${km}, a ${m} m`, horizons: (d, h) => `${d}, ${h} horizonte${h > 1 ? "s" : ""}`, real: "El relieve real, visto desde el punto más abierto de cada etapa.", realDay: "El relieve real, visto desde el punto más abierto del día. Relieve acentuado.", realMany: "El relieve real, visto desde el punto más abierto de cada tramo.",
    high2: "Cuanto más larga es la etapa, más alta es la franja. Relieve acentuado.", high2Many: "Cuanto más largo es el tramo, más alta es la franja. Relieve acentuado.", track: "Trazado",
  },
};

// ================================================================== polices
let sheet = null;
async function loadStyleFonts(sample) {
  if (!sheet) sheet = new Promise(res => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = STYLE_FONTS;
    l.onload = () => res(); l.onerror = () => { sheet = null; l.remove(); res(); };
    document.head.appendChild(l);
  });
  await sheet;
  // le texte de l'affiche sert d'échantillon : toutes les lettres accentuées utiles sont chargées
  const t = [...new Set(sample + "0123456789 km,.")].join("");
  await Promise.all(["500", "600", "700"].map(w => `${w} 20px "Barlow Condensed"`)
    .concat(["Archivo", "Schibsted Grotesk", "Bricolage Grotesque", "Familjen Grotesk", "IBM Plex Sans Condensed"].map(f => `${f[0] === "I" ? 400 : 600} 20px "${f}"`))
    .concat(['400 20px "Young Serif"', '500 20px "Big Shoulders Display"', '700 20px "Big Shoulders Display"', '800 20px "Big Shoulders Display"'])
    .map(f => document.fonts.load(f, t).catch(() => null)));
}

// ================================================================== outils
const merc = (la, lo) => [(lo + 180) / 360, (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const gris = h => { const v = Math.round(rgb(h).reduce((a, x, i) => a + x * [.3, .59, .11][i], 0)).toString(16).padStart(2, "0"); return "#" + v + v + v; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// p[4] : la trace reprend ici après un vide (voir GAP dans gpx.js), on lève le crayon
const line = (c, P) => { c.beginPath(); P.forEach((p, i) => i && !p[4] ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); };
const boucler = (c, P) => P.some(p => p[4]) ? c.lineTo(P[0][0], P[0][1]) : c.closePath();

// Texte avec espacement des lettres (ls). Certains navigateurs n'ont pas canvas.letterSpacing : lettre par lettre.
function put(c, s, x, y, ls = 0) {
  if (Math.abs(ls) < .01) { c.fillText(s, x, y); return; }
  if ("letterSpacing" in c) { c.letterSpacing = ls + "px"; c.fillText(s, x, y); c.letterSpacing = "0px"; return; }
  for (const h of s) { c.fillText(h, x, y); x += c.measureText(h).width + ls; }
}
function txt(c, s, x, y, font, col, al = "left", ls = 0) {
  if (!s) return;
  c.font = font; c.fillStyle = col;
  if (ls && al !== "left") { const w = c.measureText(s).width + ls * (s.length - 1); x -= al === "right" ? w : w / 2; al = "left"; }
  c.textAlign = al; put(c, s, x, y, ls); c.textAlign = "left";
}
// Réduit le corps du texte jusqu'à ce qu'il tienne dans maxW ; renvoie le corps retenu.
function fitSize(c, s, size, min, font, maxW, ls = () => 0) {
  for (;;) { c.font = font(size); if (size <= min || c.measureText(s).width + ls(size) * Math.max(0, s.length - 1) <= maxW) return size; size -= .5; }
}
const fitTxt = (c, s, x, y, w, size, F, col, al, maxW, min = 8) => txt(c, s, x, y, `${w} ${fitSize(c, s, size, min, z => `${w} ${z}px ${F}`, maxW)}px ${F}`, col, al);

// Cadre des points dans un rectangle, en gardant les proportions
function fit(pts, x, y, w, h) {
  let a = 1e9, b = 1e9, e = -1e9, g = -1e9;
  for (const p of pts) { a = Math.min(a, p[0]); e = Math.max(e, p[0]); b = Math.min(b, p[1]); g = Math.max(g, p[1]); }
  const s = Math.min(w / (e - a || 1e-9), h / (g - b || 1e-9)), ox = x + (w - (e - a) * s) / 2 - a * s, oy = y + (h - (g - b) * s) / 2 - b * s;
  const f = p => p[4] ? [p[0] * s + ox, p[1] * s + oy, , , true] : [p[0] * s + ox, p[1] * s + oy];
  f.s = s; f.inv = (X, Y) => [(X - ox) / s, (Y - oy) / s];
  return f;
}

// Même cadre, mais le chemin ne passe pas sous le logo placé en haut à gauche : la carte descend ou glisse à droite,
// en rétrécissant le moins possible. m : air à garder (repères et numéros)
function cadrer(pts, x, y, w, h, b, m = 34) {
  const touche = f => pts.some(p => { const q = f(p); return q[0] < b[2] + m && q[1] < b[3] + m; }), f0 = fit(pts, x, y, w, h); if (!touche(f0)) return f0;
  let r = null; for (let t = 1; t <= 30; t++) for (const f of [fit(pts, x, y + t * 6, w, h - t * 6), fit(pts, x + t * 8, y, w - t * 8, h), fit(pts, x + t * 5, y + t * 4, w - t * 5, h - t * 4)]) if (!touche(f) && (!r || f.s > r.s)) r = f;
  return r || f0;
}

// Coupe un texte en lignes d'au plus maxW ; les retours à la ligne sont gardés
function lignes(c, s, font, maxW) {
  c.font = font; const out = [];
  for (const p of String(s).split("\n")) { let l = ""; for (const w of p.trim().split(/\s+/)) { const t = l ? l + " " + w : w; if (l && c.measureText(t).width > maxW) { out.push(l); l = w; } else l = t; } if (l) out.push(l); }
  return out;
}
// Citation prête à poser : corps réduit si elle est longue. null s'il n'y en a pas.
function citation(c, d, F, size, maxW, max = 3) {
  const t = String(d.quote?.text || "").trim(); if (!t) return null;
  const q = d.lang === "en" ? ["“", "”"] : ["«\u00a0", "\u00a0»"]; let L;
  for (; ; size -= .5) { L = lignes(c, q[0] + t + q[1], `500 ${size}px ${F}`, maxW); if (L.length <= max || size <= 11) break; }
  if (L.length > max + 2) d.issues.push(`La citation fait ${L.length} lignes : raccourcissez-la.`);
  const by = String(d.quote.author || "").replace(/_/g, "").trim();
  return { L, by, size, lh: size * 1.25, h: L.length * size * 1.25 + (by ? size * 1.15 : 0) };
}
// y : ligne de base de la première ligne
function poserCitation(c, q, x, y, F, col, al, maxW) {
  q.L.forEach((l, i) => txt(c, l, x, y + i * q.lh, `500 ${q.size}px ${F}`, col, al));
  if (q.by) { c.globalAlpha = .8; fitTxt(c, q.by, x, y + q.L.length * q.lh, 500, q.size * .78, F, col, al, maxW, 7); c.globalAlpha = 1; }
}
const picto = d => PICTO_IDS.includes(d.quote?.icon) ? d.quote.icon : "";

// Flèche du nord, pour les cartes tournées de `rot`
function nord(c, x, y, rot, col, F) {
  const ux = Math.sin(rot), uy = -Math.cos(rot), g = Math.atan2(-uy, -ux), q = v => [x + ux * 20 + Math.cos(v) * 10, y + uy * 20 + Math.sin(v) * 10];
  c.strokeStyle = col; c.lineWidth = 2.5; c.lineCap = "round"; c.beginPath(); c.moveTo(x - ux * 20, y - uy * 20); c.lineTo(x + ux * 20, y + uy * 20); c.moveTo(...q(g + .5)); c.lineTo(x + ux * 20, y + uy * 20); c.lineTo(...q(g - .5)); c.stroke();
  txt(c, "N", x + ux * 36, y + uy * 36 + 5, `700 14px ${F}`, col, "center");
}

// Données communes aux styles, tirées du modèle
function prepare(model, page, opts) {
  const T = TXT[model.lang] || TXT.fr;
  const num = (n, k = 0) => n.toLocaleString(T.locale, { minimumFractionDigits: k, maximumFractionDigits: k, useGrouping: true }).replace(/\u202f/g, "\u00a0");
  const d = { ...model, T, num, y0: page.y0, YB: page.YB, W: page.W, H: page.H, WF: page.WF, HF: page.HF, lg: page.lg, S: page.S, k: page.k, large: page.W > page.H, issues: [], missing: 0, tiles: 0 };
  const small = page.S < 1000;
  d.small = small;
  d.m = model.track.map(p => [...merc(p[0], p[1]), p[2], p[3]]);
  d.vides = model.track.filter(p => p[4]).map(p => p[3]);   // km où la trace s'interrompt
  const la = model.track.reduce((s, p) => s + p[0], 0) / model.track.length;
  d.kmPer = 40075.017 * Math.cos(la * Math.PI / 180);   // km par unité Mercator
  d.hasEle = d.m.some(p => p[2] != null);
  const a = d.m[0], b = d.m.at(-1);
  d.loop = Math.hypot(a[0] - b[0], a[1] - b[1]) * d.kmPer < 2 && model.totalKm > 5;
  // `apres` : au km d'un vide, le côté où la trace reprend
  d.at = (km, apres = false) => {
    let lo = 0, hi = d.m.length - 1;
    while (hi - lo > 1) { const q = (lo + hi) >> 1; (apres ? d.m[q][3] <= km : d.m[q][3] < km) ? lo = q : hi = q; }
    const p = d.m[lo], r = d.m[hi], t = clamp((km - p[3]) / (r[3] - p[3] || 1), 0, 1);
    return p.map((v, i) => v + ((r[i] ?? v) - v) * t);
  };
  // échantillonnage régulier (sur un très long chemin, au plus `max` points) puis lissage gaussien
  d.samp = (from, to, step, sig = 0, max = 5000) => {
    step = Math.max(step, (to - from) / max);
    const n = Math.max(8, Math.round((to - from) / step)), p = [];
    for (let i = 0; i <= n; i++) p.push(d.at(from + (to - from) * i / n, i === 0));
    // le lissage ne déborde pas d'un côté à l'autre d'un vide
    const vides = d.vides.filter(k => k > from && k < to).map(k => p.findIndex(q => q[3] > k)).filter(i => i > 0), bords = [0, ...vides, n + 1];
    if (!sig) return p.map((q, i) => vides.includes(i) ? [...q, true] : q);
    const r = Math.ceil(sig * 3), g = [];
    for (let i = -r; i <= r; i++) g.push(Math.exp(-i * i / 2 / sig / sig));
    return p.map((_, i) => {
      let x = 0, y = 0, s = 0, a = 0; while (bords[a + 1] <= i) a++; const rr = Math.min(r, i - bords[a], bords[a + 1] - 1 - i);
      for (let j = -rr; j <= rr; j++) { const q = p[i + j], w = g[j + r]; x += q[0] * w; y += q[1] * w; s += w; }
      return i && i === bords[a] ? [x / s, y / s, p[i][2], p[i][3], true] : [x / s, y / s, p[i][2], p[i][3]];
    });
  };
  // textes
  const plain = t => String(t || "").replace(/\s*®\s*/g, "\u00a0").trim();
  d.title = plain(model.title);
  [d.ref, ...d.rest] = d.title.split(/\s+:\s+/); d.rest = d.rest.join(" : ");
  d.names = (model.participants || "").trim();
  d.dates = (model.datesText || "").replace(/^(Du|Le|Del|El) /, t => t.toLowerCase());
  d.dist = [model.stats[0].v, model.crow].filter(Boolean).join(" ");
  d.stops = model.stops.map((s, i) => ({ ...s, n: i + 1, when: s.date, date: s.dayLabel || `${T.day} ${i + 1}`, kmTxt: `${num(s.dist, 1)} km` }));
  d.many = d.stops.some(s => s.onMap === false);   // beaucoup d'étapes : seules quelques-unes sont nommées
  d.shown = d.many ? d.stops.filter(s => s.onMap !== false) : d.stops;
  // départ sur la carte : nom vide si la case « Carte » du jour 0 est décochée
  d.zero = { name: model.start.onMap === false ? "" : model.start.name, gps: model.start.gps, km: 0, n: 0, side: model.start.side, dy: model.start.dy };
  // les étiquettes réglées à la main se placent d'abord : les autres s'écartent d'elles
  d.byHand = t => t.side === "L" || t.side === "R" || !!t.dy;
  d.handFirst = (a, get = t => t) => [...a.filter(t => d.byHand(get(t))), ...a.filter(t => !d.byHand(get(t)))];
  // légende d'une étape : date et km du jour, ou km depuis le départ quand on ne montre que quelques étapes
  // rando à la journée : « Arrivée » et ses coordonnées, sans numéro d'étape
  // « Départ », « Arrivée » : pas répétés quand c'est déjà le nom du lieu
  const sauf = (mot, nom) => mot.toLowerCase() === String(nom || "").trim().toLowerCase() ? "" : mot;
  d.debut = d.day ? [sauf(T.start, model.start.name), model.start.gps].filter(Boolean).join(", ") : T.start;
  d.info = s => d.day ? [sauf(s.both ? T.both : T.end, s.name), s.gps].filter(Boolean).join(", ") : d.many ? `km ${num(Math.round(s.km))}` : `${s.date}, ${s.kmTxt}`;
  d.bouts = d.day ? [...(d.stops[0]?.both ? [] : [{ ...d.zero, name: model.start.name, sub: d.debut }]), ...d.stops.map(s => ({ ...s, sub: d.info(s) }))] : null;
  d.join = (...t) => t.filter(Boolean).join(", ");
  // relief : charge les altitudes sous un rectangle de la feuille (transformation f), détail en px de maquette
  d.relief = async (box, unit, o = {}) => {
    const r = await loadRelief(box, unit, { maxTiles: opts.hd ? 130 : 70, onProgress: opts.onProgress, ...o });
    d.missing += r.missing; d.tiles += r.total;
    d.credit = [RELIEF.credit];
    return Object.assign(r.ele, { z: r.z });
  };
  d.under = (f, x0, y0, x1, y1, unit) => d.relief([...f.inv(x0, y0), ...f.inv(x1, y1)], unit / f.s);
  // tracé sans altitudes : on prend celles du relief
  d.fillEle = ele => { if (!d.hasEle) for (const p of d.m) p[2] = ele(p[0], p[1]) ?? 0; };
  return d;
}

const photoOf = (c, d, area, track, taken) => {
  if (!d.photo?.img) return null;
  const hit = (x0, y0, x1, y1) => track.some(p => p[0] > x0 - 14 && p[0] < x1 + 14 && p[1] > y0 - 14 && p[1] < y1 + 14);
  c.save(); c.translate(44, 44);
  const mv = b => [b[0] - 44, b[1] - 44, b[2] - 44, b[3] - 44];
  if (d.mono && "filter" in c) c.filter = "grayscale(1)";
  const r = drawPhoto(c, d.photo, track.map(p => [p[0] - 44, p[1] - 44]), [], {
    taken: taken.map(mv), overlap: (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
    hitsTrack: (x0, y0, x1, y1) => hit(x0 + 44, y0 + 44, x1 + 44, y1 + 44),
  }, d.k, area);
  c.restore();
  return r;
};

// ================================================================== 1. LA FRONTIÈRE
const DUOS = { bleu: ["#1F2FBF", "#FF9DB5"], rouge: ["#BF1F0C", "#C9E8F6"], vert: ["#0B5240", "#D8B9FF"], noir: ["#17150F", "#FFD21F"], mono: ["#17150F", "#DEDEDA"] };
async function frontiere(c, d, duo) {
  const { W, H, T, WF, lg } = d, [A, B] = DUOS[duo] || duo.split("-"), F = '"Archivo"', M = 44, GP = 22;   // duo proposé, ou « #gauche-#droite » choisi librement
  const NUM = [A, B].find(v => contraste(v, "#FFFFFF") >= 4) || "#17150F";   // numéros dans les pastilles blanches
  if (contraste(A, B) < DUO_MIN) d.issues.push("Les deux couleurs de la frontière se ressemblent : les noms seront difficiles à lire.");
  const big = S => `900 extra-condensed ${S}px ${F}`;
  const raw = d.samp(0, d.totalKm, .15, 2, 3500).map(p => p.slice(0, 4)), a0 = raw[0], a1 = raw.at(-1);
  // tracé couché : la frontière va d'un bord à l'autre et sépare le haut du bas (nord en haut) ; ou bien, au choix,
  // on tourne la carte pour que le chemin descende la feuille (flèche du nord à l'appui)
  let rot = 0;
  const an = d.loop ? 0 : Math.atan2(a1[0] - a0[0], a1[1] - a0[1]), turn = Math.abs(an) > Math.PI / 5 && Math.abs(an) < Math.PI * .8;
  if (turn && !d.north) rot = an;
  if (!rot && !d.loop && Math.abs(a1[0] - a0[0]) > Math.abs(a1[1] - a0[1])) return { ...frontiereCouchee(c, d, A, B, NUM, raw), turn, sides: ["Haut", "Bas"] };
  const cs = Math.cos(rot), sn = Math.sin(rot), R = p => [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs, p[2], p[3]];
  const P0 = raw.map(R), box = d.loop ? d.large ? [W * .24, 80, W * .52, H - 230] : [W * .22, 130, W * .56, H - 370] : [W * .27, 90, W * .46, H - 240];
  // le bas du chemin reste à gauche du logo
  if (!d.loop) { const b = fit(P0, ...box), xb = b(P0[0][1] < P0.at(-1)[1] ? P0.at(-1) : P0[0])[0]; box[0] -= clamp(xb - lg.x + 34, 0, W * .14); }
  const f = fit(P0, ...box), P = P0.map(f);
  c.fillStyle = B; c.fillRect(0, d.y0, WF, H - d.y0); c.fillStyle = A;
  const n = P[0][1] < P.at(-1)[1] ? P : [...P].reverse(), xe = n.at(-1)[0], all = d.loop ? [...P, P[0]] : [[n[0][0], d.y0], ...n, [xe, H]];
  if (d.loop) line(c, P); else line(c, [[0, d.y0], ...all, [0, H]]);
  c.closePath(); c.fill();
  // bords gauche et droit de la frontière, ligne par ligne
  const HH = Math.ceil(H), mn = new Float64Array(HH).fill(1e9), mx = new Float64Array(HH).fill(-1e9);
  for (let i = 1; i < all.length; i++) {
    const [a, b] = [all[i - 1], all[i]], q = Math.ceil(Math.abs(b[1] - a[1])) + 1;
    for (let k = 0; k <= q; k++) { const y = Math.round(a[1] + (b[1] - a[1]) * k / q), x = a[0] + (b[0] - a[0]) * k / q; if (y >= 0 && y < HH) { mn[y] = Math.min(mn[y], x); mx[y] = Math.max(mx[y], x); } }
  }
  const pos = t => ({ ...t, p: f(R(d.at(t.km))) });
  const items = [d.zero, ...d.shown].slice(d.loop ? 1 : 0).map(pos);
  const apT = P.reduce((a, b) => b[1] < a[1] ? b : a), apB = P.reduce((a, b) => b[1] > a[1] ? b : a);
  // cherche une place pour un nom à partir de y0 ; S = corps du texte
  const lay = (name, side, y0, S) => {
    const L = S * .85, words = name.toUpperCase().split(/(?<=-)| /); c.font = big(S);
    for (let q = 1; q <= Math.min(3, words.length); q++) {
      const h = 30 + q * L, y1 = Math.round(y0), y2 = Math.round(y0 + h);
      if (y1 < 24 || y2 > H - 24) return null;
      let e = side === "L" ? 1e9 : -1e9;
      for (let y = y1 - 6; y <= y2 + 6; y++) if (y >= 0 && y < HH) e = side === "L" ? Math.min(e, mn[y]) : Math.max(e, mx[y]);
      if (d.loop) for (const g of [apT, apB]) if (g === apT ? y1 < apT[1] : y2 > apB[1]) e = side === "L" ? Math.min(e, g[0]) : Math.max(e, g[0]);   // au-dessus ou en dessous de la boucle
      const av = side === "L" ? e - GP - M : W - M - e - GP, li = [];
      if (d.day) { c.font = `600 14px ${F}`; if (Math.max(c.measureText(d.debut).width, c.measureText(d.info(d.stops[0])).width) > av) return null; c.font = big(S); } let cur = "", bad = false;
      for (const w of words) {
        const t = cur + (cur && !cur.endsWith("-") ? " " : "") + w;
        if (c.measureText(t).width <= av) cur = t; else { if (cur) li.push(cur); cur = w; if (c.measureText(w).width > av) bad = true; }
      }
      li.push(cur);
      if (!bad && li.length <= q) return { li, e, h: 30 + li.length * L, y0, S, L, side };
    }
    return null;
  };
  // pied de page à gauche ; à droite, au-dessus du logo, quand le chemin descend trop à gauche
  const fs = d.loop || xe > W * .42 ? "L" : "R", used = { L: [], R: [] }, Z = fs === "L" ? H - 30 : lg.y - 26, YN = fs === "L" ? lg.y - 58 : H - 84;   // dernière ligne du pied ; flèche du nord
  used.R.push([lg.y - 6, H]); used[fs].push([Z - 74, H]);
  if (rot) used[fs === "L" ? "R" : "L"].push([YN - 50, YN + 44]);
  const free = (sd, r) => !used[sd].some(u => r.y0 < u[1] + 14 && r.y0 + r.h > u[0] - 14), out = [], fail = [];
  if (d.loop) {
    // chaque étape du côté où elle se trouve (ou du côté choisi), dans l'ordre vertical, puis on écarte ce qui se touche
    const place = hand => { for (const sd of ["L", "R"]) {
      const g = items.filter(t => { if (hand && (t.side === "L" || t.side === "R")) return t.side === sd; const y = clamp(Math.round(t.p[1]), 0, HH - 1); return (Math.abs(t.p[0] - mn[y]) <= Math.abs(t.p[0] - mx[y])) === (sd === "L"); }).sort((a, b) => a.p[1] + dyOf(a) - b.p[1] - dyOf(b));
      let best = null;
      for (const S of [66, 58, 50, 44, 38, 32, 26]) {
        let ys = g.map(t => t.p[1] - S * .8 + dyOf(t)), ok = null;
        for (let it = 0; it < 60; it++) {
          const rs = g.map((t, i) => { for (let q = 0; q <= 260; q += 6) for (const s of [1, -1]) { const r = lay(t.name, sd, ys[i] + q * s, S); if (r && !used[sd].some(u => r.y0 + r.h > u[0] - 14)) return r; } return null; });
          if (rs.some(r => !r)) break;
          ys = rs.map(r => r.y0); let mv = false;
          for (let i = 1; i < rs.length; i++) { const o = rs[i - 1].y0 + rs[i - 1].h + 20 - rs[i].y0; if (o > .5) { ys[i - 1] -= o / 2 + .5; ys[i] += o / 2 + .5; mv = true; } }
          if (!mv) { ok = rs; break; }
        }
        if (ok) { best = ok; break; }
      }
      if (!best) { fail.push(...g); continue; }
      g.forEach((t, i) => out.push([t, best[i]]));
    } };
    let dyOf = t => t.dy || 0;
    place(true);
    if (fail.length && items.some(d.byHand)) {   // réglages impossibles à tenir : placement automatique, et on le dit
      out.length = fail.length = 0; dyOf = () => 0; place(false);
      d.issues.push("Les côtés ou décalages choisis ne laissent pas assez de place aux noms : placement automatique.");
    }
  } else {
    let last = "R";
    const seek = (t, sides, dys, max) => {
      let b = null;
      for (const S of [66, 56, 46, 38, 30].filter(v => v <= max)) {
        if (S < 38 && b) break;
        for (const sd of sides) for (const dy of dys) {
          const r = lay(t.name, sd, t.p[1] - S * .8 + dy, S);
          if (!r || !free(sd, r)) continue;
          const co = Math.abs(dy) + (sd === last ? 30 : 0) + r.li.length * 12 + Math.abs(r.e - t.p[0]) * .45 + (66 - S) * 3;
          if (!b || co < b.co) b = { ...r, co };
        }
      }
      return b;
    };
    const auto = Array.from({ length: 96 }, (_, i) => -190 + i * 4);
    // tous les noms doivent tenir : s'il en manque un, on recommence avec des lettres moins grandes
    const u0 = { L: [...used.L], R: [...used.R] }, i0 = d.issues.length, essais = [];
    const essai = max => { out.length = fail.length = 0; d.issues.length = i0; used.L = [...u0.L]; used.R = [...u0.R]; last = "R"; for (const t of d.handFirst(items)) {
      if (!t.name) continue;
      const side = t.side === "L" || t.side === "R" ? [t.side] : ["L", "R"];
      let b = seek(t, side, t.dy ? [t.dy] : auto, max);
      if (!b && d.byHand(t)) {
        b = seek(t, ["L", "R"], auto, max);
        if (b) d.issues.push(`« ${t.name} » ne tient pas à la place choisie : placement automatique. Essayez l'autre côté ou un autre décalage.`);
      }
      if (!b) { fail.push(t); continue; }
      last = b.side; used[b.side].push([b.y0, b.y0 + b.h]); out.push([t, b]);
    } essais.push([fail.length, max]); return !fail.length; };
    if (![66, 56, 46, 38].some(essai)) essai(essais.reduce((a, b) => b[0] < a[0] ? b : a)[1]);
  }
  for (const [t, b] of out) {
    const L = b.side === "L", x = L ? b.e - GP : b.e + GP, co = d.loop ? A : L ? B : A, al = L ? "right" : "left";
    txt(c, t.n ? d.info(t) : d.debut, x, b.y0 + 13, `600 14px ${F}`, co, al);
    b.li.forEach((s, i) => txt(c, s, x, b.y0 + 28 + (i + 1) * b.L - 4, big(b.S), co, al));
  }
  if (fail.length) d.issues.push(`Pas assez de place pour ${fail.map(t => `« ${t.name} »`).join(", ")} : retirez un nom (case « Carte » dans Étapes) ou raccourcissez-le.`);
  // repères sur la frontière
  c.textBaseline = "middle";
  for (const s of d.many ? d.stops.filter(s => s.onMap === false) : []) { c.fillStyle = "#fff"; c.beginPath(); c.arc(...pos(s).p, 4, 0, 7); c.fill(); }
  for (const t of items) {
    const no = t.n && !d.day, r = no ? 12 : 9; c.fillStyle = "#fff"; c.beginPath(); c.arc(...t.p, r, 0, 7); c.fill();
    if (no) txt(c, `${t.n}`, t.p[0], t.p[1] + 1, `700 13px ${F}`, NUM, "center");
  }
  c.textBaseline = "alphabetic";
  const fc = d.loop ? A : fs === "L" ? B : A, fx = fs === "L" ? M : W - M, al = fs === "L" ? "left" : "right";
  const room = d.loop ? W * .5 : Math.max(240, (fs === "L" ? Math.min(...mn.slice(HH - 130)) - M : W - M - Math.max(...mx.slice(HH - 130))) - 20);
  fitTxt(c, d.title, fx, Z - 47, 700, 19, F, fc, al, room); fitTxt(c, d.names, fx, Z - 23, 400, 18, F, fc, al, room); fitTxt(c, d.join(d.dates, d.dist), fx, Z, 400, 18, F, fc, al, room);
  if (rot) {   // flèche du nord
    nord(c, fs === "L" ? W - 70 : 70, YN, rot, d.loop || fs === "L" ? A : B, F);
  }
  return { turn, sides: d.loop ? ["Dedans", "Autour"] : ["Gauche", "Droite"], sign: [fx, H - 18, fc, al] };
}

// Chemin plus large que haut, nord en haut : une couleur au-dessus (A), l'autre en dessous (B).
// Chaque nom est tenu par un trait vertical, au-dessus ou en dessous du chemin.
function frontiereCouchee(c, d, A, B, NUM, raw) {
  const { W, H, T, WF, lg } = d, F = '"Archivo"', M = 44, GP = 24, big = S => `900 extra-condensed ${S}px ${F}`, FOOT = Math.max(108, H - lg.y + 14);
  const f = fit(raw, W * .075, H * .24, W * .85, H * .5), P = raw.map(f), n = P[0][0] < P.at(-1)[0] ? P : [...P].reverse();
  const all = [[0, n[0][1]], ...n, [WF, n.at(-1)[1]]];
  c.fillStyle = B; c.fillRect(0, d.y0, WF, H - d.y0); c.fillStyle = A; line(c, [[0, d.y0], ...all, [WF, d.y0]]); c.closePath(); c.fill();
  // bords haut et bas de la frontière, colonne par colonne
  const WW = Math.ceil(WF), mn = new Float64Array(WW).fill(1e9), mx = new Float64Array(WW).fill(-1e9);
  for (let i = 1; i < all.length; i++) {
    const [a, b] = [all[i - 1], all[i]], q = Math.ceil(Math.abs(b[0] - a[0])) + 1;
    for (let k = 0; k <= q; k++) { const x = Math.round(a[0] + (b[0] - a[0]) * k / q), y = a[1] + (b[1] - a[1]) * k / q; if (x >= 0 && x < WW) { mn[x] = Math.min(mn[x], y); mx[x] = Math.max(mx[x], y); } }
  }
  const items = [d.zero, ...d.shown].map(t => ({ ...t, p: f(d.at(t.km)) })).filter(t => t.name || t.n);
  const info = t => t.n ? d.info(t) : d.debut;
  // coupe un nom en q lignes au plus, la plus longue étant la plus courte possible
  const couper = (name, q) => {
    const w = name.toUpperCase().split(/(?<=-)| /), sp = a => a.reduce((s, x) => s + (s && !s.endsWith("-") ? " " : "") + x, "");
    let best = null;
    for (let m = 0; m < 1 << Math.min(w.length - 1, 8); m++) {
      const li = [[w[0]]]; for (let i = 1; i < w.length; i++) if (m >> (i - 1) & 1) li.push([w[i]]); else li.at(-1).push(w[i]);
      if (li.length !== q) continue;
      const l = li.map(sp), W_ = Math.max(...l.map(x => c.measureText(x).width)); if (!best || W_ < best.w) best = { li: l, w: W_ };
    }
    return best;
  };
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const pose = (S, auto) => {
    const L = S * .85, used = [[0, H - FOOT, W, H], ...items.map(t => [t.p[0] - 14, t.p[1] - 14, t.p[0] + 14, t.p[1] + 14])], out = [], fail = []; let last = "D";
    const ordre = [...items].sort((a, b) => a.p[0] - b.p[0]);
    for (const t of auto ? ordre : d.handFirst(ordre)) {
      const [px, py] = t.p, own = [px - 14, py - 14, px + 14, py + 14]; let b = null;
      // réglages d'Étapes : gauche ou droite = côté du trait ; décalage négatif = au-dessus, positif = en dessous
      const cotes = !auto && t.side === "L" ? [-1] : !auto && t.side === "R" ? [1] : [1, -1], dy = auto ? 0 : t.dy || 0;
      for (let q = 1; q <= 3; q++) {
        c.font = big(S); const r = couper(t.name, q); if (!r) break;
        c.font = `600 14px ${F}`; const w = Math.max(r.w, c.measureText(info(t)).width), h = 28 + q * L;
        for (const sd of cotes) {
          const x0 = sd > 0 ? px - 1.5 : px - 11 - w, x1 = sd > 0 ? px + 11 + w : px + 1.5; if (x0 < 24 || x1 > W - 24) continue;
          let hi = 1e9, lo = -1e9; for (let x = Math.floor(x0 - 6); x <= x1 + 6; x++) if (x >= 0 && x < WW) { hi = Math.min(hi, mn[x]); lo = Math.max(lo, mx[x]); }
          for (const v of dy ? [dy < 0 ? "U" : "D"] : ["U", "D"]) for (let g = Math.abs(dy); g <= (dy ? Math.abs(dy) : 420); g += 10) {
            const y0 = v === "U" ? hi - GP - g - h : lo + GP + g, y1 = y0 + h;
            if (y0 < 28 || y1 > H - FOOT - 10) break;
            const box = [x0 - 9, y0 - 7, x1 + 9, y1 + 7], tr = v === "U" ? [px - 7, y0, px + 7, py] : [px - 7, py, px + 7, y1];
            if (used.some(u => (u[0] !== own[0] || u[1] !== own[1]) && (hit(box, u) || hit(tr, u)))) continue;
            const long = v === "U" ? py - y1 : y0 - py, coupe = v === "U" ? py - mn[clamp(Math.round(px), 0, WW - 1)] : mx[clamp(Math.round(px), 0, WW - 1)] - py;
            const co = long + (coupe > 8 ? 60 : 0) + (v === last ? 25 : 0) + [0, 0, 14, 45][q] + (sd < 0 ? 6 : 0);
            if (!b || co < b.co) b = { co, v, sd, x: sd > 0 ? px + 10 : px - 10, y0, y1, li: r.li, S, L, box, tr };
            break;
          }
        }
      }
      if (!b) { fail.push(t); continue; }
      last = b.v; used.push(b.box, b.tr); out.push([t, b]);
    }
    return { out, fail };
  };
  let r = null;
  const essai = auto => { for (const S of [64, 58, 52, 46, 40, 35, 30, 26, 22]) { const e = pose(S, auto); if (!r || e.fail.length < r.fail.length) r = e; if (!e.fail.length) return; } };
  essai(false);
  if (r.fail.length && items.some(d.byHand)) { const q = r; r = null; essai(true); if (r.fail.length < q.fail.length) d.issues.push("Les côtés ou décalages choisis ne laissent pas assez de place aux noms : placement automatique."); else r = q; }
  for (const [t, b] of r.out) {
    const co = b.v === "U" ? B : A, al = b.sd > 0 ? "left" : "right";
    c.strokeStyle = co; c.lineWidth = 2; c.beginPath(); c.moveTo(t.p[0], t.p[1]); c.lineTo(t.p[0], b.v === "U" ? b.y0 : b.y1); c.stroke();
    txt(c, info(t), b.x, b.y0 + 12, `600 14px ${F}`, co, al);
    b.li.forEach((s, i) => txt(c, s, b.x, b.y0 + 26 + (i + 1) * b.L - 4, big(b.S), co, al));
  }
  if (r.fail.length) d.issues.push(`Pas assez de place pour ${r.fail.map(t => `« ${t.name} »`).join(", ")} : retirez un nom (case « Carte » dans Étapes) ou raccourcissez-le.`);
  c.textBaseline = "middle"; c.fillStyle = "#fff";
  if (d.many) for (const s of d.stops.filter(s => s.onMap === false)) { c.beginPath(); c.arc(...f(d.at(s.km)), 4, 0, 7); c.fill(); }
  for (const t of items) { c.fillStyle = "#fff"; c.beginPath(); c.arc(...t.p, t.n && !d.day ? 12 : 9, 0, 7); c.fill(); if (t.n && !d.day) txt(c, `${t.n}`, t.p[0], t.p[1] + 1, `700 13px ${F}`, NUM, "center"); }
  c.textBaseline = "alphabetic";
  const LF = lg.x - M - 30; fitTxt(c, d.title, M, H - 77, 700, 19, F, A, "left", LF); fitTxt(c, d.names, M, H - 53, 400, 18, F, A, "left", LF); fitTxt(c, d.join(d.dates, d.dist), M, H - 30, 400, 18, F, A, "left", LF);
  return { sign: [M, H - 18, A, "left"] };
}

// ================================================================== 2. ÉCRIT À PIED : sur chaque ligne du cahier, le vrai tracé de la journée
async function cahier(c, d, choice) {
  const { W, H, T, WF, HF, lg } = d, F = '"Schibsted Grotesk"', duo = STYLES.cahier.colors[choice]?.c || [choice], INK = d.mono ? "#2b2b2b" : duo[0], RED = d.mono ? "#111111" : duo[1] || duo[0], TX = "#1A1A2A", n = d.stops.length;
  c.fillStyle = "#FDFDFB"; c.fillRect(0, 0, WF, HF);
  const HEAD = Math.min(178, H * .15), FOOT = 124, RH = H - HEAD - FOOT;   // hauteurs du titre et des mentions du bas
  // colonne des noms : juste la largeur qu'il faut
  let tw = d.small ? 190 : 215; if (!d.day) { c.font = `600 15.5px ${F}`; const a = Math.max(...d.stops.map(s => c.measureText(s.name).width)); c.font = `400 12.5px ${F}`; tw = clamp(Math.max(a, ...d.stops.map(s => c.measureText(`${s.date}, ${s.kmTxt}`).width)) + 28, 130, tw); }
  // encombrement de chaque étape, tournée de 0 à 180°, pour choisir les colonnes qui donnent les plus grands tracés
  const tours = d.stops.filter(s => s.km - s.prevKm > .3).map(s => { const R = d.samp(s.prevKm, s.km, (s.km - s.prevKm) / 60); return Array.from({ length: 18 }, (_, g) => { const cs = Math.cos(g * Math.PI / 18), sn = Math.sin(g * Math.PI / 18), x = R.map(p => p[0] * cs - p[1] * sn), y = R.map(p => p[0] * sn + p[1] * cs); return [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)]; }); });
  // une ligne par jour ; quand il y a beaucoup de jours, plusieurs colonnes, pour que les tracés restent grands
  let best = null;
  for (let co = 1; co <= 4; co++) { const ro = Math.ceil(n / co), h = RH / ro, w = W / co - tw - 62; if (w < 60) break; const v = tours.reduce((a, t) => a + Math.max(...t.map(q => Math.min(w / (q[0] || 1e-9), h * .9 / (q[1] || 1e-9)))), 0); if (!best || v > best.v * 1.08) best = { v, co, ro, h }; }
  const { co, ro } = best, rh = best.h, cw = W / co, G = clamp(rh / Math.max(1, Math.round(rh / 50)), 18, 60), u = G / 4;
  const y0 = HEAD, q0 = y0 % u;
  c.lineWidth = G < 24 ? .45 : .7; c.strokeStyle = "rgba(120,150,215,.42)"; c.beginPath();
  for (let y = q0; y < HF; y += u) { c.moveTo(0, y); c.lineTo(WF, y); } c.stroke();
  c.strokeStyle = "rgba(120,110,190,.5)"; c.beginPath();
  for (let x = tw % G; x < WF; x += G) { c.moveTo(x, 0); c.lineTo(x, HF); }
  for (let y = y0 % G; y < HF; y += G) { c.moveTo(0, y); c.lineTo(WF, y); } c.stroke();
  c.strokeStyle = "#E2566E"; c.lineWidth = 1.6; c.beginPath();
  for (let i = 0; i < co; i++) { c.moveTo(i * cw + tw, i ? HEAD : 0); c.lineTo(i * cw + tw, i ? H - FOOT + 10 : HF); } c.stroke();
  c.lineCap = c.lineJoin = "round";
  d.stops.forEach((s, i) => {
    const X = Math.floor(i / ro) * cw, Y = y0 + (i % ro) * rh, mg = X + tw, bw = cw - tw - 62, bh = rh * .9, cy = Y + rh / 2, x0 = mg + 20;
    if (s.km - s.prevKm > .3) {
      // forme exacte du tracé, sans déformation : la carte est seulement tournée (jamais retournée), dans le sens où elle est la plus grande
      const R = d.samp(s.prevKm, s.km, .02, 1.2, 4000), dec = R.filter((_, q) => q % 6 === 0 || q === R.length - 1); let b = null;
      for (let g = 0; g < 180; g += 2) {
        const cs = Math.cos(g * Math.PI / 180), sn = Math.sin(g * Math.PI / 180); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
        for (const p of dec) { const x = p[0] * cs - p[1] * sn, y = p[0] * sn + p[1] * cs; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
        const k = Math.min(bw / (a1 - a0 || 1e-9), bh / (b1 - b0 || 1e-9)); if (!b || k > b.k) b = { k, cs, sn };
      }
      const e = R.at(-1), dx = (e[0] - R[0][0]) * b.cs - (e[1] - R[0][1]) * b.sn; if (dx < 0) { b.cs = -b.cs; b.sn = -b.sn; }   // on lit de gauche à droite
      const f = fit(R.map(p => [p[0] * b.cs - p[1] * b.sn, p[0] * b.sn + p[1] * b.cs]), x0, cy - bh / 2, bw, bh), Q0 = R.map(p => f([p[0] * b.cs - p[1] * b.sn, p[0] * b.sn + p[1] * b.cs])), vide = q => R[q][4];
      const lo = Math.min(...Q0.map(p => p[0])) - x0, Q = Q0.map(p => [p[0] - lo, p[1]]);   // calé contre la marge
      const pen = clamp(.5 + rh / 170, .5, 1.5); c.strokeStyle = INK;
      for (let q = 1; q < Q.length; q++) { if (vide(q)) continue; const a = Q[q - 1], z = Q[q], t = Math.atan2(z[1] - a[1], z[0] - a[0]); c.lineWidth = (1.5 + 1.7 * Math.abs(Math.sin(t - .6)) ** 1.4) * pen; c.beginPath(); c.moveTo(...a); c.lineTo(...z); c.stroke(); }
      const rd = clamp(rh * .05, 2, 6); c.fillStyle = RED; c.beginPath(); c.arc(...Q[0], rd, 0, 7); c.fill();
      c.fillStyle = "#FDFDFB"; c.strokeStyle = RED; c.lineWidth = rd * .5; c.beginPath(); c.arc(...Q.at(-1), rd, 0, 7); c.fill(); c.stroke();
    }
    const f = z => `600 ${z}px ${F}`, xt = mg - 12, wt = tw - 26;
    if (d.day) d.bouts.forEach((b, j) => {   // rando à la journée : départ et arrivée, avec leurs coordonnées
      const y = cy + (j - (d.bouts.length - 1) / 2) * 74; txt(c, b.name, xt, y - 8, f(fitSize(c, b.name, 17, 9, f, wt)), TX, "right");
      const mot = b.both ? T.both : j ? T.end : T.start, r = mot === b.name ? 0 : 16;
      if (r) fitTxt(c, mot, xt, y + 9, 400, 12.5, F, TX, "right", wt); fitTxt(c, b.gps || "", xt, y + 9 + r, 400, 12.5, F, TX, "right", wt);
    });
    else if (rh >= 32) {
      txt(c, s.name, xt, cy - 2, f(fitSize(c, s.name, 15.5, 9, f, wt)), TX, "right");
      fitTxt(c, `${s.date}, ${s.kmTxt}`, xt, cy + 14, 400, 12.5, F, TX, "right", wt);
    } else {   // lignes serrées : nom et km sur la même ligne
      const z = Math.min(12.5, rh * .72), km = `${d.num(s.dist, 0)} km`; c.font = `400 ${z}px ${F}`; const wk = c.measureText("000 km").width + 6;
      txt(c, km, xt, cy + z * .35, `400 ${z}px ${F}`, TX, "right");
      txt(c, s.name, xt - wk, cy + z * .35, f(fitSize(c, s.name, z, 6, f, wt - wk)), TX, "right");
    }
  });
  if (rh < 20) d.issues.push(`${n} jours sur une page : les tracés sont petits. Un format plus grand les rendra plus lisibles.`);
  const x0 = tw + 24, RW = W - x0 - 40, zt = fitSize(c, T.foot, HEAD * .59, 34, z => `800 ${z}px ${F}`, RW);
  txt(c, T.foot, x0 - 6, HEAD * .5 + zt * .36, `800 ${zt}px ${F}`, RED, "left", -zt * .03);
  const y = H - 82, XF = lg.x - x0 < W * .42 ? 24 : x0, RF = lg.x - XF - 24, who = d.join(d.names ? `${T.by} ${d.names}` : "", d.dates);
  if (who) fitTxt(c, who + ".", XF, y, 700, 27, F, RED, "left", RF);
  fitTxt(c, d.join(d.title, d.dist), XF, y + 28, 400, 17, F, TX, "left", RF);
  fitTxt(c, d.direct ? d.day ? "" : T.linesDirect : d.day ? T.lineDay : T.lines, XF, y + 51, 400, 17, F, TX, "left", RF);
  return { sign: [x0, H - 17, TX, "left"] };
}

// Noms des étapes sur la carte, sans chevaucher le chemin ni les autres noms (minimaliste, mosaïque).
// it : [{ s : étape, p : point }] ; halo : couleur sous les lettres ; r : rayon des repères ; pris : places déjà occupées
function poserNoms(c, d, it, P, { S, F, INK, halo, bas, r, fond = false, evite = [], gras = 600 }) {
  const { W } = d, pris = it.map(({ p }) => [p[0] - r - 2, p[1] - r - 2, 2 * r + 4, 2 * r + 4]).concat(evite.map(b => [b[0], b[1], b[2] - b[0], b[3] - b[1]])), R0 = r + 13;
  const libre = (x, y, w, h) => { if (x < 30 || x + w > W - 30 || y < 40 || y + h > bas - 10) return -1; for (const b of pris) if (x < b[0] + b[2] + 8 && b[0] < x + w + 8 && y < b[1] + b[3] + 3 && b[1] < y + h + 3) return -1; let m = 99; for (const t of P) { const dx = Math.max(x - t[0], 0, t[0] - x - w), dy = Math.max(y - t[1], 0, t[1] - y - h); if (dx < m && dy < m) m = Math.min(m, Math.hypot(dx, dy)); } return m < 11 ? -1 : m; };
  d.handFirst(it, o => o.s).forEach(({ s, p }) => {
    if (!s.name) return;
    const sub = d.day ? s.gps || "" : "", zs = S * .72, h = S + (sub ? zs * 1.25 : 0);
    c.font = `400 ${zs}px ${F}`; const ws = sub ? c.measureText(sub).width : 0;
    c.font = `${gras} ${S}px ${F}`; const w = Math.max(ws, c.measureText(s.name).width); let b = null;
    // côté et décalage choisis dans Étapes ; sinon, la place libre la plus proche
    const cotes = s.side === "L" ? [-1] : s.side === "R" ? [1] : [1, -1];
    const lieux = R => s.dy ? cotes.map(sd => [sd, sd * R, s.dy, 0]) : cotes.flatMap(sd => [0, -.35, .35, -.7, .7, -1, 1].map(v => [sd, sd * R * Math.sqrt(1 - v * v * .98), v * R, Math.abs(v)]));
    for (let R = R0; R <= R0 + 148 && !b; R += 6) for (const [sd, dx, dy, v] of lieux(R)) { const cx = p[0] + dx, y = p[1] + dy - h / 2, x = sd > 0 ? cx : cx - w, l = libre(x, y, w, h); if (l < 0) continue; const q = v * 10 - Math.min(l, 20) * .2; if (!b || q < b.q) b = { x, y, q, sd, R: Math.max(R, Math.abs(s.dy || 0)) }; }
    if (!b && d.byHand(s)) {   // aucune place libre : le choix de la personne l'emporte, et on le signale
      const sd = cotes[0], x = clamp(sd > 0 ? p[0] + R0 : p[0] - R0 - w, 30, W - 30 - w), y = clamp(p[1] + (s.dy || 0) - h / 2, 40, bas - 10 - h);
      b = { x, y, sd, R: Math.abs(s.dy || 0) }; d.issues.push(`Le nom « ${s.name} » touche le chemin, un autre nom ou le bord : essayez l'autre côté ou un autre décalage dans Étapes.`);
    }
    if (!b) { d.issues.push(`Pas de place libre pour « ${s.name} » : décochez « Carte » pour une étape voisine, ou raccourcissez le nom.`); return; }
    pris.push([b.x, b.y, w, h]);
    if (b.R > R0 + 22) { const ex = b.sd > 0 ? b.x - 5 : b.x + w + 5, ey = b.y + h / 2, a = Math.atan2(ey - p[1], ex - p[0]); for (const [col, l] of fond ? [[INK, 1.3]] : [[halo, 4], [INK, 1.5]]) { c.strokeStyle = col; c.lineWidth = l; c.beginPath(); c.moveTo(p[0] + Math.cos(a) * (r + 4), p[1] + Math.sin(a) * (r + 4)); c.lineTo(ex, ey); c.stroke(); } }
    const xt = b.sd > 0 ? b.x : b.x + w, al = b.sd > 0 ? "left" : "right", ecrire = (t, y, font) => {
      if (!fond) { c.font = font; c.textAlign = al; c.lineJoin = "round"; c.strokeStyle = halo; c.lineWidth = 6; c.strokeText(t, xt, y); c.textAlign = "left"; }
      txt(c, t, xt, y, font, INK, al);
    };
    if (fond) { c.fillStyle = halo; c.globalAlpha = .85; c.fillRect(b.x - 4, b.y - 1, w + 8, h + 3); c.globalAlpha = 1; }
    ecrire(s.name, b.y + S * .84, `${gras} ${S}px ${F}`); if (sub) ecrire(sub, b.y + S + zs * .95, `400 ${zs}px ${F}`);
  });
  return pris;
}

// ================================================================== 3. LA MOSAÏQUE : la carte en triangles, la trace d'une seule couleur
const TONS = {
  vert: [["#0D3B3A", "#16504A", "#22675A", "#377F6B", "#57997E", "#7FB396", "#AACCB0", "#D2E3CC", "#F1F5E6"], "#FF4A1C", "#0D3B3A"],
  bleu: [["#131B4D", "#1D2B6B", "#2B4089", "#4059A5", "#5F78BC", "#869ACE", "#AFBDDF", "#D5DDEE", "#F3F5FA"], "#FFC21A", "#131B4D"],
  terre: [["#4A1D2B", "#692C35", "#8A4040", "#A9594B", "#C3775C", "#D79877", "#E6B99A", "#F1D8C2", "#FBF2E7"], "#1238D6", "#4A1D2B"],
  mono: [["#808080", "#8E8E8E", "#9C9C9C", "#AAAAAA", "#B8B8B8", "#C6C6C6", "#D4D4D4", "#E4E4E4", "#F7F7F5"], "#0A0A0A", "#141414"],
};
// couleur libre : le relief prend la teinte choisie, la trace prend la couleur vive la plus éloignée
const vive = (h, L) => { const t = hsl(h)[0]; return L.map(v => [Math.abs(((hsl(v)[0] - t + 1.5) % 1) - .5), v]).sort((a, b) => b[0] - a[0])[0][1]; };
const tonLibre = h => { const [t, s] = hsl(h); const P = [.15, .23, .32, .42, .53, .65, .77, .87, .965].map((l, i) => hex(t, s * (1 - i * .06), l)); return [P, vive(h, ["#FF4A1C", "#FFC21A", "#1238D6"]), P[0]]; };
async function mosaique(c, d, ton) {
  const { W, H, T, WF, lg } = d, [P, TR, INK] = TONS[ton] || tonLibre(ton), F = '"Familjen Grotesk"', L = d.bouts || d.shown, n = L.length;
  // liste des étapes : le bas de la dernière colonne reste libre pour le logo
  let cols = d.day ? 3 : d.large ? d.small ? 4 : 6 : d.small ? 3 : n > 12 ? 5 : 4, rws = Math.ceil(n / cols); const vide = Math.ceil((lg.h + 10) / 46);
  for (let t = 0; n - (cols - 1) * rws > rws - vide; t++) if (t || (W - 96) / (cols + 1) < lg.w + 6) rws++; else { cols++; rws = Math.max(1, Math.ceil(n / cols)); }
  const BH = 110 + Math.max(rws, 1) * 46, MH = H - BH;
  c.fillStyle = P[8]; c.fillRect(0, 0, WF, H);
  const P0 = d.samp(0, d.totalKm, .05, 1.5, 9000), f = fit(P0, W * .107, 58, W * .786, MH - 112), S = P0.map(f);
  const nx = d.large ? Math.round(36 * W / d.S) : 36, s = WF / nx, ny = Math.ceil(MH / s), E = [];
  const ele = await d.under(f, -s * 2, -s * 2, WF + s * 2, MH + s * 2, s * .3);
  // altitude aux nœuds, moyennée sur la maille
  for (let j = -1; j <= ny + 1; j++) for (let i = -1; i <= nx + 1; i++) { let a = 0, w = 0; for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const e = ele(...f.inv((i + p * .3) * s, (j + q * .3) * s)); if (e != null) { a += Math.max(e, -20); w++; } } E.push(w ? a / w : null); }
  const e = (i, j) => E[(j + 1) * (nx + 3) + i + 1], px = d.kmPer * 1000 / f.s * s, tri = [];   // px : mètres par maille
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; tri.push(...((i + j) % 2 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]])); }
  const V = tri.map(t => {
    const z = t.map(p => e(...p)); if (z.some(v => v == null)) return null;
    const [a, b, g] = t, ux = b[0] - a[0], uy = b[1] - a[1], vx = g[0] - a[0], vy = g[1] - a[1], D = ux * vy - uy * vx, dx = ((z[1] - z[0]) * vy - (z[2] - z[0]) * uy) / D / px, dy = ((z[2] - z[0]) * ux - (z[1] - z[0]) * vx) / D / px;
    return [(z[0] + z[1] + z[2]) / 3, (dx + dy) * Math.SQRT1_2];
  });
  const zs = V.filter(Boolean).map(v => v[0]).sort((a, b) => a - b), ls = V.filter(Boolean).map(v => Math.abs(v[1])).sort((a, b) => a - b), k90 = ls[Math.floor(ls.length * .9)] || 1;
  const rank = z => { let a = 0, b = zs.length; while (a < b) { const m = (a + b) >> 1; zs[m] < z ? a = m + 1 : b = m; } return a / zs.length; }, zlo = zs[Math.floor(zs.length * .02)], zhi = zs[Math.floor(zs.length * .98)];
  const inT = (t, x, y) => { const q = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]), g = [q(t[0], t[1]), q(t[1], t[2]), q(t[2], t[0])]; return g.every(v => v >= 0) || g.every(v => v <= 0); }, hit = new Set();
  S.forEach(p => { const k = (Math.floor(p[1] / s) * nx + Math.floor(p[0] / s)) * 2; for (const q of [k, k + 1]) if (tri[q] && inT(tri[q], p[0] / s, p[1] / s)) { hit.add(q); break; } });
  c.save(); c.beginPath(); c.rect(0, 0, WF, MH); c.clip(); c.lineWidth = .8; c.lineJoin = "round";
  tri.forEach((t, q) => {
    const v = V[q]; let col = P[4];
    if (v) { const h = .5 * rank(v[0]) + .5 * clamp((v[0] - zlo) / (zhi - zlo || 1), 0, 1), sh = clamp(v[1] / k90, -1, 1); col = P[clamp(Math.round(.6 + h * 5.6 + sh * 1.7), 0, 7)]; }
    if (hit.has(q)) col = TR;
    c.fillStyle = c.strokeStyle = col; line(c, t.map(p => [p[0] * s, p[1] * s])); c.closePath(); c.fill(); c.stroke();
  });
  c.restore();
  const disc = (p, r) => { c.fillStyle = "#fff"; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); };
  if (d.many) d.stops.filter(q => q.onMap === false).forEach(q => disc(f(d.at(q.km)), 4));
  if (!d.loop) disc(f(d.at(0)), 10);
  // noms des étapes dont la case « Carte » est cochée (22/12)
  poserNoms(c, d, [d.zero, ...d.shown].slice(d.loop && d.stops.at(-1).onMap !== false ? 1 : 0).map(s => ({ s, p: f(d.at(s.km)) })), S.filter((_, i) => i % 6 === 0),
    { S: n > 13 ? 17 : 20, F, INK, halo: P[8], bas: MH - 6, r: 14 });
  c.textBaseline = "middle"; d.shown.forEach(q => { const p = f(d.at(q.km)); disc(p, d.day ? 10 : 14); if (!d.day) txt(c, `${q.n}`, p[0], p[1] + 1, `700 16px ${F}`, INK, "center"); }); c.textBaseline = "alphabetic";
  c.fillStyle = P[8]; c.fillRect(0, MH, WF, BH);
  const M = 48, y = MH + 48, who = d.join(d.names, d.dates), where = d.join(d.dist, !d.day && d.start.name && T.from(d.start.name));
  c.font = `600 18px ${F}`; const rw = Math.min(W * .55, Math.max(c.measureText(who).width, c.measureText(where).width));
  fitTxt(c, d.title, M, y, 700, 38, F, INK, "left", W - 2 * M - rw - 36, 14);
  fitTxt(c, who, W - M, y - 14, 600, 18, F, INK, "right", rw); fitTxt(c, where, W - M, y + 8, 400, 18, F, INK, "right", rw);
  const cw = (W - 2 * M) / cols;
  L.forEach((q, i) => {
    const x = M + Math.floor(i / rws) * cw, yy = y + 50 + (i % rws) * 46;
    if (!d.day) txt(c, `${q.n}`, x, yy, `700 18px ${F}`, contraste(TR, P[8]) < 2.6 ? INK : TR);
    fitTxt(c, q.name, x + 28, yy, 600, 18, F, INK, "left", cw - 44); fitTxt(c, q.sub || d.info(q), x + 28, yy + 18, 400, 14, F, INK, "left", cw - 44);
  });
  return { sign: [M, H - 16, INK, "left"] };
}

// ================================================================== 4. LES HORIZONS : la ligne d'horizon réelle de chaque étape
// Une seule couleur : la teinte choisie, du plus clair (le ciel) au plus foncé (le premier plan) ; la couleur elle-même remplace la nuance la plus proche
function camaieu(h) {
  const [t, s, l] = hsl(h), L = [.91, .79, .64, .48, .33, .2], i = L.reduce((b, v, q) => Math.abs(v - l) < Math.abs(L[b] - l) ? q : b, 0);
  return [...L.map((v, q) => q === i ? h : hex(t, s * (q < 2 ? .8 : 1), v)), hex(t, Math.min(s, .6), .13)];
}
async function horizons(c, d, choice) {
  const { W, H, T, WF, lg } = d, F = '"Bricolage Grotesque"', RT = 6371000 * 1.16, g_ = h => d.mono ? gris(h) : h;   // RT : rayon terrestre, réfraction comprise
  const [U, O, PK, Y, G, I, N0] = ["#2B3BD1", "#FF5A2A", "#FFA9C6", "#FFE27A", "#0C5A43", "#CFE8F2", "#141B3C"].map(g_);
  const mono1 = choice.startsWith("#") ? camaieu(choice).map(g_) : null, N = mono1 ? mono1[6] : N0;
  const SETS = mono1 ? [[0, 2, 3, 5], [1, 3, 4, 5], [0, 1, 3, 4], [2, 3, 4, 5], [1, 2, 4, 5], [0, 2, 4, 5]].map(q => q.map(i => mono1[i])) : [[I, PK, O, N], [Y, I, G, N], [PK, O, U, N], [O, Y, PK, G], [I, U, N, O], [Y, O, N, U], [G, I, Y, O], [PK, Y, U, G], [U, PK, O, N], [Y, G, U, PK], [O, PK, N, Y], [I, G, O, U]];
  let prev = [], recent = [];
  const pick = () => { const q = SETS.find(q => !prev.includes(q[0]) && !recent.includes(q)) || SETS.find(q => !prev.includes(q[0])) || SETS[0]; recent = [...recent, q].slice(-7); return prev = q; };
  // beaucoup d'étapes : une bande par tronçon entre deux étapes nommées
  let last = 0, first = 1;
  const L = d.shown.map(s => { const o = { ...s, from: d.many ? last : s.prevKm, first: d.many ? first : s.n }; last = s.km; first = s.n + 1; o.len = Math.max(.5, o.km - o.from); return o; }), n = L.length;
  const xs = d.m.map(p => p[0]), ys = d.m.map(p => p[1]), mm = (a, f) => a.reduce((x, y) => f(x, y)), mg = 50 / d.kmPer;
  const far = await d.relief([mm(xs, Math.min) - mg, mm(ys, Math.min) - mg, mm(xs, Math.max) + mg, mm(ys, Math.max) + mg], .11 / d.kmPer, { maxTiles: 72, maxZoom: 10 });
  const t = d.day ? T.oneHorizon : T.horizons(d.stats[2].v, n), fs = fitSize(c, t, 112, 40, z => `800 ${z}px ${F}`, W - 80, z => -z * .013);
  const top = 44 + fs * 1.06, bot = H - Math.max(118, H - lg.y + 24), mean = L.reduce((q, s) => q + s.len, 0) / n, wt = L.map(s => .45 + .55 * s.len / mean), ws = wt.reduce((q, v) => q + v), FOV = 110, RAD = Math.PI / 180;
  const WB = Math.ceil(WF);
  const ray = (ele, p, z0, a, r) => {   // plus grand angle vers le haut, en trois plans : loin, moyen, près
    const sx = Math.sin(a) / d.kmPer, sy = -Math.cos(a) / d.kmPer, Z = [-9, -9, -9];
    for (let D = .2; D < 50; D *= r) { const e = ele(p[0] + sx * D, p[1] + sy * D); if (e == null) { if (D > 1) break; continue; } const m = D * 1000, an = (e - z0 - m * m / 2 / RT) / m, z = D >= 9 ? 0 : D >= 2 ? 1 : 2; if (an > Z[z]) Z[z] = an; }
    return Z;
  };
  // point de vue le plus ouvert : balayage à 360° le long de l'étape, puis meilleure fenêtre de 110°
  for (const s of L) {
    let bs = null;
    for (let k = s.from; k <= s.km; k += Math.max(1, s.len / 40)) {
      const p = d.at(k), z0 = (far(p[0], p[1]) ?? p[2] ?? 0) + 4, v = [];
      for (let a = 0; a < 360; a += 5) v.push(ray(far, p, z0, a * RAD, 1.05));
      for (let a = 0; a < 72; a += 3) {
        const w = []; for (let q = 0; q < 22; q++) w.push(v[(a + q) % 72]);
        const fr = w.map(z => clamp(z[0] - Math.max(z[1], z[2]), 0, .03)), md = w.map(z => clamp(z[1] - z[2], 0, .02)), sk = w.map(z => Math.max(...z)), mx = Math.max(...sk), am = mx - Math.min(...sk), sum = (x, y) => x + y;
        const sc = fr.reduce(sum) / 22 + .6 * md.reduce(sum) / 22 + .12 * Math.min(am, .08) - .25 * Math.max(0, am - .16) - .03 * sk.filter(z => mx - z > .07).length / 22;
        if (!bs || sc > bs.sc) bs = { sc, p, z0, az: (a + 11) * 5 * RAD };
      }
    }
    s.v = bs;
  }
  // très long chemin : le relief d'ensemble est grossier, on précise les 12 km autour de chaque point de vue
  if (far.z < 10) await Promise.all(L.map(async s => { const q = 12 / d.kmPer, p = s.v.p; s.near = await d.relief([p[0] - q, p[1] - q, p[0] + q, p[1] + q], .11 / d.kmPer, { maxTiles: 6, maxZoom: 10 }); }));
  c.fillStyle = "#fff"; c.fillRect(0, 0, WF, H);
  let y0 = top;
  L.forEach((s, i) => {
    const ele = s.near ? (x, y) => s.near(x, y) ?? far(x, y) : far, bs = s.v, p = bs.p, z0 = (ele(p[0], p[1]) ?? bs.z0 - 4) + 4, Z = [0, 1, 2].map(() => new Float64Array(WB + 1)), sky = [];
    for (let x = 0; x <= WB; x++) { const z = ray(ele, p, z0, bs.az + (x / WB - .5) * FOV * RAD, 1.008); for (let q = 0; q < 3; q++) Z[q][x] = z[q]; sky.push(Math.max(...z)); }
    const mx = Math.max(...sky), md = [...sky].sort((a, b) => a - b)[Math.floor(sky.length * .4)], sh = (bot - top) * wt[i] / ws, k1 = WB / (FOV * RAD), sc = clamp(sh * .3 / (mx - md + 1e-4), 1.2 * k1, 8 * k1), C = pick();
    c.save(); c.beginPath(); c.rect(0, y0, WB, sh + .6); c.clip(); c.fillStyle = C[0]; c.fillRect(0, y0, WB, sh + 1);
    Z.forEach((z, q) => { c.fillStyle = C[q + 1]; c.beginPath(); c.moveTo(0, y0 + sh + 2); for (let x = 0; x <= WB; x++) c.lineTo(x, Math.min(y0 + sh + 2, y0 + sh * .36 + (mx - z[x]) * sc)); c.lineTo(WB, y0 + sh + 2); c.fill(); });
    c.restore();
    const ink = contraste(C[0], N) >= contraste(C[0], "#FFFFFF") ? N : "#fff", fz = Math.min(19, sh * .3), r = T.seen(d.num(Math.round(p[3])), d.num(Math.round(z0 - 4)));
    c.font = `500 ${fz * .84}px ${F}`; const rw = Math.min(W * .4, c.measureText(r).width);
    fitTxt(c, d.day ? d.bouts.map(b => d.join(b.name, b.gps)).join("  →  ") : `${s.first < s.n ? s.first + "–" : ""}${s.n}  ${s.name}`, 40, y0 + Math.min(27, sh * .36), 700, fz, F, ink, "left", W - 100 - rw);
    fitTxt(c, r, W - 40, y0 + Math.min(27, sh * .36), 500, fz * .84, F, ink, "right", rw);
    y0 += sh;
  });
  txt(c, t, 36, 24 + fs * .84, `800 ${fs}px ${F}`, N, "left", -fs * .013);
  const half = lg.x - 70, yb = bot + 30;
  fitTxt(c, d.title, 40, yb, 700, 21, F, N, "left", half); fitTxt(c, d.join(d.names, d.dates, d.dist), 40, yb + 23, 500, 18, F, N, "left", half);
  fitTxt(c, d.day ? T.realDay : d.many ? T.realMany : T.real, 40, yb + 45, 400, 14.5, F, N, "left", half); if (!d.day) fitTxt(c, d.many ? T.high2Many : T.high2, 40, yb + 63, 400, 14.5, F, N, "left", half);
  return { sign: [40, H - 17, N, "left"] };
}

// ================================================================== 5. LA LIGNE DE CRÊTE : le profil d'altitude sépare la carte du récapitulatif
const CRETES = {   // récapitulatif, terres basses, terres hautes, tracé, texte, mer (fonds clairs : + encre foncée des repères et des ombres)
  encre: ["#1B1D1A", "#CBD6C2", "#F7F3E9", "#D92D27", "#F4F1E8", "#A9C6CC"], foret: ["#113A2F", "#BFD6C4", "#F8F4E4", "#F0501A", "#F3F0DF", "#9CC4C6"],
  nuit: ["#16224F", "#BCCDE3", "#F7F5F0", "#F2482E", "#EEF1F7", "#8FB0D6"], vin: ["#571A2B", "#E6C9B2", "#FCF5EA", "#1C49D1", "#FBEFE2", "#B9CBD0"],
  blanc: ["#FFFFFF", "#AEC3B4", "#EDEFE6", "#D92D27", "#1C211E", "#A9C9D3", "#26332C"], casse: ["#F8F4EA", "#B9C4A4", "#EFE8D2", "#D2401F", "#26231C", "#A9C6CC", "#3A3A2A"],
  beige: ["#E9DCC3", "#C2B48F", "#F3E9D3", "#B8321C", "#33281B", "#A3BEC2", "#4A3A26"], monoclair: ["#FFFFFF", "#BDBDBD", "#EFEFED", "#101010", "#1B1B1B", "#C9CCCE", "#2A2A2A"],
  mono: ["#1B1B1B", "#CFCFCF", "#F7F7F5", "#101010", "#F4F4F2", "#B4B8BA"],
};
// couleur libre : celle du récapitulatif ; la carte prend la même teinte, en clair
function creteLibre(h) {
  const [t, s] = hsl(h), clair = contraste(h, "#1C211E") > contraste(h, "#FFFFFF");
  return [h, hex(t, Math.min(s, .35), .79), "#F7F3E9", vive(h, ["#D92D27", "#1C49D1"]), clair ? hex(t, Math.min(s, .4), .13) : "#F8F5EC", "#A9C6CC", ...(clair ? [hex(t, Math.min(s, .4), .2)] : [])];
}
async function crete(c, d, ton) {
  const { W, H, T, WF, lg } = d, [BASE, LO, HI, TR, TX, SEA_, INK = BASE] = CRETES[ton] || creteLibre(ton), F = '"Barlow Condensed"', L = d.bouts || d.shown, n = L.length, M = 48;
  // en paysage, le récapitulatif tient en deux colonnes : titre et chiffres à gauche, étapes à droite
  const ML = d.large, BW = ML ? W * .47 - M : W - 2 * M, BX = M + BW / 2;
  const co = d.day ? n : ML ? d.small ? 2 : 3 : d.small ? 3 : n > 12 ? 5 : n > 8 ? 4 : Math.max(1, Math.min(n, 4)), ro = Math.ceil(n / co), rh = ML && ro > 4 ? 40 : 44;
  const under = ML ? Math.max(276, 84 + ro * rh + 4) : 318 + ro * rh + 2;               // hauteur du récapitulatif, sous le profil
  const CH = Math.min(205, H * .13), C0 = Math.max(H * .42, H - under - CH), X0 = 46, X1 = W - 46, BM = Math.ceil(C0 + CH + 30);
  const P0 = d.samp(0, d.totalKm, .08, 2), f = cadrer(P0, W * .1, ML ? 46 : 50, W * .8, C0 - (ML ? 84 : 106), lg.b), P = P0.map(f);
  const ele = await d.under(f, 0, d.y0, WF, BM, 1 / d.k);
  d.fillEle(ele);
  // relief ombré, teinte selon l'altitude (au plus 2400 px de large, agrandi ensuite)
  const q = Math.min(d.k, 2400 / WF), w = Math.round(WF * q), h = Math.round((BM - d.y0) * q), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h), E = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) E[y * w + x] = Math.max(0, ele(...f.inv(x / q, y / q + d.y0)) ?? 0);   // fond des mers à plat
  const so = E.filter((_, i) => i % 97 === 0).sort(), lo = so[Math.floor(so.length * .03)], hi = so[Math.floor(so.length * .97)], px = d.kmPer * 1000 / f.s / q, A = rgb(LO), B = rgb(HI), D = rgb(INK), SEA = rgb(SEA_);
  const z = Math.min(6, 2600 / (hi - lo + 1) + 1.2) * Math.max(1, Math.sqrt(px * q / 180)), s = Math.max(1, Math.round(q));   // petite échelle : pentes accentuées
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = E[y * w + Math.max(0, x - s)], r = E[y * w + Math.min(w - 1, x + s)], u = E[Math.max(0, y - s) * w + x], b = E[Math.min(h - 1, y + s) * w + x], gx = (r - l) / (2 * s * px) * z, gy = (b - u) / (2 * s * px) * z, li = (.5 * gx + .5 * gy + .72) / Math.sqrt(1 + gx * gx + gy * gy) / .72;
    const t = clamp((E[i] - lo) / (hi - lo || 1), 0, 1), o = clamp((1 - li) * .42, 0, .5), v = clamp((li - 1) * .55, 0, .5);
    for (let p = 0; p < 3; p++) { let a = E[i] <= 0 ? SEA[p] : A[p] + (B[p] - A[p]) * t; a += (D[p] - a) * o; a += (255 - a) * v; im.data[i * 4 + p] = a; }
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); c.imageSmoothingQuality = "high"; c.drawImage(cv, 0, d.y0, WF, BM - d.y0);
  c.lineJoin = c.lineCap = "round"; line(c, P); if (d.loop) boucler(c, P); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 11; c.stroke(); c.strokeStyle = TR; c.lineWidth = 6; c.stroke();
  const rond = (p, t, r) => { c.fillStyle = INK; c.strokeStyle = "#fff"; c.lineWidth = 2.5; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); c.stroke(); if (t) { c.textBaseline = "middle"; txt(c, t, p[0], p[1] + 1, `700 17px ${F}`, "#fff", "center"); c.textBaseline = "alphabetic"; } };
  if (d.many) d.stops.filter(v => v.onMap === false).forEach(v => { const p = f(d.at(v.km)); c.fillStyle = "#fff"; c.beginPath(); c.arc(p[0], p[1], 2.2, 0, 7); c.fill(); });
  if (!d.loop) rond(P[0], "", 9);
  d.shown.forEach(v => rond(f(d.at(v.km)), d.day ? "" : `${v.n}`, d.day ? 9 : 14));
  const photo = photoOf(c, d, { w: W - 88, h: C0 - 60 }, P, [lg.b]);
  // profil d'altitude = bord supérieur du récapitulatif
  const N = Math.round(X1 - X0), al = [];
  for (let i = 0; i <= N; i++) { let a = 0; for (let j = 0; j < 5; j++) a += d.at(clamp((i + (j - 2) / 5) / N * d.totalKm, 0, d.totalKm))[2] || 0; al.push(a / 5); }
  const am = Math.min(...al), ax = Math.max(...al), Y = a => C0 + CH * (1 - (a - am) / (ax - am || 1)), cr = al.map((a, i) => [X0 + i, Y(a)]);
  c.fillStyle = BASE; line(c, [[0, H], [0, cr[0][1]], ...cr, [WF, cr.at(-1)[1]], [WF, H]]); c.closePath(); c.fill();
  // pas de trait sur la crête, même sur fond clair (22/12)
  let der = -99;
  if (!d.day) L.forEach(v => {
    const x = X0 + v.km / d.totalKm * N, y = Y(al[clamp(Math.round(x - X0), 0, N)]);
    c.strokeStyle = TX; c.globalAlpha = .45; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, C0 + CH + 14); c.stroke(); c.globalAlpha = 1;
    if (x - der > 15) { txt(c, `${v.n}`, x, C0 + CH + 34, `700 19px ${F}`, TX, "center"); der = x; }
  });
  if (d.stats[3].v && d.stats[3].v !== "—") { const t = d.stats[3].v, x = clamp(X0 + al.indexOf(ax), 60, W - 60); c.font = `700 21px ${F}`; c.textAlign = "center"; c.lineWidth = 5; c.strokeStyle = "rgba(255,255,255,.8)"; c.strokeText(t, x, C0 - 12); txt(c, t, x, C0 - 12, `700 21px ${F}`, INK, "center"); }
  // récapitulatif
  const name = (d.rest || d.ref).toUpperCase(), ls = z => z * .045, fs = fitSize(c, name, 112, 30, z => `700 ${z}px ${F}`, BW, ls), yt = C0 + CH + 66 + Math.max(fs * .74, 62);
  txt(c, name, BX, yt, `700 ${fs}px ${F}`, TX, "center", ls(fs));
  const yd = yt + 48, dt = d.join(d.rest && d.ref, d.dates), ds = fitSize(c, dt, 25, 12, z => `600 ${z}px ${F}`, BW - 80), dw = c.measureText(dt).width;
  txt(c, dt, BX, yd, `600 ${ds}px ${F}`, TX, "center");
  c.strokeStyle = TX; c.lineWidth = 2; c.lineCap = "butt"; c.beginPath(); c.moveTo(M, yd - 8); c.lineTo(BX - dw / 2 - (dt ? 22 : 0), yd - 8); c.moveTo(BX + dw / 2 + (dt ? 22 : 0), yd - 8); c.lineTo(M + BW, yd - 8); c.stroke();
  const ok = v => v && v !== "—", yy = yd + 50, S = [d.dist, ...d.stats.slice(1).map(v => v.v)];
  const it = [ok(S[0]) && [S[0]], ok(S[1]) && [T.climb(S[1])], d.names && [d.names, true], ok(S[2]) && [S[2]], ok(S[3]) && [T.top(S[3])]].filter(Boolean);
  let ns = 26, wd; do { ns -= .5; wd = it.map(([t, b]) => { c.font = `${b ? 700 : 600} ${ns}px ${F}`; return c.measureText(t).width + (b ? 28 : 0); }); } while (ns > 11 && wd.reduce((a, b) => a + b, 0) + 22 * (it.length - 1) > BW);
  const gp = it.length > 1 ? (BW - wd.reduce((a, b) => a + b)) / (it.length - 1) : 0; let x = M;
  it.forEach(([t, b], i) => { if (b) { c.fillStyle = TX; c.fillRect(x, yy - ns, wd[i], ns * 1.4); } txt(c, t, x + (b ? 14 : 0), yy, `${b ? 700 : 600} ${ns}px ${F}`, b ? BASE : TX); x += wd[i] + gp; });
  const LX = ML ? W * .47 + 50 : M, cw = (W - M - LX) / co, r0 = ML ? C0 + CH + 84 : yy + 52, rr = Math.min(rh, (H - 12 - r0) / ro);
  L.forEach((v, i) => { const X = LX + Math.floor(i / ro) * cw, y = r0 + (i % ro) * rr, a = d.day ? 0 : v.n > 99 ? 36 : 26; if (!d.day) txt(c, `${v.n}`, X, y, `700 20px ${F}`, TX); fitTxt(c, v.name, X + a, y, 600, 20, F, TX, "left", cw - a - 12); fitTxt(c, v.sub || d.info(v), X + a, y + 17, 500, 15, F, TX, "left", cw - a - 12); });
  if (rr < 34) d.issues.push("Beaucoup d'étapes nommées pour ce format : la liste du bas est serrée. Décochez « Carte » pour quelques étapes.");
  return { photo, logo: { fondu: true } };
}

// ================================================================== 6. MINIMALISTE : un fond au choix, une seule encre (claire ou foncée selon le fond)
async function minimal(c, d, choice) {
  const { W, H, T, WF, lg } = d, fond = d.mono ? gris(choice) : choice, F = '"Familjen Grotesk"', INK = contraste(fond, "#FFFFFF") >= contraste(fond, "#1A1C19") ? "#FFFFFF" : "#1A1C19";
  c.fillStyle = fond; c.fillRect(0, d.y0, WF, H - d.y0);
  const LQ = d.large ? W - 120 : Math.min(W - 140, 820), Q = citation(c, d, F, 19, LQ), hq = Q ? Q.h + 22 : 0;   // la citation, sous les dates
  const P0 = d.samp(0, d.totalKm, .08, 3), BAS = H - (d.large ? 145 : 262) - hq, sx = d.small ? .2 : d.loop ? .18 : .24;   // en paysage : titre à gauche, marcheurs et dates à droite
  let f = d.large ? cadrer(P0, W * .17, 60, W * .66, BAS - 110, lg.b) : cadrer(P0, W * sx, 70, W * (1 - 2 * sx), BAS - 130, lg.b);
  // pas de traits de relief (22/12) ; seul le trait de côte est dessiné quand la mer borde le chemin (Corse…)
  const g = 5, nx = Math.ceil(WF / g) + 1, ny = Math.ceil((H - d.y0) / g) + 1;
  const grille = async () => { const ele = await d.under(f, 0, d.y0, WF + g, BAS + g, g / 2), E = new Float32Array(nx * ny).fill(NaN); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = ele(...f.inv(i * g, j * g + d.y0)); if (e != null) E[j * nx + i] = e; } return E; };
  let E = await grille();
  const X = P0.map(p => f(p)), xs = X.map(p => p[0]), ys = X.map(p => p[1]), mm = (a, h) => a.reduce((x, y) => h(x, y)), bx = [mm(xs, Math.min) - 130, mm(xs, Math.max) + 130, mm(ys, Math.min) - 130, mm(ys, Math.max) + 130];
  let m = 0, t = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i * g > bx[0] && i * g < bx[1] && j * g + d.y0 > bx[2] && j * g + d.y0 < bx[3]) { t++; if (E[j * nx + i] <= 0) m++; }
  if (m / t > .03) {
    f = d.large ? cadrer(P0, W * .25, 70, W * .5, BAS - 160, lg.b) : cadrer(P0, W * .24, 90, W * .52, BAS - 190, lg.b); E = (await grille()).map(v => v <= 0 ? -20 : Math.min(20, v + 5));
    // trait de côte (marching squares), mis bout à bout
    const seg = new Map(), K = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`, add = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const k = K(...p); (seg.get(k) || seg.set(k, []).get(k)).push(q); } };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const v = [E[j * nx + i], E[j * nx + i + 1], E[(j + 1) * nx + i + 1], E[(j + 1) * nx + i]].map(v => v - .01); if (v.some(isNaN)) continue;
      const co = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], Q = [];
      for (let q = 0; q < 4; q++) { const a = v[q], b = v[(q + 1) % 4]; if (a > 0 !== b > 0) { const t = a / (a - b), A = co[q], B = co[(q + 1) % 4]; Q.push([(A[0] + (B[0] - A[0]) * t) * g, (A[1] + (B[1] - A[1]) * t) * g + d.y0]); } }
      for (let q = 0; q + 1 < Q.length; q += 2) add(Q[q], Q[q + 1]);
    }
    const vu = new Set(), Ls = [], suivre = k => { const l = []; while (k) { vu.add(k); l.push(k.split(",").map(Number)); k = (seg.get(k) || []).map(p => K(...p)).find(q => !vu.has(q)); } return l; };
    for (const [k, v] of seg) if (v.length === 1 && !vu.has(k)) Ls.push(suivre(k));
    for (const k of seg.keys()) if (!vu.has(k)) { const l = suivre(k); if (l.length > 2) l.push(l[0]); Ls.push(l); }
    const long = l => l.reduce((a, p, i) => i ? a + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0, 0);
    c.save(); c.beginPath(); c.rect(0, d.y0, WF, BAS - 20 - d.y0); c.clip(); c.strokeStyle = INK; c.globalAlpha = .6; c.lineWidth = 1.5; c.lineJoin = "round";
    Ls.filter(l => long(l) > 60).forEach(l => { for (let r = 0; r < 2; r++) l = l.map((p, i) => i && i < l.length - 1 ? [(l[i - 1][0] + 2 * p[0] + l[i + 1][0]) / 4, (l[i - 1][1] + 2 * p[1] + l[i + 1][1]) / 4] : p); line(c, l); c.stroke(); });
    c.restore();
    const gr = c.createLinearGradient(0, BAS - 170, 0, BAS - 20); gr.addColorStop(0, fond + "00"); gr.addColorStop(1, fond); c.fillStyle = gr; c.fillRect(0, BAS - 170, WF, 170);
  } else d.credit = [];   // aucun relief dessiné : seule la source du tracé est à citer
  const P = P0.map(f); c.lineCap = c.lineJoin = "round"; line(c, P); if (d.loop) boucler(c, P); c.strokeStyle = fond; c.lineWidth = 24; c.stroke(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
  if (d.many) d.stops.filter(s => s.onMap === false).forEach(s => { const p = f(d.at(s.km)); c.fillStyle = fond; c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fill(); });
  const it = [d.zero, ...d.shown].slice(d.loop && d.shown.length ? 1 : 0).map(s => ({ s, p: f(d.at(s.km)) }));
  for (const { p } of it) { c.fillStyle = fond; c.beginPath(); c.arc(p[0], p[1], 8.5, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke(); }
  const pris = poserNoms(c, d, it, P.filter((_, i) => i % 3 === 0), { S: it.length > 13 ? 17 : 20, F, INK, halo: fond, bas: BAS, r: 9, fond: true, evite: [lg.b] });
  const photo = photoOf(c, d, { w: W - 88, h: BAS - 80 }, P, pris.map(b => [b[0], b[1], b[0] + b[2], b[1] + b[3]]));
  const gros = (d.rest ? d.ref : d.title).toUpperCase(), pet = d.rest.toUpperCase(), e1 = z => z * .14, e2 = z => z * .2, ic = picto(d); let y = BAS + 72;
  // titre, avec le pictogramme devant s'il y en a un ; le dessin du picto est en couleur du fond
  const titre = (x, max, size, centre) => {
    const kz = ic ? 1.32 : 0, z = fitSize(c, gros, size, 22, z => `500 ${z}px ${F}`, max - size * kz, e1); c.font = `500 ${z}px ${F}`;
    const w = c.measureText(gros).width + e1(z) * (gros.length - 1), all = w + z * kz, x0 = centre ? x - all / 2 : x;
    if (ic) drawPicto(c, ic, x0, y - z * .35 - z * .52, z * 1.04, INK, fond);
    txt(c, gros, x0 + z * kz, y, `500 ${z}px ${F}`, INK, "left", e1(z));
  };
  if (d.large) {
    const M = 60, w = W * .56, w2 = W - 2 * M - w - 40;
    titre(M, w, 74, false);
    if (pet) { const z2 = fitSize(c, pet, 23, 10, z => `500 ${z}px ${F}`, w, e2); txt(c, pet, M, y + 42, `500 ${z2}px ${F}`, INK, "left", e2(z2)); }
    fitTxt(c, d.names, W - M, y + 10, 600, 24, F, INK, "right", w2); fitTxt(c, d.join(d.dates, d.dist), W - M, y + 42, 400, 21, F, INK, "right", w2);
    if (Q) poserCitation(c, Q, M, y + 80, F, INK, "left", LQ);
    return { photo, sign: [W - M, H - 17, INK, "right"] };
  }
  titre(W / 2, W - 140, 82, true);
  if (pet) { const z2 = fitSize(c, pet, 25, 10, z => `500 ${z}px ${F}`, W - 160, e2); y += 48; txt(c, pet, W / 2, y, `500 ${z2}px ${F}`, INK, "center", e2(z2)); }
  y += 54; fitTxt(c, d.names, W / 2, y, 600, 24, F, INK, "center", W - 120); y += d.names ? 32 : 4; fitTxt(c, d.join(d.dates, d.dist), W / 2, y, 400, 21, F, INK, "center", W - 120);
  if (Q) poserCitation(c, Q, W / 2, y + 46, F, INK, "center", LQ);
  return { photo, sign: [W / 2, H - 26, INK, "center"] };
}

// ================================================================== 7. LE RÉCIT : le voyage raconté, le blanc entre les mots est le chemin
const ETAPES = ["#2447E0", "#0B8A4B", "#C81E78", "#A86400", "#008791", "#7C33C4", "#16213F", "#6E8200", "#0B74BC", "#7A1F52", "#A0561A", "#56657A"];
const VILLES = ["#2447E0", "#E8590C", "#0B8A4B", "#C81E78", "#7C33C4", "#008791", "#C92A2A", "#A86400", "#0B74BC", "#6E8200", "#B0307A", "#1F7A5C"];
async function recit(c, d, choice) {
  const { W, H, T, WF, lg } = d, F = '"Barlow Condensed"', INK = d.mono ? "#8A8A86" : "#14150F", M = 46, CORPS = 27;
  const libre = choice.startsWith("#"), ACC = d.mono ? "#111111" : libre ? choice : "#FF4B2B";   // titre, points et villes : la couleur choisie (22/12)
  const col = i => d.mono ? "#0A0A0A" : libre ? choice : i < 0 ? ACC : (choice === "villes" ? VILLES : ETAPES)[i % 12];
  c.fillStyle = "#F7F8F4"; c.fillRect(0, d.y0, WF, (d.y0 ? d.HF : H) - d.y0);
  const up = t => String(t || "").replace(/[\u00a0\u202f]/g, " ").toLocaleUpperCase(T.locale);

  // ---- bas de page : pictogramme et titre, marcheurs, citation
  const RQ = lg.x - M - 28;
  const Q = citation(c, d, F, 20, RQ), ic = picto(d), FOOT = Math.max(116 + (d.title && lg.h > 60 ? lg.h - 60 : 0), 114 + (Q ? Q.h : 0)), yT = H - FOOT + 54;
  const wi = ic ? 60 : 0;
  if (ic) drawPicto(c, ic, M, yT - 42, 50, ACC);
  fitTxt(c, d.title, M + wi, yT, 700, 44, F, ACC, "left", (yT + 10 < lg.y ? W - M : lg.x - 28) - M - wi - (d.north ? 0 : 80));
  const who = d.join(d.names, d.dates);
  fitTxt(c, [who && who + ".", d.dist + "."].filter(Boolean).join(" "), M, yT + 34, 500, 23, F, d.mono ? "#333333" : INK, "left", yT + 40 < lg.y ? W - 2 * M : RQ);
  if (Q) poserCitation(c, Q, M, yT + 34 + 14 + Q.lh, F, d.mono ? "#333333" : INK, "left", RQ);

  // ---- le chemin
  // Nord en haut. Au choix : carte tournée pour que l'arrivée soit en bas (flèche du nord à l'appui).
  const top = 34, bas = H - FOOT, raw = d.samp(0, d.totalKm, .1, 2.5, 4000), an = Math.atan2(raw.at(-1)[0] - raw[0][0], raw.at(-1)[1] - raw[0][1]), turn = !d.loop && Math.abs(an) > Math.PI / 5, rot = turn && !d.north ? an : 0;
  const cs0 = Math.cos(rot), sn0 = Math.sin(rot), tour = p => [p[0] * cs0 - p[1] * sn0, p[0] * sn0 + p[1] * cs0, p[2], p[3]];   // sans les vides : le texte longe une ligne continue
  const P0 = raw.map(tour), f0 = fit(P0, d.loop ? W * .15 : W * .178, top + 34, W * (d.loop ? .7 : .644), bas - top - 68), P = P0.map(f0), f = p => f0(tour(p)), V = 15;

  // ---- le texte, en mots ; la couleur suit l'étape racontée dans la palette « une couleur par étape »
  const brut = String(d.story || "").replace(/\s+/g, " ").trim()
    .replace(/ (?=[:;!?»%])|(?<=[«]) |(?<=\d) (?=\d|km\b|m\b)/g, "\u00a0"), bornes = [];   // ponctuation et unités restent avec leur mot
  if (choice === "etapes" && !d.mono) { let p = 0; const bas_ = brut.toLowerCase(); d.stops.forEach((s, i) => { const a = bas_.indexOf(s.name.toLowerCase(), p); if (a < 0) return; const e = Math.max(brut.lastIndexOf(". ", a) + 2, brut.lastIndexOf("! ", a) + 2, brut.lastIndexOf("? ", a) + 2); bornes.push([e > 1 ? e : 0, i]); p = a + s.name.length; }); }
  c.font = `700 100px ${F}`; const larg = new Map(), wd = t => { let w = larg.get(t); if (w == null) larg.set(t, w = c.measureText(t).width / 100); return w; }, ESP = wd(" ");
  const MOTS = []; let pos = 0;
  for (const m of brut.split(" ")) {
    let i = 0; for (const b of bornes) if (b[0] <= pos) i = b[1];
    // les mots ne sont jamais coupés, sauf après un trait d'union
    m.split(/(?<=-)/).forEach((t, q) => { const u = up(t); if (u) MOTS.push({ t: u, w: wd(u), colle: q > 0, col: bornes.length ? col(i) : INK }); }); pos += m.length + 1;
  }
  const N = MOTS.length;

  // ---- les étapes : une bulle de couleur avec le numéro, puis le nom, au bord du chemin (22/12)
  const noms = [...(d.loop || !d.zero.name ? [] : [{ i: -1, no: "", nom: up(d.zero.name), km: 0, gps: d.zero.gps }]), ...d.shown.map(s => ({ i: s.n - 1, no: d.day ? "" : `${s.n}`, nom: up(s.name), km: s.km, gps: s.gps }))];
  for (const o of noms) { o.p = f(d.at(o.km)); o.w = wd(o.nom); o.gps = d.day ? o.gps || "" : ""; o.wg = o.gps ? wd(o.gps) * .72 + .35 : 0; }
  const ordre = [...noms.filter(o => o.i === d.stops.length - 1), ...noms.filter(o => o.i < 0), ...noms.filter(o => o.i >= 0 && o.i < d.stops.length - 1)];

  // Compose la page pour un corps et un interligne donnés : places des étapes, puis texte dans ce qui reste
  const composer = (size, lh, draw) => {
    const R0 = Math.floor((bas - top) / lh), bulle = size * 1.02;
    const RG = Array.from({ length: R0 }, () => []);
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), x = [Math.min(a[0], b[0]) - V, Math.max(a[0], b[0]) + V];
      for (let j = Math.max(0, Math.floor((y0 - V * .5 + 1 - top) / lh)); j < R0 && top + j * lh + 1 - V * .5 <= y1; j++) if (y0 <= top + (j + 1) * lh - 1 + V * .5) RG[j].push([...x]);
    }
    // de l'air autour des deux gros points, départ et arrivée
    for (const p of [P[0], P.at(-1)]) for (let j = 0; j < R0; j++) if (top + j * lh < p[1] + 11 && top + (j + 1) * lh > p[1] - 11) RG[j].push([p[0] - 17, p[0] + 17]);
    const unir = (iv, gap = 14) => { iv.sort((a, b) => a[0] - b[0]); const m = []; for (const v of iv) { const l = m.at(-1); if (l && v[0] <= l[1] + gap) l[1] = Math.max(l[1], v[1]); else m.push([...v]); } return m; };
    const CH = RG.map(v => unir(v)), PR = CH.map(() => []), lab = [], rates = [];
    const ecart = (p, x, w, j) => Math.hypot(Math.max(x - p[0], 0, p[0] - x - w), Math.max(top + j * lh - p[1], 0, p[1] - top - (j + 1) * lh));
    for (const o of ordre) {
      const w = bulle + size * .28 + (o.w + o.wg) * size, j0 = Math.floor((o.p[1] - top) / lh); let b = null;
      for (let dj = -7; dj <= 7; dj++) {
        const j = j0 + dj; if (j < 0 || j >= R0) continue;
        const pris = [...CH[j], ...PR[j]], xs = [o.p[0] - w / 2, o.p[0] - w * .15, o.p[0] - w * .85];
        for (const v of CH[j]) xs.push(v[1] + 1, v[0] - w - 1);
        for (const x of xs) {
          if (x < M || x + w > W - M || pris.some(v => x < v[1] && x + w > v[0])) continue;
          const e = ecart(o.p, x, w, j); let q = e + Math.abs(dj) * 3;
          // une ville ne doit pas se retrouver plus près du point d'une autre étape que du sien
          for (const z of noms) if (z !== o && ecart(z.p, x, w, j) < e + 8) q += 90;
          if (!b || q < b.q) b = { q, j, x, w, o, g: x < o.p[0] };
        }
      }
      if (!b || b.q > 420) { rates.push(o); continue; }
      PR[b.j].push([b.x - size * .3, b.x + b.w + size * .3]); lab.push(b);
    }
    let k = 0; const segs = [];
    for (let j = 0; j < R0; j++) {
      let x = M; const ob = unir([...CH[j].map(v => [...v, 1]), ...PR[j]], 0);
      for (const v of [...ob, [W - M, W]]) { if (v[0] - x > size * (x > M && v[1] < W ? 3.6 : 1.3)) segs.push([x, v[0], j]); x = Math.max(x, v[1]); }
    }
    let fin = -1;
    for (const [a, b, j] of segs) {
      let w = 0, e = k; while (e < N * 60) { const m = MOTS[e % N], z = w + (m.colle || e === k ? 0 : ESP) + m.w; if (z * size * .95 > b - a) break; w = z; e++; }
      if (draw && e > k && k < draw.stop) {
        const z = Math.min(e, draw.stop), L = []; for (let q = k; q < z; q++) L.push(MOTS[q % N]);
        draw.seg(L, a, b, top + (j + 1) * lh - lh * .5 + size * .35, size, z === draw.stop);
      }
      k = e; fin = j;
    }
    return { k, lab, rates, R0, lh, size, fin };
  };

  // ---- corps du texte : le récit remplit la feuille une fois ; s'il est court, il est répété un nombre entier de fois
  if (N) {
    const MIN = d.small ? 10 : 11, place = z => composer(z, z * 1.06).k, r = Math.max(1, Math.min(50, Math.ceil(place(CORPS * 1.6) / N))), but = r * N;
    let a = MIN, b = CORPS * 1.75; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (place(m) >= but) a = m; else b = m; }
    // l'interligne finit de caler la dernière ligne en bas
    let m = null; for (let q = 0; q < 6; q++) for (let l = 1.02; l < 1.17; l += .02) { const s = Math.max(MIN, a - q * .3), e = composer(s, s * l), co = e.k < but ? 1e6 + but - e.k : e.k - but + q * 2 + e.rates.length * 60; if (!m || co < m.co) m = { co, s, l: s * l }; }
    if (m.co >= 1e6) d.issues.push("Le récit est trop long pour ce format : la fin n'apparaît pas. Raccourcissez-le, réduisez la taille des textes ou choisissez un format plus grand.");
    const seg = (L, s, e, y, z, fin) => {
      c.font = `700 ${z}px ${F}`; const nat = L.reduce((x, m, i) => x + m.w + (m.colle || !i ? 0 : ESP), 0) * z, esp = L.filter((m, i) => i && !m.colle).length, car = L.reduce((x, m) => x + m.t.length, 0);
      // la ligne est étirée pour toucher le chemin des deux côtés : un peu les lettres, puis les espaces
      const sx = fin ? Math.min(1, (e - s) / nat) : clamp((e - s) / nat, .94, 1.1), ls = fin || car < 2 ? 0 : clamp(((e - s) / sx - nat) / (car - 1), 0, z * .07), sp = fin || !esp ? 0 : clamp(((e - s) / sx - nat - ls * (car - 1)) / esp, 0, z * .5);
      const large = (nat + ls * (car - 1) + sp * esp) * sx, x0 = !fin && e < W - M - 1 && s <= M + 1 ? e - large : s;   // le vide éventuel va du côté opposé au chemin
      c.save(); c.translate(x0, 0); c.scale(sx, 1); let x = 0;
      L.forEach((m, i) => { if (i && !m.colle) x += ESP * z + sp; c.fillStyle = m.col; put(c, m.t, x, y, ls); x += m.w * z + ls * m.t.length; }); c.restore();
    };
    const R = composer(m.s, m.l, { seg, stop: but }), { size, lh } = R; d.corps = size;
    for (const o of R.rates) d.issues.push(`« ${o.nom} » n'a pas trouvé de place au bord du chemin : décochez « Carte » pour une étape voisine ou changez la taille des textes.`);
    // repères sur le chemin, dans la couleur de l'étape
    const point = (p, r, v) => { c.fillStyle = v; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); };
    if (d.many) d.stops.filter(s => s.onMap === false).forEach(s => point(f(d.at(s.km)), 2.4, INK));
    for (const o of noms) point(o.p, o.i < 0 || o.i === d.stops.length - 1 ? 10 : 5.5, col(o.i));
    if (!d.loop && !noms.some(o => o.i < 0)) point(P[0], 10, ACC);
    for (const { j, x, o, w, g } of R.lab) {
      const y = top + (j + .5) * lh, v = col(o.i), r = size * .51; let X = x;
      point([X + r, y], r, v); c.textBaseline = "alphabetic";
      if (o.no) txt(c, o.no, X + r, y + size * (o.no.length > 2 ? .19 : .25), `700 ${size * (o.no.length > 2 ? .52 : .7)}px ${F}`, contraste(v, "#FFFFFF") >= 2.6 ? "#fff" : "#14150F", "center");
      else point([X + r, y], r * .38, "#F7F8F4");
      X += 2 * r + size * .28; txt(c, o.nom, X, y + size * .35, `700 ${size}px ${F}`, v);
      if (o.gps) txt(c, o.gps, X + (o.w + .35) * size, y + size * .3, `600 ${size * .72}px ${F}`, v);
    }
  }
  if (rot) nord(c, (yT + 10 < lg.y ? W - M : lg.x - 28) - 22, yT - 20, rot, INK, F);
  // Story : le récit continue, en pâle, dans les bandes que l'appli recouvre
  if (d.y0 && N) {
    const z = d.corps, lh = z * 1.12; let k = 0; c.save(); c.globalAlpha = .16;
    const rang = y => { let w = 0; const l = []; for (; ;) { const m = MOTS[k % N], g = m.colle || !l.length ? 0 : ESP; if (l.length && (w + g + m.w) * z > W - 2 * M) break; w += g + m.w; l.push(m); k++; } const sp = (W - 2 * M - w * z) / Math.max(1, l.filter((m, i) => i && !m.colle).length); let x = M; c.font = `700 ${z}px ${F}`; c.fillStyle = INK; l.forEach((m, i) => { if (i && !m.colle) x += ESP * z + sp; c.fillText(m.t, x, y); x += m.w * z; }); };
    const n = Math.ceil(-d.y0 / lh); for (let j = n; j > 0; j--) rang(top - (j - 1) * lh - lh * .28); for (let y = d.YB + lh; y < d.HF + lh; y += lh) rang(y);
    c.restore();
  }
  return { turn };
}

// ================================================================== entrée
// marge de droite de chaque style (px de maquette), blanc déjà libre en bas, où se logent les mentions, et coin du logo (24/12)
const MARGES = { recit: [46, "bd", 6], frontiere: [30, "bd", 12], partir: [48, "bd", 4], pleine: [60, "bd", 4], horizons: [40, "bd", 11], cahier: [40, "bd", 12], mosaique: [34, "bd", 12], crete: [46, "hg", 12], minimal: [34, "hg", 12], pixel: [20, "hg", 6], blocs: [28, "bd", 8], manga: [38, "bd", 24], kawaii: [40, "bd", 14], pop: [10, "bd", 11] };
// place du logo : x, y, w, h ; b : boîte avec un peu d'air. Les styles peuvent le déplacer (d.poserLogo).
function logoBox(coin, W, H, MG, [w, h]) {
  const M = Math.max(30, MG), lg = { w, h }; lg.a = (x, y) => { lg.x = x; lg.y = y; lg.b = [x - 14, y - 12, x + w + 14, y + h + 12]; return lg; };
  return coin === "hg" ? lg.a(34, 32) : lg.a(W - M - w, H - 26 - h);
}
const OUTILS = { fit, line, txt, fitTxt, fitSize, poserNoms, nord, boucler };
const DRAW = { partir: (c, d) => partir(c, d, OUTILS), pleine: (c, d) => pleine(c, d, OUTILS), recit, frontiere, horizons, cahier, mosaique, crete, minimal, pixel: (c, d, choix) => pixel(c, d, choix, { fit, contraste, cadrer, picto: picto(d) }),
  ...Object.fromEntries(Object.entries({ manga, kawaii, pop, blocs }).map(([k, g]) => [k, (c, d, choix) => g(c, d, choix, { fit, picto: picto(d) })])) };

const PLEIN_BAS = ["cahier", "kawaii", "partir", "pleine"];   // styles qui dessinent eux-mêmes jusqu'au bord du bas
// page.libre = [haut, bas] (mm) : bandes de l'image que le décor remplit, mais où rien d'important n'est écrit (Story).
// Le dessin garde son origine en haut de la partie sûre : y0 (négatif) est le haut de l'image, YB la fin de la partie sûre.
// Même rôle que renderPoster (js/poster.js) : page = { wPx, hPx, poster } ; poster est recalé sur la feuille entière.
export async function renderStyle(canvas, model, page, { onProgress } = {}) {
  const key = styleOf(model.style), choice = model.mono && STYLES[key].mono ? (STYLES[key].colors[model.styleColor]?.light || key === "crete" && /^#/.test(model.styleColor) && contraste(model.styleColor, "#1C211E") > contraste(model.styleColor, "#FFFFFF") ? "monoclair" : "mono") : styleColor(key, model.styleColor);
  // petite feuille (carte postale) : maquette plus étroite, donc textes proportionnellement plus gros
  // taille des textes : même principe, réglé par la personne (state.textSize)
  // S : petit côté de la feuille, en px de maquette ; en paysage, c'est la hauteur
  const wMm = Math.min(page.wMm || FORMATS.A3.w, page.hMm || Infinity), S = (wMm < 130 ? 860 : 1123) / (model.textScale || 1), k = Math.min(page.wPx, page.hPx) / S, WF = page.wPx / k, mm = page.wPx / page.wMm / k, HF = page.hPx / k - (page.libre?.[0] || 0) * mm;
  // le style se dessine au-dessus des mentions (H) ; son bas est prolongé jusqu'au bord de la feuille (HF)
  const [MG, coin, MB] = MARGES[key], T = (page.libre?.[0] || 0) * mm, B = (page.libre?.[1] || 0) * mm, W = WF, blanc = key === "pop" && WF > HF, H = HF - Math.max(0, (page.bas || 0) * mm - (blanc ? 0 : MB));   // blanc : bande blanche sous la carte, trop chargée pour y écrire
  page.poster = { x: 0, y: T * k, k };
  await loadStyleFonts(([model.title, model.participants, model.datesText, model.start.name, model.story, model.quote?.text, model.quote?.author, ...model.stops.map(s => s.name + s.dayLabel)].join("") + "AZazÉéèàçñóíúáü’–«»“”°′″·→").toUpperCase() + [model.story, model.quote?.text, model.title].join(""));
  canvas.width = page.wPx; canvas.height = page.hPx;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Image trop grande pour ce navigateur");
  c.setTransform(k, 0, 0, k, 0, T * k); c.textBaseline = "alphabetic";
  const d = prepare(model, { W, H, S, k, WF, HF, y0: -T, YB: HF - B, lg: logoBox(coin, W, H, MG, (page.logo || [0, 0]).map(v => v * mm)) }, { onProgress, hd: k > 1.9 });
  d.mm = mm;
  if (!d.stops.length) { c.fillStyle = "#fff"; c.fillRect(0, 0, WF, H); txt(c, "Ajoutez au moins une étape pour voir ce style.", W / 2, H / 2, "500 24px Inter", "#5d665c", "center"); return { missingTiles: 0, totalTiles: 0, issues: ["Ce style a besoin d'au moins une étape."] }; }
  const r = await DRAW[key](c, d, choice);
  c.globalAlpha = 1; c.setTransform(1, 0, 0, 1, 0, 0);
  const y1 = Math.floor((H + T) * k) - 1;
  if (blanc) { c.fillStyle = "#fff"; c.fillRect(0, y1, page.wPx, page.hPx - y1); c.fillStyle = "#0E0E12"; c.fillRect(page.wPx / 3 - 3 * k, y1 - 6 * k, page.wPx, 6 * k); }
  else if (y1 < page.hPx - 1 && ![...PLEIN_BAS, ...(T ? ["manga", "blocs", "pop", "recit"] : [])].includes(key)) c.drawImage(canvas, 0, y1 - 1, page.wPx, 1, 0, y1, page.wPx, page.hPx - y1);
  return { missingTiles: d.missing, totalTiles: d.tiles, relief: !!(Array.isArray(d.credit) && d.credit.length), photo: r.photo || null, issues: d.issues, logo: { ...r.logo, x: d.lg.x * k, y: (d.lg.y + T) * k, w: d.lg.w * k }, turn: !!r.turn, sides: r.sides };
}
