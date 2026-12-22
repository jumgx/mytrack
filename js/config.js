// =====================================================================
//  MyTrack : réglages modifiables (couleurs, polices, formats, mise en page)
//  Toutes les positions sont en « px de maquette » sur une affiche
//  de référence de 1123 × 1587 px (A3 portrait à 96 dpi).
// =====================================================================

export const DESIGN = { width: 1123, height: 1587, mmWidth: 297, mmHeight: 420 };

// Couleurs de tracé proposées (la première est celle par défaut). « accent » colore le tracé,
// le profil et les numéros d'étape.
export const PALETTES = {
  noir:   { label: "Noir",   accent: "#141714", accentDark: "#141714" },
  orange: { label: "Orange", accent: "#E0622A", accentDark: "#B8481A" },
  bleu:   { label: "Bleu",   accent: "#1F5D8C", accentDark: "#174669" },
  vert:   { label: "Vert",   accent: "#2E6B3A", accentDark: "#22502B" },
  bordeaux: { label: "Bordeaux", accent: "#7E2433", accentDark: "#5E1A26" },
  rouge:  { label: "Rouge",  accent: "#C0392B", accentDark: "#922B21" },
  ocre:   { label: "Ocre",   accent: "#B7862C", accentDark: "#8A6420" },
  sapin:  { label: "Vert sapin", accent: "#1F4D3A", accentDark: "#163829" },
  ciel:   { label: "Bleu ciel", accent: "#3F88C5", accentDark: "#2F6A9A" },
  violet: { label: "Violet", accent: "#5B3E8E", accentDark: "#442E6B" },
  rose:   { label: "Rose",   accent: "#C24D7C", accentDark: "#973A60" },
  gris:   { label: "Gris ardoise", accent: "#5F6670", accentDark: "#474D55" },
};
// Couleur libre (nuancier) : « #rrggbb » dans state.palette ; la teinte foncée est calculée
export function paletteFor(key) {
  if (PALETTES[key]) return PALETTES[key];
  if (/^#[0-9a-f]{6}$/i.test(key || "")) {
    const v = parseInt(key.slice(1), 16), d = c => Math.round(c * 0.75).toString(16).padStart(2, "0");
    return { label: "Personnalisée", accent: key, accentDark: "#" + d(v >> 16) + d((v >> 8) & 255) + d(v & 255) };
  }
  return PALETTES.noir;
}

export const COLORS = {
  ink: "#141714",
  muted: "#5d665c",
  paper: "#ffffff",
  mapBackground: "#dbe8cc",
  mapTint: "#c6e3ae",
  water: "#b6d0d3",      // mer, lacs, fleuves (bleu-vert doux, proche de la teinte des terres : 21/12, contraste atténué)
  // variante noir et blanc
  monoBackground: "#e6e6e6", monoTint: "#e9e9e9", monoWater: "#cfd2d4",
  regionLabel: "rgba(47,74,44,0.42)",
  attribution: "#9aa198",
};

export const FONTS = {
  title: "Oswald",
  body: "IBM Plex Sans Condensed",
  quote: "Cormorant Garamond",
  // Chargées par index.html (Google Fonts). Ajouter ici toute nouvelle police.
  toLoad: [
    "500 78px Oswald", "600 19px Oswald", "400 20px Oswald",
    "400 15px 'IBM Plex Sans Condensed'", "500 15px 'IBM Plex Sans Condensed'", "600 15px 'IBM Plex Sans Condensed'",
    "italic 500 25px 'Cormorant Garamond'",
  ],
};

// Formats de sortie, en mm (portrait). « margin » : liseré blanc minimal autour
// de l'affiche. L'affiche garde ses proportions A (297 × 420) et est centrée.
export const FORMATS = {
  "carte-postale": { label: "Carte postale 10 × 15 cm", w: 100, h: 150, margin: 0, dpi: 300 },
  "A4":            { label: "A4 21 × 29,7 cm",          w: 210, h: 297, margin: 0, dpi: 300 },
  "A3":            { label: "A3 29,7 × 42 cm",          w: 297, h: 420, margin: 0, dpi: 300 },
  "30x40":         { label: "30 × 40 cm",               w: 300, h: 400, margin: 0, dpi: 300 },
  "38x48":         { label: "38 × 48 cm",               w: 380, h: 480, margin: 0, dpi: 300 },
  "50x70":         { label: "50 × 70 cm",               w: 500, h: 700, margin: 15, dpi: 200 },
};
// Cadre d'une autre taille : la clé contient les dimensions en cm (« 40x50 », « 24.5x30 »).
export const CUSTOM_CM = { min: 8, maxW: 100, maxH: 140 };
export function customKey(a, b) {
  const [w, h] = [a, b].map(v => Math.round(parseFloat(String(v).replace(",", ".")) * 10) / 10).sort((x, y) => x - y);   // portrait
  return w >= CUSTOM_CM.min && w <= CUSTOM_CM.maxW && h <= CUSTOM_CM.maxH ? `${w}x${h}` : null;
}
export function formatOf(key) {
  if (Object.hasOwn(FORMATS, key)) return FORMATS[key];
  const m = /^(\d+(?:\.\d)?)x(\d+(?:\.\d)?)$/.exec(key || "");
  if (!m || customKey(m[1], m[2]) !== key) return FORMATS.A3;
  const w = Math.round(m[1] * 10), h = Math.round(m[2] * 10);
  // résolution : la plus haute qui garde une image d'au plus 30 millions de pixels (limite des navigateurs)
  const dpi = [300, 200].find(d => (w * d / 25.4) * (h * d / 25.4) <= 30e6) || 150;
  return { label: `${m[1]} × ${m[2]} cm`.replaceAll(".", ","), w, h, margin: 0, dpi, custom: true };
}

// Taille de la feuille d'une affiche : format choisi, en portrait ou en paysage (state.orient)
export function sizeOf({ format, orient }) {
  const f = formatOf(format);
  return orient === "paysage" ? { ...f, w: f.h, h: f.w, landscape: true, label: f.label + ", paysage" } : f;
}

// Fonds de carte. {z}/{x}/{y} sont remplacés. Le serveur doit autoriser CORS.
export const TILES = {
  base:   { url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", maxZoom: 16,
            filter: "saturate(0.6) brightness(1.02)" },
  relief: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}", maxZoom: 13,
            filter: "contrast(1.35) brightness(1.12)", opacity: 0.85 },
  credit: "Fond © Esri · © OpenStreetMap contributors · © CARTO",
};

// Mise en page (px de maquette)
export const LAYOUT = {
  map:      { x: 44, y: 44, w: 1035, h: 1040, padTop: 60, padBottom: 165, padSide: 150, fade: 185 },
  quote:    { top: 978, side: 100, size: 25, lineHeight: 30, bySize: 11 },
  title:    { top: 1098, size: 78 },
  subtitle: { top: 1192, size: 15, spacing: 0.32 },
  profile:  { x: 72, y: 1236, w: 640, h: 150, top: 34 },
  stats:    { x: 770, y: 1238, w: 290 },
  stages:   { x: 72, y: 1414, w: 979 },
  attribution: { right: 72, bottom: 22, size: 8 },
  track:    { halo: 8, width: 3.8 },
  marker:   { r: 11, labelDx: 58, labelSize: 16.5 },
};
// En paysage (1587 × 1123 px de maquette) : carte et profil à gauche ; titre, chiffres et citation dans une colonne
// à droite ; frise des étapes sur toute la largeur.
export const LAYOUT_PAYSAGE = {
  ...LAYOUT,
  map:      { x: 44, y: 44, w: 1040, h: 752, padTop: 66, padBottom: 66, padSide: 140, fade: 60 },
  profile:  { x: 72, y: 800, w: 984, h: 136, top: 34 },
  column:   { x: 1128, top: 44, w: 387, bottom: 926 },
  stages:   { x: 72, y: 954, w: 1443 },
};

// Textes par défaut (modifiables dans le formulaire)
export const DEFAULTS = {
  title: "GR®70 : Chemin de Stevenson",
  subtitle: "{km} km à pied depuis cette porte · {depart} → {arrivee}",
  startLabel: "Kilomètre zéro",
  stagesLabel: "{n} jours",
};

// Où imprimer : offres vérifiées sur les sites le 21/12/2026 (elles peuvent changer).
// Seuls les formats réellement listés sur la page citée sont indiqués.
export const PRINT_TIPS = {
  "carte-postale": [
    { name: "Photoweb, tirage photo 10 × 15", url: "https://www.photoweb.fr/tirage-photo-classique", note: "format exact 102 × 152 mm : le labo recadre de 1 mm, sans gêne (les bords de l'affiche sont blancs). Fichier JPG." },
  ],
  "A4": [
    { name: "Imprimante personnelle ou reprographie", url: "", note: "papier mat 170 g ou plus. Fichier PDF." },
  ],
  "A3": [
    { name: "myposter, poster A3", url: "https://www.myposter.fr/impression-poster/poster-a3", note: "fichier JPG." },
  ],
  "30x40": [
    { name: "Photoweb, poster photo 30 × 40", url: "https://www.photoweb.fr/poster-personnalise", note: "fichier JPG." },
    { name: "CEWE, poster photo 30 × 40", url: "https://www.cewe.fr/deco-murale/poster-xxl.html", note: "fichier JPG." },
    { name: "myposter, poster 30 × 40", url: "https://www.myposter.fr/impression-poster", note: "fichier JPG." },
  ],
  "50x70": [
    { name: "Photoweb, poster photo 50 × 70", url: "https://www.photoweb.fr/poster-personnalise", note: "fichier JPG." },
    { name: "CEWE, poster photo 50 × 70", url: "https://www.cewe.fr/deco-murale/poster-xxl.html", note: "fichier JPG." },
    { name: "myposter, poster 50 × 70", url: "https://www.myposter.fr/impression-poster", note: "fichier JPG." },
  ],
};
export const BLEED_MM = 3, MARKS_MM = 10;

// ---------------------------------------------------------------- styles d'affiche
// « carte » : l'affiche d'origine (js/poster.js). Les autres sont dessinés par js/styles.js.
// colors : palettes au choix ; free : couleur libre possible ; photo : le style peut recevoir la photo.
// names : les noms des étapes sont écrits sur la carte, et le côté de l'étiquette se règle (stage.side, stage.dy)
// turn : la carte peut être tournée pour que le chemin descende la feuille (state.north = false) ; par défaut, nord en haut
export const STYLES = {
  carte:     { label: "Carte", desc: "La carte en relief, le profil et la frise des étapes.", photo: true, names: true },
  recit:     { label: "Le récit", desc: "Le voyage raconté en texte ; le blanc entre les mots, c'est le chemin.", free: "villes d'étape",
    colors: { "#E8590C": { label: "Villes en orange", c: ["#E8590C"] }, villes: { label: "Une couleur par ville", c: ["#2447E0", "#E8590C", "#0B8A4B", "#C81E78"] }, etapes: { label: "Tout le texte, une couleur par étape", c: ["#C81E78", "#0B8A4B", "#2447E0", "#7C33C4"], text: true } } },
  frontiere: { label: "La frontière", desc: "Le chemin partage la feuille en deux couleurs, les vôtres si vous voulez.", pair: true, names: true,
    colors: { bleu: { label: "Bleu et rose", c: ["#1F2FBF", "#FF9DB5"] }, rouge: { label: "Rouge et bleu pâle", c: ["#BF1F0C", "#C9E8F6"] }, vert: { label: "Vert et lilas", c: ["#0B5240", "#D8B9FF"] }, noir: { label: "Noir et jaune", c: ["#17150F", "#FFD21F"] } } },
  horizons:  { label: "Les horizons", desc: "La ligne d'horizon réelle, calculée pour chaque étape." },
  cahier:    { label: "Écrit à pied", desc: "Une page d'écriture : une ligne par jour, tirée des vrais détours du chemin." },
  mosaique:  { label: "La mosaïque", desc: "Le relief en triangles, la trace d'une seule couleur.",
    colors: { vert: { label: "Vert et orange", c: ["#22675A", "#AACCB0", "#FF4A1C"] }, bleu: { label: "Bleu et jaune", c: ["#2B4089", "#AFBDDF", "#FFC21A"] }, terre: { label: "Terre et bleu", c: ["#8A4040", "#E6B99A", "#1238D6"] } } },
  crete:     { label: "La ligne de crête", desc: "La carte, puis le récapitulatif ; entre les deux, le profil d'altitude.", photo: true,
    colors: { encre: { label: "Encre", c: ["#1B1D1A", "#CBD6C2", "#D92D27"] }, foret: { label: "Forêt", c: ["#113A2F", "#BFD6C4", "#F0501A"] }, nuit: { label: "Nuit", c: ["#16224F", "#BCCDE3", "#F2482E"] }, vin: { label: "Vin", c: ["#571A2B", "#E6C9B2", "#1C49D1"] },
      blanc: { label: "Fond blanc", c: ["#FFFFFF", "#AEC3B4", "#D92D27"], light: true }, casse: { label: "Fond blanc cassé", c: ["#F8F4EA", "#B9C4A4", "#D2401F"], light: true }, beige: { label: "Fond beige", c: ["#E9DCC3", "#C2B48F", "#B8321C"], light: true } } },
  minimal:   { label: "Minimaliste", desc: "Un fond uni de la couleur de votre choix, le chemin et les noms.", photo: true, names: true, free: "fond",
    colors: Object.fromEntries([["Vert", "#1F7A6C"], ["Brique", "#B4472A"], ["Bleu", "#2B4C9B"], ["Jaune", "#F2B632"], ["Sable", "#EFE6D6"], ["Rose", "#F3A9B5"], ["Nuit", "#1B2033"]].map(([label, c]) => [c, { label, c: [c] }])) },
};
export const styleOf = key => Object.hasOwn(STYLES, key || "") ? key : "carte";
// contraste entre deux couleurs « #rrggbb » (formule WCAG, de 1 à 21) ; en dessous de DUO_MIN, les noms se lisent mal
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
export const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export const DUO_MIN = 3;
// couleur choisie pour un style : palette proposée, « #rrggbb » si le style accepte une couleur libre,
// ou « #rrggbb-#rrggbb » s'il accepte deux couleurs libres (la frontière : gauche, droite)
const PAIR = /^#[0-9a-f]{6}-#[0-9a-f]{6}$/i;
export function styleColor(key, choice) {
  const s = STYLES[styleOf(key)];
  if (!s.colors) return "";
  return Object.hasOwn(s.colors, choice || "") || (s.free && /^#[0-9a-f]{6}$/i.test(choice || "")) || (s.pair && PAIR.test(choice || "")) ? choice : Object.keys(s.colors)[0];
}

// Relief des styles (horizons, mosaïque, ligne de crête, minimaliste) : jeu « Terrain Tiles », AWS Open Data.
// Les sources doivent être citées ; la liste complète est dans le README.
export const RELIEF = {
  url: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
  credit: "Relief : Mapzen, EU-DEM (données Copernicus, financées par l'Union européenne), SRTM et GMTED2010 (USGS), ETOPO1 (NOAA)",
};
// polices de ces styles, chargées seulement quand on en choisit un
export const STYLE_FONTS = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Schibsted+Grotesk:wght@400..900&family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Barlow+Condensed:wght@500;600;700&family=Familjen+Grotesk:wght@400..700&display=block";
