// Les styles d'affiche autres que « Carte » : le récit, la frontière, les horizons, écrit à pied, la mosaïque,
// la ligne de crête, minimaliste. Tout est dessiné dans le navigateur, à partir du même modèle (js/model.js).
//
// Contrairement au style « Carte », ces affiches vont jusqu'au bord et s'adaptent aux proportions du format :
// chaque style reçoit la taille de la feuille en px de maquette (W, H) et se compose en fonction d'elle.

import { STYLES, STYLE_FONTS, RELIEF, FORMATS, DUO_MIN, contraste, styleOf, styleColor } from "./config.js";
import { drawPhoto } from "./poster.js";
import { loadRelief } from "./relief.js";

// ================================================================== textes, dans les trois langues
const elide = n => /^[AEIOUYÉÈÊÀÂÎÔÛŒ]/i.test(n);
const deFr = n => /^Le /.test(n) ? "du " + n.slice(3) : /^Les /.test(n) ? "des " + n.slice(4) : elide(n) ? "d'" + n : "de " + n;
const auFr = n => /^Le /.test(n) ? "au " + n.slice(3) : /^Les /.test(n) ? "aux " + n.slice(4) : "à " + n;
const TXT = {
  fr: {
    locale: "fr-FR", day: "Jour", start: "Départ", by: "par", from: n => "départ " + deFr(n), climb: v => `${v} de montée`, top: v => `${v} au plus haut`,
    walk: (n, pl) => `${n} ${pl ? "marchent" : "marche"}. `, stage: (d, a, b, km) => `${d}, ${a ? deFr(a) + " " : ""}${auFr(b)}, ${km} km`, up: m => `, ${m} m de montée`, high: m => `, un point haut à ${m} m`,
    white: "Le blanc, c’est le chemin.", foot: "Écrit à pied", lines: "Une ligne par jour : ce sont les vrais détours du chemin, agrandis et mis bout à bout.",
    seen: (km, m) => `vu du km ${km}, à ${m} m`, horizons: (d, h) => `${d}, ${h} horizon${h > 1 ? "s" : ""}`, real: "Le relief réel, vu du point le plus ouvert de chaque étape.", realMany: "Le relief réel, vu du point le plus ouvert de chaque tronçon.",
    high2: "Plus l’étape est longue, plus la bande est haute. Reliefs accentués.", high2Many: "Plus le tronçon est long, plus la bande est haute. Reliefs accentués.", fine: m => `Ligne fine : ${m} m d’altitude`, track: "Tracé", stageOf: "km",
  },
  en: {
    locale: "en-GB", day: "Day", start: "Start", by: "by", from: n => "from " + n, climb: v => `${v} climbed`, top: v => `${v} at the highest`,
    walk: (n, pl) => `${n} ${pl ? "walk" : "walks"}. `, stage: (d, a, b, km) => `${d}, ${a ? "from " + a + " " : ""}to ${b}, ${km} km`, up: m => `, ${m} m of climbing`, high: m => `, high point at ${m} m`,
    white: "The white line is the trail.", foot: "Written on foot", lines: "One line per day: the real twists of the trail, enlarged and laid end to end.",
    seen: (km, m) => `seen from km ${km}, at ${m} m`, horizons: (d, h) => `${d}, ${h} horizon${h > 1 ? "s" : ""}`, real: "The real skyline, seen from the most open point of each stage.", realMany: "The real skyline, seen from the most open point of each section.",
    high2: "The longer the stage, the taller the band. Relief exaggerated.", high2Many: "The longer the section, the taller the band. Relief exaggerated.", fine: m => `Thin line: ${m} m above sea level`, track: "Route",
  },
  es: {
    locale: "es-ES", day: "Día", start: "Salida", by: "por", from: n => "desde " + n, climb: v => `${v} de subida`, top: v => `${v} en lo más alto`,
    walk: (n, pl) => `${n} ${pl ? "caminan" : "camina"}. `, stage: (d, a, b, km) => `${d}, ${a ? "de " + a + " " : ""}a ${b}, ${km} km`, up: m => `, ${m} m de subida`, high: m => `, punto más alto a ${m} m`,
    white: "Lo blanco es el camino.", foot: "Escrito a pie", lines: "Una línea por día: las curvas reales del camino, ampliadas y puestas una tras otra.",
    seen: (km, m) => `visto desde el km ${km}, a ${m} m`, horizons: (d, h) => `${d}, ${h} horizonte${h > 1 ? "s" : ""}`, real: "El relieve real, visto desde el punto más abierto de cada etapa.", realMany: "El relieve real, visto desde el punto más abierto de cada tramo.",
    high2: "Cuanto más larga es la etapa, más alta es la franja. Relieve acentuado.", high2Many: "Cuanto más largo es el tramo, más alta es la franja. Relieve acentuado.", fine: m => `Línea fina: ${m} m de altitud`, track: "Trazado",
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
    .map(f => document.fonts.load(f, t).catch(() => null)));
}

// ================================================================== outils
const merc = (la, lo) => [(lo + 180) / 360, (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const gris = h => { const v = Math.round(rgb(h).reduce((a, x, i) => a + x * [.3, .59, .11][i], 0)).toString(16).padStart(2, "0"); return "#" + v + v + v; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const line = (c, P) => { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); };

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
  const f = p => [p[0] * s + ox, p[1] * s + oy];
  f.s = s; f.inv = (X, Y) => [(X - ox) / s, (Y - oy) / s];
  return f;
}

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
  const d = { ...model, T, num, W: page.W, H: page.H, S: page.S, k: page.k, large: page.W > page.H, issues: [], missing: 0, tiles: 0, credit: [] };
  const small = page.S < 1000;
  d.small = small;
  d.m = model.track.map(p => [...merc(p[0], p[1]), p[2], p[3]]);
  const la = model.track.reduce((s, p) => s + p[0], 0) / model.track.length;
  d.kmPer = 40075.017 * Math.cos(la * Math.PI / 180);   // km par unité Mercator
  d.hasEle = d.m.some(p => p[2] != null);
  const a = d.m[0], b = d.m.at(-1);
  d.loop = Math.hypot(a[0] - b[0], a[1] - b[1]) * d.kmPer < 2 && model.totalKm > 5;
  d.at = km => {
    let lo = 0, hi = d.m.length - 1;
    while (hi - lo > 1) { const q = (lo + hi) >> 1; d.m[q][3] < km ? lo = q : hi = q; }
    const p = d.m[lo], r = d.m[hi], t = clamp((km - p[3]) / (r[3] - p[3] || 1), 0, 1);
    return p.map((v, i) => v + ((r[i] ?? v) - v) * t);
  };
  // échantillonnage régulier (sur un très long chemin, au plus `max` points) puis lissage gaussien
  d.samp = (from, to, step, sig = 0, max = 5000) => {
    step = Math.max(step, (to - from) / max);
    const n = Math.max(8, Math.round((to - from) / step)), p = [];
    for (let i = 0; i <= n; i++) p.push(d.at(from + (to - from) * i / n));
    if (!sig) return p;
    const r = Math.ceil(sig * 3), g = [];
    for (let i = -r; i <= r; i++) g.push(Math.exp(-i * i / 2 / sig / sig));
    return p.map((_, i) => {
      let x = 0, y = 0, s = 0; const rr = Math.min(r, i, n - i);
      for (let j = -rr; j <= rr; j++) { const q = p[i + j], w = g[j + r]; x += q[0] * w; y += q[1] * w; s += w; }
      return [x / s, y / s, p[i][2], p[i][3]];
    });
  };
  // textes
  const plain = t => String(t || "").replace(/\s*®\s*/g, "\u00a0").trim();
  d.title = plain(model.title);
  [d.ref, ...d.rest] = d.title.split(/\s+:\s+/); d.rest = d.rest.join(" : ");
  d.names = (model.participants || "").trim();
  d.dates = (model.datesText || "").replace(/^(Du|Le|Del|El) /, t => t.toLowerCase());
  d.dist = model.stats[0].v;
  d.stops = model.stops.map((s, i) => ({ ...s, n: i + 1, when: s.date, date: s.dayLabel || `${T.day} ${i + 1}`, kmTxt: `${num(s.dist, 1)} km` }));
  d.many = d.stops.some(s => s.onMap === false);   // beaucoup d'étapes : seules quelques-unes sont nommées
  d.shown = d.many ? d.stops.filter(s => s.onMap !== false) : d.stops;
  // départ sur la carte : nom vide si la case « Carte » du jour 0 est décochée
  d.zero = { name: model.start.onMap === false ? "" : model.start.name, km: 0, n: 0, side: model.start.side, dy: model.start.dy };
  // les étiquettes réglées à la main se placent d'abord : les autres s'écartent d'elles
  d.byHand = t => t.side === "L" || t.side === "R" || !!t.dy;
  d.handFirst = (a, get = t => t) => [...a.filter(t => d.byHand(get(t))), ...a.filter(t => !d.byHand(get(t)))];
  // légende d'une étape : date et km du jour, ou km depuis le départ quand on ne montre que quelques étapes
  d.info = s => d.many ? `km ${num(Math.round(s.km))}` : `${s.date}, ${s.kmTxt}`;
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
  const { W, H, T } = d, [A, B] = DUOS[duo] || duo.split("-"), F = '"Archivo"', M = 44, GP = 22;   // duo proposé, ou « #gauche-#droite » choisi librement
  const NUM = [A, B].find(v => contraste(v, "#FFFFFF") >= 4) || "#17150F";   // numéros dans les pastilles blanches
  if (contraste(A, B) < DUO_MIN) d.issues.push("Les deux couleurs de la frontière se ressemblent : les noms seront difficiles à lire.");
  const big = S => `900 extra-condensed ${S}px ${F}`;
  const raw = d.samp(0, d.totalKm, .15, 2, 3500), a0 = raw[0], a1 = raw.at(-1);
  // tracé couché : la frontière va d'un bord à l'autre et sépare le haut du bas (nord en haut) ; ou bien, au choix,
  // on tourne la carte pour que le chemin descende la feuille (flèche du nord à l'appui)
  let rot = 0;
  const an = d.loop ? 0 : Math.atan2(a1[0] - a0[0], a1[1] - a0[1]), turn = Math.abs(an) > Math.PI / 5 && Math.abs(an) < Math.PI * .8;
  if (turn && !d.north) rot = an;
  if (!rot && !d.loop && Math.abs(a1[0] - a0[0]) > Math.abs(a1[1] - a0[1])) return { ...frontiereCouchee(c, d, A, B, NUM, raw), turn, sides: ["Haut", "Bas"] };
  const cs = Math.cos(rot), sn = Math.sin(rot), R = p => [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs, p[2], p[3]];
  const P0 = raw.map(R), box = d.loop ? [W * .227, 190, W * .546, H - 507] : [W * .285, 110, W * .43, H - 287], f = fit(P0, ...box), P = P0.map(f);
  c.fillStyle = B; c.fillRect(0, 0, W, H); c.fillStyle = A;
  const n = P[0][1] < P.at(-1)[1] ? P : [...P].reverse(), xe = n.at(-1)[0], all = d.loop ? [...P, P[0]] : [[n[0][0], 0], ...n, [xe, H]];
  if (d.loop) line(c, P); else line(c, [[0, 0], ...all, [0, H]]);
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
      const av = side === "L" ? e - GP - M : W - M - e - GP, li = []; let cur = "", bad = false;
      for (const w of words) {
        const t = cur + (cur && !cur.endsWith("-") ? " " : "") + w;
        if (c.measureText(t).width <= av) cur = t; else { if (cur) li.push(cur); cur = w; if (c.measureText(w).width > av) bad = true; }
      }
      li.push(cur);
      if (!bad && li.length <= q) return { li, e, h: 30 + li.length * L, y0, S, L, side };
    }
    return null;
  };
  // pied de page du côté le plus large
  const fs = d.loop ? "L" : xe > W / 2 ? "L" : "R", used = { L: [], R: [] };
  used[fs].push([H - 128, H]);
  if (rot) used[fs === "L" ? "R" : "L"].push([H - 135, H - 40]);   // flèche du nord
  const free = (sd, r) => !used[sd].some(u => r.y0 < u[1] + 14 && r.y0 + r.h > u[0] - 14), out = [], fail = [];
  if (d.loop) {
    // chaque étape du côté où elle se trouve (ou du côté choisi), dans l'ordre vertical, puis on écarte ce qui se touche
    const place = hand => { for (const sd of ["L", "R"]) {
      const g = items.filter(t => { if (hand && (t.side === "L" || t.side === "R")) return t.side === sd; const y = clamp(Math.round(t.p[1]), 0, HH - 1); return (Math.abs(t.p[0] - mn[y]) <= Math.abs(t.p[0] - mx[y])) === (sd === "L"); }).sort((a, b) => a.p[1] + dyOf(a) - b.p[1] - dyOf(b));
      let best = null;
      for (const S of [66, 58, 50, 44, 38, 32, 26]) {
        let ys = g.map(t => t.p[1] - S * .8 + dyOf(t)), ok = null;
        for (let it = 0; it < 60; it++) {
          const rs = g.map((t, i) => { for (let q = 0; q <= 260; q += 6) for (const s of [1, -1]) { const r = lay(t.name, sd, ys[i] + q * s, S); if (r && (sd !== fs || r.y0 + r.h < H - 142)) return r; } return null; });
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
    const seek = (t, sides, dys) => {
      let b = null;
      for (const S of [66, 56, 46, 38, 30]) {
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
    for (const t of d.handFirst(items)) {
      if (!t.name) continue;
      const side = t.side === "L" || t.side === "R" ? [t.side] : ["L", "R"];
      let b = seek(t, side, t.dy ? [t.dy] : auto);
      if (!b && d.byHand(t)) {
        b = seek(t, ["L", "R"], auto);
        if (b) d.issues.push(`« ${t.name} » ne tient pas à la place choisie : placement automatique. Essayez l'autre côté ou un autre décalage.`);
      }
      if (!b) { fail.push(t); continue; }
      last = b.side; used[b.side].push([b.y0, b.y0 + b.h]); out.push([t, b]);
    }
  }
  for (const [t, b] of out) {
    const L = b.side === "L", x = L ? b.e - GP : b.e + GP, co = d.loop ? A : L ? B : A, al = L ? "right" : "left";
    txt(c, t.n ? `${t.n}.  ${d.info(t)}` : T.start, x, b.y0 + 13, `600 14px ${F}`, co, al);
    b.li.forEach((s, i) => txt(c, s, x, b.y0 + 28 + (i + 1) * b.L - 4, big(b.S), co, al));
  }
  if (fail.length) d.issues.push(`Pas assez de place pour ${fail.map(t => `« ${t.name} »`).join(", ")} : retirez un nom (case « Carte » dans Étapes) ou raccourcissez-le.`);
  // repères sur la frontière
  c.textBaseline = "middle";
  for (const s of d.many ? d.stops.filter(s => s.onMap === false) : []) { c.fillStyle = "#fff"; c.beginPath(); c.arc(...pos(s).p, 4, 0, 7); c.fill(); }
  for (const t of items) {
    const r = t.n ? 12 : 9; c.fillStyle = "#fff"; c.beginPath(); c.arc(...t.p, r, 0, 7); c.fill();
    if (t.n) txt(c, `${t.n}`, t.p[0], t.p[1] + 1, `700 13px ${F}`, NUM, "center");
  }
  c.textBaseline = "alphabetic";
  const fc = d.loop ? A : fs === "L" ? B : A, fx = fs === "L" ? M : W - M, al = fs === "L" ? "left" : "right";
  const room = d.loop ? W * .5 : Math.max(240, (fs === "L" ? Math.min(...mn.slice(HH - 130)) - M : W - M - Math.max(...mx.slice(HH - 130))) - 20);
  fitTxt(c, d.title, fx, H - 92, 700, 19, F, fc, al, room); fitTxt(c, d.names, fx, H - 68, 400, 18, F, fc, al, room); fitTxt(c, d.join(d.dates, d.dist), fx, H - 45, 400, 18, F, fc, al, room);
  if (rot) {   // flèche du nord
    nord(c, fs === "L" ? W - 70 : 70, H - 84, rot, d.loop || fs === "L" ? A : B, F);
  }
  return { turn, sides: d.loop ? ["Dedans", "Autour"] : ["Gauche", "Droite"], sign: [fx, H - 18, fc, al], credit: [fs === "L" ? W - M : M, H - 18, d.loop ? A : fs === "L" ? A : B, fs === "L" ? "right" : "left"] };
}

// Chemin plus large que haut, nord en haut : une couleur au-dessus (A), l'autre en dessous (B).
// Chaque nom est tenu par un trait vertical, au-dessus ou en dessous du chemin.
function frontiereCouchee(c, d, A, B, NUM, raw) {
  const { W, H, T } = d, F = '"Archivo"', M = 44, GP = 24, big = S => `900 extra-condensed ${S}px ${F}`, FOOT = 128;
  const f = fit(raw, W * .09, H * .27, W * .82, H * .42), P = raw.map(f), n = P[0][0] < P.at(-1)[0] ? P : [...P].reverse();
  const all = [[0, n[0][1]], ...n, [W, n.at(-1)[1]]];
  c.fillStyle = B; c.fillRect(0, 0, W, H); c.fillStyle = A; line(c, [[0, 0], ...all, [W, 0]]); c.closePath(); c.fill();
  // bords haut et bas de la frontière, colonne par colonne
  const WW = Math.ceil(W), mn = new Float64Array(WW).fill(1e9), mx = new Float64Array(WW).fill(-1e9);
  for (let i = 1; i < all.length; i++) {
    const [a, b] = [all[i - 1], all[i]], q = Math.ceil(Math.abs(b[0] - a[0])) + 1;
    for (let k = 0; k <= q; k++) { const x = Math.round(a[0] + (b[0] - a[0]) * k / q), y = a[1] + (b[1] - a[1]) * k / q; if (x >= 0 && x < WW) { mn[x] = Math.min(mn[x], y); mx[x] = Math.max(mx[x], y); } }
  }
  const items = [d.zero, ...d.shown].map(t => ({ ...t, p: f(d.at(t.km)) })).filter(t => t.name || t.n);
  const info = t => t.n ? `${t.n}.  ${d.info(t)}` : T.start;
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
  for (const t of items) { c.fillStyle = "#fff"; c.beginPath(); c.arc(...t.p, t.n ? 12 : 9, 0, 7); c.fill(); if (t.n) txt(c, `${t.n}`, t.p[0], t.p[1] + 1, `700 13px ${F}`, NUM, "center"); }
  c.textBaseline = "alphabetic";
  fitTxt(c, d.title, M, H - 92, 700, 19, F, A, "left", W - 2 * M); fitTxt(c, d.names, M, H - 68, 400, 18, F, A, "left", W - 2 * M); fitTxt(c, d.join(d.dates, d.dist), M, H - 45, 400, 18, F, A, "left", W - 2 * M);
  return { sign: [M, H - 18, A, "left"], credit: [W - M, H - 18, A, "right"] };
}

// ================================================================== 2. ÉCRIT À PIED : les détours de chaque étape deviennent une ligne d'écriture
async function cahier(c, d) {
  const { W, H, T } = d, F = '"Schibsted Grotesk"', INK = d.mono ? "#2b2b2b" : "#1B2C8A", RED = d.mono ? "#111111" : "#D92B45", TX = "#1A1A2A", n = d.stops.length;
  c.fillStyle = "#FDFDFB"; c.fillRect(0, 0, W, H);
  const stp = n <= 16 ? 2 : 1, HEAD = 200, FOOT = 172;   // hauteurs du titre et des mentions du bas
  const G = Math.min(54, (H - HEAD - FOOT) / ((n - 1) * stp + 1.5)), u = G / 4;
  const tw = d.small ? 205 : 225, mgX = Math.ceil(tw / G) * G;
  c.lineWidth = G < 24 ? .45 : .7; c.strokeStyle = "rgba(120,150,215,.42)"; c.beginPath();
  for (let y = u * 2; y < H; y += u) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
  c.strokeStyle = "rgba(120,110,190,.5)"; c.beginPath();
  for (let x = mgX % G; x < W; x += G) { c.moveTo(x, 0); c.lineTo(x, H); }
  for (let y = u * 2; y < H; y += G) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
  c.strokeStyle = "#E2566E"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(mgX, 0); c.lineTo(mgX, H); c.stroke();
  const rowY = k => u * 2 + k * G, r0 = Math.ceil((HEAD + G * .5) / G);
  const mxk = Math.max(...d.stops.map(s => s.km - s.prevKm), 1), x0 = mgX + G * .5, LW = W - x0 - G * 1.2;
  c.strokeStyle = INK; c.lineCap = "round"; c.lineJoin = "round";
  d.stops.forEach((s, i) => {
    const y = rowY(r0 + i * stp), L = s.km - s.prevKm;
    if (L > .3) {
      const raw = d.samp(s.prevKm, s.km, .012, 3, 6000).map(p => [p[0] * d.kmPer, p[1] * d.kmPer]);
      // direction générale (lissage large) : l'écriture, ce sont les écarts autour d'elle
      const g = 22, r = g * 3, k = []; for (let q = -r; q <= r; q++) k.push(Math.exp(-q * q / 2 / g / g));
      const bs = raw.map((_, q) => { let a = 0, b = 0, w = 0; for (let j = -r; j <= r; j++) { const t = clamp(q + j, 0, raw.length - 1), v = k[j + r]; a += raw[t][0] * v; b += raw[t][1] * v; w += v; } return [a / w, b / w]; });
      const dv = raw.map((p, q) => { const a = bs[Math.max(0, q - 3)], b = bs[Math.min(bs.length - 1, q + 3)], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / h, uy = (b[1] - a[1]) / h, X = p[0] - bs[q][0], Y = p[1] - bs[q][1]; return [X * ux + Y * uy, -X * uy + Y * ux]; });
      const pc = dv.map(v => Math.abs(v[1])).sort((a, b) => a - b)[Math.floor(dv.length * .93)] || .01, kk = G * .62 / Math.max(pc, .004), m = G * (stp === 2 ? 1.05 : .62), soft = v => m * Math.tanh(v / m), LL = LW * L / mxk;
      const Q = dv.map((v, q) => { const yy = soft(v[1] * kk), xx = soft(v[0] * kk * 1.15); return [x0 + LL * q / (dv.length - 1) + xx - yy * .28, y - G * .42 + yy]; });
      let lo = 1e9, hi = -1e9; Q.forEach(p => { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); }); Q.forEach(p => p[0] = x0 + (p[0] - lo) / (hi - lo) * LL);
      const pen = Math.min(1, .45 + G / 60);
      for (let q = 1; q < Q.length; q++) { const a = Q[q - 1], b = Q[q], t = Math.atan2(b[1] - a[1], b[0] - a[0]); c.lineWidth = (.9 + 2.3 * Math.abs(Math.sin(t - .6)) ** 1.4) * pen; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); }
    }
    const f = z => `600 ${z}px ${F}`;
    if (G * stp >= 34) {
      txt(c, s.name, mgX - 14, y - 13, f(fitSize(c, s.name, 15, 9, f, mgX - 34)), TX, "right");
      fitTxt(c, `${s.date}, ${s.kmTxt}`, mgX - 14, y + 4, 400, 12.5, F, TX, "right", mgX - 34);
    } else {   // lignes serrées : nom et km sur la même ligne
      const z = Math.min(13, G * .68), km = `${d.num(s.dist, 0)} km`; c.font = `400 ${z}px ${F}`; const wk = c.measureText("000 km").width + 8;
      txt(c, km, mgX - 10, y - G * .2, `400 ${z}px ${F}`, TX, "right");
      txt(c, s.name, mgX - 10 - wk, y - G * .2, f(fitSize(c, s.name, z, 6, f, mgX - wk - 26)), TX, "right");
    }
  });
  if (G < 14) d.issues.push(`${n} jours sur une page : les lignes sont très serrées, ce style convient mieux jusqu'à 80 jours environ.`);
  const zt = fitSize(c, T.foot, 118, 40, z => `800 ${z}px ${F}`, W - x0 - 30);
  txt(c, T.foot, x0 - 6, Math.min(rowY(r0) - G * stp * .8 - 14, 215 - zt * .3) - (HEAD - 200), `800 ${zt}px ${F}`, RED, "left", -zt * .03);
  const y = Math.min(H - 100, rowY(r0 + (n - 1) * stp) + Math.max(48, G * .9)), RW = W - x0 - 30, who = d.join(d.names ? `${T.by} ${d.names}` : "", d.dates);
  if (who) fitTxt(c, who + ".", x0, y, 700, 27, F, RED, "left", RW);
  fitTxt(c, d.join(d.title, d.dist), x0, y + 28, 400, 17, F, TX, "left", RW);
  fitTxt(c, T.lines, x0, y + 51, 400, 17, F, TX, "left", RW);
  return { sign: [W / 2, H - 17, TX, "center"], credit: [W - 40, H - 17, TX, "right"] };
}

// ================================================================== 3. LA MOSAÏQUE : la carte en triangles, la trace d'une seule couleur
const TONS = {
  vert: [["#0D3B3A", "#16504A", "#22675A", "#377F6B", "#57997E", "#7FB396", "#AACCB0", "#D2E3CC", "#F1F5E6"], "#FF4A1C", "#0D3B3A"],
  bleu: [["#131B4D", "#1D2B6B", "#2B4089", "#4059A5", "#5F78BC", "#869ACE", "#AFBDDF", "#D5DDEE", "#F3F5FA"], "#FFC21A", "#131B4D"],
  terre: [["#4A1D2B", "#692C35", "#8A4040", "#A9594B", "#C3775C", "#D79877", "#E6B99A", "#F1D8C2", "#FBF2E7"], "#1238D6", "#4A1D2B"],
  mono: [["#808080", "#8E8E8E", "#9C9C9C", "#AAAAAA", "#B8B8B8", "#C6C6C6", "#D4D4D4", "#E4E4E4", "#F7F7F5"], "#0A0A0A", "#141414"],
};
async function mosaique(c, d, ton) {
  const { W, H, T } = d, [P, TR, INK] = TONS[ton], F = '"Familjen Grotesk"', L = d.shown, n = L.length, cols = d.large ? d.small ? 4 : 6 : d.small ? 3 : n > 12 ? 5 : 4, rws = Math.ceil(n / cols), BH = 128 + rws * 46, MH = H - BH;
  c.fillStyle = P[8]; c.fillRect(0, 0, W, H);
  const P0 = d.samp(0, d.totalKm, .05, 1.5, 9000), f = fit(P0, W * .107, 75, W * .786, MH - 150), S = P0.map(f);
  const nx = d.large ? Math.round(36 * W / d.S) : 36, s = W / nx, ny = Math.ceil(MH / s), E = [];
  const ele = await d.under(f, -s * 2, -s * 2, W + s * 2, MH + s * 2, s * .3);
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
  c.save(); c.beginPath(); c.rect(0, 0, W, MH); c.clip(); c.lineWidth = .8; c.lineJoin = "round";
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
  c.textBaseline = "middle"; L.forEach(q => { const p = f(d.at(q.km)); disc(p, 14); txt(c, `${q.n}`, p[0], p[1] + 1, `700 16px ${F}`, INK, "center"); }); c.textBaseline = "alphabetic";
  c.fillStyle = P[8]; c.fillRect(0, MH, W, BH);
  const M = 48, y = MH + 52, who = d.join(d.names, d.dates), where = d.join(d.dist, d.start.name && T.from(d.start.name));
  c.font = `600 18px ${F}`; const rw = Math.min(W * .55, Math.max(c.measureText(who).width, c.measureText(where).width));
  fitTxt(c, d.title, M, y, 700, 38, F, INK, "left", W - 2 * M - rw - 36, 14);
  fitTxt(c, who, W - M, y - 14, 600, 18, F, INK, "right", rw); fitTxt(c, where, W - M, y + 8, 400, 18, F, INK, "right", rw);
  const cw = (W - 2 * M) / cols;
  L.forEach((q, i) => {
    const x = M + Math.floor(i / rws) * cw, yy = y + 50 + (i % rws) * 46;
    txt(c, `${q.n}`, x, yy, `700 18px ${F}`, ton === "bleu" ? INK : TR);
    fitTxt(c, q.name, x + 28, yy, 600, 18, F, INK, "left", cw - 44); fitTxt(c, d.info(q), x + 28, yy + 18, 400, 14, F, INK, "left", cw - 44);
  });
  return { sign: [M, H - 16, INK, "left"], credit: [W - M, H - 16, INK, "right"] };
}

// ================================================================== 4. LES HORIZONS : la ligne d'horizon réelle de chaque étape
async function horizons(c, d) {
  const { W, H, T } = d, F = '"Bricolage Grotesque"', RT = 6371000 * 1.16, g_ = h => d.mono ? gris(h) : h;   // RT : rayon terrestre, réfraction comprise
  const [U, O, PK, Y, G, I, N] = ["#2B3BD1", "#FF5A2A", "#FFA9C6", "#FFE27A", "#0C5A43", "#CFE8F2", "#141B3C"].map(g_);
  const SETS = [[I, PK, O, N], [Y, I, G, N], [PK, O, U, N], [O, Y, PK, G], [I, U, N, O], [Y, O, N, U], [G, I, Y, O], [PK, Y, U, G], [U, PK, O, N], [Y, G, U, PK], [O, PK, N, Y], [I, G, O, U]];
  let prev = [], recent = [];
  const pick = () => { const q = SETS.find(q => !prev.includes(q[0]) && !recent.includes(q)) || SETS.find(q => !prev.includes(q[0])) || SETS[0]; recent = [...recent, q].slice(-7); return prev = q; };
  // beaucoup d'étapes : une bande par tronçon entre deux étapes nommées
  let last = 0, first = 1;
  const L = d.shown.map(s => { const o = { ...s, from: d.many ? last : s.prevKm, first: d.many ? first : s.n }; last = s.km; first = s.n + 1; o.len = Math.max(.5, o.km - o.from); return o; }), n = L.length;
  const xs = d.m.map(p => p[0]), ys = d.m.map(p => p[1]), mm = (a, f) => a.reduce((x, y) => f(x, y)), mg = 50 / d.kmPer;
  const far = await d.relief([mm(xs, Math.min) - mg, mm(ys, Math.min) - mg, mm(xs, Math.max) + mg, mm(ys, Math.max) + mg], .11 / d.kmPer, { maxTiles: 72, maxZoom: 10 });
  const top = 196, bot = H - 128, mean = L.reduce((q, s) => q + s.len, 0) / n, wt = L.map(s => .45 + .55 * s.len / mean), ws = wt.reduce((q, v) => q + v), FOV = 110, RAD = Math.PI / 180;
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
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  let y0 = top;
  L.forEach((s, i) => {
    const ele = s.near ? (x, y) => s.near(x, y) ?? far(x, y) : far, bs = s.v, p = bs.p, z0 = (ele(p[0], p[1]) ?? bs.z0 - 4) + 4, Z = [0, 1, 2].map(() => new Float64Array(W + 1)), sky = [];
    for (let x = 0; x <= W; x++) { const z = ray(ele, p, z0, bs.az + (x / W - .5) * FOV * RAD, 1.008); for (let q = 0; q < 3; q++) Z[q][x] = z[q]; sky.push(Math.max(...z)); }
    const mx = Math.max(...sky), md = [...sky].sort((a, b) => a - b)[Math.floor(sky.length * .4)], sh = (bot - top) * wt[i] / ws, k1 = W / (FOV * RAD), sc = clamp(sh * .3 / (mx - md + 1e-4), 1.2 * k1, 8 * k1), C = pick();
    c.save(); c.beginPath(); c.rect(0, y0, W, sh + .6); c.clip(); c.fillStyle = C[0]; c.fillRect(0, y0, W, sh + 1);
    Z.forEach((z, q) => { c.fillStyle = C[q + 1]; c.beginPath(); c.moveTo(0, y0 + sh + 2); for (let x = 0; x <= W; x++) c.lineTo(x, Math.min(y0 + sh + 2, y0 + sh * .36 + (mx - z[x]) * sc)); c.lineTo(W, y0 + sh + 2); c.fill(); });
    c.restore();
    const ink = contraste(C[0], N) >= contraste(C[0], "#FFFFFF") ? N : "#fff", fz = Math.min(19, sh * .3), r = T.seen(d.num(Math.round(p[3])), d.num(Math.round(z0 - 4)));
    c.font = `500 ${fz * .84}px ${F}`; const rw = Math.min(W * .4, c.measureText(r).width);
    fitTxt(c, `${s.first < s.n ? s.first + "–" : ""}${s.n}  ${s.name}`, 40, y0 + Math.min(27, sh * .36), 700, fz, F, ink, "left", W - 100 - rw);
    fitTxt(c, r, W - 40, y0 + Math.min(27, sh * .36), 500, fz * .84, F, ink, "right", rw);
    y0 += sh;
  });
  const t = T.horizons(d.stats[2].v, n), fs = fitSize(c, t, 112, 40, z => `800 ${z}px ${F}`, W - 80, z => -z * .013);
  txt(c, t, 36, 150, `800 ${fs}px ${F}`, N, "left", -fs * .013);
  const half = (W - 110) / 2;
  fitTxt(c, d.title, 40, H - 84, 700, 21, F, N, "left", half); fitTxt(c, d.join(d.names, d.dates, d.dist), 40, H - 58, 500, 18, F, N, "left", half);
  fitTxt(c, d.many ? T.realMany : T.real, W - 40, H - 84, 400, 15, F, N, "right", half); fitTxt(c, d.many ? T.high2Many : T.high2, W - 40, H - 62, 400, 15, F, N, "right", half);
  return { sign: [40, H - 17, N, "left"], credit: [W - 40, H - 17, N, "right"] };
}

// ================================================================== 5. LA LIGNE DE CRÊTE : le profil d'altitude sépare la carte du récapitulatif
const CRETES = {   // récapitulatif, terres basses, terres hautes, tracé, texte, mer (fonds clairs : + encre foncée des repères et des ombres)
  encre: ["#1B1D1A", "#CBD6C2", "#F7F3E9", "#D92D27", "#F4F1E8", "#A9C6CC"], foret: ["#113A2F", "#BFD6C4", "#F8F4E4", "#F0501A", "#F3F0DF", "#9CC4C6"],
  nuit: ["#16224F", "#BCCDE3", "#F7F5F0", "#F2482E", "#EEF1F7", "#8FB0D6"], vin: ["#571A2B", "#E6C9B2", "#FCF5EA", "#1C49D1", "#FBEFE2", "#B9CBD0"],
  blanc: ["#FFFFFF", "#AEC3B4", "#EDEFE6", "#D92D27", "#1C211E", "#A9C9D3", "#26332C"], casse: ["#F8F4EA", "#B9C4A4", "#EFE8D2", "#D2401F", "#26231C", "#A9C6CC", "#3A3A2A"],
  beige: ["#E9DCC3", "#C2B48F", "#F3E9D3", "#B8321C", "#33281B", "#A3BEC2", "#4A3A26"], monoclair: ["#FFFFFF", "#BDBDBD", "#EFEFED", "#101010", "#1B1B1B", "#C9CCCE", "#2A2A2A"],
  mono: ["#1B1B1B", "#CFCFCF", "#F7F7F5", "#101010", "#F4F4F2", "#B4B8BA"],
};
async function crete(c, d, ton) {
  const { W, H, T } = d, [BASE, LO, HI, TR, TX, SEA_, INK = BASE] = CRETES[ton], F = '"Barlow Condensed"', L = d.shown, n = L.length, M = 48;
  // en paysage, le récapitulatif tient en deux colonnes : titre et chiffres à gauche, étapes à droite
  const ML = d.large, BW = ML ? W * .47 - M : W - 2 * M, BX = M + BW / 2;
  const co = ML ? d.small ? 2 : 3 : d.small ? 3 : n > 12 ? 5 : n > 8 ? 4 : Math.max(1, Math.min(n, 4)), ro = Math.ceil(n / co), rh = ML && ro > 4 ? 40 : 44;
  const under = ML ? Math.max(292, 84 + ro * rh + 26) : 340 + ro * rh + 26;               // hauteur du récapitulatif, sous le profil
  const CH = Math.min(205, H * .13), C0 = Math.max(H * .42, H - under - CH), X0 = 46, X1 = W - 46, BM = Math.ceil(C0 + CH + 30);
  const P0 = d.samp(0, d.totalKm, .08, 2), f = fit(P0, W * .1, ML ? 60 : 80, W * .8, C0 - (ML ? 110 : 150)), P = P0.map(f);
  const ele = await d.under(f, 0, 0, W, BM, 1 / d.k);
  d.fillEle(ele);
  // relief ombré, teinte selon l'altitude (au plus 2400 px de large, agrandi ensuite)
  const q = Math.min(d.k, 2400 / W), w = Math.round(W * q), h = Math.round(BM * q), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h), E = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) E[y * w + x] = Math.max(0, ele(...f.inv(x / q, y / q)) ?? 0);   // fond des mers à plat
  const so = E.filter((_, i) => i % 97 === 0).sort(), lo = so[Math.floor(so.length * .03)], hi = so[Math.floor(so.length * .97)], px = d.kmPer * 1000 / f.s / q, A = rgb(LO), B = rgb(HI), D = rgb(INK), SEA = rgb(SEA_);
  const z = Math.min(6, 2600 / (hi - lo + 1) + 1.2) * Math.max(1, Math.sqrt(px * q / 180)), s = Math.max(1, Math.round(q));   // petite échelle : pentes accentuées
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = E[y * w + Math.max(0, x - s)], r = E[y * w + Math.min(w - 1, x + s)], u = E[Math.max(0, y - s) * w + x], b = E[Math.min(h - 1, y + s) * w + x], gx = (r - l) / (2 * s * px) * z, gy = (b - u) / (2 * s * px) * z, li = (.5 * gx + .5 * gy + .72) / Math.sqrt(1 + gx * gx + gy * gy) / .72;
    const t = clamp((E[i] - lo) / (hi - lo || 1), 0, 1), o = clamp((1 - li) * .42, 0, .5), v = clamp((li - 1) * .55, 0, .5);
    for (let p = 0; p < 3; p++) { let a = E[i] <= 0 ? SEA[p] : A[p] + (B[p] - A[p]) * t; a += (D[p] - a) * o; a += (255 - a) * v; im.data[i * 4 + p] = a; }
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); c.imageSmoothingQuality = "high"; c.drawImage(cv, 0, 0, W, BM);
  c.lineJoin = c.lineCap = "round"; line(c, P); if (d.loop) c.closePath(); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 11; c.stroke(); c.strokeStyle = TR; c.lineWidth = 6; c.stroke();
  const rond = (p, t, r) => { c.fillStyle = INK; c.strokeStyle = "#fff"; c.lineWidth = 2.5; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); c.stroke(); if (t) { c.textBaseline = "middle"; txt(c, t, p[0], p[1] + 1, `700 17px ${F}`, "#fff", "center"); c.textBaseline = "alphabetic"; } };
  if (d.many) d.stops.filter(v => v.onMap === false).forEach(v => { const p = f(d.at(v.km)); c.fillStyle = "#fff"; c.beginPath(); c.arc(p[0], p[1], 2.2, 0, 7); c.fill(); });
  if (!d.loop) rond(P[0], "", 9);
  L.forEach(v => rond(f(d.at(v.km)), `${v.n}`, 14));
  const photo = photoOf(c, d, { w: W - 88, h: C0 - 60 }, P, []);
  // profil d'altitude = bord supérieur du récapitulatif
  const N = Math.round(X1 - X0), al = [];
  for (let i = 0; i <= N; i++) { let a = 0; for (let j = 0; j < 5; j++) a += d.at(clamp((i + (j - 2) / 5) / N * d.totalKm, 0, d.totalKm))[2] || 0; al.push(a / 5); }
  const am = Math.min(...al), ax = Math.max(...al), Y = a => C0 + CH * (1 - (a - am) / (ax - am || 1)), cr = al.map((a, i) => [X0 + i, Y(a)]);
  c.fillStyle = BASE; line(c, [[0, H], [0, cr[0][1]], ...cr, [W, cr.at(-1)[1]], [W, H]]); c.closePath(); c.fill();
  if (INK !== BASE) { c.strokeStyle = INK; c.lineWidth = 2.6; line(c, [[-5, cr[0][1]], ...cr, [W + 5, cr.at(-1)[1]]]); c.stroke(); }   // fond clair : la crête est soulignée
  let der = -99;
  L.forEach(v => {
    const x = X0 + v.km / d.totalKm * N, y = Y(al[clamp(Math.round(x - X0), 0, N)]);
    c.strokeStyle = TX; c.globalAlpha = .45; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x, C0 + CH + 14); c.stroke(); c.globalAlpha = 1;
    if (x - der > 15) { txt(c, `${v.n}`, x, C0 + CH + 34, `700 19px ${F}`, TX, "center"); der = x; }
  });
  if (d.stats[3].v !== "—") { const t = d.stats[3].v, x = clamp(X0 + al.indexOf(ax), 60, W - 60); c.font = `700 21px ${F}`; c.textAlign = "center"; c.lineWidth = 5; c.strokeStyle = "rgba(255,255,255,.8)"; c.strokeText(t, x, C0 - 12); txt(c, t, x, C0 - 12, `700 21px ${F}`, INK, "center"); }
  // récapitulatif
  const name = (d.rest || d.ref).toUpperCase(), ls = z => z * .045, fs = fitSize(c, name, 112, 30, z => `700 ${z}px ${F}`, BW, ls), yt = C0 + CH + 66 + Math.max(fs * .74, 62);
  txt(c, name, BX, yt, `700 ${fs}px ${F}`, TX, "center", ls(fs));
  const yd = yt + 48, dt = d.join(d.rest && d.ref, d.dates), ds = fitSize(c, dt, 25, 12, z => `600 ${z}px ${F}`, BW - 80), dw = c.measureText(dt).width;
  txt(c, dt, BX, yd, `600 ${ds}px ${F}`, TX, "center");
  c.strokeStyle = TX; c.lineWidth = 2; c.lineCap = "butt"; c.beginPath(); c.moveTo(M, yd - 8); c.lineTo(BX - dw / 2 - (dt ? 22 : 0), yd - 8); c.moveTo(BX + dw / 2 + (dt ? 22 : 0), yd - 8); c.lineTo(M + BW, yd - 8); c.stroke();
  const ok = v => v && v !== "—", yy = yd + 50, S = d.stats.map(v => v.v);
  const it = [ok(S[0]) && [S[0]], ok(S[1]) && [T.climb(S[1])], d.names && [d.names, true], ok(S[2]) && [S[2]], ok(S[3]) && [T.top(S[3])]].filter(Boolean);
  let ns = 26, wd; do { ns -= .5; wd = it.map(([t, b]) => { c.font = `${b ? 700 : 600} ${ns}px ${F}`; return c.measureText(t).width + (b ? 28 : 0); }); } while (ns > 11 && wd.reduce((a, b) => a + b, 0) + 22 * (it.length - 1) > BW);
  const gp = it.length > 1 ? (BW - wd.reduce((a, b) => a + b)) / (it.length - 1) : 0; let x = M;
  it.forEach(([t, b], i) => { if (b) { c.fillStyle = TX; c.fillRect(x, yy - ns, wd[i], ns * 1.4); } txt(c, t, x + (b ? 14 : 0), yy, `${b ? 700 : 600} ${ns}px ${F}`, b ? BASE : TX); x += wd[i] + gp; });
  const LX = ML ? W * .47 + 50 : M, cw = (W - M - LX) / co, r0 = ML ? C0 + CH + 84 : yy + 52, rr = Math.min(rh, (H - 44 - r0) / ro);
  L.forEach((v, i) => { const X = LX + Math.floor(i / ro) * cw, y = r0 + (i % ro) * rr, a = v.n > 99 ? 36 : 26; txt(c, `${v.n}`, X, y, `700 20px ${F}`, TX); fitTxt(c, v.name, X + a, y, 600, 20, F, TX, "left", cw - a - 12); fitTxt(c, d.info(v), X + a, y + 17, 500, 15, F, TX, "left", cw - a - 12); });
  if (rr < 34) d.issues.push("Beaucoup d'étapes nommées pour ce format : la liste du bas est serrée. Décochez « Carte » pour quelques étapes.");
  return { photo, sign: [M, H - 15, TX, "left"], credit: [W - M, H - 15, TX, "right"] };
}

// ================================================================== 6. MINIMALISTE : un fond au choix, une seule encre (claire ou foncée selon le fond)
async function minimal(c, d, choice) {
  const { W, H, T } = d, fond = d.mono ? gris(choice) : choice, F = '"Familjen Grotesk"', INK = contraste(fond, "#FFFFFF") >= contraste(fond, "#1A1C19") ? "#FFFFFF" : "#1A1C19";
  c.fillStyle = fond; c.fillRect(0, 0, W, H);
  const P0 = d.samp(0, d.totalKm, .08, 3), BAS = H - (d.large ? 185 : 297), sx = d.small ? .2 : d.loop ? .205 : .24;   // en paysage : titre à gauche, marcheurs et dates à droite
  let f = d.large ? fit(P0, W * .2, 90, W * .6, BAS - 220) : fit(P0, W * sx, 130, W * (1 - 2 * sx), BAS - 330);
  // contexte : le trait de côte s'il y a la mer près du chemin, sinon une courbe de niveau
  const g = 5, nx = Math.ceil(W / g) + 1, ny = Math.ceil(H / g) + 1;
  const grille = async () => { const ele = await d.under(f, 0, 0, W + g, BAS + g, g / 2), E = new Float32Array(nx * ny).fill(NaN); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const e = ele(...f.inv(i * g, j * g)); if (e != null) E[j * nx + i] = e; } d.fillEle(ele); return E; };
  let E = await grille();
  const X = P0.map(p => f(p)), xs = X.map(p => p[0]), ys = X.map(p => p[1]), mm = (a, h) => a.reduce((x, y) => h(x, y)), bx = [mm(xs, Math.min) - 130, mm(xs, Math.max) + 130, mm(ys, Math.min) - 130, mm(ys, Math.max) + 130];
  let m = 0, t = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i * g > bx[0] && i * g < bx[1] && j * g > bx[2] && j * g < bx[3]) { t++; if (E[j * nx + i] <= 0) m++; }
  const mer = m / t > .03;
  if (mer) { f = d.large ? fit(P0, W * .27, 110, W * .46, BAS - 270) : fit(P0, W * .27, 220, W * .46, BAS - 500); E = await grille(); }
  const flou = (E, r) => { for (const [dx, dy] of [[1, 0], [0, 1]]) { const O = new Float32Array(E.length); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let a = 0, w = 0; for (let q = -r; q <= r; q++) { const x = i + q * dx, y = j + q * dy; if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const v = E[y * nx + x]; if (!isNaN(v)) { a += v; w++; } } O[j * nx + i] = w ? a / w : NaN; } E = O; } return E; };
  let niv = 0;
  if (mer) E = E.map(v => v <= 0 ? -20 : Math.min(20, v + 5));
  else { E = flou(flou(E, 7), 7); const al = []; for (let i = 0; i <= 400; i++) al.push(d.at(d.totalKm * i / 400)[2] || 0); al.sort((a, b) => a - b); niv = Math.round(al[200] / 100) * 100; }
  // lignes de niveau (marching squares), mises bout à bout
  const seg = new Map(), K = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`, add = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const k = K(...p); (seg.get(k) || seg.set(k, []).get(k)).push(q); } };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [E[j * nx + i], E[j * nx + i + 1], E[(j + 1) * nx + i + 1], E[(j + 1) * nx + i]].map(v => v - niv - .01); if (v.some(isNaN)) continue;
    const co = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], Q = [];
    for (let q = 0; q < 4; q++) { const a = v[q], b = v[(q + 1) % 4]; if (a > 0 !== b > 0) { const t = a / (a - b), A = co[q], B = co[(q + 1) % 4]; Q.push([(A[0] + (B[0] - A[0]) * t) * g, (A[1] + (B[1] - A[1]) * t) * g]); } }
    for (let q = 0; q + 1 < Q.length; q += 2) add(Q[q], Q[q + 1]);
  }
  const vu = new Set(), Ls = [], suivre = k => { const l = []; while (k) { vu.add(k); l.push(k.split(",").map(Number)); k = (seg.get(k) || []).map(p => K(...p)).find(q => !vu.has(q)); } return l; };
  for (const [k, v] of seg) if (v.length === 1 && !vu.has(k)) Ls.push(suivre(k));
  for (const k of seg.keys()) if (!vu.has(k)) { const l = suivre(k); if (l.length > 2) l.push(l[0]); Ls.push(l); }
  const long = l => l.reduce((a, p, i) => i ? a + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0, 0);
  c.save(); c.beginPath(); c.rect(0, 0, W, BAS - 20); c.clip(); c.strokeStyle = INK; c.globalAlpha = .6; c.lineWidth = 1.5; c.lineJoin = "round";
  Ls.filter(l => long(l) > (mer ? 60 : 260)).forEach(l => { for (let r = 0; r < 2; r++) l = l.map((p, i) => i && i < l.length - 1 ? [(l[i - 1][0] + 2 * p[0] + l[i + 1][0]) / 4, (l[i - 1][1] + 2 * p[1] + l[i + 1][1]) / 4] : p); line(c, l); c.stroke(); });
  c.restore();
  const gr = c.createLinearGradient(0, BAS - 170, 0, BAS - 20); gr.addColorStop(0, fond + "00"); gr.addColorStop(1, fond); c.fillStyle = gr; c.fillRect(0, BAS - 170, W, 170);
  const P = P0.map(f); c.lineCap = c.lineJoin = "round"; line(c, P); if (d.loop) c.closePath(); c.strokeStyle = fond; c.lineWidth = 24; c.stroke(); c.strokeStyle = INK; c.lineWidth = 11; c.stroke();
  // étapes et noms, sans chevaucher le chemin ni les autres noms
  if (d.many) d.stops.filter(s => s.onMap === false).forEach(s => { const p = f(d.at(s.km)); c.fillStyle = fond; c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fill(); });
  const it = [d.zero, ...d.shown].slice(d.loop ? 1 : 0).map(s => ({ s, p: f(d.at(s.km)) })), S = it.length > 13 ? 17 : 20, pris = it.map(({ p }) => [p[0] - 11, p[1] - 11, 22, 22]);
  const seuil = P.filter((_, i) => i % 3 === 0);
  const libre = (x, y, w, h) => { if (x < 30 || x + w > W - 30 || y < 40 || y + h > BAS - 10) return -1; for (const b of pris) if (x < b[0] + b[2] + 8 && b[0] < x + w + 8 && y < b[1] + b[3] + 3 && b[1] < y + h + 3) return -1; let m = 99; for (const t of seuil) { const dx = Math.max(x - t[0], 0, t[0] - x - w), dy = Math.max(y - t[1], 0, t[1] - y - h); if (dx < m && dy < m) m = Math.min(m, Math.hypot(dx, dy)); } return m < 11 ? -1 : m; };
  d.handFirst(it, o => o.s).forEach(({ s, p }) => {
    c.font = `600 ${S}px ${F}`; const w = c.measureText(s.name).width, h = S; let b = null;
    // côté et décalage choisis dans Étapes ; sinon, la place libre la plus proche
    const cotes = s.side === "L" ? [-1] : s.side === "R" ? [1] : [1, -1];
    const lieux = R => s.dy ? cotes.map(sd => [sd, sd * R, s.dy, 0]) : cotes.flatMap(sd => [0, -.35, .35, -.7, .7, -1, 1].map(v => [sd, sd * R * Math.sqrt(1 - v * v * .98), v * R, Math.abs(v)]));
    if (s.name) for (let R = 22; R <= 170 && !b; R += 6) for (const [sd, dx, dy, v] of lieux(R)) { const cx = p[0] + dx, y = p[1] + dy - h / 2, x = sd > 0 ? cx : cx - w, l = libre(x, y, w, h); if (l < 0) continue; const q = v * 10 - Math.min(l, 20) * .2; if (!b || q < b.q) b = { x, y, q, sd, R: Math.max(R, Math.abs(s.dy || 0)) }; }
    if (!b && s.name && d.byHand(s)) {   // aucune place libre : le choix de la personne l'emporte, et on le signale
      const sd = cotes[0], x = clamp(sd > 0 ? p[0] + 22 : p[0] - 22 - w, 30, W - 30 - w), y = clamp(p[1] + (s.dy || 0) - h / 2, 40, BAS - 10 - h);
      b = { x, y, sd, R: Math.abs(s.dy || 0) }; d.issues.push(`Le nom « ${s.name} » touche le chemin, un autre nom ou le bord : essayez l'autre côté ou un autre décalage dans Étapes.`);
    }
    c.fillStyle = fond; c.beginPath(); c.arc(p[0], p[1], 8.5, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
    if (!b) { if (s.name) d.issues.push(`Pas de place libre pour « ${s.name} » : décochez « Carte » pour une étape voisine, ou raccourcissez le nom.`); return; }
    pris.push([b.x, b.y, w, h]);
    if (b.R > 44) { c.lineWidth = 1.3; c.beginPath(); const ex = b.sd > 0 ? b.x - 5 : b.x + w + 5, ey = b.y + h / 2, a = Math.atan2(ey - p[1], ex - p[0]); c.moveTo(p[0] + Math.cos(a) * 13, p[1] + Math.sin(a) * 13); c.lineTo(ex, ey); c.stroke(); }
    c.fillStyle = fond; c.globalAlpha = .85; c.fillRect(b.x - 4, b.y - 1, w + 8, h + 3); c.globalAlpha = 1; txt(c, s.name, b.x, b.y + h * .84, `600 ${S}px ${F}`, INK);
  });
  const photo = photoOf(c, d, { w: W - 88, h: BAS - 80 }, P, pris.map(b => [b[0], b[1], b[0] + b[2], b[1] + b[3]]));
  const gros = (d.rest ? d.ref : d.title).toUpperCase(), pet = d.rest.toUpperCase(), e1 = z => z * .14, e2 = z => z * .2; let y = BAS + 72;
  if (d.large) {
    const M = 60, w = W * .56, w2 = W - 2 * M - w - 40, z1 = fitSize(c, gros, 74, 24, z => `500 ${z}px ${F}`, w, e1);
    txt(c, gros, M, y, `500 ${z1}px ${F}`, INK, "left", e1(z1));
    if (pet) { const z2 = fitSize(c, pet, 23, 10, z => `500 ${z}px ${F}`, w, e2); txt(c, pet, M, y + 42, `500 ${z2}px ${F}`, INK, "left", e2(z2)); }
    fitTxt(c, d.names, W - M, y + 10, 600, 24, F, INK, "right", w2); fitTxt(c, d.join(d.dates, d.dist), W - M, y + 42, 400, 21, F, INK, "right", w2);
    if (!mer && Ls.length) txt(c, T.fine(d.num(niv)), M, H - 17, `400 12px ${F}`, INK, "left");
    return { photo, sign: [W / 2, H - 17, INK, "center"], credit: [W - M, H - 17, INK, "right"] };
  }
  const z1 = fitSize(c, gros, 82, 24, z => `500 ${z}px ${F}`, W - 160, e1); txt(c, gros, W / 2, y, `500 ${z1}px ${F}`, INK, "center", e1(z1));
  if (pet) { const z2 = fitSize(c, pet, 25, 10, z => `500 ${z}px ${F}`, W - 160, e2); y += 48; txt(c, pet, W / 2, y, `500 ${z2}px ${F}`, INK, "center", e2(z2)); }
  y += 54; fitTxt(c, d.names, W / 2, y, 600, 24, F, INK, "center", W - 120); fitTxt(c, d.join(d.dates, d.dist), W / 2, y + (d.names ? 32 : 4), 400, 21, F, INK, "center", W - 120);
  if (!mer && Ls.length) txt(c, T.fine(d.num(niv)), 40, H - 17, `400 12px ${F}`, INK, "left");
  return { photo, sign: [W / 2, H - 40, INK, "center"], credit: [W - 40, H - 17, INK, "right"] };
}

// ================================================================== 7. LE RÉCIT : le voyage raconté, le blanc entre les mots est le chemin
const ETAPES = ["#2447E0", "#0B8A4B", "#C81E78", "#A86400", "#008791", "#7C33C4", "#16213F", "#6E8200", "#0B74BC", "#7A1F52", "#A0561A", "#56657A"];
const VILLES = ["#2447E0", "#E8590C", "#0B8A4B", "#C81E78", "#7C33C4", "#008791", "#C92A2A", "#A86400", "#0B74BC", "#6E8200", "#B0307A", "#1F7A5C"];
async function recit(c, d, choice) {
  const { W, H, T } = d, vil = choice !== "etapes", F = '"Barlow Condensed"', INK = !d.mono ? vil ? "#14150F" : "#17643A" : "#8A8A86", RED = d.mono ? "#111111" : "#FF4B2B", M = 46;
  const col = i => d.mono ? "#0A0A0A" : choice === "villes" ? VILLES[i % VILLES.length] : vil ? choice : ETAPES[i % ETAPES.length];
  c.fillStyle = "#F7F8F4"; c.fillRect(0, 0, W, H);
  const up = t => t.replace(/[\u00a0\u202f]/g, " ").toLocaleUpperCase(T.locale), lang = d.lang === "en" || d.lang === "es" ? d.lang : "fr";
  let prev = d.start.name, a0 = 0;
  const SU = d.stops.map(s => {
    const day = s.when ? s.when.toLocaleDateString(T.locale, { weekday: "long", day: "numeric", month: "long" }) : s.date;
    let hi = -1; for (; a0 < d.track.length && d.track[a0][3] <= s.km; a0++) if (d.track[a0][3] >= s.prevKm && d.track[a0][2] != null) hi = Math.max(hi, d.track[a0][2]);
    const r = T.stage(day, prev, s.name, d.num(s.dist, 1)) + (s.dplus != null ? T.up(d.num(Math.round(s.dplus / 10) * 10)) : "") + (hi > 0 ? T.high(d.num(Math.round(hi))) : "") + ". "; prev = s.name;
    return up(r);
  });
  const intro = d.names ? up(T.walk(d.names, /[&,+]| (et|and|y|e) /i.test(d.names))) : "";
  const NM = d.stops.map(q => lang === "fr" ? up(q.name).replace(/^LES? /, "") : up(q.name));
  // flux de texte : une liste de [caractère, couleur]
  const flux = [...intro].map(h => [h, INK]), KN = [];
  const DEP = lang === "fr" ? up(d.start.name || "").replace(/^LES? /, "") : up(d.start.name || ""), KD = DEP && SU.length ? SU[0].indexOf(DEP, up(d.stops[0].date || "").length ? SU[0].indexOf(",") : 0) : -1;   // nom du départ
  SU.forEach((t, i) => { const at = t.lastIndexOf(NM[i]); KN.push(at < 0 || !NM[i] ? -1 : flux.length + at); for (const h of t.split("")) flux.push([h, vil ? INK : col(i)]); });
  const size = 21, lh = 22, top = 44, R0 = Math.floor((H - top - 150) / lh);
  // Nord en haut ; le numéro de chaque étape, dans le blanc du chemin, donne l'ordre de lecture.
  // Au choix : carte tournée pour que l'arrivée soit en bas (flèche du nord à l'appui), les villes se lisent alors dans l'ordre.
  const raw = d.samp(0, d.totalKm, .1, 2.5, 4000), an = Math.atan2(raw.at(-1)[0] - raw[0][0], raw.at(-1)[1] - raw[0][1]), turn = !d.loop && Math.abs(an) > Math.PI / 5, rot = turn && !d.north ? an : 0;
  const cs0 = Math.cos(rot), sn0 = Math.sin(rot), tour = p => [p[0] * cs0 - p[1] * sn0, p[0] * sn0 + p[1] * cs0, p[2], p[3]];
  const P0 = raw.map(tour), f0 = fit(P0, d.loop ? W * .15 : W * .178, top + lh * 1.5, W * (d.loop ? .7 : .644), R0 * lh - lh * 3), P = P0.map(f0), f = p => f0(tour(p)), V = 15;
  c.font = `700 ${size}px ${F}`; c.textAlign = "left";
  // intervalles occupés par le chemin sur la ligne de texte j
  const rang = j => {
    const ya = top + j * lh, yb = ya + lh, iv = [], mg = [];
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (Math.max(a[1], b[1]) >= ya + 1 - V * .5 && Math.min(a[1], b[1]) <= yb - 1 + V * .5) iv.push([Math.min(a[0], b[0]) - V, Math.max(a[0], b[0]) + V]); }
    iv.sort((a, b) => a[0] - b[0]);
    for (const v of iv) { const l = mg.at(-1); if (l && v[0] <= l[1] + 14) l[1] = Math.max(l[1], v[1]); else mg.push([...v]); }
    return mg;
  };
  const RG = Array.from({ length: R0 }, (_, j) => rang(j));
  // ville d'étape : au bord du chemin, sur la ligne où se trouve le point d'étape (l'arrivée d'abord)
  const lieu = i => i < 0 ? { nom: DEP, k: intro.length + KD, km: 0, name: d.start.name, col: d.mono ? "#0A0A0A" : choice === "villes" ? RED : choice } : { nom: NM[i], k: KN[i], km: d.stops[i].km, name: d.stops[i].name, col: col(i) };
  const anc = new Map(), named = d.shown.map(s => s.n - 1).filter(i => KN[i] >= 0);
  // chemin couché (nord en haut) : une ville ne doit pas se retrouver plus près du numéro d'une autre étape que du sien
  const couche = turn && !rot, PT = couche ? [...(KD < 0 ? [] : [-1]), ...named].map(i => [i, f(d.at(lieu(i).km))]) : [];
  const ecart = (p, x, w, j) => Math.hypot(Math.max(x - p[0], 0, p[0] - x - w), top + (j + .5) * lh - p[1]);
  const ambigu = (i, p, x, w, j) => PT.some(([q, o]) => q !== i && ecart(o, x, w, j) < ecart(p, x, w, j) + 6);
  if (vil) [...named.slice(-1), ...(d.loop || KD < 0 ? [] : [-1]), ...named.slice(0, -1)].forEach(i => {
    const p = f(d.at(lieu(i).km)), j0 = Math.floor((p[1] - top) / lh), w = c.measureText(lieu(i).nom).width + 6;
    for (const dj of [0, 1, -1, 2, -2, 3, -3]) {
      const j = j0 + dj; if (anc.has(j) || j < 0 || j >= R0) continue;
      const mg = RG[j]; let g = -1, bd = 60;
      mg.forEach((v, u) => { const e = p[0] < v[0] ? v[0] - p[0] : p[0] > v[1] ? p[0] - v[1] : 0; if (e < bd) { bd = e; g = u; } });
      if (g < 0) continue;
      const l = [g ? mg[g - 1][1] : M, mg[g][0]], r = [mg[g][1], mg[g + 1] ? mg[g + 1][0] : W - M];
      // bord du blanc trop loin du point d'étape : on cherchera plutôt au-dessus ou en dessous
      const bon = x => !couche || (Math.abs((x < p[0] ? x + w : x) - p[0]) < 110 && !ambigu(i, p, x, w, j));
      if (r[1] - r[0] >= w && bon(r[0])) { anc.set(j, { i, x: r[0], side: "d", g: l[1] }); return; }
      if (l[1] - l[0] >= w && bon(l[1] - w)) { anc.set(j, { i, x: l[1], side: "g" }); return; }
    }
    // au-dessus ou en dessous du chemin, à la verticale du point
    for (const strict of couche ? [true, false] : []) for (const dj of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
      const j = j0 + dj; if (anc.has(j) || j < 0 || j >= R0) continue;
      const lim = [M, ...RG[j].flat(), W - M];
      for (let u = 0; u < lim.length; u += 2) {
        const [a, b] = [lim[u], lim[u + 1]], x = clamp(p[0] - w / 2, a, b - w);
        if (b - a < w || Math.abs(x + w / 2 - p[0]) > w / 2 + 30) continue;
        // une ville trop près du bord laisserait un trou : elle se colle au bord
        const x1 = x - a < 60 ? a : b - x - w < 60 && b - w - a >= 60 ? b - w : x;
        if (strict && ambigu(i, p, x1, w, j)) continue;
        anc.set(j, { i, x: x1, side: "m" }); return;
      }
    }
    d.issues.push(`« ${lieu(i).name} » n'a pas trouvé de place au bord du chemin : ce nom reste en noir dans le texte.`);
  });
  const LN = flux.length, at = q => flux[((q % LN) + LN) % LN];
  const runs = (t, cs, a, y, e) => {   // écrit une portion de ligne, couleur par couleur
    for (let q = 0; q < t.length;) { let r = q; while (r < t.length && cs[r] === cs[q]) r++; c.fillStyle = cs[q]; put(c, t.slice(q, r), a + (q ? c.measureText(t.slice(0, q)).width + e * q : 0), y, e); q = r; }
  };
  // Les mots ne sont jamais coupés (sauf après un trait d'union) : la ligne est étirée pour remplir la place,
  // et ce qui reste de vide va du côté opposé au chemin.
  const fin = q => /[ -]/.test(at(q - 1)[0]) || at(q)[0] === " ";
  const bloc = (s, e, a, b, y, paint, versDroite) => {
    while (e > s && at(e - 1)[0] === " ") e--;
    let t = "", cs = []; for (let q = s; q < e; q++) { t += at(q)[0]; cs.push(paint?.(q) || at(q)[1]); }
    if (!t) return;
    const w = c.measureText(t).width, g = t.length - 1, sx = clamp((b - a) / w, .94, 1.12), ls = g ? clamp(((b - a) / sx - w) / g, -.4, 3.2) : 0;
    c.save(); c.translate(versDroite ? b - (w + ls * g) * sx : a, 0); c.scale(sx, 1); runs(t, cs, 0, y, ls); c.restore();
  };
  const poser = (a, b, k, y, paint, versDroite) => {   // remplit [a, b] à partir du caractère k ; renvoie le suivant
    while (at(k)[0] === " ") k++;
    let t = "", e = k; for (let q = k; q < k + LN; q++) { t += at(q)[0]; if (fin(q + 1)) { if (c.measureText(t.trimEnd()).width * .95 > b - a) break; e = q + 1; } }
    bloc(k, e, a, b, y, paint, versDroite);
    return e;
  };
  const finir = (a, b, e, y, paint) => {   // remplit [a, b] à reculons, pour finir pile au caractère e
    while (at(e - 1)[0] === " ") e--;
    let t = "", s = e; for (let q = e - 1; q > e - LN; q--) { t = at(q)[0] + t; if (at(q - 1)[0] === " " || at(q - 1)[0] === "-") { if (c.measureText(t).width * .95 > b - a) break; s = q; } }
    bloc(s, e, a, b, y, paint, true);
  };
  let k = 0;
  if (LN > 20) for (let j = 0; j < R0; j++) {
    const y = top + (j + 1) * lh - 3, segs = []; let x = M;
    for (const v of RG[j]) { if (v[0] - x > 14) segs.push([x, v[0]]); x = v[1]; }
    if (W - M - x > 14) segs.push([x, W - M]);
    const A = anc.get(j), L = A && lieu(A.i), K = L?.k, N = L?.nom.length, paint = q => A && q >= K && q < K + N ? L.col : null;
    for (const [a, b] of segs) {
      if (A?.side === "m" && A.x >= a - 1 && A.x < b) { if (A.x - a > 14) finir(a, A.x - 5, K, y, paint); k = poser(A.x, b, K, y, paint); }
      else if (A?.side === "d" && Math.abs(b - A.g) < 1) { finir(a, b, K, y, paint); k = K; }
      else if (A?.side === "g" && Math.abs(b - A.x) < 1) { finir(a, b, K + N, y, paint); k = K + N; }
      else if (A?.side === "d" && Math.abs(a - A.x) < 1) k = poser(a, b, K, y, paint);
      else k = poser(a, b, k, y, null, b < W - M - 1);
    }
  }
  [P[0], P.at(-1)].slice(d.loop ? 1 : 0).forEach(p => { c.fillStyle = RED; c.beginPath(); c.arc(p[0], p[1], 11, 0, 7); c.fill(); });
  // numéro de chaque étape nommée, dans le blanc du chemin, à côté de sa ville : l'ordre se lit quel que soit le tracé
  const pris = d.loop ? [] : [P[0]]; c.textBaseline = "middle";
  [...d.shown].reverse().forEach((s, q) => {
    const p = q ? f(d.at(s.km)) : P.at(-1); if (pris.some(b => Math.hypot(b[0] - p[0], b[1] - p[1]) < 17)) return;
    pris.push(p); txt(c, `${s.n}`, p[0], p[1] + 1, `700 ${q ? 23 : 17}px ${F}`, q ? col(s.n - 1) : "#fff", "center");
  });
  c.textBaseline = "alphabetic";
  if (rot) nord(c, W - M - 22, H - 92, rot, INK, F);
  fitTxt(c, d.title, M, H - 84, 700, 44, F, RED, "left", W - 2 * M - (rot ? 80 : 0));
  const who = d.join(d.names, d.dates);
  fitTxt(c, [who && who + ".", d.dist + ".", T.white].filter(Boolean).join(" "), M, H - 50, 500, 23, F, d.mono ? "#333333" : INK, "left", W - 2 * M);
  return { turn, sign: [M, H - 17, INK, "left"], credit: [W - M, H - 17, INK, "right"] };
}

// ================================================================== entrée
const DRAW = { recit, frontiere, horizons, cahier, mosaique, crete, minimal };

// Même rôle que renderPoster (js/poster.js) : page = { wPx, hPx, poster } ; poster est recalé sur la feuille entière.
export async function renderStyle(canvas, model, page, { onProgress } = {}) {
  const key = styleOf(model.style), choice = model.mono && STYLES[key].colors && !STYLES[key].free ? (STYLES[key].colors[model.styleColor]?.light ? "monoclair" : "mono") : styleColor(key, model.styleColor);
  // petite feuille (carte postale) : maquette plus étroite, donc textes proportionnellement plus gros
  // S : petit côté de la feuille, en px de maquette ; en paysage, c'est la hauteur
  const wMm = Math.min(page.wMm || FORMATS.A3.w, page.hMm || Infinity), S = wMm < 130 ? 860 : 1123, k = Math.min(page.wPx, page.hPx) / S, W = page.wPx / k, H = page.hPx / k;
  page.poster = { x: 0, y: 0, k };
  await loadStyleFonts([model.title, model.participants, model.datesText, model.start.name, ...model.stops.map(s => s.name + s.dayLabel)].join("") + "AZazÉéèàçñóíúáü’–");
  canvas.width = page.wPx; canvas.height = page.hPx;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Image trop grande pour ce navigateur");
  c.setTransform(k, 0, 0, k, 0, 0); c.textBaseline = "alphabetic";
  const d = prepare(model, { W, H, S, k }, { onProgress, hd: k > 1.9 });
  if (!d.stops.length) { c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); txt(c, "Ajoutez au moins une étape pour voir ce style.", W / 2, H / 2, "500 24px Inter", "#5d665c", "center"); return { missingTiles: 0, totalTiles: 0, issues: ["Ce style a besoin d'au moins une étape."] }; }
  const r = await DRAW[key](c, d, choice);
  // signature et sources (mention obligatoire pour OpenStreetMap et le relief)
  c.globalAlpha = .9; txt(c, "MY TRACK Editions", r.sign[0], r.sign[1], '600 10px "Archivo"', r.sign[2], r.sign[3]);
  const credit = model.credit.custom || [`${d.T.track} : ${model.credit.track}`, ...d.credit].join(". ");
  c.globalAlpha = .75; fitTxt(c, credit, r.credit[0], r.credit[1], 400, 8, '"IBM Plex Sans Condensed"', r.credit[2], r.credit[3], W * (r.sign[3] === "center" && r.sign[1] === r.credit[1] ? .4 : .74), 5);
  c.globalAlpha = 1; c.setTransform(1, 0, 0, 1, 0, 0);
  return { missingTiles: d.missing, totalTiles: d.tiles, photo: r.photo || null, issues: d.issues, turn: !!r.turn, sides: r.sides };
}
