// Compteurs anonymes : visites, affiches commencées, affiches téléchargées.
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
export const countVisit = () => add("visite");
export const countStart = from => { add("commencee", from); track("affiche_commencee", { origine: from }); };   // chemin | gpx | exemple
export const countDownload = (style, format, output) => {
  const size = COUNTED.includes(format) ? format : "autre", type = output === "pdf" ? "pdf" : "jpg";
  add("telechargee", style, size, type); track("affiche_telechargee", { style, format: size, fichier: type });
};

// ---------------------------------------------------------------- page #compteurs, réservée à la propriétaire
const $ = id => document.getElementById(id);
const FROM = { chemin: "Départ et arrivée saisis", gpx: "Traces GPX importées", exemple: "Exemple ouvert" };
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
  const sum = { visite: 0, commencee: 0, telechargee: 0 }, by = [{}, {}, {}, {}];
  const plus = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  for (const { id, n } of rows) {
    const [, what, a, b, c] = id.split(".");
    if (!(what in sum)) continue;
    sum[what] += n;
    if (what === "commencee") plus(by[0], FROM[a] || a, n);
    if (what === "telechargee") {
      plus(by[1], a === "tous" ? "Tous les styles d'un coup" : STYLES[a]?.label || a, n);
      plus(by[2], b === "autre" ? "Taille libre" : FORMATS[b]?.label || b.replace("x", " × ") + " cm", n); plus(by[3], c.toUpperCase(), n);
    }
  }
  msg.textContent = rows.length ? "" : "Rien n'a encore été compté sur cette période.";
  const fr = n => n.toLocaleString("fr-FR"), el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  const top = el("dl", null, "stats-top");
  for (const [k, label] of [["visite", "visites"], ["commencee", "affiches commencées"], ["telechargee", "téléchargements"]]) {
    const d = el("div"); d.append(el("dt", label), el("dd", fr(sum[k]))); top.append(d);
  }
  box.append(top);
  for (const [i, title] of ["Affiches commencées", "Téléchargements par style", "Téléchargements par format", "Téléchargements par type de fichier"].entries()) {
    const list = Object.entries(by[i]).sort((a, b) => b[1] - a[1]);
    if (!list.length) continue;
    const t = el("table"); t.append(el("caption", title));
    for (const [k, n] of list) { const r = el("tr"), h = el("th", k); h.scope = "row"; r.append(h, el("td", fr(n))); t.append(r); }
    box.append(t);
  }
}
