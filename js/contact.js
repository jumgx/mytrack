// Page « Votre avis » (contact.html) : envoie le formulaire à envoyer.php, qui l'expédie par e-mail.
// Si l'envoi échoue, le texte reste en place et un lien ouvre la messagerie de la personne, message déjà rempli.
import { send } from "./envoi.js";
import { form as reviewForm, sent } from "./avis.js";

const TO = "hello@mytrackeditions.com";
const TYPES = {
  probleme: ["Que s'est-il passé\u00a0?", "Dites-moi ce que vous faisiez, le chemin cherché et ce qui s'est affiché.", "Je regarde ce qui coince."],
  amelioration: ["Quelle est votre idée\u00a0?", "Ce qui vous manque, ou ce qui serait plus simple autrement.", "Je note votre idée."],
  merci: ["Votre petit mot", "Une photo de votre affiche au mur\u00a0? Envoyez-la à " + TO + ".", "Ça me touche beaucoup."],
  autre: ["Votre message", "Tout ce que vous voulez me dire.", "Je le lis dès que possible."],
};
const $ = id => document.getElementById(id);
$("ct-review").append(reviewForm());
sent().then(text => { $("ct-status").textContent = text; $("ct-status").hidden = !text; });
const form = $("ct-form"), f = form.elements;

function showType() {
  const [label, hint] = TYPES[f.type.value];
  $("ct-message-label").textContent = label;
  $("ct-hint").textContent = hint;
  $("ct-device").hidden = f.type.value !== "probleme";
}
form.addEventListener("change", e => { if (e.target.name === "type") showType(); });
showType();   // le navigateur peut avoir gardé un autre choix après un retour en arrière

function mark(input, bad) {
  input.setAttribute("aria-invalid", bad);
  $(input.id + "-err").hidden = !bad;
  return bad;
}
for (const i of [f.message, f.email]) i.addEventListener("input", () => mark(i, false));

function fail(text, message) {
  const p = document.createElement("p"), a = document.createElement("a");
  p.className = "ct-fail";
  a.textContent = "Envoyer avec ma messagerie";
  // au-delà d'environ 2 000 caractères, certaines messageries n'ouvrent pas le lien
  const subject = form.querySelector("[name=type]:checked").parentElement.textContent.trim();
  a.href = `mailto:${TO}?subject=${encodeURIComponent("MY TRACK Editions : " + subject)}&body=${encodeURIComponent(message.slice(0, 1500))}`;
  p.append(text + " Votre texte est toujours là. ", a);
  $("ct-fail").replaceChildren(p);
}

form.addEventListener("submit", async e => {
  e.preventDefault();
  const message = f.message.value.trim(), email = f.email.value.trim();
  const noMessage = mark(f.message, !message), badEmail = mark(f.email, !!email && !f.email.checkValidity());
  if (noMessage || badEmail) { (noMessage ? f.message : f.email).focus(); return; }
  const type = f.type.value, btn = $("ct-send");
  btn.disabled = true; btn.textContent = "Envoi…"; $("ct-fail").replaceChildren();
  const error = await send({ type, message, email, nom: f.nom.value.trim(), site: f.site.value, appareil: type === "probleme" && f.appareil.checked });
  btn.disabled = false; btn.textContent = "Envoyer";
  if (error) { fail(error, message); return; }
  $("ct-done-text").textContent = TYPES[type][2] + (email ? " Si votre message appelle une réponse, elle arrivera à " + email + "." : "");
  form.hidden = true; $("ct-done").hidden = false; $("ct-done").focus();
});

$("ct-again").addEventListener("click", () => {
  f.message.value = ""; $("ct-done").hidden = true; form.hidden = false; f.message.focus();
});
