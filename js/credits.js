// Crédits à la verticale le long du bord droit de chaque affiche, lus de bas en haut, à l'intérieur de la coupe,
// et logo dans le coin choisi pour chaque style (Julie, 24/12). L'affiche occupe toute la feuille : les crédits se posent
// dans sa marge de droite, sur l'image adoucie.
// Ils restent en place quand plusieurs affiches sont imprimées sur la même feuille puis découpées.
// Le même code sert aux images à partager, où les tailles sont comptées pour un écran de téléphone.

import { TILES, RELIEF, styleOf, contraste } from "./config.js";

const PT = 25.4 / 72, FONT = '"IBM Plex Sans Condensed", "Arial Narrow", sans-serif', LEAD = 1.2;
const OSM = "openstreetmap.org/copyright";   // adresse demandée par OpenStreetMap sur les cartes imprimées
const SITE = "jumgx.github.io/mytrack";
const MADE = { fr: ["Tracé", "Créé avec"], en: ["Route", "Made with"], es: ["Trazado", "Hecho con"] };

// Taille du texte, en points (Julie, 24/12) : 5 en carte postale (jusqu'à l'A5), 6 en A4, 8 au-delà
export const creditPt = (w, h) => w * h <= 148 * 210 ? 5 : w * h <= 210 * 297 ? 6 : 8;

// relief : citer les sources du relief ; sans précision, dès que le style peut en dessiner un
const NO_RELIEF = ["carte", "recit", "frontiere", "cahier"];
export function creditText(model, relief = !NO_RELIEF.includes(styleOf(model.style))) {
  const [track, made] = MADE[model.lang] || MADE.fr;
  const own = String(model.credit.custom || "").trim();
  const text = own || [styleOf(model.style) === "carte" && TILES.credit, `${track} : ${model.credit.track}`, relief && RELIEF.credit].filter(Boolean).join(". ");
  const osm = text.includes(OSM) ? text : text.replace(/OpenStreetMap contributors/, `$& (${OSM})`);
  return `${osm.replace(/[.\s]+$/, "")}. ${made} ${SITE}`;
}

function wrap(c, text, max) {
  const out = []; let l = "";
  for (const m of text.split(/\s+/)) { const t = l ? l + " " + m : m; if (l && c.measureText(t).width > max) { out.push(l); l = m; } else l = t; }
  return l ? [...out, l] : out;
}

// Colonne des crédits, dans l'unité de len (hauteur de l'affiche) : side, sa largeur depuis le bord droit, marge de coupe pad comprise.
// logo, logoH : taille du logo
function measure(c, text, len, { size, logo, pad, inner }) {
  c.font = `400 100px ${FONT}`;
  const run = len - 2 * pad, lines = wrap(c, text, run * 100 / size);
  return { size, logo, logoH: logo * LOGO_R, pad, run, side: lines.length * size * LEAD + pad + inner };
}
const LOGO_R = 400 / 1374;   // hauteur / largeur de assets/logo-affiche.png

// Affiche imprimée de w × h mm. Tout est en mm.
export function printBand(c, text, w, h) {
  const s = Math.min(w, h), size = creditPt(w, h) * PT;
  return measure(c, text, h, { size, logo: Math.max(24, s * .18), pad: Math.max(3, s * .012), inner: size * .6 });
}
// Image à partager : environ 11 points une fois l'image, large de imageW, vue en pleine largeur sur un téléphone.
export function screenBand(c, text, imageW, len) {
  const size = imageW * 11 / 390;
  return measure(c, text, len, { size, logo: imageW * .24, pad: imageW * .016, inner: size * .5 });
}

const INK = "#1a1c19", WHITE = "#ffffff";
const hex = p => "#" + [...p].slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
// Couleurs moyennes d'une zone, réduite à a × b cases
function moyenne(c, x, y, w, h, a, b) {
  const o = document.createElement("canvas"); o.width = a; o.height = b; const g = o.getContext("2d", { willReadFrequently: true });
  // réduction par étapes : chaque pixel compte
  let src = c.canvas, [sx, sy, sw, sh] = [x, y, w, h];
  while (sw > a * 2 || sh > b * 2) {
    const t = document.createElement("canvas"); t.width = Math.max(a, Math.ceil(sw / 2)); t.height = Math.max(b, Math.ceil(sh / 2));
    t.getContext("2d").drawImage(src, sx, sy, sw, sh, 0, 0, t.width, t.height); src = t; [sx, sy, sw, sh] = [0, 0, t.width, t.height];
  }
  g.drawImage(src, sx, sy, sw, sh, 0, 0, a, b); return { o, px: g.getImageData(0, 0, a, b).data };
}
const vert = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), M = Math.max(r, g, b); return M === g && M - Math.min(r, g, b) > M * .15 && b < g * .97; };

const logos = {};
const loadLogo = name => logos[name] ||= new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => { delete logos[name]; ok(null); }; i.src = new URL(`../assets/${name}.png`, import.meta.url).href; });
export async function loadBand() {   // tout ce qu'il faut avant de mesurer et de dessiner
  const [ink, white] = await Promise.all([loadLogo("logo-affiche"), loadLogo("logo-affiche-blanc"), document.fonts.load(`400 20px "IBM Plex Sans Condensed"`).catch(() => null)]);
  return { ink, white };
}

const pret = c => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; if ("filter" in c) c.filter = "none"; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; };

// Crédits dans la marge droite d'une affiche de w × h pixels ; k : pixels par unité de `band`.
// L'image continue jusqu'au bord : elle est seulement adoucie sous le texte, qui passe du noir au blanc selon ce qu'il traverse.
export function drawCredits(c, band, { w, h, k, text }) {
  c.save(); pret(c);
  const size = band.size * k, step = size * LEAD, pad = band.pad * k;
  c.font = `400 100px ${FONT}`;
  // le texte exact peut être plus court que celui qui a servi à réserver la place (relief finalement absent)
  const lines = wrap(c, text, band.run * 100 / band.size), tw = lines.length * step, x0 = w - pad - tw, long = Math.max(...lines.map(l => c.measureText(l).width)) * size / 100;
  const vx = Math.max(0, Math.round(x0 - size * .45)), vw = w - vx, n = Math.max(1, Math.round(h / (size * .3))), { o, px } = moyenne(c, vx, 0, vw, h, 1, n), cols = Array.from({ length: n }, (_, i) => hex(px.slice(i * 4, i * 4 + 3)));
  const uni = cols.every(v => v === cols[0]);
  if (!uni) {   // bord gauche estompé
    const t = document.createElement("canvas"); t.width = vw; t.height = h; const g = t.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(o, 0, 0, 1, n, 0, 0, vw, h);
    g.globalCompositeOperation = "destination-in"; const d = g.createLinearGradient(0, 0, size * .9, 0); d.addColorStop(0, "rgba(0,0,0,0)"); d.addColorStop(1, "#000"); g.fillStyle = d; g.fillRect(0, 0, vw, h);
    c.drawImage(t, vx, 0);
  }
  // noir ou blanc : on ne change que lorsque la couleur en cours ne se lit plus assez
  const enc = []; for (const [i, v] of cols.entries()) { const a = contraste(v, INK), b = contraste(v, WHITE), av = enc[i - 1]; enc.push(av && contraste(v, av) >= 4.5 ? av : a >= b ? INK : WHITE); }
  // pas de changement pour une ou deux lettres, sauf si elles deviendraient illisibles
  for (let a = 0, b; a < n; a = b) { for (b = a; b < n && enc[b] === enc[a]; b++); const av = enc[a - 1]; if (av && b - a < 5 && b < n && cols.slice(a, b).every(v => contraste(v, av) >= 3)) enc.fill(av, a, b); }
  const ecrire = col => { c.save(); c.translate(x0, h - pad); c.rotate(-Math.PI / 2); c.font = `400 ${size}px ${FONT}`; c.fillStyle = col; c.textAlign = "left"; c.textBaseline = "middle"; lines.forEach((l, i) => c.fillText(l, 0, (i + .5) * step)); c.restore(); };
  for (const col of new Set(enc)) { c.save(); c.beginPath(); enc.forEach((v, i) => { if (v === col) c.rect(0, i * h / n, w, h / n + .01); }); c.clip(); ecrire(col); c.restore(); }
  c.restore();
}

// Logo de w pixels de large, coin haut gauche en x, y. Encre ou blanc selon le fond ; tout blanc sur un fond vert (Julie, 24/12).
// fondu : posé dans la carte, sans cadre ; contour : couleur d'un liseré, pour les cartes très chargées ; blanc : toujours blanc
export function drawLogo(c, logos, { x, y, w, fondu, contour, blanc, mono }) {
  if (!logos.ink || !logos.white) return;
  const h = w * LOGO_R, { px } = moyenne(c, Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), 1, 1), bg = hex(px), clair = blanc || contraste(bg, WHITE) > contraste(bg, INK);
  let img = clair ? logos.white : logos.ink;
  const teinte = col => { const o = document.createElement("canvas"); o.width = img.width; o.height = img.height; const g = o.getContext("2d"); g.drawImage(img, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, o.width, o.height); return o; };
  c.save(); pret(c);
  if (contour) { const t = teinte(contour), e = w * .009; for (let i = 0; i < 12; i++) c.drawImage(t, x + Math.cos(i * Math.PI / 6) * e, y + Math.sin(i * Math.PI / 6) * e, w, h); }
  if (clair && (blanc || vert(bg))) img = teinte(WHITE);
  if (mono && "filter" in c) c.filter = "grayscale(1)";
  // dans la carte, l'encre se mêle au relief au lieu d'être posée dessus
  if (fondu && !clair) { c.globalCompositeOperation = "multiply"; c.globalAlpha = .88; }
  c.drawImage(img, x, y, w, h);
  c.restore();
}
