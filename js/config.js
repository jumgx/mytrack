// =====================================================================
//  MyTrack : réglages modifiables (couleurs, polices, formats, mise en page)
//  Toutes les positions sont en « px de maquette » sur une affiche
//  de référence de 1123 × 1587 px (A3 portrait à 96 dpi).
// =====================================================================

export const DESIGN = { width: 1123, height: 1587, mmWidth: 297, mmHeight: 420 };

// Couleurs de tracé proposées (la première est celle par défaut). « accent » colore le tracé,
// le profil et les numéros d'étape. « proche » : teinte voisine ; sur téléphone, une seule des deux est montrée.
export const PALETTES = {
  noir:   { label: "Noir",   accent: "#141714", accentDark: "#141714" },
  orange: { label: "Orange", accent: "#E0622A", accentDark: "#B8481A" },
  bleu:   { label: "Bleu",   accent: "#1F5D8C", accentDark: "#174669" },
  vert:   { label: "Vert",   accent: "#2E6B3A", accentDark: "#22502B" },
  bordeaux: { label: "Bordeaux", accent: "#7E2433", accentDark: "#5E1A26", proche: "rouge" },
  rouge:  { label: "Rouge",  accent: "#C0392B", accentDark: "#922B21" },
  ocre:   { label: "Ocre",   accent: "#B7862C", accentDark: "#8A6420" },
  sapin:  { label: "Vert sapin", accent: "#1F4D3A", accentDark: "#163829", proche: "vert" },
  ciel:   { label: "Bleu ciel", accent: "#3F88C5", accentDark: "#2F6A9A", proche: "bleu" },
  violet: { label: "Violet", accent: "#5B3E8E", accentDark: "#442E6B" },
  rose:   { label: "Rose",   accent: "#C24D7C", accentDark: "#973A60" },
  gris:   { label: "Gris ardoise", accent: "#5F6670", accentDark: "#474D55", proche: "noir" },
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
};

// Numéro de version de la page, « ?v=93 » : à mettre derrière l'adresse de tout fichier demandé par le code (outils/version.py)
export const V = new URL(import.meta.url).search;

export const FONTS = {
  title: "Oswald",
  body: "IBM Plex Sans Condensed",
  quote: "Cormorant Garamond",
  // Demandées au premier dessin (js/polices.js). Ajouter toute nouvelle police aux deux listes.
  sheet: "https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600&family=IBM+Plex+Sans+Condensed:ital,wght@0,400;0,500;0,600;1,400&family=Cormorant+Garamond:ital,wght@1,500&display=block",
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
  "A2":            { label: "A2 42 × 59,4 cm",          w: 420, h: 594, margin: 0, dpi: 300 },
  "A1":            { label: "A1 59,4 × 84,1 cm",        w: 594, h: 841, margin: 0, dpi: 200 },
  "30x40":         { label: "30 × 40 cm",               w: 300, h: 400, margin: 0, dpi: 300 },
  "40x50":         { label: "40 × 50 cm",               w: 400, h: 500, margin: 0, dpi: 300 },
  "50x70":         { label: "50 × 70 cm",               w: 500, h: 700, margin: 0, dpi: 300 },
};
// Résolution (26/12) : 300 dpi jusqu'au 50 × 70 (49 millions de pixels), 200 jusqu'à l'A1, 150 au-delà. Plus l'affiche est grande,
// plus on la regarde de loin, et l'image reste à la portée des navigateurs. small : téléphone, où la mémoire manque plus vite.
export const dpiFor = (w, h, small = false) => w * h <= (small ? 420 * 594 : 500 * 700) ? 300 : w * h <= 594 * 841 ? 200 : 150;
// Version légère, dans les réglages avancés : 150 dpi jusqu'à l'A3, où les mentions en petits caractères restent lisibles, 100 au-delà.
export const lowDpiFor = (w, h) => w * h <= 297 * 420 ? 150 : 100;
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
  return { label: `${m[1]} × ${m[2]} cm`.replaceAll(".", ","), w, h, margin: 0, dpi: dpiFor(w, h), custom: true };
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
  credit: "Esri, HERE, Garmin",   // suivi de « © OpenStreetMap » ; texte copyrightText du serveur, lu le 24/12/2026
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
  track:    { halo: 8, width: 3.8 },
  marker:   { r: 11, labelDx: 58, labelSize: 16.5 },
};
// En paysage (1587 × 1123 px de maquette) : carte et profil à gauche ; titre, chiffres et citation dans une colonne
// à droite ; frise des étapes sur toute la largeur.
const LAYOUT_PAYSAGE = {
  ...LAYOUT,
  map:      { x: 44, y: 44, w: 1040, h: 752, padTop: 66, padBottom: 66, padSide: 140, fade: 60 },
  profile:  { x: 72, y: 800, w: 984, h: 136, top: 34 },
  column:   { x: 1128, top: 44, w: 387, bottom: 926 },
  stages:   { x: 72, y: 954, w: 1443 },
};

// Taille des textes, réglée style par style (state.textSize). La maquette rétrécit et s'agrandit à l'impression :
// textes et repères grossissent ensemble, et chaque bloc se recompose dans la place qui reste.
export const TEXT_SIZE = { min: 0.8, max: 1.4 };
export const textSizeOf = v => Math.max(TEXT_SIZE.min, Math.min(TEXT_SIZE.max, +v || 1));

// Mise en page du style « Carte » pour un sens de feuille, une taille de texte et une rando à la journée
// (sans frise des étapes : la carte et le profil prennent la place).
// frameH : hauteur du cadre en px de maquette (voir fitFrame) ; la carte et le profil suivent la place disponible.
const UNDER = 44, SHRINK = 90, STRETCH = 420;   // blanc retiré sous la frise ; réduction et étirement maximaux du cadre
// flat : pas d'altitudes, donc pas de profil ; la carte prend sa place (27/12) et, en portrait, les chiffres tiennent sur une ligne
const RANG = 58;   // hauteur de cette ligne
export function layoutFor({ landscape, textScale = 1, day = false, flat = false, frameH }) {
  const s = textScale, w0 = landscape ? DESIGN.height : DESIGN.width, h0 = (landscape ? DESIGN.width : DESIGN.height) - UNDER;
  const FW = w0 / s, FH = (frameH || h0) / s, dx = FW - w0, dy = FH - h0, B = landscape ? LAYOUT_PAYSAGE : LAYOUT;
  const more = day ? (landscape ? 76 : 62) : 0, high = day ? (landscape ? 24 : 40) : 0;   // place rendue par la frise
  const L = { ...B, map: { ...B.map, w: B.map.w + dx, h: B.map.h + dy + more }, profile: { ...B.profile, y: B.profile.y + dy + more, w: B.profile.w + dx, h: B.profile.h + high },
    stages: day ? null : { ...B.stages, y: B.stages.y + dy, w: B.stages.w + dx } };
  const plus = !flat ? 0 : landscape ? L.profile.y + L.profile.h - L.map.y - L.map.h : L.profile.h - RANG;
  L.map.h += plus;
  if (landscape) L.column = { ...B.column, x: B.column.x + dx, bottom: B.column.bottom + dy + more };
  else {
    for (const k of ["quote", "title", "subtitle"]) L[k] = { ...B[k], top: B[k].top + dy + more + plus };
    L.stats = { ...B.stats, x: B.stats.x + dx, y: B.stats.y + dy + more + high / 2 };
    if (flat) L.stats = { x: L.profile.x, y: L.profile.y + plus, w: B.stages.w + dx, rang: true };
  }
  if (flat) L.profile = null;
  return { L, FW, FH };
}

// Cadre du style « Carte » dans une feuille de w × h mm : toute la largeur, et la carte s'étire pour remplir la hauteur.
// bas : hauteur (mm) des mentions, sous le cadre. x, y, k (mm par px de maquette), frameH (px de maquette)
// libre : Story, dont la partie utile est plus carrée qu'une affiche ; la carte se réduit davantage
export function fitFrame({ w, h, landscape, bas = 0, libre = false }) {
  const DW = landscape ? DESIGN.height : DESIGN.width, DH = landscape ? DESIGN.width : DESIGN.height, H = h - bas;
  const frameH = Math.max(DH - UNDER - SHRINK * (libre ? 4 : 1), Math.min(DH + STRETCH, H * DW / w)), k = Math.min(w / DW, H / frameH);
  return { x: (w - DW * k) / 2, y: (H - frameH * k) / 2, k, frameH };
}

// Textes par défaut (modifiables dans le formulaire)
// Façon de voyager (27/12). À pied (marche, run) : les chemins de rando balisés d'abord, sinon un trajet à pied calculé.
// Sur roues (velo, road) : la route, sans autoroute ; aucun chemin de rando n'est cherché.
export const MODES = { marche: "Marche", run: "Run", velo: "Vélo", road: "Roadtrip" };
export const modeOf = m => m in MODES ? m : "marche";
export const onWheels = m => m === "velo" || m === "road";
export const MODE_NOTE = {
  velo: "à vélo, par les routes et les pistes cyclables, sans autoroute", road: "en voiture ou à moto, par la route la plus courte, sans autoroute",
  marche: "à pied, par les routes et les chemins", run: "en courant, par les routes et les chemins",
};
// highway : le service n'a pas pu éviter toute autoroute, on le dit
export const modeNote = (m, highway) => MODE_NOTE[modeOf(m)].replace("sans autoroute", highway ? "avec un passage par l'autoroute faute d'autre route" : "sans autoroute");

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
// photos : photos propres au style, une par place (js/photos.js)
// names : les noms des étapes sont écrits sur la carte, et le côté de l'étiquette se règle (stage.side, stage.dy)
// trait : le style est fait du tracé lui-même, qui ne peut donc pas être retiré (state.trait = false)
// mono : le style a ses propres palettes en noir et blanc ; story : texte du récit ; quote, picto : citation et pictogramme affichés
// turn : la carte peut être tournée pour que le chemin descende la feuille (state.north = false) ; par défaut, nord en haut
// L'ordre est celui de l'affichage partout sur le site (classement du 26/12).
export const STYLES = {
  carte:     { label: "Carte", desc: "La carte, à plat ou en relief 3D, le profil et la frise des étapes.", photo: true, names: true, quote: true, picto: true },
  recit:     { label: "Le récit", desc: "Le voyage raconté en texte ; le blanc entre les mots, c'est le chemin. Le texte se modifie dans l'onglet Textes.", story: true, quote: true, picto: true, free: "titre, points et villes d'étape",
    colors: { ...Object.fromEntries([["Orange", "#E8590C"], ["Bleu", "#2447E0"], ["Vert", "#0B7A43"], ["Framboise", "#C81E78"], ["Violet", "#7C33C4"], ["Noir", "#14150F"]].map(([label, c]) => [c, { label, c: [c] }])), villes: { label: "Une couleur par ville", c: ["#2447E0", "#E8590C", "#0B8A4B", "#C81E78"] }, etapes: { label: "Tout le texte, une couleur par étape", c: ["#C81E78", "#0B8A4B", "#2447E0", "#7C33C4"], text: true } } },
  frontiere: { label: "La frontière", desc: "Le chemin partage la feuille en deux couleurs, les vôtres si vous voulez.", pair: true, names: true, mono: true, trait: true,
    colors: { bleu: { label: "Bleu et rose", c: ["#1F2FBF", "#FF9DB5"] }, rouge: { label: "Rouge et bleu pâle", c: ["#BF1F0C", "#C9E8F6"] }, vert: { label: "Vert et lilas", c: ["#0B5240", "#D8B9FF"] }, noir: { label: "Noir et jaune", c: ["#17150F", "#FFD21F"] } } },
  partir:    { label: "Partir, arriver", desc: "Deux de vos photos, celle du départ et celle de l'arrivée. Le chemin passe entre les deux.", photos: ["depart", "arrivee"], names: true },
  pleine:    { label: "Pleine page", desc: "Une de vos photos sur toute la feuille, et le chemin dans le ciel.", photos: ["pleine"] },
  minimal:   { label: "Minimaliste", desc: "Un fond uni de la couleur de votre choix, le chemin et les noms.", photo: true, quote: true, picto: true, names: true, free: "fond",
    colors: Object.fromEntries([["Vert", "#1F7A6C"], ["Brique", "#B4472A"], ["Bleu", "#2B4C9B"], ["Jaune", "#F2B632"], ["Sable", "#EFE6D6"], ["Rose", "#F3A9B5"], ["Nuit", "#1B2033"]].map(([label, c]) => [c, { label, c: [c] }])) },
  crete:     { label: "La ligne de crête", desc: "La carte, puis le récapitulatif ; entre les deux, le profil d'altitude.", photo: true, mono: true, free: "fond du récapitulatif",
    colors: { encre: { label: "Encre", c: ["#1B1D1A", "#CBD6C2", "#D92D27"] }, foret: { label: "Forêt", c: ["#113A2F", "#BFD6C4", "#F0501A"] }, nuit: { label: "Nuit", c: ["#16224F", "#BCCDE3", "#F2482E"] }, vin: { label: "Vin", c: ["#571A2B", "#E6C9B2", "#1C49D1"] },
      blanc: { label: "Fond blanc", c: ["#FFFFFF", "#AEC3B4", "#D92D27"], light: true }, casse: { label: "Fond blanc cassé", c: ["#F8F4EA", "#B9C4A4", "#D2401F"], light: true }, beige: { label: "Fond beige", c: ["#E9DCC3", "#C2B48F", "#B8321C"], light: true } } },
  horizons:  { label: "Les horizons", desc: "La ligne d'horizon réelle, calculée pour chaque étape. En plusieurs couleurs, ou d'une seule.", free: "une seule couleur",
    colors: { multi: { label: "Plusieurs couleurs", c: ["#2B3BD1", "#FF5A2A", "#FFA9C6", "#0C5A43"] }, ...Object.fromEntries([["Bleu", "#2B4C9B"], ["Vert", "#1F7A6C"], ["Terre", "#B4472A"], ["Rose", "#D9668A"], ["Ocre", "#D9982B"], ["Violet", "#6B4BB5"], ["Gris", "#5F6670"]].map(([label, c]) => [c, { label, c: [c] }])) } },
  mosaique:  { label: "La mosaïque", desc: "Le relief en triangles, la trace d'une seule couleur.", names: true, mono: true, free: "relief",
    colors: { vert: { label: "Vert et orange", c: ["#22675A", "#AACCB0", "#FF4A1C"] }, bleu: { label: "Bleu et jaune", c: ["#2B4089", "#AFBDDF", "#FFC21A"] }, terre: { label: "Terre et bleu", c: ["#8A4040", "#E6B99A", "#1238D6"] } } },
  cahier:    { label: "Écrit à pied", desc: "Une page de cahier : sur chaque ligne, le vrai tracé de la journée.", trait: true, free: "encre",
    colors: { bleu: { label: "Encre bleue, titre rouge", c: ["#1B2C8A", "#D92B45"] }, noir: { label: "Encre noire, titre rouge", c: ["#1B1D22", "#D92B45"] }, vert: { label: "Encre verte", c: ["#0B6B4A"] }, violet: { label: "Encre violette", c: ["#5B2E9E"] }, brique: { label: "Encre brique", c: ["#B0401F"] } } },
  pixel:     { label: "Pixel", desc: "La carte d'un jeu d'aventure : le vrai relief en terrasses, une maison par étape, le profil comme niveau à parcourir.", names: true, picto: true,
    colors: { ete: { label: "Été", c: ["#77BF55", "#3C8FD9", "#262457"] }, automne: { label: "Automne", c: ["#D69F4B", "#D9542B", "#4A1F33"] }, hiver: { label: "Hiver", c: ["#E6F2FC", "#A3C2E3", "#1C2D55"] }, poche: { label: "Écran de poche", c: ["#12372A", "#3C6E47", "#8DB255", "#DDE8A3"] }, nuit: { label: "Quatre tons, nuit", c: ["#1A1440", "#5A3E9E", "#F07A8C", "#FFE7B8"] } } },
  blocs:     { label: "Blocs", desc: "Le vrai relief construit en cubes, comme dans un jeu de construction : une maison par étape, une balise à l'arrivée.", names: true, picto: true,
    colors: { jour: { label: "Plein jour", c: ["#6FB4F2", "#6DB33F", "#8A5F3C"] }, couchant: { label: "Automne au couchant", c: ["#5B4A9C", "#FF9E6B", "#C9A13B"] }, neige: { label: "Neige", c: ["#7F9FD6", "#F2F8FD", "#E8603C"] } } },
  manga:     { label: "Manga", desc: "Une planche en noir et blanc : la carte à l'encre et à la trame, les étapes dans des bulles.", names: true,
    colors: { noir: { label: "Noir et blanc", c: ["#FFFFFF", "#0B0B0D"] }, rouge: { label: "Noir, blanc et rouge", c: ["#FFFFFF", "#0B0B0D", "#E4002B"] } } },
  kawaii:    { label: "Kawaii", desc: "Couleurs pastel, montagnes souriantes et un cœur par étape.", names: true,
    colors: { rose: { label: "Rose", c: ["#FFCBDD", "#C3EBD6", "#C9D8F5"] }, menthe: { label: "Menthe", c: ["#BCE9D9", "#FBD8BC", "#FF8A6B"] } } },
  pop:       { label: "Pop", desc: "Trame de gros points, aplats vifs et contours noirs, façon pop art.", names: true,
    colors: { classique: { label: "Jaune, rouge, bleu", c: ["#FFD400", "#F0243C", "#12A5E8"] }, acide: { label: "Acide", c: ["#FF8AD1", "#6A2BE8", "#EFFF3A"] } } },
};
// Styles masqués pour le moment (26/12) : plus proposés nulle part, mais une affiche déjà faite dans l'un d'eux s'ouvre et se télécharge toujours.
// Pour en remettre un : l'enlever de cette liste, puis lancer outils/pages_chemins.py.
export const MASQUES = ["horizons", "mosaique", "cahier", "pixel"];
// Styles proposés, avec leur réglage ; `actuel` : celui de l'affiche ouverte, gardé dans la liste même s'il est masqué
export const stylesPour = actuel => Object.fromEntries(Object.entries(STYLES).filter(([k]) => k === actuel || !MASQUES.includes(k)));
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

// Teintes : « #rrggbb » → [teinte 0-1, saturation, clarté], et retour
export function hsl(h) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), a = Math.max(r, g, b), i = Math.min(r, g, b), l = (a + i) / 2, d = a - i;
  if (!d) return [0, 0, l];
  return [((a === r ? (g - b) / d + 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) / 6, d / (1 - Math.abs(2 * l - 1)), l];
}
export function hex(h, s, l) {
  const f = n => { const k = (n + h * 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
}

// Relief des styles (horizons, mosaïque, ligne de crête, minimaliste) : jeu « Terrain Tiles », AWS Open Data.
// Les sources doivent être citées ; la liste complète est dans le README.
export const RELIEF = {
  url: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
  credit: "EU-DEM Copernicus (UE), USGS, NOAA",
};
// polices de ces styles, chargées seulement quand on en choisit un
export const STYLE_FONTS = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&family=Schibsted+Grotesk:wght@400..900&family=Bricolage+Grotesque:opsz,wght@12..96,200..800&family=Barlow+Condensed:wght@500;600;700&family=Familjen+Grotesk:wght@400..700&family=Young+Serif&family=Big+Shoulders+Display:wght@400..900&display=block";
