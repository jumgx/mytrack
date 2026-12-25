// Note de 1 à 5 (aucune étoile remplie au départ) et commentaire, chacun facultatif : proposés sous le bouton une fois
// l'affiche téléchargée, et toujours présents sur la page « Votre avis » (contact.html).
// L'avis est gardé dans Firestore en attente de relecture (js/avis-recus.js) et annoncé par e-mail. Si l'un des deux échoue, l'autre suffit.
// Une réponse suffit : on ne redemande plus. Fermée sans réponse, la question revient au plus tôt 90 jours après.
import { send } from "./envoi.js";
import { deposit, read } from "./avis-publies.js";

const KEY = "mytrack:avis", LATER = 90 * 864e5;   // { fait: true, code } ou { t: date de fermeture }
const WORDS = ["", "Pas du tout", "Pas vraiment", "Ça va", "J'aime bien", "J'adore"];
// Texte grisé du champ, effacé dès qu'on écrit : une blague tirée au sort, une autre pour 1 à 3 étoiles.
const JOKES = [
  "Vos pieds ont tout donné, au tour de vos doigts.",
  "Promis, c'est plus court qu'un GR et il n'y a pas de dénivelé.",
  "« Encore cinq minutes et on y est » : ici, c'est vrai.",
];
const JOKE_LOW = "Allez-y franchement : un randonneur a déjà connu pire, l'ampoule du km 3.";
let box = null, closed = false;

function wanted() {
  if (closed) return false;
  try { const a = JSON.parse(localStorage.getItem(KEY)); return !a || !a.fait && Date.now() - a.t > LATER; } catch { return true; }
}
function remember(a) { closed = true; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* mémoire désactivée */ } }

// Après un téléchargement. `rando` : nom du chemin, que la personne peut changer ou effacer.
export function ask(place, rando = "") {
  if (!box) { if (!wanted()) return; box = form({ rando, apres: true }); }
  place.append(box);   // déjà affichée : elle suit le bouton utilisé, avec ce qui est écrit
}
// Où en est l'avis envoyé depuis ce navigateur : phrase à afficher, vide s'il n'y en a pas
export async function sent() {
  try {
    const { code } = JSON.parse(localStorage.getItem(KEY)) || {}, a = code && await read("avis/" + code); if (!a) return "";
    return { attente: "Votre dernier avis est arrivé, il attend d'être relu.", publie: "Votre dernier avis est publié. Merci !", refuse: `Votre dernier avis n'a pas été publié. Motif : ${a.motif?.stringValue}.` }[a.statut.stringValue]
      + (a.reponse?.stringValue ? "\n\nRéponse de MY TRACK Editions : " + a.reponse.stringValue : "");
  } catch { return ""; }
}
export function form({ rando = "", apres = false } = {}) {
  const f = document.createElement("form");
  f.className = "avis"; f.noValidate = true;
  f.innerHTML = `<fieldset><legend>Le site vous plaît&nbsp;?</legend>
      <div class="avis-stars">${[1, 2, 3, 4, 5].map(n => `<label title="${WORDS[n]}"><input type="radio" name="note" value="${n}"><span class="vh">${n} sur 5, ${WORDS[n]}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg></label>`).join("")}<output></output></div></fieldset>
    ${apres ? '<button type="button" class="avis-x" aria-label="Fermer, ne pas donner mon avis">×</button>' : ""}
    <div class="avis-more">
      <label for="avis-text">Un mot de plus ? (facultatif)</label><textarea id="avis-text" rows="2" maxlength="1500"></textarea>
      <div class="avis-two"><div><label for="avis-prenom">Prénom (facultatif)</label><input id="avis-prenom" autocomplete="given-name" maxlength="80"></div><div><label for="avis-rando">Votre rando (facultatif)</label><input id="avis-rando" maxlength="80"></div></div>
      <label for="avis-email">E-mail (facultatif), pour recevoir ma réponse</label><input id="avis-email" type="email" autocomplete="email" maxlength="200" aria-describedby="avis-note">
      <p class="avis-note" id="avis-note">Votre avis, votre prénom et votre rando sont affichés sur le site après relecture. Votre e-mail ne l'est jamais ; sans e-mail, ma réponse se lit sur le site. <a href="avis.html#regles" target="_blank" rel="noopener">Les règles</a></p>
      <button class="pill primary small">Envoyer mon avis</button>
    </div>
    <div class="avis-sure" role="group" aria-labelledby="avis-sure-t" hidden>
      <p id="avis-sure-t" tabindex="-1">Vous n'avez mis aucune étoile. C'est voulu&nbsp;?</p>
      <button type="button" class="pill primary small" data-back>Mettre des étoiles</button> <button type="button" class="pill ghost-b small" data-go>Envoyer sans étoile</button>
    </div>
    <p class="avis-msg" role="status"></p>`;
  const q = s => f.querySelector(s), sure = q(".avis-sure"), msg = q(".avis-msg"), btn = q(".avis-more button");
  const joke = JOKES[Math.floor(Math.random() * JOKES.length)];
  q("textarea").placeholder = joke; q("#avis-rando").value = rando.slice(0, 80);
  const confirmNone = on => { sure.hidden = !on; btn.hidden = on; };
  f.addEventListener("change", () => {
    const n = +f.elements.note.value; if (!n) return;
    q("output").textContent = WORDS[n];
    q("[for=avis-text]").textContent = n <= 3 ? "Qu'est-ce qui vous a gêné ? (facultatif)" : "Un mot de plus ? (facultatif)";
    q("textarea").placeholder = n <= 3 ? JOKE_LOW : joke;
    for (const l of f.querySelectorAll(".avis-stars label")) l.classList.toggle("on", +l.firstChild.value <= n);
    confirmNone(false); msg.textContent = "";
  });
  q(".avis-x")?.addEventListener("click", () => { remember({ t: Date.now() }); f.remove(); box = null; });
  q("[data-back]").addEventListener("click", () => { confirmNone(false); q("[name=note]").focus(); });
  q("[data-go]").addEventListener("click", () => { confirmNone(false); submit(); });
  // sans étoile : on demande si c'est un oubli ; sans rien du tout, il n'y a rien à envoyer
  f.addEventListener("submit", e => {
    e.preventDefault(); if (btn.disabled || !sure.hidden) return;
    if (f.elements.note.value) { submit(); return; }
    if (!q("textarea").value.trim()) { msg.textContent = "Choisissez des étoiles ou écrivez un mot."; return; }
    msg.textContent = ""; confirmNone(true); q("#avis-sure-t").focus();
  });
  async function submit() {
    const mailBox = q("#avis-email"), email = mailBox.value.trim();
    if (email && !mailBox.checkValidity()) { msg.textContent = "Cette adresse e-mail semble incomplète. Corrigez-la ou effacez-la."; mailBox.focus(); return; }
    btn.disabled = true; msg.textContent = "Envoi…";
    const texte = q("textarea").value.trim(), note = +f.elements.note.value, prenom = q("#avis-prenom").value.trim(), chemin = q("#avis-rando").value.trim();
    const code = await deposit({ note, texte, prenom, rando: chemin, email, apres }).catch(() => "");
    // e-mail d'annonce : sans lui l'avis reste à relire en ligne ; sans l'enregistrement, l'e-mail porte l'avis
    const mail = send({ type: "note", note, message: texte, email, nom: prenom, rando: chemin, apres, garde: !!code, site: "" });
    const error = code ? "" : await mail;
    btn.disabled = false;
    if (error) { msg.innerHTML = 'Réessayez, ou écrivez à <a href="mailto:hello@mytrackeditions.com">hello@mytrackeditions.com</a>.'; msg.prepend(error + " "); return; }
    remember({ fait: true, code });
    const p = document.createElement("p"); p.className = "avis-msg"; p.tabIndex = -1; p.textContent = "Merci, votre avis est bien parti ! Il sera relu avant d'être affiché.";
    f.replaceChildren(p); p.focus();
  }
  return f;
}
