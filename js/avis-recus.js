// Page #avis-recus, réservée à la propriétaire : lire les avis, les publier ou les refuser avec un motif.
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
  const box = card(a, "article"), acts = document.createElement("div"), msg = document.createElement("p"); acts.className = "rv-acts"; msg.setAttribute("role", "status");
  const button = (text, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "pill small " + cls; b.textContent = text; b.addEventListener("click", fn); return b; };
  const decide = async (statut, motif) => {
    for (const x of acts.children) x.disabled = true; msg.textContent = "Enregistrement…";
    try { await history.decideReview(a.id, statut, motif); await renderReviews(); }
    catch (e) { for (const x of acts.children) x.disabled = false; msg.textContent = "Rien n'a changé : " + e.message; }
  };
  const start = () => acts.replaceChildren(...(a.statut === "publie" ? [] : [button("Publier", "primary", () => decide("publie", ""))]), ...(a.statut === "refuse" ? [] : [button(a.statut === "publie" ? "Retirer du site" : "Refuser", "ghost-b", ask)]));
  const ask = () => {
    const s = document.createElement("select"); s.setAttribute("aria-label", "Motif, montré à l'auteur");
    s.append(new Option("Choisissez un motif…", ""), ...REASONS.map(r => new Option(r)));
    acts.replaceChildren(s, button("Confirmer", "primary", () => { if (s.value) decide("refuse", s.value); else { msg.textContent = "Choisissez un motif : l'auteur le verra."; s.focus(); } }), button("Annuler", "ghost-b", () => { msg.textContent = ""; start(); }));
    s.focus();
  };
  if (a.motif) box.append(Object.assign(document.createElement("p"), { textContent: "Motif : " + a.motif }));
  start(); box.append(acts, msg); return box;
}
