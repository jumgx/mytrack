// Cartes enregistrées et historique des affiches téléchargées : uniquement les entrées
// (réglages du projet), jamais les images. Seul un lien de partage dépose une petite image, 72 h, pour son aperçu.
//  - Connecté (Google, ou adresse e-mail confirmée) : Cloud Firestore, users/{uid}/exports, propre à chaque personne.
//  - Sinon (ou Firebase non configuré) : dans ce navigateur (localStorage).
// 20 cartes au plus par personne (22/12) : en ligne, chaque carte occupe un emplacement c01 à c20,
// seule façon de faire respecter la limite par les règles Firestore.
// Liens de partage : shares/{code}, 72 h, voir plus bas.

import { thin } from "./gpx.js";
import { firebaseConfig, FIREBASE_VERSION } from "./firebase-config.js";

const LOCAL = "mytrack:historique";
export const MAX_CARDS = 20;
export const LINK_HOURS = 72;
const MAX_DOC = 300_000, MAX_SHARE = 150_000;   // caractères par affiche ; mêmes valeurs dans firestore.rules
const slots = letter => Array.from({ length: 20 }, (_, i) => letter + String(i + 1).padStart(2, "0"));
const CARD_SLOTS = slots("c"), LINK_SLOTS = slots("l");
let fb = null;                      // { app, auth, authMod }
let user = null;
let waiting = null;                 // compte à mot de passe dont l'adresse n'est pas confirmée : traité comme « pas connecté »
let status = "loading";             // loading → ready (compte connu ou non) | failed (Firebase injoignable) | off
const listeners = new Set();

const cloudAvailable = () => !!firebaseConfig.apiKey;
export const currentUser = () => user;
export const pendingEmail = () => waiting?.email || "";
export const authStatus = () => status;
export function onChange(fn) { listeners.add(fn); }
const emit = () => listeners.forEach(fn => fn(user));

let ready = null;                   // connexion au service, attendue par l'ouverture d'un lien
export function init() { return ready ||= start(); }
async function start() {
  if (!cloudAvailable()) { status = "off"; emit(); return; }
  try { await connect(); } catch (e) { status = "failed"; emit(); throw e; }
}
// Attend de savoir si la personne est connectée (5 s au plus)
export const settled = () => status !== "loading" ? Promise.resolve() : new Promise(ok => {
  const done = () => { if (status !== "loading") { listeners.delete(done); ok(); } };
  listeners.add(done); setTimeout(() => { listeners.delete(done); ok(); }, 5000);
});
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
async function connect() {
  const [appMod, authMod] = await Promise.all([import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`)]);
  const app = appMod.initializeApp(firebaseConfig);
  fb = { app, auth: authMod.getAuth(app), authMod };
  authMod.onAuthStateChanged(fb.auth, async u => {
    await adopt(); if (fb.auth.currentUser?.uid !== u?.uid) return;   // compte changé entre-temps
    status = "ready"; emit(); if (user) sweepLinks().catch(() => { /* réessayé à la prochaine visite */ });
  });
}

// Base de données en ligne : le plus gros fichier du service, chargé seulement pour un compte connecté ou un lien de partage.
let store = null;
function cloud() {
  if (!fb) return Promise.reject(new Error("le service en ligne n'est pas disponible."));
  return store ||= inTime(import(`${CDN}/firebase-firestore.js`).catch(() => { throw new Error("le service en ligne n'a pas pu être chargé. Vérifiez votre connexion internet, puis réessayez."); }))
    .then(fs => ({ fs, db: fs.getFirestore(fb.app) })).catch(e => { store = null; throw e; });
}

// Compte à mot de passe seul : l'adresse doit être confirmée avant d'enregistrer en ligne (les règles Firestore l'exigent aussi).
// Sinon, une faute de frappe rangerait les cartes dans un compte que le vrai titulaire de l'adresse pourrait ouvrir.
const passwordOnly = u => u.providerData.every(p => p.providerId === "password");
const isPending = u => !u.emailVerified && passwordOnly(u);
async function adopt() {
  const u = fb.auth.currentUser;
  try {
    if (u && isPending(u)) await u.reload();
    // le jeton présenté à Firestore doit dire lui aussi que l'adresse est confirmée
    if (u && passwordOnly(u) && u.emailVerified && !(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true);
  } catch { /* hors ligne ou compte supprimé ailleurs : on garde ce que l'on sait */ }
  if (fb.auth.currentUser?.uid !== u?.uid) return;
  const wait = !!u && isPending(u);
  user = wait ? null : u; waiting = wait ? u : null;
}
// Ouvre la fenêtre de Google. À appeler directement depuis un clic, sinon le navigateur la bloque.
// Renvoie "cree" (nouveau compte), "connexion", ou false si la personne a refermé la fenêtre.
export async function signIn() {
  if (!fb) throw new Error("le service de connexion n'a pas pu être chargé. Vérifiez votre connexion internet ou votre bloqueur de publicité, puis rechargez la page.");
  const { authMod, auth } = fb;
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });   // ordinateur partagé : on choisit toujours son compte
  auth.languageCode = "fr";
  try { const r = await authMod.signInWithPopup(auth, provider); user = r.user; waiting = null; return authMod.getAdditionalUserInfo(r)?.isNewUser ? "cree" : "connexion"; }
  catch (e) {
    if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return false;
    throw new Error(SIGNIN_ERRORS[e.code] || e.message);
  }
}
const needService = () => { if (!fb) throw new Error("le service de connexion n'a pas pu être chargé. Vérifiez votre connexion internet ou votre bloqueur de publicité, puis rechargez la page."); fb.auth.languageCode = "fr"; return fb; };
const authCall = async p => { try { return await inTime(p); } catch (e) { throw e.code ? Object.assign(new Error(MAIL_ERRORS[e.code] || SIGNIN_ERRORS[e.code] || "le service de connexion a répondu par une erreur (" + e.code + "). Réessayez dans un instant."), { code: e.code }) : e; } };

// Crée le compte, puis envoie l'e-mail de confirmation. `created` est appelé dès que le compte existe.
export async function createWithEmail(email, password, created) {
  const { authMod, auth } = needService();
  await authCall(authMod.createUserWithEmailAndPassword(auth, email, password));
  created?.(); await adopt();
  try { await sendConfirmation(); }
  catch (e) { throw new Error("votre compte est créé, mais l'e-mail de confirmation n'est pas parti. Touchez « Renvoyer l'e-mail ». " + e.message[0].toUpperCase() + e.message.slice(1)); }
  finally { emit(); }
}
// Renvoie "connexion", ou "attente" si l'adresse n'est pas encore confirmée.
export async function signInWithEmail(email, password) {
  const { authMod, auth } = needService();
  await authCall(authMod.signInWithEmailAndPassword(auth, email, password));
  await adopt(); emit();
  return waiting ? "attente" : "connexion";
}
// Le lien reçu ramène sur « Mes cartes » ; si l'adresse du site n'est pas autorisée dans la console, il part sans retour.
const mailBack = async send => {
  try { await authCall(send({ url: location.origin + location.pathname + "#mes-cartes" })); }
  catch (e) { if (!/continue-uri/.test(e.code || "")) throw e; await authCall(send()); }
};
export async function sendConfirmation() {
  const { authMod } = needService(), u = waiting;
  if (u) await mailBack(back => authMod.sendEmailVerification(u, back));
}
export async function checkConfirmed() {
  needService(); const u = waiting;
  if (!u) return !!user;
  await authCall(u.reload()); await adopt();
  if (user) emit();
  return !!user;
}
// Inscription abandonnée (adresse mal écrite) : le compte, vide, est supprimé. Trop ancien pour cela, on s'en déconnecte.
export async function cancelSignup() {
  const { authMod, auth } = needService(), u = waiting;
  if (!u) return;
  try { await inTime(authMod.deleteUser(u)); } catch { await authMod.signOut(auth); }
}
// Ne dit jamais si l'adresse a un compte.
export async function resetPassword(email) {
  const { authMod, auth } = needService();
  try { await mailBack(back => authMod.sendPasswordResetEmail(auth, email, back)); } catch (e) { if (e.code !== "auth/user-not-found") throw e; }
}
export const hasPassword = () => !!user?.providerData.some(p => p.providerId === "password");
// Ce que « Supprimer mon compte » doit redemander
export const deleteAsksPassword = () => !!user && passwordOnly(user);

const WRONG = "adresse ou mot de passe incorrect. Si vous vous connectez d'habitude avec Google, utilisez le bouton Google.";
const MAIL_ERRORS = {
  "auth/invalid-credential": WRONG, "auth/invalid-login-credentials": WRONG, "auth/wrong-password": WRONG, "auth/user-not-found": WRONG,
  "auth/invalid-email": "cette adresse e-mail n'est pas valable.",
  "auth/email-already-in-use": "cette adresse a déjà un compte. Connectez-vous, avec le bouton Google si vous l'aviez créé ainsi, ou demandez un nouveau mot de passe.",
  "auth/weak-password": "ce mot de passe est trop simple.",
  "auth/password-does-not-meet-requirements": "ce mot de passe est trop simple.",
  "auth/too-many-requests": "trop d'essais. Attendez quelques minutes, puis recommencez.",
  "auth/quota-exceeded": "trop d'e-mails envoyés aujourd'hui. Réessayez demain, ou utilisez Google.",
  "auth/operation-not-allowed": "la connexion par e-mail n'est pas activée dans la console Firebase.",
};
const SIGNIN_ERRORS = {
  "auth/account-exists-with-different-credential": "cette adresse a déjà un compte avec un mot de passe. Utilisez « Continuer avec une adresse e-mail ».",
  "auth/popup-blocked": "votre navigateur a bloqué la fenêtre de Google. Autorisez les fenêtres pour ce site, puis réessayez.",
  "auth/network-request-failed": "pas de réponse de Google. Vérifiez votre connexion internet, puis réessayez.",
  "auth/unauthorized-domain": "cette adresse n'est pas autorisée dans la console Firebase.",
  "auth/operation-not-allowed": "la connexion Google n'est pas activée dans la console Firebase.",
  "auth/user-disabled": "ce compte a été désactivé.",
};
export async function signOut() { await fb.authMod.signOut(fb.auth); }

async function confirmWithGoogle(authMod, u) {
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters(u.email ? { login_hint: u.email } : { prompt: "select_account" });
  try { await authMod.reauthenticateWithPopup(u, provider); return true; }
  catch (e) {
    if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return false;
    throw new Error(e.code === "auth/user-mismatch" ? "vous avez choisi un autre compte Google que celui à supprimer." : SIGNIN_ERRORS[e.code] || e.message);
  }
}

// Supprime le compte et tout ce qu'il contient en ligne. À appeler directement depuis un clic (fenêtre de Google).
// `password` : demandé à la place de Google pour un compte à mot de passe seul (deleteAsksPassword).
// Firebase exige une connexion récente, et on la demande avant d'effacer quoi que ce soit.
// Renvoie false si la personne a refermé la fenêtre. Le compte part en dernier : si l'effacement s'arrête
// en route, elle reste connectée et peut recommencer.
export async function deleteAccount(onStart, password = "") {
  const { authMod, auth } = fb, u = auth.currentUser;
  if (!u) throw new Error("vous n'êtes plus connecté.");
  auth.languageCode = "fr";
  if (passwordOnly(u)) {
    try { await authCall(authMod.reauthenticateWithCredential(u, authMod.EmailAuthProvider.credential(u.email, password))); }
    catch (e) { throw e.message === WRONG ? new Error("mot de passe incorrect.") : e; }
  } else if (!await confirmWithGoogle(authMod, u)) return false;
  onStart?.();
  const { fs, db } = await cloud();
  // chaque lien part avec son affiche partagée, comme l'exigent les règles ; un lot par lien, car les règles limitent les vérifications par lot
  for (const l of await myLinks(u.uid)) {
    const batch = fs.writeBatch(db);
    batch.delete(fs.doc(db, "shares", l.code)); batch.delete(fs.doc(db, "users", u.uid, "links", l.slot));
    await inTime(batch.commit());
  }
  const cards = await inTime(fs.getDocs(fs.collection(db, "users", u.uid, "exports")));
  for (let i = 0; i < cards.docs.length; i += 400) {
    const batch = fs.writeBatch(db);
    for (const d of cards.docs.slice(i, i + 400)) batch.delete(d.ref);
    await inTime(batch.commit());
  }
  try { await inTime(authMod.deleteUser(u)); } catch (e) { throw new Error(SIGNIN_ERRORS[e.code] || e.message); }
  return true;
}

// Projet allégé pour tenir dans un document : tracé GPX raréfié si besoin
function compactProject(project, max = MAX_DOC) {
  const p = structuredClone(project);
  let json = JSON.stringify(p);
  while (json.length > max && p.route?.points?.length > 200) {
    const n = p.route.points.length;
    p.route.points = thin(p.route.points, 2, p.stages);
    if (p.route.points.length === n) break;
    json = JSON.stringify(p);
  }
  if (json.length > max) throw new Error("cette affiche contient trop de données pour être enregistrée.");
  return json;
}

// Hors ligne, Firestore attend sans fin : au bout de 15 s on prévient au lieu de laisser croire que c'est fait.
const inTime = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("pas de réponse du serveur. Vérifiez votre connexion internet, puis réessayez.")), 15000))]);

// Plus de place : la page demande quelle carte supprimer. `items` : les cartes déjà enregistrées.
class FullError extends Error {
  constructor(items) { super(`vous avez déjà ${items.length} cartes, le maximum est de ${MAX_CARDS}.`); this.code = "full"; this.items = items; }
}
const FIELDS = { title: 500, participants: 500, dates: 500, format: 200, output: 20, size: 100, fileName: 500 };
function record(entry, date, name = cardName(entry)) {
  const rec = { dpi: +entry.dpi || 0, date, project: withName(projectOf(entry), name) };
  for (const [k, n] of Object.entries(FIELDS)) rec[k] = String(entry[k] ?? "").slice(0, n);
  return rec;
}

// Enregistre une carte et renvoie son identifiant. `replaces` : cartes dont elle prend la place (version précédente,
// ou cartes choisies par la personne), supprimées dans la même opération : tout réussit, ou rien ne change.
// `same` : c'est une nouvelle version de la carte remplacée, qui garde donc le nom que la personne lui a donné.
export async function addEntry(entry, replaces = [], same = false) {
  const items = await list(), gone = replaces.filter(id => items.some(e => e.id === id));
  const rec = record(entry, new Date().toISOString(), same && gone.length ? cardName(items.find(e => e.id === gone[0])) : "");
  const left = items.length - gone.length;
  // une carte qui en remplace une autre passe toujours, même pour un compte déjà au-dessus de la limite
  if (left >= MAX_CARDS && !gone.length) throw new FullError(items);
  if (fb && user) return cloudAdd(rec, gone);
  const id = "l" + Date.now() + Math.random().toString(36).slice(2, 6);
  try { localStorage.setItem(LOCAL, JSON.stringify([{ ...rec, id }, ...localList().filter(e => !gone.includes(e.id))])); }
  catch { throw new Error("la mémoire de ce navigateur est pleine ou désactivée."); }
  return id;
}
async function cloudAdd(rec, gone = []) {
  const { fs, db } = await cloud(), col = fs.collection(db, "users", user.uid, "exports"), data = { ...rec, createdAt: fs.serverTimestamp() };
  const own = gone.find(id => CARD_SLOTS.includes(id));
  return inTime(fs.runTransaction(db, async tx => {
    let id = own;
    // emplacement libre, revérifié ici : un autre appareil a pu l'occuper entre-temps
    for (const c of id ? [] : CARD_SLOTS) if (!(await tx.get(fs.doc(col, c))).exists()) { id = c; break; }
    if (!id) throw new FullError(await list());
    tx.set(fs.doc(col, id), data);
    for (const g of gone) if (g !== id) tx.delete(fs.doc(col, g));
    return id;
  }));
}

function localList() { try { return JSON.parse(localStorage.getItem(LOCAL)) || []; } catch { return []; } }

// Cartes gardées dans ce navigateur avant la connexion : ajoutées au compte seulement si la personne le demande
// (l'ordinateur peut être partagé). Chacune quitte le navigateur une fois écrite en ligne.
export const localCount = () => localList().length;
// Renvoie le nombre de cartes restées dans le navigateur, faute de place dans le compte.
export async function importLocal() {
  let room = MAX_CARDS - (await list()).length;
  for (const e of localList()) {   // les plus récentes d'abord
    if (room-- <= 0) break;
    await cloudAdd(record(e, e.date));
    localStorage.setItem(LOCAL, JSON.stringify(localList().filter(x => x.id !== e.id)));
  }
  return localList().length;
}

export async function list() {
  if (fb && user) {
    const { fs, db } = await cloud();
    const q = fs.query(fs.collection(db, "users", user.uid, "exports"), fs.orderBy("date", "desc"), fs.limit(200));
    const snap = await inTime(fs.getDocs(q));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  return localList();
}

// Compteurs anonymes (js/compteurs.js) depuis un jour donné ; les règles ne laissent lire que la propriétaire.
export async function readCounters(day) {
  const { fs, db } = await cloud();
  const snap = await inTime(fs.getDocs(fs.query(fs.collection(db, "compteurs"), fs.where(fs.documentId(), ">=", day))));
  return snap.docs.map(d => ({ id: d.id, n: d.data().n || 0 }));
}

// Avis (page #avis-recus) : les règles ne laissent lister et décider que la propriétaire.
const KEPT = 365 * 864e5;   // un avis refusé est effacé au bout de 12 mois, à l'ouverture de la page (confidentialite.html)
const reviewsWith = async statut => {
  const { fs, db } = await cloud(), snap = await inTime(fs.getDocs(fs.query(fs.collection(db, "avis"), fs.where("statut", "==", statut))));
  return snap.docs.map(d => { const v = d.data(), t = v.createdAt.toMillis(); return { ...v, id: d.id, t, d: new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }), a: v.apres }; }).sort((x, y) => y.t - x.t);
};
export async function readReviews() {
  const [attente, publie, refuse] = await Promise.all(["attente", "publie", "refuse"].map(reviewsWith)), { fs, db } = await cloud();
  const old = refuse.filter(a => Date.now() - a.t > KEPT);
  for (const a of old) fs.deleteDoc(fs.doc(db, "avis", a.id)).catch(() => { /* réessayé à la prochaine ouverture */ });
  // l'adresse e-mail ne sert qu'à répondre : effacée au bout de 12 mois
  for (const a of [...attente, ...publie]) if (a.email && Date.now() - a.t > KEPT) fs.updateDoc(fs.doc(db, "avis", a.id), { email: "" }).catch(() => { /* idem */ });
  return { attente, publie, refuse: refuse.filter(a => !old.includes(a)) };
}
// Change l'état d'un avis et réécrit dans la même opération la liste publique (vitrine/avis), sans les codes des avis.
// `change` : { statut, motif } ou { reponse, reponseLe }.
export async function changeReview(id, change) {
  const { fs, db } = await cloud(), ref = fs.doc(db, "avis", id), [published, snap] = await Promise.all([reviewsWith("publie"), inTime(fs.getDoc(ref))]);
  const list = published.filter(a => a.id !== id);
  const v = { ...snap.data(), ...change };
  if (v.statut === "publie") { const d = new Date(v.createdAt.toMillis()).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); list.push({ ...v, d, a: v.apres }); }
  const batch = fs.writeBatch(db);
  batch.update(ref, change);
  batch.set(fs.doc(db, "vitrine", "avis"), { liste: JSON.stringify(list.map(({ note, texte, prenom, rando, d, a, reponse, reponseLe }) => ({ note, texte, prenom, rando, d, a, ...(reponse && { r: reponse, rl: reponseLe }) }))) });
  await inTime(batch.commit());
}

// Nom donné à une carte (26/12), montré dans Mes cartes à la place du titre de l'affiche. Il est rangé dans le texte
// du projet, sous NAME : les règles Firestore n'acceptent pas de champ nouveau. projectOf l'enlève, pour qu'il
// n'aille ni dans l'affiche, ni dans un lien de partage, ni dans le fichier .json.
const NAME = "nomCarte";
export const MAX_NAME = 80;
const parsed = entry => typeof entry.project === "string" ? JSON.parse(entry.project) : entry.project;
const cleanName = n => typeof n === "string" ? n.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";
const withName = (project, name) => compactProject(cleanName(name) ? { ...project, [NAME]: cleanName(name) } : project);
export function projectOf(entry) { const { [NAME]: _, ...project } = parsed(entry); return project; }
export function cardName(entry) { try { return cleanName(parsed(entry)[NAME]); } catch { return ""; } }

// Change le nom d'une carte sans toucher à sa date ni à son affiche ; nom vide : retour au titre de l'affiche.
// Renvoie l'identifiant de la carte : une carte d'avant les emplacements c01 à c20 change de place, les règles l'exigent.
export async function rename(id, name) {
  const lost = () => new Error("cette carte n'existe plus. Rechargez la page.");
  if (fb && user) {
    const { fs, db } = await cloud(), ref = fs.doc(db, "users", user.uid, "exports", id);
    if (!CARD_SLOTS.includes(id)) {
      const old = (await list()).find(e => e.id === id);
      if (!old) throw lost();
      return cloudAdd(record(old, old.date, name), [id]);
    }
    await inTime(fs.runTransaction(db, async tx => {
      const d = await tx.get(ref);
      if (!d.exists()) throw lost();
      tx.update(ref, { project: withName(projectOf(d.data()), name), createdAt: fs.serverTimestamp() });   // createdAt : exigé par les règles
    }));
    return id;
  }
  const items = localList(), e = items.find(x => x.id === id);
  if (!e) throw lost();
  e.project = withName(projectOf(e), name);
  try { localStorage.setItem(LOCAL, JSON.stringify(items)); } catch { throw new Error("la mémoire de ce navigateur est pleine ou désactivée."); }
  return id;
}

export async function remove(id) {
  if (fb && user) { const { fs, db } = await cloud(); await inTime(fs.deleteDoc(fs.doc(db, "users", user.uid, "exports", id))); return; }
  localStorage.setItem(LOCAL, JSON.stringify(localList().filter(e => e.id !== id)));
}

// ---------------------------------------------------------------- liens de partage
// L'affiche est déposée dans shares/{code} ; le lien ne contient que le code. Les règles refusent la lecture
// après 72 h. Effacement : à la visite suivante de la personne, ou dès que quelqu'un ouvre le lien expiré
// (l'effacement automatique de Firestore, « TTL », est payant). `image` : JPG de l'aperçu du lien, servi par partage.php.
const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
function newCode() {   // 10 signes tirés au hasard, sans biais : impossible à deviner
  let s = "";
  while (s.length < 10) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 256 - 256 % CODE.length && s.length < 10) s += CODE[b % CODE.length];
  return s;
}
const endOf = d => (d.data({ serverTimestamps: "estimate" }).createdAt?.toMillis() || 0) + LINK_HOURS * 36e5;
async function myLinks(uid = user.uid) {
  const { fs, db } = await cloud(), snap = await inTime(fs.getDocs(fs.collection(db, "users", uid, "links")));
  return snap.docs.map(d => ({ slot: d.id, code: d.data().code, end: endOf(d) }));
}
export async function createShare(project, image = null) {
  const { fs, db } = await cloud(), json = compactProject(project, MAX_SHARE), links = await myLinks(), now = Date.now();
  const free = LINK_SLOTS.find(s => !links.some(l => l.slot === s)), old = free ? null : links.find(l => l.end <= now);
  if (!free && !old) throw new Error(`vous avez déjà ${LINK_SLOTS.length} liens valables. Le prochain se libère le ${dateTime(Math.min(...links.map(l => l.end)))}.`);
  const slot = free || old.slot, code = newCode(), createdAt = fs.serverTimestamp();
  const send = extra => {
    const batch = fs.writeBatch(db);
    if (old) batch.delete(fs.doc(db, "shares", old.code));
    batch.set(fs.doc(db, "shares", code), { project: json, slot, createdAt, ...extra });
    batch.set(fs.doc(db, "users", user.uid, "links", slot), { code, createdAt });
    return inTime(batch.commit());
  };
  try { await send(image ? { image: fs.Bytes.fromUint8Array(image) } : {}); }
  catch (e) {   // règles en ligne pas encore à jour : elles refusent l'image. Le lien passe avant son aperçu.
    if (!image || e.code !== "permission-denied") throw e;
    await send({});
  }
  return { code, end: now + LINK_HOURS * 36e5 };
}
export const dateTime = t => new Date(t).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
// Renvoie l'affiche, ou null si le lien a expiré ou n'existe pas (les règles ne font pas la différence).
export async function readShare(code) {
  await init();
  const { fs, db } = await cloud(), ref = fs.doc(db, "shares", code);
  try { const d = await inTime(fs.getDoc(ref)); return d.exists() ? JSON.parse(d.data().project) : null; }
  catch (e) {
    if (e.code !== "permission-denied") throw e;
    fs.deleteDoc(ref).catch(() => { /* rien à effacer */ });
    return null;
  }
}
async function sweepLinks() {
  const { fs, db } = await cloud(), old = (await myLinks()).filter(l => l.end <= Date.now());
  if (!old.length) return;
  const batch = fs.writeBatch(db);
  for (const l of old) { batch.delete(fs.doc(db, "shares", l.code)); batch.delete(fs.doc(db, "users", user.uid, "links", l.slot)); }
  await batch.commit();
}
