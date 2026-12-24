// Crédits à la verticale le long du bord droit de chaque affiche, lus de bas en haut, et logo en bas à droite,
// le tout à l'intérieur de la coupe (Julie, 24/12).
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

// Place réservée autour de l'affiche, dans l'unité de len (hauteur de l'affiche, crédits compris).
// side : largeur de la colonne de texte, à droite ; h : hauteur du bas, où se trouve le logo. pad : marge jusqu'à la coupe ; inner : blanc côté affiche.
function measure(c, text, len, { size, logo, pad, inner, air }) {
  c.font = `400 100px ${FONT}`;
  const h = logo * LOGO_R + air, run = len - h - pad, lines = wrap(c, text, run * 100 / size);
  return { size, logo, pad, inner, h, run, side: lines.length * size * LEAD + pad + inner };
}
const LOGO_R = 400 / 1374;   // hauteur / largeur de assets/logo-affiche.png

// Affiche imprimée de w × h mm. Tout est en mm.
export function printBand(c, text, w, h) {
  const s = Math.min(w, h), pad = Math.max(3, s * .025), size = creditPt(w, h) * PT;
  return measure(c, text, h, { size, logo: Math.max(24, s * .18), pad, inner: size * .8, air: Math.max(3, s * .02) });
}
// Image à partager, en pixels de l'image : environ 11 points une fois l'image vue en pleine largeur sur un téléphone.
export function screenBand(c, text, imageW, len, pad) {
  const size = imageW * 11 / 390;
  return measure(c, text, len, { size, logo: imageW * .26, pad, inner: size * .5, air: size * 1.1 });
}

const INK = "#1a1c19", WHITE = "#ffffff";
const hex = ([r, g, b]) => "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
// Couleur la plus présente au bas de l'affiche : le fond des crédits la prolonge
function bottomColour(c, w, y, h) {
  const px = c.getImageData(0, Math.max(0, y - h), w, h).data, n = new Map();
  for (let i = 0; i < px.length; i += 4 * 3) { const k = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | px[i + 2] >> 3, e = n.get(k); if (e) e.n++; else n.set(k, { n: 1, c: [px[i], px[i + 1], px[i + 2]] }); }
  return hex([...n.values()].reduce((a, b) => b.n > a.n ? b : a).c);
}

const logos = {};
const loadLogo = name => logos[name] ||= new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => { delete logos[name]; ok(null); }; i.src = new URL(`../assets/${name}.png`, import.meta.url).href; });
export async function loadBand() {   // tout ce qu'il faut avant de mesurer et de dessiner
  const [ink, white] = await Promise.all([loadLogo("logo-affiche"), loadLogo("logo-affiche-blanc"), document.fonts.load(`400 20px "IBM Plex Sans Condensed"`).catch(() => null)]);
  return { ink, white };
}

// Dessine les crédits autour de l'affiche, qui occupe x, y, w, h (pixels) : texte vertical à droite, lu de bas en haut, logo en bas à droite.
// k : pixels par unité de `band` ; right, bottom : pixels ajoutés à droite et en bas ; bg : fond ("auto" : couleur du bas de l'affiche, null : aucun)
export function drawBand(c, band, { x, y, w, h, right, bottom, k, text, logos, bg = "auto", mono = false }) {
  if (bg === "auto") bg = bottomColour(c, w, y + h, Math.max(2, Math.round(bottom * .12)));
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; if ("filter" in c) c.filter = "none";
  if (bg) { c.fillStyle = bg; c.fillRect(x + w, y, right, h); c.fillRect(x, y + h, w + right, bottom); }
  const light = bg && contraste(bg, WHITE) > contraste(bg, INK), size = band.size * k, step = size * LEAD, pad = band.pad * k;
  c.font = `400 100px ${FONT}`;
  // le texte exact peut être plus court que celui qui a servi à réserver la place (relief finalement absent)
  const lines = wrap(c, text, band.run * 100 / band.size);
  c.save(); c.translate(x + w, y + h); c.rotate(-Math.PI / 2);
  c.font = `400 ${size}px ${FONT}`; c.fillStyle = light ? WHITE : INK; c.textAlign = "left"; c.textBaseline = "middle";
  const top = band.inner * k + (right - band.inner * k - pad - lines.length * step) / 2;
  lines.forEach((l, i) => c.fillText(l, 0, top + (i + .5) * step));
  c.restore();
  const logo = light ? logos.white : logos.ink, lw = band.logo * k, lh = lw * LOGO_R;
  if (logo) { if (mono && "filter" in c) c.filter = "grayscale(1)"; c.imageSmoothingQuality = "high"; c.drawImage(logo, x + w + right - pad - lw, y + h + (bottom - lh) / 2, lw, lh); }
  c.restore();
}
