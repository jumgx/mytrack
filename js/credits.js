// Bande de crédits au bas de chaque affiche, à l'intérieur de la coupe : sources à gauche, logo à droite (Julie, 24/12).
// Elle reste en place quand plusieurs affiches sont imprimées sur la même feuille puis découpées.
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

// Mesures de la bande, dans l'unité de w. size : corps du texte ; logo : largeur du logo ; pad, gap : marges.
function measure(c, text, w, { size, logo, pad, gap, air }) {
  c.font = `400 100px ${FONT}`;
  const lines = wrap(c, text, (w - 2 * pad - logo - gap) * 100 / size);
  return { lines, size, logo, pad, gap, h: Math.max(lines.length * size * LEAD, logo * LOGO_R) + air };
}
const LOGO_R = 400 / 1374;   // hauteur / largeur de assets/logo-affiche.png

// Bande d'une affiche imprimée de w × h mm. Tout est en mm.
export function printBand(c, text, w, h) {
  const s = Math.min(w, h), pad = Math.max(4, s * .03);
  return measure(c, text, w, { size: creditPt(w, h) * PT, logo: Math.max(24, s * .18), pad, gap: Math.max(3, s * .03), air: Math.max(3, pad * .7) });
}
// Bande d'une image à partager, en pixels de l'image : environ 11 points une fois l'image vue en pleine largeur sur un téléphone.
export function screenBand(c, text, imageW, w, pad) {
  const size = imageW * 11 / 390;
  return measure(c, text, w, { size, logo: imageW * .26, pad, gap: size, air: size * 1.1 });
}

const INK = "#1a1c19", WHITE = "#ffffff";
const hex = ([r, g, b]) => "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
// Couleur la plus présente au bas de l'affiche : la bande la prolonge
function bottomColour(c, y, h) {
  const px = c.getImageData(0, Math.max(0, y - h), c.canvas.width, h).data, n = new Map();
  for (let i = 0; i < px.length; i += 4 * 3) { const k = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | px[i + 2] >> 3, e = n.get(k); if (e) e.n++; else n.set(k, { n: 1, c: [px[i], px[i + 1], px[i + 2]] }); }
  return hex([...n.values()].reduce((a, b) => b.n > a.n ? b : a).c);
}

const logos = {};
const loadLogo = name => logos[name] ||= new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => { delete logos[name]; ok(null); }; i.src = new URL(`../assets/${name}.png`, import.meta.url).href; });
export async function loadBand() {   // tout ce qu'il faut avant de mesurer et de dessiner
  const [ink, white] = await Promise.all([loadLogo("logo-affiche"), loadLogo("logo-affiche-blanc"), document.fonts.load(`400 20px "IBM Plex Sans Condensed"`).catch(() => null)]);
  return { ink, white };
}

// Dessine la bande dans le rectangle x, y, w, h (pixels). k : pixels par unité de `band` ; bg : fond ("auto" : couleur du bas de l'affiche, null : aucun)
export function drawBand(c, band, { x, y, w, h, k, text, logos, bg = "auto", mono = false }) {
  if (bg === "auto") bg = bottomColour(c, y, Math.max(2, Math.round(h * .12)));
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; if ("filter" in c) c.filter = "none";
  if (bg) { c.fillStyle = bg; c.fillRect(x, y, w, h); }
  const light = bg && contraste(bg, WHITE) > contraste(bg, INK), size = band.size * k;
  c.font = `400 100px ${FONT}`;
  // le texte exact peut être plus court que celui qui a servi à réserver la place (relief finalement absent)
  const lines = text ? wrap(c, text, (w / k - 2 * band.pad - band.logo - band.gap) * 100 / band.size) : band.lines;
  c.font = `400 ${size}px ${FONT}`; c.fillStyle = light ? WHITE : INK; c.textAlign = "left"; c.textBaseline = "middle";
  const top = y + (h - lines.length * size * LEAD) / 2;
  lines.forEach((l, i) => c.fillText(l, x + band.pad * k, top + (i + .5) * size * LEAD));
  const logo = light ? logos.white : logos.ink, lw = band.logo * k, lh = lw * LOGO_R;
  if (logo) { if (mono && "filter" in c) c.filter = "grayscale(1)"; c.imageSmoothingQuality = "high"; c.drawImage(logo, x + w - band.pad * k - lw, y + (h - lh) / 2, lw, lh); }
  c.restore();
}
