// Envoi d'un message à envoyer.php, qui l'expédie par e-mail à hello@mytrackeditions.com. Utilisé par la page
// « Votre avis » (contact.js) et par la note demandée après un téléchargement (avis.js).
const BITS = 14;   // petit calcul demandé au navigateur, contre les robots ; même valeur dans envoyer.php

// Cherche un nombre dont l'empreinte, avec la date et le message, commence par BITS zéros : une fraction de seconde
// pour une personne, coûteux pour un envoi en masse. Le serveur vérifie en un seul calcul.
async function work(t, message) {
  const enc = new TextEncoder();
  for (let n = 0; ; n++) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${t}\n${message}\n${n}`)));
    if (((h[0] << 16 | h[1] << 8 | h[2]) >>> (24 - BITS)) === 0) return n;
  }
}
// Rend "" si le message est parti, sinon la raison à afficher.
export async function send(data) {
  const failed = "L'envoi n'a pas marché.";
  try {
    const t = Date.now(), n = await work(t, data.message);
    const r = await fetch("envoyer.php", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ ...data, t, n }),
    });
    const out = await r.json().catch(() => ({}));
    return r.ok && out.ok === true ? "" : out.erreur || failed;
  } catch { return failed; }
}
