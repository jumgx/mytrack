// Grandes voies : pictogramme et citations proposées selon le chemin.
// La voie est déduite du nom du chemin (OpenStreetMap) et des lieux de départ et d'arrivée.
// Chaque citation a été recherchée le 21/12/2026 ; `source` dit où elle a été retrouvée.

const TESSON_GEO = {
  text: "Certains hommes espéraient entrer dans l'Histoire.\nNous étions quelques-uns à préférer disparaître dans la géographie.",
  author: "Sylvain Tesson · _Sur les chemins noirs_ · 2016",
  source: "Extrait relevé par Babelio et 20 Minutes (04/12/2016)",
};
const TESSON_ROUTE = {
  text: "Grâce à la route, je me suis mis en marche, grâce à la marche, je me maintiens en mouvement et, paradoxalement, c'est quand j'avance, devant moi, que tout s'arrête : le temps et l'obscure inquiétude de ne pas le maîtriser.",
  author: "Sylvain Tesson · _Petit traité sur l'immensité du monde_ · 2005",
  source: "Dicocitations, source vérifiée dans l'édition des Équateurs",
};

export const VOIES = [
  {
    id: "stevenson", label: "Chemin de Stevenson", icon: "ane",
    match: /\bGR\s*®?\s*70\b|stevenson/i,
    quotes: [{
      text: "For my part, I travel not to go anywhere, but to go.\nI travel for travel’s sake. The great affair is to move.",
      author: "Robert Louis Stevenson · _Travels with a Donkey in the Cévennes_ · 1879",
      source: "Texte original de Stevenson (domaine public)",
    }],
  },
  {
    id: "compostelle", label: "Chemins de Compostelle", icon: "coquille",
    match: /compostel|saint[- ]jacques|santiago|camino|podiensis|\bGR\s*®?\s*65\d?\b/i,
    quotes: [{
      text: "Je ne cherchais rien et je l'ai trouvé.",
      author: "Jean-Christophe Rufin · _Immortelle randonnée_ · 2013",
      source: "Phrase citée p. 169 selon Critiques Libres ; la forme longue « En partant pour Saint-Jacques… » n'apparaît que dans des résumés d'éditeur",
    }],
  },
  {
    id: "templiers", label: "Chemins des Templiers", icon: "croix",
    match: /templier|hospitalier/i,
    quotes: [],
  },
];

// Citations proposées pour tous les chemins
export const GENERAL_QUOTES = [TESSON_GEO, TESSON_ROUTE];

export const ICONS = [
  { id: "", label: "Aucun" },
  { id: "ane", label: "Âne (Stevenson)" },
  { id: "coquille", label: "Coquille (Compostelle)" },
  { id: "croix", label: "Croix (Templiers)" },
];

export function detectVoie(...texts) {
  const s = texts.filter(Boolean).join(" ");
  return VOIES.find(v => v.match.test(s)) || null;
}

// Citations à proposer, celles de la voie d'abord
export function quotesFor(voie) {
  return [...(voie?.quotes || []), ...GENERAL_QUOTES];
}

export function suggestedQuote(voie) {
  const q = quotesFor(voie)[0];
  return { text: q.text, author: q.author, icon: voie?.icon || "" };
}
