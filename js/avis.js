// Note de 1 à 5 et commentaire facultatif, proposés sous le bouton une fois l'affiche téléchargée.
// Une réponse suffit : on ne redemande plus. Fermée sans réponse, la question revient au plus tôt 90 jours après.
import { send } from "./envoi.js";

const KEY = "mytrack:avis", LATER = 90 * 864e5;   // { fait: true } ou { t: date de fermeture }
const WORDS = ["", "Pas du tout", "Pas vraiment", "Ça va", "J'aime bien", "J'adore"];
let box = null, closed = false;

function wanted() {
  if (closed) return false;
  try { const a = JSON.parse(localStorage.getItem(KEY)); return !a || !a.fait && Date.now() - a.t > LATER; } catch { return true; }
}
function remember(a) { closed = true; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* mémoire désactivée */ } }

export function ask(place) {
  if (box) { place.append(box); return; }   // déjà affichée : elle suit le bouton utilisé, avec ce qui est écrit
  if (!wanted()) return;
  const f = box = document.createElement("form");
  f.className = "avis"; f.noValidate = true;
  f.innerHTML = `<fieldset><legend>Le site vous plaît&nbsp;?</legend>
      <div class="avis-stars">${[1, 2, 3, 4, 5].map(n => `<label title="${WORDS[n]}"><input type="radio" name="note" value="${n}"><span class="vh">${n} sur 5, ${WORDS[n]}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z"/></svg></label>`).join("")}<output></output></div></fieldset>
    <button type="button" class="avis-x" aria-label="Fermer, ne pas donner mon avis">×</button>
    <div class="avis-more" hidden>
      <label for="avis-text"></label><textarea id="avis-text" rows="2" maxlength="5000"></textarea>
      <button class="pill primary small">Envoyer mon avis</button>
    </div>
    <p class="avis-msg" role="status"></p>`;
  const q = s => f.querySelector(s), more = q(".avis-more"), msg = q(".avis-msg"), btn = q(".avis-more button");
  f.addEventListener("change", () => {
    const n = +f.elements.note.value; if (!n) return;
    q("output").textContent = WORDS[n];
    q(".avis-more label").textContent = n <= 3 ? "Qu'est-ce qui vous a gêné ? (facultatif)" : "Un mot de plus ? (facultatif)";
    for (const l of f.querySelectorAll(".avis-stars label")) l.classList.toggle("on", +l.firstChild.value <= n);
    more.hidden = false;
  });
  q(".avis-x").addEventListener("click", () => { remember({ t: Date.now() }); f.remove(); box = null; });
  f.addEventListener("submit", async e => {
    e.preventDefault();
    btn.disabled = true; msg.textContent = "Envoi…";
    const error = await send({ type: "note", note: +f.elements.note.value, message: q("textarea").value.trim(), email: "", nom: "", site: "" });
    btn.disabled = false;
    if (error) { msg.innerHTML = 'Réessayez, ou passez par la page <a href="contact.html" target="_blank" rel="noopener">Votre avis</a>.'; msg.prepend(error + " "); return; }
    remember({ fait: true });
    const p = document.createElement("p"); p.className = "avis-msg"; p.tabIndex = -1; p.textContent = "Merci, votre avis est bien parti !";
    f.replaceChildren(p); p.focus();
  });
  place.append(f);
}
