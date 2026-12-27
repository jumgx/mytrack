// Texte proposé pour le style « Le récit » : écrit à l'avance (aucune intelligence artificielle en ligne) et complété
// avec les données de la rando. La personne peut le remplacer en entier (state.story).
// Ton validé le 22/12/2026. Les blagues sont des blagues ; les faits historiques ont une source.

import { sizeOf, textSizeOf, onWheels } from "./config.js";
import { detectVoie } from "./voies.js";

// Phrases d'attente pendant qu'on va chercher la carte (js/app.js) ; elles servent aussi dans le récit (22/12)
export const WAIT_LINES = [
  "On lace les chaussures…", "On déplie la carte (dans le bon sens)…", "On remplit la gourde…",
  "On cherche la prochaine balise…", "On demande le chemin à un berger…", "Encore une petite côte…",
  "On vérifie la météo des cols…", "On compte les ampoules…", "On tamponne la crédenciale…", "Pause casse-croûte, on repart…",
];

// Faits historiques, par voie (ids de js/voies.js)
const HISTOIRE = {
  fr: {
    // Source : R. L. Stevenson, Travels with a Donkey in the Cévennes (1879), dernier chapitre ; notice de la médiathèque de Fontainebleau
    stevenson: "En 1878, Stevenson a traversé les Cévennes en douze jours avec une ânesse, Modestine. Ici, personne ne précise qui faisait l'âne.",
    // Source : Codex Calixtinus, livre V (vers 1140) ; Gitlitz et Davidson, The Pilgrimage Road to Santiago (2000)
    compostelle: "Au XIIe siècle, un guide du pèlerin mettait déjà en garde contre la mauvaise nourriture et les arnaques. Pour les ampoules, il fallait se débrouiller.",
  },
  en: {
    stevenson: "In 1878, Stevenson crossed the Cévennes in twelve days with a donkey called Modestine. Nobody here will say who played the donkey.",
    compostelle: "In the twelfth century, a pilgrim's guide was already warning about bad food and swindlers. For blisters, you were on your own.",
  },
  es: {
    stevenson: "En 1878, Stevenson cruzó las Cevenas en doce días con una burra llamada Modestine. Aquí nadie aclara quién hacía de burro.",
    compostelle: "En el siglo XII, una guía del peregrino ya avisaba de la mala comida y de los timos. Con las ampollas, que cada cual se apañara.",
  },
};

const TEXTES = {
  fr: {
    locale: "fr-FR",
    walk: n => `En route : ${n}.`, anon: "On marche.",
    start: (d, a) => `${d ? d + ", départ" : "Départ"} ${de(a)}.`, go: "Les sacs sont trop lourds, mais tout est indispensable, paraît-il.",
    stage: (n, km) => `${n}, ${km} km`,
    end: (d, a) => `${d ? d + ", " : ""}${a}.`, sum: (km, j, up, m) => [`${km} km`, j > 1 ? `${j} jours` : "une journée", up && `${up} de montée`, m && `${m} au point le plus haut`].filter(Boolean).join(", ") + ".",
    out: "On avait dit « plus jamais ». On regarde déjà la carte du prochain.",
    long: ["longue étape, conversation courte", "on a tout vu, surtout le bout du chemin, qui recule", "les derniers kilomètres comptent double", "les pieds demandent un avocat"],
    short: ["étape courte, donc sieste longue", "arrivée avant l'heure de l'apéritif, par pur professionnalisme", "à peine le temps de se perdre"],
    any: ["le topo-guide disait « sans difficulté », le topo-guide n'était pas là", "on demande si c'est encore loin. C'est encore loin", "le raccourci a duré deux heures",
      "« après, ça descend » : phrase prononcée quatorze fois, vraie une fois", "il ne pleuvait pas, l'air était simplement très rempli", "une ampoule au talon gauche, une au talon droit : l'équilibre, enfin",
      "le plat est une rumeur répandue par ceux qui ont déjà mangé", "la gourde est vide, le moral est plein", "on a doublé un escargot, puis il nous a doublés", "le fromage n'a pas survécu à la pause",
      "la balise était là, c'est nous qui étions ailleurs", "« juste derrière la colline », disait le monsieur. Il y avait plusieurs collines", "les chaussettes ont séché, de peur", "dîner à dix-neuf heures, couché à dix-neuf heures trente"],
    plus: ["Marcher, c'est mettre un pied devant l'autre, puis recommencer jusqu'au fromage.", "Le sac pesait dix kilos le matin et trente le soir.", "Un pas après l'autre : pour l'instant, c'est la seule méthode connue.", "La carte ne ment pas, elle omet.",
      "On ne se perd pas, on visite.", "La pause devait durer cinq minutes.", "Le silence, enfin, puis quelqu'un a ouvert un paquet de biscuits.", "Le bâton de gauche travaille plus que celui de droite, il s'en plaint.", "Qui va lentement voit loin. Qui va très lentement voit la nuit tomber.",
      "Il restait un carré de chocolat. Personne ne sait ce qu'il est devenu.", "Les vaches nous ont regardés passer avec beaucoup de tact.", "Le meilleur moment de la montée reste sa fin.", "La douche du gîte vaut tous les palaces.", "On a parlé aux arbres. Ils ont été très corrects.", "Le vent était de face, dans les deux sens."],
  },
  en: {
    locale: "en-GB",
    walk: n => `On the trail: ${n}.`, anon: "Off we go.",
    start: (d, a) => `${d ? d + ", start" : "Start"} from ${a}.`, go: "The packs are too heavy, but everything in them is essential, or so we are told.",
    stage: (n, km) => `${n}, ${km} km`,
    end: (d, a) => `${d ? d + ", " : ""}${a}.`, sum: (km, j, up, m) => [`${km} km`, j > 1 ? `${j} days` : "one day", up && `${up} climbed`, m && `${m} at the highest point`].filter(Boolean).join(", ") + ".",
    out: "We said never again. We are already looking at the next map.",
    long: ["long stage, short conversation", "the last kilometres count double", "the feet have asked for a lawyer"],
    short: ["short stage, long nap", "barely time to get lost"],
    any: ["the guidebook said easy, the guidebook was not there", "we ask if it is still far. It is still far", "the shortcut took two hours", "it was not raining, the air was simply very full", "one blister on the left, one on the right: balance at last",
      "flat ground is a rumour spread by people who have already eaten", "the bottle is empty, spirits are high", "we overtook a snail, then it overtook us", "the cheese did not survive the break", "the waymark was there, we were elsewhere", "dinner at seven, bed at half past"],
    plus: ["Walking is putting one foot in front of the other, then repeating until cheese.", "The pack weighed ten kilos in the morning and thirty at night.", "The map does not lie, it leaves things out.", "We are not lost, we are visiting.", "The break was meant to last five minutes.",
      "Go slowly and you see far. Go very slowly and you see the sun set.", "There was one square of chocolate left. Nobody knows what became of it.", "The cows watched us pass with great tact.", "The best part of the climb is still the end.", "We talked to the trees. They were very polite.", "We had a headwind, both ways.",
      "We lace the boots.", "We unfold the map, the right way up.", "We fill the bottle.", "We look for the next waymark.", "We ask a shepherd the way.", "One more little hill.", "We count the blisters."],
  },
  es: {
    locale: "es-ES",
    walk: n => `En camino: ${n}.`, anon: "Echamos a andar.",
    start: (d, a) => `${d ? d + ", salida" : "Salida"} desde ${a}.`, go: "Las mochilas pesan demasiado, pero dicen que todo es imprescindible.",
    stage: (n, km) => `${n}, ${km} km`,
    end: (d, a) => `${d ? d + ", " : ""}${a}.`, sum: (km, j, up, m) => [`${km} km`, j > 1 ? `${j} días` : "un día", up && `${up} de subida`, m && `${m} en el punto más alto`].filter(Boolean).join(", ") + ".",
    out: "Dijimos «nunca más». Ya estamos mirando el mapa del próximo.",
    long: ["etapa larga, conversación corta", "los últimos kilómetros cuentan el doble", "los pies piden un abogado"],
    short: ["etapa corta, siesta larga", "apenas dio tiempo a perderse"],
    any: ["la guía decía «sin dificultad», la guía no estaba allí", "preguntamos si falta mucho. Falta mucho", "el atajo duró dos horas", "no llovía, el aire estaba muy lleno", "una ampolla a la izquierda y otra a la derecha: por fin, equilibrio",
      "el llano es un rumor de quienes ya han comido", "la cantimplora vacía, la moral llena", "adelantamos a un caracol, luego nos adelantó él", "el queso no sobrevivió a la pausa", "la señal estaba allí, nosotros no", "cena a las siete, cama a las siete y media"],
    plus: ["Caminar es poner un pie delante del otro y repetir hasta el queso.", "La mochila pesaba diez kilos por la mañana y treinta por la noche.", "El mapa no miente, omite.", "No nos perdemos, visitamos.", "La pausa iba a durar cinco minutos.",
      "Quien va despacio ve lejos. Quien va muy despacio ve anochecer.", "Quedaba una onza de chocolate. Nadie sabe qué fue de ella.", "Las vacas nos vieron pasar con mucho tacto.", "Lo mejor de la subida sigue siendo el final.", "Hablamos con los árboles. Fueron muy correctos.", "El viento venía de cara, en los dos sentidos.",
      "Nos atamos las botas.", "Desplegamos el mapa, del derecho.", "Llenamos la cantimplora.", "Buscamos la próxima señal.", "Preguntamos el camino a un pastor.", "Una cuestecita más.", "Contamos las ampollas."],
  },
};
// À vélo, en voiture ou à moto : début adapté, et sans les phrases qui parlent de marche (27/12)
const ROUES = {
  fr: { anon: "On roule.", velo: "Les sacoches sont trop lourdes, mais tout est indispensable, paraît-il.", road: "Le coffre est trop plein, mais tout est indispensable, paraît-il.",
    sauf: /march|pied|\bpas\b.*autre|chauss|lace|ampoule|\bsac\b|bâton|balise|topo|crédenciale|gourde|gîte|escargot|colline|raccourci/i, auto: /vent était|montée|il ne pleuvait/i },
  en: { anon: "Off we go.", velo: "The panniers are too heavy, but everything in them is essential, or so we are told.", road: "The boot is too full, but everything in it is essential, or so we are told.",
    sauf: /walk|\bfoot\b|feet|boots|blister|\bpack\b|waymark|guidebook|bottle|snail|shortcut/i, auto: /headwind|climb|hill|raining/i },
  es: { anon: "En marcha.", velo: "Las alforjas pesan demasiado, pero dicen que todo es imprescindible.", road: "El maletero va demasiado lleno, pero dicen que todo es imprescindible.",
    sauf: /camin(ar|es)|\bpies?\b|botas|ampolla|mochila|señal|la guía|cantimplora|caracol|atajo/i, auto: /viento|subida|cuestecita|llovía/i },
};
const de = n => /^Le /.test(n) ? "du " + n.slice(3) : /^Les /.test(n) ? "des " + n.slice(4) : /^[AEIOUYÉÈÊÀÂÎÔÛŒ]/i.test(n) ? "d'" + n : "de " + n;
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

// Ordre des blagues : toujours le même pour un même numéro de tirage (« D'autres phrases »)
function melange(a, seed) {
  let s = seed * 7919 + 13; const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = Math.floor(s / 2147483648 * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
// Réserve où l'on pioche sans répétition tant qu'elle n'est pas vide
const pioche = (a, seed) => { let q = []; return () => (q.length ? q : q = melange(a, seed)).pop(); };

// Longueur visée : le texte remplit la feuille une fois, dans un corps confortable
function storyBudget(state) {
  const f = sizeOf(state), w = Math.min(f.w, f.h), ratio = Math.max(f.w, f.h) / w;
  return 2350 * (ratio / 1.414) / textSizeOf(state.textSize?.recit) ** 2 / (w < 130 ? 1.7 : 1);
}

export function storyText(m, state) {
  let T = TEXTES[m.lang] || TEXTES.fr; const lang = TEXTES[m.lang] ? m.lang : "fr", seed = +state.storySeed || 0, stops = m.stops, n = stops.length;
  if (!n) return "";
  const roues = onWheels(state.mode) && ROUES[lang], reste = l => roues ? l.filter(t => !roues.sauf.test(t) && !(state.mode === "road" && roues.auto.test(t))) : l;
  if (roues) T = { ...T, anon: roues.anon, go: roues[state.mode], long: reste(T.long), short: reste(T.short), any: reste(T.any), plus: reste(T.plus) };
  const attente = lang === "fr" ? reste(WAIT_LINES) : [];
  const num = (v, k = 0) => v.toLocaleString(T.locale, { maximumFractionDigits: k, minimumFractionDigits: k }).replace(/[\u202f\u00a0]/g, " ");
  const date = d => d ? cap(d.toLocaleDateString(T.locale, { day: "numeric", month: "long", year: "numeric" })) : "";
  const budget = storyBudget(state), voie = detectVoie(state.route?.name, state.title, state.input?.from, state.input?.to)?.id;
  const who = (m.participants || "").trim(), first = stops[0].date, last = stops[n - 1];
  const start = [who ? T.walk(who) : T.anon, !roues && HISTOIRE[lang][voie], m.start.name && !m.day && T.start(date(first), m.start.name), T.go].filter(Boolean);
  // le dénivelé calculé d'après OpenStreetMap paraît surestimé (GR 70 : 7 800 m au lieu de 5 800) : on ne l'écrit que s'il vient
  // de la trace de la personne ou de sa propre saisie
  const ok = v => v && v !== "—" ? v : "", up = state.route?.source === "gpx" || state.overrides?.dplus ? ok(m.stats[1].v).replace("≈ ", "") : "";
  const days = n + stops.filter(s => s.restAfter).length;
  const end = [!m.day && T.end(date(last.date), last.name), T.sum(ok(m.stats[0].v).replace(/\s*km$/, ""), days, up, ok(m.stats[3].v)).replace(" km", m.crow ? ` km ${m.crow}` : " km"), T.out].filter(Boolean);
  const len = a => a.join(" ").length, any = pioche(T.any, seed), long = pioche(T.long, seed + 1), short = pioche(T.short, seed + 2);
  const plus = pioche([...T.plus, ...attente.map(t => t.replace("…", "."))], seed + 3);
  // étapes : une blague chacune s'il y a la place, sinon seulement pour quelques-unes
  const mean = stops.reduce((s, x) => s + x.dist, 0) / n, room = budget - len(start) - len(end), every = Math.max(1, Math.ceil(n * 48 / Math.max(300, room - n * 26)));
  const mid = m.day ? [] : stops.map((s, i) => {
    const t = T.stage(s.name, num(s.dist, 1));
    if (i % every) return t + ".";
    return `${t} : ${n > 2 && s.dist > mean * 1.35 ? long() : n > 2 && s.dist < mean * .65 ? short() : any()}.`;
  });
  if (lang !== "fr") mid.forEach((t, i) => { mid[i] = t.replace(" km : ", " km: "); });
  // il reste de la place : d'autres phrases, réparties entre les étapes
  const extra = []; let left = room - len(mid); const max = T.plus.length + attente.length + (m.day ? T.any.length : 0);
  while (left > 40 && extra.length < max) { const t = m.day && extra.length % 3 === 1 ? cap(any()) + "." : plus(); extra.push(t); left -= t.length + 1; }
  const body = []; let e = 0;
  if (!mid.length) body.push(...extra);
  mid.forEach((t, i) => { body.push(t); const to = Math.round(extra.length * (i + 1) / mid.length); while (e < to) body.push(extra[e++]); });
  return [...start, ...body, ...end].join(" ");
}
