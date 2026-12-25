// Page #avis-recus, réservée à la propriétaire : lire les avis, y répondre, les publier ou les refuser avec un motif.
// L'accès est décidé par firestore.rules (collection « proprietaires »), pas par cette page.
import * as history from "./history.js";
import { card } from "./avis-publies.js";

const $ = id => document.getElementById(id);
const TABS = { attente: "À relire", publie: "Publiés", refuse: "Refusés" };
// Motifs montrés à l'auteur (contact.html). Une mauvaise note n'en fait pas partie : règles écrites dans avis.html.
const REASONS = ["insulte ou propos illicite", "publicité ou spam", "données personnelles dans le texte", "sans rapport avec le site", "avis en double", "retiré à la demande de son auteur"];
let tab = "attente", run = 0;

export async function renderReviews() {
  const me = ++run, msg = $("rv-msg"), u = history.currentUser();
  $("rv-in").hidden = true;
  if (!u) { msg.textContent = history.authStatus() === "loading" ? "Chargement…" : "Cette page est réservée à la propriétaire du site. Connectez-vous depuis « Se connecter », puis revenez ici."; return; }
  msg.textContent = "Chargement…";
  let all;
  try { all = await history.readReviews(); }
  catch (e) { if (me === run) msg.textContent = e.code === "permission-denied" ? "Ce compte n'a pas accès aux avis, ou les règles Firestore n'ont pas encore été republiées." : "Les avis n'ont pas pu être lus : " + e.message; return; }
  if (me !== run) return;
  msg.textContent = ""; $("rv-in").hidden = false;
  $("rv-tabs").replaceChildren(...Object.entries(TABS).map(([k, label]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", k === tab);
    b.textContent = `${label} (${all[k].length})`; b.addEventListener("click", () => { tab = k; renderReviews(); }); return b;
  }));
  $("rv-list").replaceChildren(...all[tab].map(a => row(a)));
  if (!all[tab].length) msg.textContent = { attente: "Aucun avis à relire.", publie: "Aucun avis publié.", refuse: "Aucun avis refusé." }[tab];
}
function row(a) {
  const box = card({ ...a, r: a.reponse, rl: a.reponseLe }, "article"), acts = document.createElement("div"), msg = document.createElement("p"); acts.className = "rv-acts"; msg.setAttribute("role", "status");
  const button = (text, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "pill small " + cls; b.textContent = text; b.addEventListener("click", fn); return b; };
  const save = async change => {
    for (const x of acts.children) x.disabled = true; msg.textContent = "Enregistrement…";
    try { await history.changeReview(a.id, change); await renderReviews(); }
    catch (e) { for (const x of acts.children) x.disabled = false; msg.textContent = "Rien n'a changé : " + e.message; }
  };
  const decide = (statut, motif) => save({ statut, motif });
  const start = () => acts.replaceChildren(...(a.statut === "publie" ? [] : [button("Publier", "primary", () => decide("publie", ""))]), ...(a.statut === "refuse" ? [] : [button(a.statut === "publie" ? "Retirer du site" : "Refuser", "ghost-b", ask)]), button(a.reponse ? "Modifier ma réponse" : "Répondre", "ghost-b", answer));
  const ask = () => {
    const s = document.createElement("select"); s.setAttribute("aria-label", "Motif, montré à l'auteur");
    s.append(new Option("Choisissez un motif…", ""), ...REASONS.map(r => new Option(r)));
    acts.replaceChildren(s, button("Confirmer", "primary", () => { if (s.value) decide("refuse", s.value); else { msg.textContent = "Choisissez un motif : l'auteur le verra."; s.focus(); } }), button("Annuler", "ghost-b", () => { msg.textContent = ""; start(); }));
    s.focus();
  };
  // La réponse est montrée sous l'avis publié et, dans tous les cas, à son auteur sur contact.html. Avec une adresse, elle part aussi
  // de la messagerie de la propriétaire : le serveur n'écrit jamais à un visiteur, pour ne pas servir à envoyer du spam.
  const answer = () => {
    const t = document.createElement("textarea"); t.rows = 4; t.maxLength = 1500; t.value = a.reponse || ""; t.setAttribute("aria-label", "Votre réponse");
    const done = () => {
      const text = t.value.trim(); if (!text && !a.reponse) { msg.textContent = "Écrivez votre réponse."; t.focus(); return null; }
      return { reponse: text, reponseLe: text ? new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }) : "" };
    };
    acts.replaceChildren(t, button("Enregistrer sur le site", "primary", () => { const c = done(); if (c) save(c); }),
      ...(a.email ? [button("Enregistrer et envoyer par e-mail", "primary", () => {
        const c = done(); if (!c) return;
        if (c.reponse) location.href = `mailto:${encodeURIComponent(a.email)}?subject=${encodeURIComponent("Votre avis sur MY TRACK Editions")}&body=${encodeURIComponent(c.reponse + (a.texte ? "\n\nVotre avis :\n" + a.texte.slice(0, 600) : ""))}`;
        save(c);
      })] : []), button("Annuler", "ghost-b", () => { msg.textContent = ""; start(); }));
    t.focus();
  };
  const contact = document.createElement("p"); contact.className = "avp-date";
  contact.textContent = a.email ? "E-mail (jamais affiché sur le site) : " + a.email : "Pas d'e-mail : votre réponse se lira sur le site" + (a.statut === "publie" ? ", sous l'avis." : ", sous l'avis s'il est publié et, pour son auteur, sur la page « Votre avis ».");
  box.append(contact);
  if (a.motif) box.append(Object.assign(document.createElement("p"), { textContent: "Motif : " + a.motif }));
  start(); box.append(acts, msg); return box;
}
