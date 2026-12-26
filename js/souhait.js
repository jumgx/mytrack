// Question posée après un téléchargement : « Auriez-vous souhaité recevoir cette affiche imprimée ? », puis, si oui, le format et le prix.
// Facultative, jamais avant le fichier. Répondue, elle ne revient plus ; fermée sans réponse, elle revient au plus tôt 90 jours après.
// Seuls des nombres anonymes sont gardés (js/compteurs.js). Prix en champ libre : des tranches toutes faites souffleraient la réponse.
import { countWish } from "./compteurs.js";

const KEY = "mytrack:imprimee", LATER = 90 * 864e5;   // { fait: true } ou { t: date de fermeture }
const SIZES = [["carte-postale", "Carte postale"], ["A4", "A4"], ["A3", "A3"], ["A2", "A2"], ["30x40", "30 × 40 cm"], ["40x50", "40 × 50 cm"], ["50x70", "50 × 70 cm"], ["autre", "Autre"]];
let box = null, closed = false;

function wanted() {
  if (closed) return false;
  try { const a = JSON.parse(localStorage.getItem(KEY)); return !a || !a.fait && Date.now() - a.t > LATER; } catch { return true; }
}
function remember(a) { closed = true; try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* mémoire désactivée */ } }
// « 25 », « 25 € », « 24,90 » : arrondi à l'euro. "" : rien d'écrit ; null : illisible.
export function euros(text) {
  const t = text.replace(/\s|€|euros?/gi, "").replace(",", "."); if (!t) return "";
  return /^\d{1,3}(\.\d{1,2})?$/.test(t) && Math.round(t) <= 999 ? String(Math.round(t)) : null;
}

// Rend false si la question n'a plus à être posée. next : appelé une fois la réponse donnée.
export function askPrint(place, next) {
  if (!box) { if (!wanted()) return false; box = form(next); }
  place.append(box); return true;
}
function form(next) {
  const f = document.createElement("form"); f.className = "avis wish"; f.noValidate = true;
  f.innerHTML = `<fieldset><legend>Auriez-vous souhaité recevoir cette affiche imprimée&nbsp;?</legend>
      <p class="avis-note">Simple question, anonyme&nbsp;: le site n'imprime pas et n'envoie rien pour le moment.</p>
      <div class="wish-yn"><button type="button" class="pill ghost-b small" data-a="oui">Oui</button><button type="button" class="pill ghost-b small" data-a="non">Non</button></div></fieldset>
    <button type="button" class="avis-x" aria-label="Fermer sans répondre">×</button>
    <div class="avis-more" hidden>
      <fieldset><legend tabindex="-1">Dans quel format&nbsp;?</legend><div class="wish-sizes">${SIZES.map(([k, n]) => `<label><input type="radio" name="format" value="${k}"><span>${n}</span></label>`).join("")}</div></fieldset>
      <label for="wish-price">À quel prix, livraison comprise&nbsp;?</label>
      <div class="wish-price"><input id="wish-price" inputmode="decimal" autocomplete="off" maxlength="9"><span aria-hidden="true">€</span></div>
      <button class="pill primary small">Envoyer</button>
    </div>
    <p class="avis-msg" role="status"></p>`;
  const q = s => f.querySelector(s), msg = q(".avis-msg");
  const end = text => {
    const p = document.createElement("p"); p.className = "avis-msg"; p.tabIndex = -1; p.textContent = text;
    f.replaceChildren(p); p.focus({ preventScroll: true }); next();
  };
  for (const b of f.querySelectorAll("[data-a]")) b.addEventListener("click", () => {
    countWish(b.dataset.a); remember({ fait: true });   // compté dès le clic, même si la suite n'est pas remplie
    if (b.dataset.a === "non") return end("Merci, c'est noté.");
    q(".wish-yn").remove(); q("legend").textContent = "Vous auriez aimé la recevoir imprimée."; q(".avis-more").hidden = false; q(".avis-more legend").focus({ preventScroll: true }); f.scrollIntoView({ block: "nearest" });
  });
  q(".avis-x").addEventListener("click", () => { if (!closed) remember({ t: Date.now() }); f.remove(); box = null; });
  f.addEventListener("submit", e => {
    e.preventDefault(); if (q(".avis-more").hidden) return;
    const size = f.elements.format.value, price = euros(q("#wish-price").value);
    if (price === null) { msg.textContent = "Écrivez le prix en chiffres, en euros, jusqu'à 999."; q("#wish-price").focus(); return; }
    if (!size && !price) { msg.textContent = "Choisissez un format ou indiquez un prix."; return; }
    countWish("detail", size || "vide", price || "vide"); end("Merci, votre réponse est notée.");
  });
  return f;
}
