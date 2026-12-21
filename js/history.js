// Historique des affiches générées : uniquement les entrées (réglages du projet),
// jamais les images.
//  - Connecté avec Google : Cloud Firestore, users/{uid}/exports, propre à chaque personne.
//  - Sinon (ou Firebase non configuré) : dans ce navigateur (localStorage).

import { firebaseConfig, FIREBASE_VERSION } from "./firebase-config.js";

const LOCAL = "mytrack:historique";
const MAX_DOC = 900_000;            // Firestore : 1 Mio par document au plus
let fb = null;                      // { auth, db, fs, authMod }
let user = null;
const listeners = new Set();

export const cloudAvailable = () => !!firebaseConfig.apiKey;
export const currentUser = () => user;
export function onChange(fn) { listeners.add(fn); }
const emit = () => listeners.forEach(fn => fn(user));

export async function init() {
  if (!cloudAvailable()) return;
  const cdn = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
  const [appMod, authMod, fs] = await Promise.all([
    import(`${cdn}/firebase-app.js`), import(`${cdn}/firebase-auth.js`), import(`${cdn}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  fb = { auth: authMod.getAuth(app), db: fs.getFirestore(app), fs, authMod };
  authMod.onAuthStateChanged(fb.auth, u => { user = u; emit(); });
}
export async function signIn() {
  const { authMod, auth } = fb;
  await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider());
}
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

export async function addEntry(entry) {
  const rec = { ...entry, project: compactProject(entry.project), date: new Date().toISOString() };
  if (fb && user) {
    const { fs, db } = fb;
    await fs.addDoc(fs.collection(db, "users", user.uid, "exports"), { ...rec, createdAt: fs.serverTimestamp() });
  } else {
    const all = localList();
    all.unshift({ ...rec, id: "l" + Date.now() });
    // le stockage local est limité : on garde les 50 dernières entrées
    while (all.length) {
      try { localStorage.setItem(LOCAL, JSON.stringify(all.slice(0, 50))); break; } catch { all.pop(); }
    }
  }
}

function localList() { try { return JSON.parse(localStorage.getItem(LOCAL)) || []; } catch { return []; } }

export async function list() {
  if (fb && user) {
    const { fs, db } = fb;
    const q = fs.query(fs.collection(db, "users", user.uid, "exports"), fs.orderBy("date", "desc"), fs.limit(100));
    const snap = await fs.getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }
  return localList();
}

export function projectOf(entry) { return typeof entry.project === "string" ? JSON.parse(entry.project) : entry.project; }

export async function remove(id) {
  if (fb && user) { const { fs, db } = fb; await fs.deleteDoc(fs.doc(db, "users", user.uid, "exports", id)); return; }
  localStorage.setItem(LOCAL, JSON.stringify(localList().filter(e => e.id !== id)));
}
