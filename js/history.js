// Cartes enregistrées et historique des affiches téléchargées : uniquement les entrées
// (réglages du projet), jamais les images.
//  - Connecté avec Google : Cloud Firestore, users/{uid}/exports, propre à chaque personne.
//  - Sinon (ou Firebase non configuré) : dans ce navigateur (localStorage).

import { firebaseConfig, FIREBASE_VERSION } from "./firebase-config.js";

const LOCAL = "mytrack:historique";
const MAX_DOC = 900_000;            // Firestore : 1 Mio par document au plus
let fb = null;                      // { auth, db, fs, authMod }
let user = null;
let status = "loading";             // loading → ready (compte connu ou non) | failed (Firebase injoignable) | off
const listeners = new Set();

export const cloudAvailable = () => !!firebaseConfig.apiKey;
export const currentUser = () => user;
export const authStatus = () => status;
export function onChange(fn) { listeners.add(fn); }
const emit = () => listeners.forEach(fn => fn(user));

export async function init() {
  if (!cloudAvailable()) { status = "off"; emit(); return; }
  try { await connect(); } catch (e) { status = "failed"; emit(); throw e; }
}
async function connect() {
  const cdn = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [appMod, authMod, fs] = await Promise.all([
    import(`${cdn}/firebase-app.js`), import(`${cdn}/firebase-auth.js`), import(`${cdn}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  fb = { auth: authMod.getAuth(app), db: fs.getFirestore(app), fs, authMod };
  authMod.onAuthStateChanged(fb.auth, u => { user = u; status = "ready"; emit(); });
}
// Ouvre la fenêtre de Google. À appeler directement depuis un clic, sinon le navigateur la bloque.
// Renvoie false si la personne a refermé la fenêtre.
export async function signIn() {
  if (!fb) throw new Error("le service de connexion n'a pas pu être chargé. Vérifiez votre connexion internet ou votre bloqueur de publicité, puis rechargez la page.");
  const { authMod, auth } = fb;
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });   // ordinateur partagé : on choisit toujours son compte
  auth.languageCode = "fr";
  try { user = (await authMod.signInWithPopup(auth, provider)).user; return true; }
  catch (e) {
    if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return false;
    throw new Error(SIGNIN_ERRORS[e.code] || e.message);
  }
}
const SIGNIN_ERRORS = {
  "auth/popup-blocked": "votre navigateur a bloqué la fenêtre de Google. Autorisez les fenêtres pour ce site, puis réessayez.",
  "auth/network-request-failed": "pas de réponse de Google. Vérifiez votre connexion internet, puis réessayez.",
  "auth/unauthorized-domain": "cette adresse n'est pas autorisée dans la console Firebase.",
  "auth/operation-not-allowed": "la connexion Google n'est pas activée dans la console Firebase.",
  "auth/user-disabled": "ce compte a été désactivé.",
};
export async function signOut() { await fb.authMod.signOut(fb.auth); }

// Projet allégé pour tenir dans un document : tracé GPX raréfié si besoin
function compactProject(project) {
  const p = structuredClone(project);
  let json = JSON.stringify(p);
  while (json.length > MAX_DOC && p.route?.points?.length > 200) {
    p.route.points = p.route.points.filter((_, i, a) => i % 2 === 0 || i === a.length - 1);
    json = JSON.stringify(p);
  }
  return json;
}

// Hors ligne, Firestore attend sans fin : au bout de 15 s on prévient au lieu de laisser croire que c'est fait.
const inTime = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("pas de réponse du serveur. Vérifiez votre connexion internet, puis réessayez.")), 15000))]);

// Enregistre une entrée et renvoie son identifiant. `replaces` : version précédente de la même carte,
// supprimée dans la même opération (les règles Firestore autorisent créer et supprimer, pas modifier).
export async function addEntry(entry, replaces = null) {
  const rec = { ...entry, project: compactProject(entry.project), date: new Date().toISOString() };
  if (fb && user) {
    const { fs, db } = fb;
    const col = fs.collection(db, "users", user.uid, "exports"), ref = fs.doc(col), batch = fs.writeBatch(db);
    batch.set(ref, { ...rec, createdAt: fs.serverTimestamp() });
    if (replaces) batch.delete(fs.doc(col, replaces));
    await inTime(batch.commit());
    return ref.id;
  } else {
    const all = localList().filter(e => e.id !== replaces), id = "l" + Date.now();
    all.unshift({ ...rec, id });
    // le stockage local est limité : on garde les 50 dernières entrées
    while (all.length) {
      try { localStorage.setItem(LOCAL, JSON.stringify(all.slice(0, 50))); break; } catch { all.pop(); }
    }
    if (!all.length) throw new Error("la mémoire de ce navigateur est pleine ou désactivée.");
    return id;
  }
}

function localList() { try { return JSON.parse(localStorage.getItem(LOCAL)) || []; } catch { return []; } }

// Cartes gardées dans ce navigateur avant la connexion : ajoutées au compte seulement si la personne le demande
// (l'ordinateur peut être partagé). Chacune quitte le navigateur une fois écrite en ligne.
export const localCount = () => localList().length;
export async function importLocal() {
  for (const { id, ...rec } of localList().reverse()) {
    const { fs, db } = fb;
    await inTime(fs.setDoc(fs.doc(fs.collection(db, "users", user.uid, "exports")), { ...rec, createdAt: fs.serverTimestamp() }));
    localStorage.setItem(LOCAL, JSON.stringify(localList().filter(e => e.id !== id)));
  }
}

export async function list() {
  if (fb && user) {
    const { fs, db } = fb;
    const q = fs.query(fs.collection(db, "users", user.uid, "exports"), fs.orderBy("date", "desc"), fs.limit(100));
    const snap = await inTime(fs.getDocs(q));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  return localList();
}

export function projectOf(entry) { return typeof entry.project === "string" ? JSON.parse(entry.project) : entry.project; }

export async function remove(id) {
  if (fb && user) { const { fs, db } = fb; await inTime(fs.deleteDoc(fs.doc(db, "users", user.uid, "exports", id))); return; }
  localStorage.setItem(LOCAL, JSON.stringify(localList().filter(e => e.id !== id)));
}
