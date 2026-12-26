// Compteurs anonymes : visites et leur provenance, affiches commencées, enregistrées, téléchargées, partagées, comptes.
// Chaque événement ajoute 1 à un nombre dans Firestore (compteurs/{jour}.{événement}…). Rien d'autre n'est envoyé :
// ni nom, ni lieu, ni date de rando, ni identifiant. L'envoi ne passe pas par le SDK Firebase, qui joindrait le compte
// de la personne connectée. On compte donc des événements, pas des personnes.
// La liste des noms permis est dans firestore.rules : à compléter là-bas pour tout nouveau style ou format.

import { firebaseConfig } from "./firebase-config.js";
import { FORMATS, STYLES } from "./config.js";
import { track } from "./mesure.js";
import * as history from "./history.js";

const SITES = ["mytrackeditions.com", "jumgx.github.io"];   // les essais faits ailleurs (préprod, ordinateur, copie du dépôt) ne comptent pas
const MUTE = "mytrack:ne-pas-compter";          // posé seulement depuis la page #compteurs, sur les appareils de la propriétaire
const muted = () => { try { return !!localStorage.getItem(MUTE); } catch { return false; } };
const dayOf = t => new Date(t).toISOString().slice(0, 10);   // jour UTC, comme dans les règles

// N'attend rien et n'échoue jamais : un compteur bloqué ne doit pas gêner le site.
function add(...parts) {
  try {
    if (!SITES.includes(location.hostname) || !firebaseConfig.apiKey || muted()) return;
    const db = `projects/${firebaseConfig.projectId}/databases/(default)/documents`;
    fetch(`https://firestore.googleapis.com/v1/${db}:commit?key=${firebaseConfig.apiKey}`, {
      method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ writes: [{ transform: { document: `${db}/compteurs/${[dayOf(Date.now()), ...parts].join(".")}`,
        fieldTransforms: [{ fieldPath: "n", increment: { integerValue: "1" } }] } }] }),
    }).catch(() => { /* hors ligne ou bloqué */ });
  } catch { /* navigateur ancien */ }
}
// formats permis par firestore.rules ; les autres sont comptés ensemble. PNG : compté avec les JPG.
const COUNTED = ["carte-postale", "A4", "A3", "30x40", "38x48", "50x70"];
// D'où vient la visite : une famille de sites, jamais l'adresse exacte. Un lien publié avec ?utm_source=instagram passe avant le reste.
const SOURCES = {
  google: ["Google", /(^|\.)google\.[a-z.]+$/], recherche: ["Autres moteurs de recherche", /(^|\.)(bing\.com|duckduckgo\.com|qwant\.com|ecosia\.org|yahoo\.com|search\.brave\.com|startpage\.com|lilo\.org)$/],
  ia: ["Assistants IA", /(^|\.)(chatgpt\.com|openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|mistral\.ai)$/],
  instagram: ["Instagram", /(^|\.)instagram\.com$/], facebook: ["Facebook", /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/], pinterest: ["Pinterest", /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/],
  whatsapp: ["WhatsApp", /(^|\.)(whatsapp\.com|wa\.me)$/], email: ["E-mail", /^(mail|outlook)\./],
  chemins: ["Pages du site (chemins, avis…)", null], partage: ["Affiches partagées (lien ou message)", null], direct: ["Accès direct ou origine inconnue", null], autre: ["Autres sites", null],
};
export function sourceOf(ref = document.referrer, url = location.href) {
  const u = new URL(url), utm = (u.searchParams.get("utm_source") || "").toLowerCase();
  if (/^#[sp]=/.test(u.hash) || u.searchParams.get("de") === "message") return "partage";   // lien d'affiche, ou adresse du message de partage
  const family = host => ["ia", "email", ...Object.keys(SOURCES)].find(k => SOURCES[k][1]?.test(host)) || "autre";
  if (utm) return Object.hasOwn(SOURCES, utm) ? utm : family(utm);   // ChatGPT ajoute utm_source=chatgpt.com à ses liens
  if (!ref) return "direct";
  let host = ""; try { host = new URL(ref).hostname; } catch { return "autre"; }
  return host === u.hostname ? "chemins" : family(host);
}
// Page rechargée ou retour en arrière : la provenance affichée par le navigateur est l'ancienne, on ne la recompte pas.
const fresh = () => (performance.getEntriesByType("navigation")[0]?.type || "navigate") === "navigate";
export const countVisit = () => { add("visite"); if (fresh()) add("source", sourceOf()); };
export const countStart = from => { add("commencee", from); track("affiche_commencee", { origine: from }); };   // chemin | gpx | exemple
export const countDownload = (style, format, output) => {
  const size = COUNTED.includes(format) ? format : "autre", type = output === "pdf" ? "pdf" : "jpg";
  add("telechargee", style, size, type); track("affiche_telechargee", { style, format: size, fichier: type });
};

export const countSave = where => { add("enregistree", where); track("affiche_enregistree", { emplacement: where }); };   // compte | navigateur
// lien (créé) | menu (image envoyée par le menu de l'appareil) | image (téléchargée pour être partagée) | message (texte copié)
export const countShare = (how, format) => { add("partagee", how); track("share", { method: how, content_type: "affiche", ...(format && { format_partage: format }) }); };
export const countLinkOpened = () => { add("lienouvert"); track("lien_partage_ouvert"); };
export const countAccount = (what, method = "google") => { add("compte", what); track({ cree: "sign_up", connexion: "login", supprime: "compte_supprime" }[what], { method }); };   // cree | connexion | supprime
// Question « affiche imprimée » (js/souhait.js) : oui | non, puis detail avec le format et le prix en euros, « vide » si non rempli
export const countWish = (what, ...more) => add("imprimee", what, ...more);

// ---------------------------------------------------------------- page #compteurs, réservée à la propriétaire
const $ = id => document.getElementById(id);
const NAMES = {
  commencee: { chemin: "Départ et arrivée saisis", gpx: "Traces GPX importées", exemple: "Exemple ouvert" },
  enregistree: { compte: "Dans un compte", navigateur: "Dans le navigateur, sans compte" },
  partagee: { lien: "Lien créé", menu: "Image envoyée depuis l'appareil", image: "Image de partage téléchargée", message: "Message copié" },
  imprimee: { oui: "Oui", non: "Non" },
  compte: { cree: "Compte créé", connexion: "Connexion à un compte existant", supprime: "Compte supprimé" },
};
const TOTALS = [["visite", "visites"], ["commencee", "affiches commencées"], ["enregistree", "enregistrements"], ["telechargee", "téléchargements"], ["partagee", "partages"], ["compte.cree", "comptes créés"]];
const TABLES = [["source", "Provenance des visites"], ["commencee", "Affiches commencées"], ["format", "Téléchargements par format"], ["style", "Téléchargements par style"], ["fichier", "Téléchargements par type de fichier"],
  ["enregistree", "Enregistrements"], ["partagee", "Partages"], ["compte", "Comptes"], ["imprimee", "« Auriez-vous souhaité recevoir cette affiche imprimée ? »"], ["souhait", "Format souhaité, parmi les oui"]];
let days = 30, run = 0;
export function setupCounters() {
  for (const b of $("stats-period").children) b.addEventListener("click", () => { days = +b.dataset.days; renderCounters(); });
  $("stats-mute").addEventListener("change", e => {
    try { if (e.target.checked) localStorage.setItem(MUTE, "1"); else localStorage.removeItem(MUTE); } catch { /* mémoire désactivée */ }
    e.target.checked = muted();
  });
}
export async function renderCounters() {
  const me = ++run, box = $("stats-box"), msg = $("stats-msg"), u = history.currentUser();
  for (const b of $("stats-period").children) b.setAttribute("aria-checked", +b.dataset.days === days);
  $("stats-mute").checked = muted();
  $("stats-in").hidden = !u; $("stats-key").hidden = true; box.innerHTML = "";
  if (!u) { msg.textContent = history.authStatus() === "loading" ? "Chargement…" : "Cette page est réservée à la propriétaire du site. Connectez-vous depuis « Se connecter », puis revenez ici."; return; }
  msg.textContent = "Chargement…";
  let rows;
  try { rows = await history.readCounters(dayOf(Date.now() - (days - 1) * 864e5)); }
  catch (e) {
    if (me !== run) return;
    const denied = e.code === "permission-denied";
    msg.textContent = denied ? "Ce compte n'a pas accès aux compteurs." : "Les compteurs n'ont pas pu être lus : " + e.message;
    $("stats-key").hidden = !denied; $("stats-uid").textContent = u.uid;
    return;
  }
  if (me !== run) return;
  const sum = {}, prices = {}, by = Object.fromEntries(TABLES.map(([k]) => [k, {}]));
  const plus = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  for (const { id, n } of rows) {
    const [, what, a, b, c] = id.split(".");
    plus(sum, what === "compte" ? "compte." + a : what, n);
    if (what === "imprimee" && a === "detail") {
      const size = b === "vide" ? "Format non précisé" : b === "autre" ? "Autre format" : FORMATS[b]?.label || b;
      plus(by.souhait, size, n);
      if (c !== "vide") for (const k of ["Tous formats", size]) (prices[k] ||= []).push(...Array(n).fill(+c));
      continue;
    }
    if (NAMES[what]) plus(by[what], NAMES[what][a] || a, n);
    if (what === "source") plus(by.source, SOURCES[a]?.[0] || a, n);
    if (what === "telechargee") {
      plus(by.style, a === "tous" ? "Tous les styles d'un coup" : STYLES[a]?.label || a, n);
      plus(by.format, b === "autre" ? "Taille libre" : FORMATS[b]?.label || b.replace("x", " × ") + " cm", n); plus(by.fichier, c.toUpperCase(), n);
    }
  }
  msg.textContent = rows.length ? "" : "Rien n'a encore été compté sur cette période.";
  const fr = n => n.toLocaleString("fr-FR"), el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const top = el("dl", null, "stats-top");
  for (const [k, label] of TOTALS) {
    const d = el("div"); d.append(el("dt", label), el("dd", fr(sum[k] || 0))); top.append(d);
  }
  box.append(top);
  for (const [k, title] of TABLES) {
    const list = Object.entries(by[k]).sort((a, b) => b[1] - a[1]);
    if (!list.length) continue;
    const t = el("table"); t.append(el("caption", title));
    for (const [k, n] of list) { const r = el("tr"), h = el("th", k); h.scope = "row"; r.append(h, el("td", fr(n))); t.append(r); }
    box.append(t);
  }
  if (prices["Tous formats"]) {
    const t = el("table"); t.append(el("caption", "Prix souhaité, livraison comprise (déclaré : ce n'est pas un prix payé)"));
    for (const [k, v] of Object.entries(prices).sort((a, b) => b[1].length - a[1].length)) {
      v.sort((a, b) => a - b); const m = v.length >> 1, mid = v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
      const r = el("tr"), h = el("th", k); h.scope = "row";
      r.append(h, el("td", v.length > 1 ? `médiane ${fr(mid)} €, de ${fr(v[0])} à ${fr(v.at(-1))} € (${fr(v.length)} réponses)` : `${fr(mid)} € (1 réponse)`)); t.append(r);
    }
    box.append(t);
  }
}
