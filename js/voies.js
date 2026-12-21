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
    }, {
      text: "L'extraordinaire se trouve sur le chemin des gens ordinaires.",
      author: "Paulo Coelho · _Le Pèlerin de Compostelle_",
      source: "Reprise dans les résumés d'éditeur du livre (Eyrolles, J'ai lu) ; page 8 indiquée par Julie, non vérifiée",
    }, {
      text: "Quand on voyage vers un objectif, il est très important de prêter attention au chemin. C'est toujours le chemin qui nous enseigne la meilleure façon d'y parvenir.",
      author: "Paulo Coelho · _Le Pèlerin de Compostelle_",
      source: "Extrait du livre cité par plusieurs lecteurs (« d'y parvenir », et non « d'y revenir »)",
    }, {
      text: "Saint-Jacques n'est pas la fin du Chemin, mais le début.",
      author: "Attribuée à Paulo Coelho",
      source: "Attribution courante sur les sites de pèlerins ; aucune source dans son œuvre retrouvée",
    }, {
      text: "Ultreïa et suseïa !",
      author: "Salut des pèlerins de Saint-Jacques",
      source: "Refrain médiéval du chant « Dum Pater Familias »",
    }, {
      text: "Buen Camino !",
      author: "Salut des pèlerins de Saint-Jacques",
      source: "Salutation traditionnelle",
    }],
  },
  {
    id: "templiers", label: "Chemins des Templiers", icon: "croix",
    match: /templier|hospitalier/i,
    quotes: [],
  },
  { id: "gr20", label: "GR 20 (Corse)", icon: "corse", match: /\bGR\s*®?\s*20\b|\bcorse\b/i, quotes: [] },
  { id: "tmb", label: "Tour du Mont-Blanc", icon: "montblanc", match: /mont[- ]blanc|\bTMB\b/i, quotes: [] },
  { id: "gr10", label: "GR 10 (Pyrénées)", icon: "pyrenees", match: /\bGR\s*®?\s*10\b|pyr[ée]n[ée]es/i, quotes: [] },
  { id: "gr5", label: "GR 5", icon: "france", match: /\bGR\s*®?\s*5\b/i, quotes: [] },
];
// picto des chemins sans picto dédié
export const DEFAULT_ICON = "sentier";

// Citations proposées pour tous les chemins
const anonyme = text => ({ text, author: "Anonyme", source: "Dicton de marcheurs, sans auteur connu" });
export const GENERAL_QUOTES = [
  TESSON_GEO, TESSON_ROUTE,
  anonyme("Le Chemin commence à la porte de ta maison."),
  anonyme("La fin du Chemin est le début d'un autre."),
  anonyme("Le Chemin te donne ce dont tu as besoin, pas ce que tu cherches."),
  anonyme("Sur le Chemin, chaque pas est une destination."),
];

export const ICONS = [
  { id: "", label: "Aucun" },
  { id: "sentier", label: "Sentier (tous chemins)" },
  { id: "coquille", label: "Coquille (Compostelle)" },
  { id: "ane", label: "Âne (Stevenson)" },
  { id: "croix", label: "Croix (Templiers)" },
  { id: "corse", label: "Corse (GR 20)" },
  { id: "montblanc", label: "Montagnes (Mont-Blanc)" },
  { id: "pyrenees", label: "Pyrénées (GR 10)" },
  { id: "france", label: "France (GR 5)" },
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
  return { text: q.text, author: q.author, icon: voie?.icon || DEFAULT_ICON };
}
