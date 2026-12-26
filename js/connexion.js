// Connexion avec une adresse e-mail et un mot de passe, sous le bouton Google de chaque bloc .signin (élément data-mail).
// Quatre états : connexion, création, mot de passe oublié, et attente tant que l'adresse n'est pas confirmée.
// Le mot de passe part directement chez Firebase : il n'est gardé ni dans la page, ni dans ce navigateur.
import * as history from "./history.js";

// Exemple 2 de la recommandation de la CNIL (2022) : 14 caractères avec majuscule, minuscule et chiffre, sans caractère
// spécial obligatoire. Mêmes valeurs dans la console Firebase (Authentication → Paramètres → Règles de mot de passe), qui les fait respecter.
export const MIN_PASSWORD = 14;
const RULES = [
  [`${MIN_PASSWORD} caractères ou plus`, p => p.length >= MIN_PASSWORD],
  ["une majuscule", p => /[A-Z]/.test(p)],
  ["une minuscule", p => /[a-z]/.test(p)],
  ["un chiffre", p => /[0-9]/.test(p)],
  ["ni votre adresse e-mail, ni un même signe répété", (p, mail) => {
    const name = mail.split("@")[0].toLowerCase();
    return p.length > 0 && new Set(p).size >= 6 && !(name.length >= 4 && p.toLowerCase().includes(name));
  }],
];
export const passwordGaps = (p, mail = "") => RULES.filter(([, ok]) => !ok(p, mail)).map(([label]) => label);

const boxes = [];
let onDone = () => {};
const visible = box => box.root.getClientRects().length > 0;

// `done(root, how)` : la personne est connectée ; how vaut "connexion", ou "confirme" après confirmation de l'adresse.
// `created()` : un compte vient d'être créé, adresse pas encore confirmée.
export function setupMail({ done, created }) {
  onDone = done;
  for (const root of document.querySelectorAll("[data-mail]")) {
    const box = { root, mode: "", mail: "", busy: false, created };
    boxes.push(box); draw(box);
  }
  history.onChange(renderMail);
  // la personne revient de sa messagerie : on regarde si l'adresse est confirmée
  const back = () => { if (document.visibilityState === "visible" && history.pendingEmail()) check(boxes.find(visible)); };
  document.addEventListener("visibilitychange", back); window.addEventListener("focus", back);
}
export function renderMail() {
  for (const b of boxes) {
    const wait = history.pendingEmail();
    if (wait ? b.mode !== "attente" || b.mail !== wait : b.mode === "attente" || (history.currentUser() && b.mode)) { b.mode = wait ? "attente" : ""; if (wait) b.mail = wait; draw(b); }
  }
}

const VIEWS = {
  "": () => `<button type="button" class="link" data-go="connexion">Continuer avec une adresse e-mail</button>`,
  connexion: () => `<form novalidate>${field.mail}${field.password("current-password", "Mot de passe")}
    <button class="pill primary">Se connecter</button></form>
    <p><button type="button" class="link" data-go="oubli">Mot de passe oublié&nbsp;?</button></p>
    <p>Pas encore de compte&nbsp;? <button type="button" class="link" data-go="creation">En créer un</button></p>`,
  creation: () => `<form novalidate>${field.mail}${field.password("new-password", "Choisissez un mot de passe")}
    <ul class="pw-rules">${RULES.map(([label]) => `<li>${label}<span class="sr"></span></li>`).join("")}</ul>
    <button class="pill primary">Créer mon compte</button></form>
    <p>Déjà un compte&nbsp;? <button type="button" class="link" data-go="connexion">Se connecter</button></p>`,
  oubli: () => `<form novalidate><p>Indiquez votre adresse&nbsp;: vous recevrez un lien pour choisir un nouveau mot de passe.</p>${field.mail}
    <button class="pill primary">Recevoir le lien</button></form>
    <p><button type="button" class="link" data-go="connexion">Retour à la connexion</button></p>`,
  attente: () => `<p><b>Confirmez votre adresse e-mail</b></p>
    <p>Ouvrez l'e-mail envoyé à <b data-who></b>, touchez le lien, puis revenez ici. Rien n'arrive&nbsp;? Regardez dans les courriers indésirables.</p>
    <button type="button" class="pill primary" data-do="check">J'ai confirmé mon adresse</button>
    <p><button type="button" class="link" data-do="resend">Renvoyer l'e-mail</button> · <button type="button" class="link" data-do="cancel">Utiliser une autre adresse</button></p>`,
};
const field = {
  mail: `<label class="field">Adresse e-mail<input type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" maxlength="200" required></label>`,
  password: (auto, label) => `<label class="field">${label}<input type="password" name="password" autocomplete="${auto}" autocapitalize="none" spellcheck="false" maxlength="200" required></label>
    <label class="check pw-show"><input type="checkbox" name="show"> Afficher le mot de passe</label>`,
};

function draw(box, focus = false) {
  const { root, mode } = box;
  root.innerHTML = VIEWS[mode]() + `<p class="status" data-mail-msg role="status"></p>`;
  root.closest(".signin").classList.toggle("waiting", mode === "attente");
  const who = root.querySelector("[data-who]"); if (who) who.textContent = box.mail;
  for (const b of root.querySelectorAll("[data-go]")) b.addEventListener("click", () => { if (box.busy) return; keepMail(box); box.mode = b.dataset.go; draw(box, true); });
  for (const b of root.querySelectorAll("[data-do]")) b.addEventListener("click", () => ACTIONS[b.dataset.do](box));
  const form = root.querySelector("form");
  if (!form) return;
  form.email.value = box.mail;
  form.addEventListener("submit", e => { e.preventDefault(); submit(box, form); });
  form.show?.addEventListener("change", () => { form.password.type = form.show.checked ? "text" : "password"; });
  if (mode === "creation") {
    const live = () => {
      const p = form.password.value, gaps = passwordGaps(p, form.email.value);
      root.querySelectorAll(".pw-rules li").forEach((li, i) => { const ok = !gaps.includes(RULES[i][0]); li.classList.toggle("ok", ok); li.querySelector(".sr").textContent = ok ? " : respecté" : " : manque"; });
    };
    form.addEventListener("input", live); live();
  }
  if (focus) (form.email.value && form.password ? form.password : form.email).focus();
}
function keepMail(box) { const f = box.root.querySelector("form"); if (f) box.mail = f.email.value.trim(); }
function say(box, text, err = false) { const m = box.root.querySelector("[data-mail-msg]"); m.classList.toggle("err", err); m.textContent = text; }

// Une seule demande à la fois par bloc ; les boutons sont bloqués pendant l'attente.
async function run(box, wait, task) {
  if (box.busy) return;
  box.busy = true; say(box, wait);
  const buttons = [...box.root.querySelectorAll("button")]; for (const b of buttons) b.disabled = true;
  try { await task(); }
  catch (e) { say(box, e.message[0].toUpperCase() + e.message.slice(1), true); }
  finally { box.busy = false; for (const b of buttons) b.disabled = false; }
}
function submit(box, form) {
  keepMail(box);
  const mail = box.mail, password = form.password?.value ?? "";
  if (!mail || !form.email.checkValidity()) { say(box, "Vérifiez l'adresse e-mail.", true); form.email.focus(); return; }
  if (box.mode === "oubli") return run(box, "Envoi…", async () => {
    await history.resetPassword(mail);
    say(box, "Si un compte existe avec cette adresse, un e-mail vient de partir. Pensez aux courriers indésirables. Si vous vous connectez d'habitude avec Google, utilisez le bouton Google.");
  });
  if (!password) { say(box, "Indiquez votre mot de passe.", true); form.password.focus(); return; }
  if (box.mode === "creation") {
    const gaps = passwordGaps(password, mail);
    if (gaps.length) { say(box, "Le mot de passe ne respecte pas encore toute la liste ci-dessus.", true); form.password.focus(); return; }
    return run(box, "Création du compte…", async () => { await history.createWithEmail(mail, password, box.created); });
  }
  return run(box, "Connexion…", async () => { if (await history.signInWithEmail(mail, password) === "connexion") await onDone(box.root, "connexion"); });
}
async function check(box, asked = false) {
  if (!box || box.busy) return;
  await run(box, asked ? "Vérification…" : "", async () => {
    if (await history.checkConfirmed()) await onDone(box.root, "confirme");
    else if (asked) say(box, "L'adresse n'est pas encore confirmée. Touchez d'abord le lien reçu par e-mail.", true);
  });
}
const ACTIONS = {
  check: box => check(box, true),
  resend: box => run(box, "Envoi…", async () => { await history.sendConfirmation(); say(box, "E-mail renvoyé. Seul le dernier lien reçu est sûr de marcher."); }),
  cancel: box => run(box, "", async () => { await history.cancelSignup(); box.mail = ""; box.mode = "creation"; draw(box, true); }),
};
