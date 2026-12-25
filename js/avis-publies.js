// Avis publiés : bande à faire défiler (accueil, pages « affiche-….html ») et liste complète (avis.html).
// Tout tient dans un seul document Firestore, vitrine/avis, réécrit par la propriétaire à chaque décision (js/avis-recus.js) :
// une visite ne coûte qu'une lecture, et les avis en attente ou refusés ne peuvent pas être listés par le public.
// Remplit chaque élément [data-avis] : "" (accueil), clé d'un chemin, ou "tous". Une bande sans avis reste cachée.
import { firebaseConfig } from "./firebase-config.js";

const ROOT = `projects/${firebaseConfig.projectId}/databases/(default)/documents`;
const API = "https://firestore.googleapis.com/v1/";
const KEY = "?key=" + firebaseConfig.apiKey, OPTIONS = { credentials: "omit", referrerPolicy: "origin" };
const MEAN_FROM = 5, STRIP = 12;   // moyenne montrée à partir de 5 notes ; 12 avis au plus dans une bande
const TRAILS = {   // reconnus dans la rando écrite par l'auteur de l'avis
  gr70: ["du chemin de Stevenson", /\bGR\s*®?\s*70\b|stevenson/i],
  gr65: ["du chemin de Compostelle", /compostel|saint[- ]jacques|santiago|camino|podiensis|\bGR\s*®?\s*65\d?\b/i],
  tmb: ["du Tour du Mont-Blanc", /tour du mont[- ]blanc|\bTMB\b/i],
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Lecture d'un document public ; null s'il n'existe pas
export async function read(path) {
  const r = await fetch(API + ROOT + "/" + path + KEY, { ...OPTIONS, signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("HTTP " + r.status);
  return (await r.json()).fields || {};
}
// Dépose un avis en attente de relecture et rend son code secret, qui permet à son auteur d'en suivre l'état.
// Sans le SDK Firebase, qui joindrait le compte de la personne connectée. Lève une erreur si l'avis n'a pas pu être gardé.
export async function deposit({ note, texte, prenom, rando, email, apres }) {
  if (!firebaseConfig.apiKey) throw new Error("Firebase non configuré");
  const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
  const r = await fetch(API + ROOT + ":commit" + KEY, {
    ...OPTIONS, method: "POST", signal: AbortSignal.timeout(15000), headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ writes: [{
      update: { name: `${ROOT}/avis/${code}`, fields: { note: { integerValue: String(note) }, texte: { stringValue: texte }, prenom: { stringValue: prenom }, rando: { stringValue: rando }, email: { stringValue: email }, apres: { booleanValue: apres }, statut: { stringValue: "attente" } } },
      updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }], currentDocument: { exists: false },
    }] }),
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return code;
}

export function stars(note) {
  const s = el("span", "avp-stars"); s.setAttribute("role", "img"); s.setAttribute("aria-label", note + " sur 5");
  for (let i = 1; i <= 5; i++) s.append(el("i", i <= note ? "on" : "", "★"));
  return s;
}
const dayText = d => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
// Un avis { note, texte, prenom, rando, d: "2026-12-25", a: donné après un téléchargement,
// r: réponse de la propriétaire, rl: sa date }. Texte brut seulement.
export function card(a, tag = "li") {
  const c = el(tag, "avp-card"), who = el("p", "avp-who");
  if (a.note) c.append(stars(a.note));
  if (a.texte) c.append(el("p", "avp-text", a.texte));
  who.append(el("b", "", a.prenom || "Sans prénom"), ...(a.rando ? [el("span", "", a.rando)] : []));
  who.append(el("span", "avp-date", dayText(a.d) + (a.a ? ", donné après un téléchargement" : "")));
  c.append(who);
  if (a.r) { const r = el("div", "avp-reply"); r.append(el("b", "", "Réponse de MY TRACK Editions"), el("p", "avp-text", a.r), el("span", "avp-date", dayText(a.rl))); c.append(r); }
  return c;
}
function summary(list) {
  const rated = list.filter(a => a.note), n = `${list.length} avis publié${list.length > 1 ? "s" : ""}`;
  if (rated.length < MEAN_FROM) return n;
  const mean = (rated.reduce((s, a) => s + a.note, 0) / rated.length).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return `${mean} sur 5 en moyenne (${rated.length} notes), ${n}`;
}
function strip(box, list) {
  const trail = TRAILS[box.dataset.avis], own = a => trail && trail[1].test(a.rando) ? 1 : 0;
  const best = list.filter(a => a.texte).sort((a, b) => own(b) - own(a) || b.note - a.note || b.d.localeCompare(a.d)).slice(0, STRIP);
  if (!best.length) return;
  const head = el("div", "avp-head"), h = el("h2", "", "Vos avis"), ul = el("ul", "avp-strip"), nav = el("div", "avp-nav"), about = el("p", "avp-about"), all = el("a", "", "Tous les avis et les règles");
  h.id = "avp-title"; box.setAttribute("aria-labelledby", h.id); ul.tabIndex = 0; ul.setAttribute("aria-label", "Sélection d'avis, à faire défiler");
  const move = (label, sign, dir) => {
    const b = el("button", "avp-go", sign); b.type = "button"; b.setAttribute("aria-label", label);
    b.addEventListener("click", () => ul.scrollBy({ left: dir * ul.clientWidth * .85, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    return b;
  };
  const prev = move("Avis précédents", "‹", -1), next = move("Avis suivants", "›", 1);
  const update = () => { const max = ul.scrollWidth - ul.clientWidth; nav.hidden = max < 4; prev.disabled = ul.scrollLeft < 4; next.disabled = ul.scrollLeft > max - 4; };
  nav.append(prev, next); head.append(h, nav); ul.append(...best.map(a => card(a)));
  all.href = "avis.html";
  about.append(`${summary(list)}. Sélection : ${best.some(own) ? "ceux " + trail[0] + " d'abord, puis " : ""}les mieux notés. Relus avant publication, identité non vérifiée. `, all);
  const w = el("div", "h-w"); w.append(head, ul, about); box.replaceChildren(w); box.hidden = false;
  ul.addEventListener("scroll", update, { passive: true }); new ResizeObserver(update).observe(ul); update();
}
async function fill() {
  const boxes = document.querySelectorAll("[data-avis]"); if (!boxes.length || !firebaseConfig.apiKey) return;
  const sum = document.getElementById("avis-sum");
  let list;
  try { list = JSON.parse((await read("vitrine/avis"))?.liste?.stringValue || "[]"); }
  catch { if (sum) sum.textContent = "Les avis n'ont pas pu être chargés. Réessayez dans un moment."; return; }
  if (sum) sum.textContent = list.length ? summary(list) + "." : "Aucun avis publié pour l'instant. Le premier sera peut-être le vôtre.";
  for (const box of boxes) {
    if (box.dataset.avis !== "tous") { strip(box, list); continue; }
    const ul = el("ul", "avp-list"); ul.append(...list.sort((a, b) => b.d.localeCompare(a.d)).map(a => card(a))); box.replaceChildren(ul);
  }
}
fill();
