// Historique des affiches générées, gardé dans le navigateur (IndexedDB).
// Chaque entrée : miniature, projet complet (pour rouvrir) et, pour les
// KEEP_FILES plus récentes, le fichier HD lui-même (pour le retélécharger tel quel).

const DB = "mytrack", STORE = "exports", KEEP_FILES = 10;

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode), s = t.objectStore(STORE);
    let out; Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function addEntry(entry) {
  const db = await open();
  await tx(db, "readwrite", s => s.add({ ...entry, date: new Date().toISOString() }));
  // ne garde le fichier HD que pour les plus récentes
  const all = await list();
  const old = all.slice(KEEP_FILES).filter(e => e.file);
  if (old.length) await tx(db, "readwrite", s => old.forEach(e => { delete e.file; s.put(e); }));
}

export async function list() {
  const db = await open();
  const all = await tx(db, "readonly", s => req(s.getAll()));
  return (all || []).sort((a, b) => b.id - a.id);
}

export async function get(id) {
  const db = await open();
  return tx(db, "readonly", s => req(s.get(id)));
}

export async function remove(id) {
  const db = await open();
  await tx(db, "readwrite", s => s.delete(id));
}

// Miniature JPEG d'environ `w` px de large
export function thumbnail(canvas, w = 240) {
  const t = document.createElement("canvas");
  t.width = w; t.height = Math.round(canvas.height * w / canvas.width);
  const ctx = t.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, t.width, t.height);
  return t.toDataURL("image/jpeg", 0.8);
}
