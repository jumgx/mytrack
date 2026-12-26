// Mentions sur une ligne en bas de chaque affiche, à l'intérieur de la coupe, et logo dans le coin choisi pour chaque style
// (24/12). Le texte est réduit au minimum que demandent les licences : la liste complète des sources est dans le README.
// Elles restent en place quand plusieurs affiches sont imprimées sur la même feuille puis découpées.
// Le même code sert aux images à partager, où les tailles sont comptées pour un écran de téléphone.

import { TILES, RELIEF, styleOf, contraste } from "./config.js";

const PT = 25.4 / 72, FONT = '"IBM Plex Sans Condensed", "Arial Narrow", sans-serif', LEAD = 1.1;
const OSM = "openstreetmap.org/copyright";   // adresse que la fondation OpenStreetMap demande d'écrire sur les cartes imprimées
const BRAND = "MY TRACK Editions", MADE = { fr: "Créé avec", en: "Made with", es: "Hecho con" };

// Taille du texte, en points (24/12) : 6, et 5 en carte postale (jusqu'à l'A5)
export const creditPt = (w, h) => w * h <= 148 * 210 ? 5 : 6;

// relief : citer les sources du relief ; sans précision, dès que le style peut en dessiner un
const NO_RELIEF = ["carte", "recit", "frontiere", "cahier", "partir", "pleine"];
export function creditText(model, relief = !NO_RELIEF.includes(styleOf(model.style))) {
  const own = String(model.credit.custom || "").trim(), carte = styleOf(model.style) === "carte";
  const text = own || [carte && TILES.credit, (carte || model.credit.osm) && "© OpenStreetMap", relief && RELIEF.credit].filter(Boolean).join(", ");
  const osm = text.includes(OSM) ? text : text.replace(/OpenStreetMap( contributors)?/, `$& (${OSM})`);
  return `${osm ? osm.replace(/[.\s]+$/, "") + ". " : ""}${MADE[model.lang] || MADE.fr} ${BRAND}`;
}

function wrap(c, text, max) {
  const out = []; let l = "";
  for (const m of text.split(/\s+/)) { const t = l ? l + " " + m : m; if (l && c.measureText(t).width > max) { out.push(l); l = m; } else l = t; }
  return l ? [...out, l] : out;
}

const LOGO_R = 400 / 1374;   // hauteur / largeur de assets/logo-affiche.png

// Bande des mentions, dans l'unité de len (largeur de l'affiche) : bas, sa hauteur depuis le bord, marge de coupe pad comprise.
// logo, logoH : taille du logo. min : taille sous laquelle on passe à la ligne au lieu de réduire
function measure(c, text, len, { size, min = size, logo, pad }) {
  c.font = `400 100px ${FONT}`;
  const run = len - 4 * pad; size = Math.max(min, Math.min(size, run * 100 / c.measureText(text).width));
  return { size, logo, logoH: logo * LOGO_R, pad, run, bas: wrap(c, text, run * 100 / size).length * size * LEAD + pad + size * .4 };
}

// Affiche imprimée de w × h mm. Tout est en mm. 2 mm de marge : de quoi couper sans toucher au texte
export function printBand(c, text, w, h) {
  return measure(c, text, w, { size: creditPt(w, h) * PT, logo: Math.max(24, Math.min(w, h) * .18), pad: 2 });
}
// Image à partager : 9 points au plus, 7 au moins, une fois l'image, large de imageW, vue en pleine largeur sur un téléphone.
export function screenBand(c, text, imageW, len) {
  const pt = imageW / 390;
  return measure(c, text, len, { size: pt * 9, min: pt * 7, logo: imageW * .24, pad: imageW * .01 });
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

const logos = {};
const loadLogo = name => logos[name] ||= new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => { delete logos[name]; ok(null); }; i.src = new URL(`../assets/${name}.png`, import.meta.url).href; });
export async function loadBand() {   // tout ce qu'il faut avant de mesurer et de dessiner
  const [ink, white, uni] = await Promise.all([loadLogo("logo-affiche"), loadLogo("logo-affiche-blanc"), loadLogo("logo-affiche-uni"), document.fonts.load(`400 20px "IBM Plex Sans Condensed"`).catch(() => null)]);
  return { ink, white, uni };
}

const pret = c => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; if ("filter" in c) c.filter = "none"; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; };

// Mentions en bas d'une affiche de w × h pixels ; k : pixels par unité de `band`.
// L'image continue jusqu'au bord : elle est seulement adoucie sous le texte, qui passe du noir au blanc selon ce qu'il traverse.
// h peut être au-dessus du bas de l'image (Story) : le fond adouci s'estompe alors aussi vers le bas.
export function drawCredits(c, band, { w, h, k, text }) {
  c.save(); pret(c);
  const size = band.size * k, step = size * LEAD, pad = band.pad * k;
  c.font = `400 100px ${FONT}`;
  // le texte exact peut être plus court que celui qui a servi à réserver la place (relief finalement absent)
  const lines = wrap(c, text, band.run * 100 / band.size), th = lines.length * step, y0 = h - pad - th;
  const vy = Math.max(0, Math.round(y0 - size * .3)), vh = h - vy, n = Math.max(1, Math.round(w / (size * .3))), { o, px } = moyenne(c, 0, vy, w, vh, n, 1), cols = Array.from({ length: n }, (_, i) => hex(px.slice(i * 4, i * 4 + 3)));
  if (!cols.every(v => v === cols[0])) {   // bord du haut estompé
    const t = document.createElement("canvas"); t.width = w; t.height = vh; const g = t.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(o, 0, 0, n, 1, 0, 0, w, vh);
    g.globalCompositeOperation = "destination-in"; const d = g.createLinearGradient(0, 0, 0, size * .5); d.addColorStop(0, "rgba(0,0,0,0)"); d.addColorStop(1, "#000"); g.fillStyle = d; g.fillRect(0, 0, w, vh);
    if (h < c.canvas.height) { const e = g.createLinearGradient(0, vh - size * .5, 0, vh); e.addColorStop(0, "#000"); e.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = e; g.fillRect(0, 0, w, vh); }
    c.drawImage(t, 0, vy);
  }
  // noir ou blanc : on ne change que lorsque la couleur en cours ne se lit plus assez
  const enc = []; for (const [i, v] of cols.entries()) { const a = contraste(v, INK), b = contraste(v, WHITE), av = enc[i - 1]; enc.push(av && contraste(v, av) >= 4.5 ? av : a >= b ? INK : WHITE); }
  // pas de changement pour une ou deux lettres, sauf si elles deviendraient illisibles
  for (let a = 0, b; a < n; a = b) { for (b = a; b < n && enc[b] === enc[a]; b++); const av = enc[a - 1]; if (av && b - a < 5 && b < n && cols.slice(a, b).every(v => contraste(v, av) >= 3)) enc.fill(av, a, b); }
  c.font = `400 ${size}px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
  for (const col of new Set(enc)) { c.save(); c.beginPath(); enc.forEach((v, i) => { if (v === col) c.rect(i * w / n, 0, w / n + .01, h); }); c.clip(); c.fillStyle = col; lines.forEach((l, i) => c.fillText(l, w / 2, y0 + (i + .5) * step)); c.restore(); }
  c.restore();
}

// Logo de w pixels de large, coin haut gauche en x, y. Encre ou blanc selon le fond ; tout blanc sur un fond vert (24/12).
// fondu : posé dans la carte, sans cadre ; contour : couleur d'un liseré, pour les cartes très chargées ; blanc : toujours blanc
export function drawLogo(c, logos, { x, y, w, fondu, contour, blanc, mono }) {
  if (!logos.ink || !logos.white) return;
  const h = w * LOGO_R, { px } = moyenne(c, Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), 1, 1), bg = hex(px), clair = blanc || contraste(bg, WHITE) > contraste(bg, INK);
  // fond coloré ou photo : logo d'une seule couleur, blanc ou noir selon le fond (26/12) ; le vert reste sur les fonds neutres
  const zone = moyenne(c, Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), 12, 4).px;   // case par case : deux couleurs voisines ne s'annulent pas
  let vif = 0; for (let i = 0; i < zone.length; i += 4) vif += (Math.max(zone[i], zone[i + 1], zone[i + 2]) - Math.min(zone[i], zone[i + 1], zone[i + 2])) / 48;
  const uni = logos.uni && (blanc || vif > 20);
  let img = uni ? logos.uni : clair ? logos.white : logos.ink;
  const teinte = col => { const o = document.createElement("canvas"); o.width = img.width; o.height = img.height; const g = o.getContext("2d"); g.drawImage(img, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, o.width, o.height); return o; };
  c.save(); pret(c);
  if (contour) { const t = teinte(contour), e = w * .009; for (let i = 0; i < 12; i++) c.drawImage(t, x + Math.cos(i * Math.PI / 6) * e, y + Math.sin(i * Math.PI / 6) * e, w, h); }
  if (uni) img = teinte(clair ? WHITE : INK);
  if (mono && "filter" in c) c.filter = "grayscale(1)";
  // dans la carte, l'encre se mêle au relief au lieu d'être posée dessus
  if (fondu && !clair) { c.globalCompositeOperation = "multiply"; c.globalAlpha = .88; }
  c.drawImage(img, x, y, w, h);
  c.restore();
}
