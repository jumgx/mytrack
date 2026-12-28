// Bloc « Instagram » de l'accueil : remplace les publications écrites dans index.html par les dernières, lues par notre serveur (instagram.php).
// Rien n'est demandé à Instagram depuis le navigateur. Sans réponse, ou tant que le compte n'est pas relié, la page garde celles qu'elle a.
const list = document.getElementById("insta-list");

function item(p) {
  const li = document.createElement("li"), a = document.createElement("a"), img = document.createElement("img");
  a.href = p.lien; a.target = "_blank"; a.rel = "noopener";
  Object.assign(img, { width: 480, height: 640, decoding: "async", alt: p.texte || "Publication Instagram", src: "instagram.php?image=" + encodeURIComponent(p.id) });
  a.append(img);
  if (p.video) { const v = document.createElement("span"); v.textContent = "Vidéo"; a.append(v); }
  li.append(a);
  return li;
}
async function load() {
  try {
    const r = await fetch("instagram.php", { credentials: "same-origin", signal: AbortSignal.timeout(10000) });
    const { posts } = r.ok ? await r.json() : {};
    const ok = (posts || []).filter(p => /^https:\/\/www\.instagram\.com\//.test(p.lien));
    if (ok.length) list.replaceChildren(...ok.map(item));
  } catch { /* la page garde les publications déjà écrites */ }
}
if (list) {
  const seen = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { seen.disconnect(); load(); } }, { rootMargin: "1200px 0px" });
  seen.observe(list);
}
