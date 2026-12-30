// Transforme les données saisies (state) en tout ce qu'il faut pour dessiner l'affiche.

import { PALETTES, DEFAULTS, paletteFor, styleOf, textSizeOf, STYLES, modeOf, modeNote } from "./config.js";
import { withKm, distKm, profile, elevationGain, maxElevation, hasElevation, rawPoint } from "./gpx.js";
import { storyText } from "./recit.js";

// Langues de l'affiche
export const LANGS = {
  fr: {
    label: "Français", locale: "fr-FR", west: "O",
    days: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."],
    months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
    day1: d => d === 1 ? "1er" : String(d),
    long: (d, m, y) => `${d} ${m}${y ? " " + y : ""}`,
    one: t => "Le " + t, range: (a, b) => `Du ${a} au ${b}`,
    stats: ["Distance", "Dénivelé +", "Étapes", "Point culminant"], crow: "À vol d'oiseau",
    stagesLabel: "{n} jours", onFoot: "à pied", by: { run: "en courant", velo: "à vélo", road: "sur la route" }, subtitle: "{km} km à pied depuis cette porte · {depart} → {arrivee}", startLabel: "Kilomètre zéro", start: "Départ", end: "Arrivée", both: "Départ et arrivée",
  },
  en: {
    label: "English", locale: "en-GB", west: "W",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    day1: d => String(d),
    long: (d, m, y) => `${d} ${m}${y ? " " + y : ""}`,
    one: t => t, range: (a, b) => `${a} – ${b}`,
    stats: ["Distance", "Elevation gain", "Stages", "Highest point"], crow: "As the crow flies",
    stagesLabel: "{n} days", onFoot: "on foot", by: { run: "running", velo: "by bike", road: "on the road" }, subtitle: "{km} km on foot from this door · {depart} → {arrivee}", startLabel: "Kilometre zero", start: "Start", end: "Finish", both: "Start and finish",
  },
  es: {
    label: "Español", locale: "es-ES", west: "O",
    days: ["dom.", "lun.", "mar.", "mié.", "jue.", "vie.", "sáb."],
    months: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    day1: d => String(d),
    long: (d, m, y) => `${d} de ${m}${y ? " de " + y : ""}`,
    one: t => "El " + t, range: (a, b) => `Del ${a} al ${b}`,
    stats: ["Distancia", "Desnivel +", "Etapas", "Punto culminante"], crow: "En línea recta",
    stagesLabel: "{n} días", onFoot: "a pie", by: { run: "corriendo", velo: "en bici", road: "por carretera" }, subtitle: "{km} km a pie desde esta puerta · {depart} → {arrivee}", startLabel: "Kilómetro cero", start: "Salida", end: "Llegada", both: "Salida y llegada",
  },
};
let T = LANGS.fr;
const nf = n => Math.round(n).toLocaleString(T.locale, { useGrouping: true }).replace(/[\u202f.,]/g, " ");

// Beaucoup d'étapes : on n'en nomme que quelques-unes, pour que la frise du bas reste lisible
// (11 colonnes tiennent en taille normale ; 12 au plus, 8 sur une carte postale).
// Choix vérifiable, sans jugement : le parcours est coupé en tronçons de même longueur et, dans chacun,
// on garde le plus gros lieu d'après OpenStreetMap (ville > bourg > village > hameau, puis population,
// puis fiche Wikidata) ; l'arrivée est toujours nommée. Les autres étapes sont un simple point.
// Chaque étape peut forcer son choix (stage.onMap = true / false, case « Carte »).
// Les styles autres que « Carte » ont la place de nommer jusqu'à 15 étapes ; au-delà, même règle.
export const maxNamed = (format, style = "carte", n = Infinity) => format === "carte-postale" ? 8 : style !== "carte" && n <= 15 ? 15 : 12;
const TYPE_RANK = { city: 4, town: 3, village: 2, hamlet: 1 };
const placeScore = s => s.lat == null ? -1 : (TYPE_RANK[s.type] || 0) * 10 + Math.log10((+s.pop || 0) + 1) + (s.wd ? 1 : 0);
function pickNamed(stops, max) {
  const n = stops.length, keep = new Set();
  if (n <= max) { stops.forEach((_, k) => keep.add(k)); return keep; }
  keep.add(n - 1);
  const end = stops[n - 1].km ?? n - 1, w = end / (max - 1);
  const pos = (s, k) => s.km ?? k;
  let last = -Infinity;   // au moins un demi-tronçon entre deux noms, et avant l'arrivée
  for (let j = 0; j < max - 1; j++) {
    let best = -1, bs = -Infinity;
    stops.forEach((s, k) => {
      if (k === n - 1) return;
      const x = pos(s, k);
      if (x < j * w || x >= (j + 1) * w || x - last < w / 2 || end - x < w / 2) return;
      const sc = s.score - Math.abs(x - (j + 0.5) * w) / w;   // à égalité, le plus proche du milieu du tronçon
      if (sc > bs) { bs = sc; best = k; }
    });
    if (best >= 0) { keep.add(best); last = pos(stops[best], best); }
  }
  return keep;
}

export function parseDate(s) {
  if (!s) return null;
  const [y, m, d] = s.split("-").map(Number);
  return y ? new Date(y, m - 1, d, 12) : null;
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const pad = n => String(n).padStart(2, "0");
const dayLabel = d => `${T.days[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
const longDate = (d, withYear) => T.long(T.day1(d.getDate()), T.months[d.getMonth()], withYear ? d.getFullYear() : 0);
export function datesText(a, b, lang) {
  if (lang) T = LANGS[lang] || LANGS.fr;
  if (!a) return "";
  if (!b || a.getTime() === b.getTime()) return T.one(longDate(a, true));
  return T.range(longDate(a, a.getFullYear() !== b.getFullYear()), longDate(b, true));
}
function dms(v, pos, neg) {
  const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.round(((a - d) * 60 - m) * 60);
  return `${d}°${pad(m === 60 ? 0 : m)}′${pad(s === 60 ? 0 : s)}″ ${v >= 0 ? pos : neg}`;
}

// Point du tracé le plus proche, en ne cherchant qu'à partir de `from`
function nearestIndex(track, lat, lon, from = 0) {
  let best = from, bd = Infinity;
  const c = Math.cos(lat * Math.PI / 180);
  for (let i = from; i < track.length; i++) {
    const d = (track[i][0] - lat) ** 2 + ((track[i][1] - lon) * c) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

export const NO_ELEVATION = "Pas d'altitudes sur ce tracé : profil, dénivelé et point culminant indisponibles.";
// Tracés dont les altitudes (ou la route) sont en train d'arriver : la mise en page garde la place du profil, pour ne pas sauter deux fois
export const enAttente = new WeakSet();
const fullCache = new WeakMap();
export function buildModel(state) {
  T = LANGS[state.lang] || LANGS.fr;
  const warnings = [];
  const pal = state.mono ? PALETTES.noir : paletteFor(state.palette);
  const raw = state.route?.points || [];
  if (raw.length < 2) return { empty: true, warnings: ["Choisissez d'abord un itinéraire ou importez un GPX."] };

  let full = fullCache.get(raw);   // le tracé ne change pas d'un réglage à l'autre : calculé une fois
  if (!full) { full = withKm(raw); fullCache.set(raw, full); }
  // ---- départ et étapes calés sur le tracé
  let i0 = 0;
  if (state.start?.lat != null) i0 = nearestIndex(full, state.start.lat, state.start.lon);
  const idx = [];
  let from = i0;
  for (const s of state.stages || []) {
    if (s.lat == null && s.kmTarget == null) { idx.push(null); continue; }
    let i;
    if (s.lat == null) {   // étape placée à un km donné (pas de village trouvé)
      i = from;
      while (i < full.length - 1 && full[i][3] - full[i0][3] < s.kmTarget) i++;
    } else {
      i = nearestIndex(full, s.lat, s.lon, from);
      // traces assemblées : on repasse souvent au même endroit (retour au gîte chaque soir), le km attendu départage
      if (s.atKm != null) {
        const near = distKm([s.lat, s.lon], full[i]) + 0.05;
        for (let j = i + 1; j < full.length; j++) if (Math.abs(full[j][3] - s.atKm) < Math.abs(full[i][3] - s.atKm) && distKm([s.lat, s.lon], full[j]) < near) i = j;
      }
      // boucle ou aller-retour dont l'arrivée est exactement le départ : c'est la fin de la trace, pas le début
      if (s === state.stages.at(-1) && full[i][3] - full[i0][3] < 0.3 && full.at(-1)[3] > 1 && distKm([s.lat, s.lon], full.at(-1)) < 0.3) i = full.length - 1;
    }
    // si la ville est plus proche d'un passage antérieur, on garde quand même l'ordre des étapes
    idx.push(i); from = i;
  }
  const iEnd = idx.filter(v => v != null).at(-1) ?? full.length - 1;
  let track = full.slice(i0, iEnd + 1).map((p, i) => i ? rawPoint(p) : [p[0], p[1], p[2]]);
  // départ hors du GR (ex. depuis la maison) : on relie en ligne droite au point le plus proche
  let approach = 0;
  if (state.start?.lat != null) {
    approach = distKm([state.start.lat, state.start.lon], track[0]);
    if (approach > 0.3) {
      track.unshift([state.start.lat, state.start.lon, null]);
      warnings.push(`Le départ est à ${approach.toFixed(1).replace(".", ",")} km du tracé : il est relié en ligne droite. Importez un GPX pour un tracé exact.`);
    }
  }
  track = withKm(track);
  if (track[0][2] == null && track[1]) track[0][2] = track[1][2];
  const offsetKm = full[i0][3] - (approach > 0.3 ? approach : 0);

  // ---- étapes
  const start = parseDate(state.startDate);
  // hors chemin balisé, le dernier jour saisi donne la date d'arrivée ; le même jour que le départ : une seule journée (27/12)
  const last = (state.stages || []).length - 1, fin = start && state.route.source !== "wmt" ? parseDate(state.input?.endDate) : null, end0 = fin && fin >= start ? fin : null;
  const stops = [];
  let prevKm = 0, dayIdx = 0;
  (state.stages || []).forEach((s, k) => {
    const auto = start && addDays(start, dayIdx), date = s.date ? parseDate(s.date) : end0 && (k === last || auto > end0) ? end0 : auto;
    if (start && !s.date) dayIdx++;
    else if (s.date && start) dayIdx = Math.round((parseDate(s.date) - start) / 864e5) + 1;
    if (s.restAfter) dayIdx++;   // jour de repos après cette étape
    let lat = s.lat, lon = s.lon, km;
    if (idx[k] != null) {
      km = full[idx[k]][3] - offsetKm;
      lat = full[idx[k]][0]; lon = full[idx[k]][1];
      const off = s.lat == null ? 0 : distKm([s.lat, s.lon], full[idx[k]]);
      if (off > 2) warnings.push(`« ${s.name} » est à ${off.toFixed(1).replace(".", ",")} km du tracé : vérifiez la ville choisie.`);
    } else {
      warnings.push(`« ${s.name || "étape " + (k + 1)} » n'est pas encore localisée.`);
      return;
    }
    const computed = Math.max(0, km - prevKm);
    const dist = s.km !== "" && s.km != null && Number.isFinite(+String(s.km).replace(",", ".")) ? +String(s.km).replace(",", ".") : computed;
    stops.push({ name: s.name, lat, lon, km, dist, computed, dayLabel: date ? dayLabel(date) : "", date, side: s.side || "auto", dy: +s.dy || 0, restAfter: !!s.restAfter, prevKm, forced: s.onMap, score: placeScore(s) });
    prevKm = km;
  });

  const named = pickNamed(stops, maxNamed(state.format, styleOf(state.style), stops.length));
  stops.forEach((st, k) => { st.onMap = typeof st.forced === "boolean" ? st.forced : named.has(k); delete st.forced; delete st.score; });
  if (stops[0] && stops[0].km < 1 && stops.length > 1)
    warnings.push(`L'étape 1 « ${stops[0].name} » est au point de départ (0 km). Une étape, c'est le lieu où l'on arrive le soir : supprimez-la si c'est le départ.`);

  // étiquette du départ ; sur une boucle, départ et arrivée partagent le même nom sur la carte, donc le même réglage
  const mark = { side: state.start?.side || "auto", dy: +state.start?.dy || 0, onMap: state.start?.onMap !== false }, end = stops.at(-1);
  if (end && end.km > 5 && distKm(track[0], [end.lat, end.lon]) < 2) {
    if (end.side === "auto") end.side = mark.side; else if (mark.side === "auto") mark.side = end.side;
    if (!end.dy) end.dy = mark.dy; else if (!mark.dy) mark.dy = end.dy;
  }

  // ---- chiffres
  const prof = hasElevation(track) ? profile(track, 0.25) : [];
  // étapes reliées en ligne droite : ni profil ni dénivelé, et des km à vol d'oiseau, sauf ceux que la personne a saisis
  const main = state.route.source === "direct", route = main && state.route.by === "route", direct = main && !route, typedKm = s => s.km !== "" && s.km != null;
  const calc = state.route.calc, crow = (direct || route && (!!calc?.err || calc?.gaps?.length >= Math.max(1, (state.stages || []).length))) && !state.overrides?.distance && !(state.stages || []).every(typedKm);
  if (direct) warnings.push(`Étapes reliées en ligne droite${crow ? " : les km sont à vol d'oiseau. Tapez vos vrais km dans chaque étape, ou la distance totale dans les réglages." : "."}`);
  else if (route && !enAttente.has(raw)) {
    const g = state.route.calc?.gaps || [];
    warnings.push(state.route.calc?.err ? "Le calcul de route ne répond pas pour l'instant : vos étapes sont reliées en ligne droite. Pour réessayer, touchez « Par la route » dans Réglages." : g.length ? `Pas de route trouvée pour ${g.join(", ")} : relié en ligne droite, donc sans courbe d'altitude.` : `Tracé calculé ${modeNote(state.mode, calc?.highway)}, d'après OpenStreetMap : ce n'est pas forcément celui que vous avez suivi.`);
  }
  if (!direct && !prof.length && !state.route.calc?.gaps?.length && !state.route.calc?.err) warnings.push(NO_ELEVATION);
  for (const st of stops) st.dplus = prof.length ? elevationGain(prof.filter(p => p[0] >= st.prevKm && p[0] <= st.km)) : null;
  const trackKm = track.at(-1)[3];
  const sumKm = stops.reduce((a, s) => a + s.dist, 0);
  const totalKm = stops.length ? sumKm : trackKm;
  const ov = state.overrides || {};
  const distanceTxt = ov.distance || `${nf(totalKm)} km`;
  const dplusTxt = ov.dplus || (prof.length ? `≈ ${nf(Math.round(elevationGain(prof) / 100) * 100)} m` : enAttente.has(raw) ? "—" : "");
  const topEle = maxElevation(track);
  const topTxt = ov.top || (topEle != null ? `${nf(topEle)} m` : enAttente.has(raw) ? "—" : "");
  // rando à la journée : pas de compte ni de frise des étapes, mais départ et arrivée avec leurs coordonnées (22/12)
  const day = stops.length === 1 && !stops[0].restAfter;
  // deux étapes le même jour (deux sorties assemblées) : un seul jour
  const nDays = end0 ? Math.round((end0 - start) / 864e5) + 1 : stops.length + stops.filter(s => s.restAfter).length - stops.filter((s, i) => i && s.date && stops[i - 1].date && +s.date === +stops[i - 1].date).length;
  const stagesTxt = (ov.days || T.stagesLabel).replace("{n}", nDays);

  let startName = state.start?.name || "";
  const endName = stops.at(-1)?.name || "";
  // champs facultatifs : affichés seulement s'ils ont été personnalisés (demande du 21/12).
  // `suggested` sert de proposition dans le formulaire.
  const fill = t => t.replaceAll("{km}", nf(totalKm)).replaceAll("{depart}", startName).replaceAll("{arrivee}", endName);
  const subtitle = state.subtitle ? fill(state.subtitle) : "";
  const subtitleSuggested = fill(crow ? "{depart} → {arrivee}" : T.subtitle.replace(T.onFoot, T.by[modeOf(state.mode)] || T.onFoot));
  const defaultLabels = Object.values(LANGS).map(l => l.startLabel);
  let startLabel = state.start?.label && !defaultLabels.includes(state.start.label) ? state.start.label : "";
  const sp = state.start?.lat != null ? state.start : { lat: track[0][0], lon: track[0][1] };
  const startEle = track[0][2];
  const gpsOf = p => state.start?.showCoords === false ? "" : `${dms(p.lat, "N", "S")} · ${dms(p.lon, "E", T.west)}`;
  const gps = gpsOf(sp);
  const coords = !gps ? "" : `${gps}${startEle != null ? " · alt. " + nf(startEle) + " m" : ""}`;

  if (day) {
    const words = k => Object.values(LANGS).map(l => l[k]), e = stops[0], plain = (n, k) => !n || words(k).includes(n);
    e.gps = gpsOf(e);
    if (plain(startName, "start")) startName = T.start;
    if (plain(e.name, "end")) e.name = T.end;
    if (e.km > 1 && distKm(track[0], [e.lat, e.lon]) < 0.3) {   // même lieu : un seul nom
      const own = startName !== T.start ? startName : e.name !== T.end ? e.name : "";
      startName = e.name = own || T.both; if (own && !startLabel) startLabel = T.both;
      e.both = true;
    }
  }

  const joined = { frontiere: "La frontière", recit: "Le récit", partir: "Partir, arriver" }[styleOf(state.style)];
  if (joined && track.some(p => p[4])) warnings.push(`Vous avez laissé un vide entre deux traces. « ${joined} » a besoin d'une ligne continue : le vide y est relié en ligne droite, sans compter dans les km.`);

  const lastDate = end0 || stops.at(-1)?.date || start;
  const model = {
    mode: modeOf(state.mode), day, nDays, direct, flat: !prof.length && !enAttente.has(raw), noLine: state.trait === false && !STYLES[styleOf(state.style)].trait, crow: crow ? T.crow.charAt(0).toLowerCase() + T.crow.slice(1) : "", textScale: textSizeOf(state.textSize?.[styleOf(state.style)]),
    warnings, lang: state.lang || "fr",
    track, profile: prof, totalKm: trackKm, stops, offsetKm,
    start: { name: startName, label: startLabel, coords, gps, ...mark },
    regions: (state.regions || []).map(r => r.names?.[state.lang || "fr"] ? { ...r, t: r.names[state.lang || "fr"] } : r),
    quote: state.quote || {},
    title: state.title ?? DEFAULTS.title,
    subtitle, subtitleSuggested, mono: !!state.mono,
    participants: state.participants || "",
    datesText: state.datesText || datesText(start, lastDate),
    stats: [
      { k: crow ? T.crow : T.stats[0], v: distanceTxt }, { k: T.stats[1], v: dplusTxt },
      { k: T.stats[2], v: nDays > 1 || !day && ov.days ? stagesTxt : "" }, { k: T.stats[3], v: topTxt },
    ],
    palette: pal,
    map: state.map || {},
    vue3d: !!state.vue3d && styleOf(state.style) === "carte", landscape: state.orient === "paysage", north: state.north !== false,
    style: styleOf(state.style), styleColor: state.styleColors?.[styleOf(state.style)] || "",
    credit: { custom: state.attribution || "", osm: direct || state.route?.source !== "gpx" },
  };
  // texte du style « Le récit » : celui de la personne, sinon le texte proposé
  model.storyAuto = model.style === "recit" ? storyText(model, state) : "";
  model.story = String(state.story || "").trim() || model.storyAuto;
  return model;
}
