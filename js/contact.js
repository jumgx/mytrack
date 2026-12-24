// Page « Votre avis » (contact.html) : envoie le formulaire à envoyer.php, qui l'expédie par e-mail.
// Si l'envoi échoue, le texte reste en place et un lien ouvre la messagerie de la personne, message déjà rempli.
const TO = "hello@mytrackeditions.com";
const BITS = 14;   // petit calcul demandé au navigateur, contre les robots ; même valeur dans envoyer.php
const TYPES = {
  probleme: ["Que s'est-il passé\u00a0?", "Dites-moi ce que vous faisiez, le chemin cherché et ce qui s'est affiché.", "Je regarde ce qui coince."],
  amelioration: ["Quelle est votre idée\u00a0?", "Ce qui vous manque, ou ce qui serait plus simple autrement.", "Je note votre idée."],
  merci: ["Votre petit mot", "Une photo de votre affiche au mur\u00a0? Envoyez-la à " + TO + ".", "Ça me touche beaucoup."],
  autre: ["Votre message", "Tout ce que vous voulez me dire.", "Je le lis dès que possible."],
};
const $ = id => document.getElementById(id);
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

// Cherche un nombre dont l'empreinte, avec la date et le message, commence par BITS zéros : une fraction de seconde
// pour une personne, coûteux pour un envoi en masse. Le serveur vérifie en un seul calcul.
async function work(t, message) {
  const enc = new TextEncoder();
  for (let n = 0; ; n++) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${t}\n${message}\n${n}`)));
    if (((h[0] << 16 | h[1] << 8 | h[2]) >>> (24 - BITS)) === 0) return n;
  }
}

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
  try {
    const t = Date.now(), n = await work(t, message);
    const r = await fetch(form.action, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000),
      body: JSON.stringify({ type, message, email, nom: f.nom.value.trim(), site: f.site.value, appareil: type === "probleme" && f.appareil.checked, t, n }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || out.ok !== true) { fail(out.erreur || "L'envoi n'a pas marché.", message); return; }
    $("ct-done-text").textContent = TYPES[type][2] + (email ? " Si votre message appelle une réponse, elle arrivera à " + email + "." : "");
    form.hidden = true; $("ct-done").hidden = false; $("ct-done").focus();
  } catch {
    fail("L'envoi n'a pas marché.", message);
  } finally {
    btn.disabled = false; btn.textContent = "Envoyer";
  }
});

$("ct-again").addEventListener("click", () => {
  f.message.value = ""; $("ct-done").hidden = true; form.hidden = false; f.message.focus();
});
