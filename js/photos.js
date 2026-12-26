// Styles faits avec les photos de la personne (Julie, 26/12) :
//   partir : le chemin sépare la photo du départ et celle de l'arrivée ; pleine : une photo sur toute la feuille.
// Les photos restent dans le navigateur (js/app.js). Sans photo, un paysage dessiné tient la place.

const DIT = {
  fr: { a: "Partir", b: "Arriver", veille: "la veille du départ", photo: (km, j, h) => [`Photo prise${km != null ? ` au km ${km}` : ""}`, j && `le ${j}${h ? ` à ${h}` : ""}`].filter(Boolean).join(", "), h: (h, m) => `${h} h ${m}` },
  en: { a: "Set off", b: "Arrive", veille: "the day before", photo: (km, j, h) => [`Photo taken${km != null ? ` at km ${km}` : ""}`, j && `on ${j}${h ? ` at ${h}` : ""}`].filter(Boolean).join(", "), h: (h, m) => `${h}:${m}` },
  es: { a: "Partir", b: "Llegar", veille: "la víspera de la salida", photo: (km, j, h) => [`Foto tomada${km != null ? ` en el km ${km}` : ""}`, j && `el ${j}${h ? ` a las ${h}` : ""}`].filter(Boolean).join(", "), h: (h, m) => `${h}:${m}` },
};
const LOC = { fr: "fr-FR", en: "en-GB", es: "es-ES" };

// Légende proposée. slot : photo (when : « 2026-09-13T07:46 », lu dans le fichier ; km : position sur le chemin)
export function legende(cle, model, slot) {
  const D = DIT[model.lang] || DIT.fr, loc = LOC[model.lang] || LOC.fr, jour = (d, an = true) => d.toLocaleDateString(loc, { day: "numeric", month: "long", ...(an && { year: "numeric" }) });
  const pris = slot?.when ? new Date(slot.when) : null, prise = pris && !isNaN(pris) ? pris : null, le = s => s?.when || s?.date || null, debut = le(model.stops[0]), fin = le(model.stops.at(-1));   // js/styles.js range la date dans « when »
  const midi = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12), ecart = ref => Math.round((midi(prise) - midi(ref)) / 864e5);
  if (cle === "pleine") {
    if (!slot?.id || slot.km == null && !prise) return "";
    return D.photo(slot.km == null ? null : Math.round(slot.km), prise && jour(prise, !debut || prise.getFullYear() !== debut.getFullYear()), prise && D.h(prise.getHours(), String(prise.getMinutes()).padStart(2, "0")));
  }
  const ref = cle === "depart" ? debut : fin; if (!ref) return "";
  // la date de la photo compte si elle est proche de celle de la rando ; sinon (autre année…), celle de la rando
  const n = slot?.id && prise ? ecart(ref) : 0; if (!n || Math.abs(n) > 3) return jour(ref);
  return jour(prise) + (cle === "depart" && n === -1 ? ", " + D.veille : "");
}

// ------------------------------------------------------------------ fonds
const clair = (c, k, x, y, w, h) => {   // clarté moyenne d'une zone, de 0 à 1 (x… en px de maquette)
  const o = document.createElement("canvas"); o.width = o.height = 12; const g = o.getContext("2d", { willReadFrequently: true });
  x = Math.max(0, x); y = Math.max(0, y); g.drawImage(c.canvas, x * k, y * k, Math.max(1, Math.min(c.canvas.width - x * k, w * k)), Math.max(1, Math.min(c.canvas.height - y * k, h * k)), 0, 0, 12, 12);
  const p = g.getImageData(0, 0, 12, 12).data; let s = 0; for (let i = 0; i < p.length; i += 4) s += p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; return s / 144 / 255;
};
const TONS = {   // ciel, puis collines du fond vers l'avant
  depart: [["#2F5F8F", "#F3B98A"], ["#8C93A8", "#6B7A86", "#45604F", "#24402F"]],
  arrivee: [["#3A2F63", "#F08A5D"], ["#8A5F7D", "#643F66", "#43294F", "#261832"]],
  pleine: [["#1F4E79", "#F6C28B"], ["#8FA3AE", "#5F7F86", "#3A5F5A", "#1E3B34"]],
};
function paysage(c, x0, x1, H, cle) {
  const [ciel, monts] = TONS[cle], g = c.createLinearGradient(0, 0, 0, H * .66), ph = { depart: 1.3, arrivee: 4.1, pleine: 2.2 }[cle];
  g.addColorStop(0, ciel[0]); g.addColorStop(1, ciel[1]); c.fillStyle = g; c.fillRect(x0, 0, x1 - x0, H);
  monts.forEach((v, i) => {
    c.fillStyle = v; c.beginPath(); c.moveTo(x0, H);
    for (let x = x0; x <= x1 + 6; x += 6) { const t = x / 300 + i * 2.7 + ph; c.lineTo(x, H * (.52 + i * .1) - (Math.sin(t) * .5 + Math.sin(t * 2.3 + i) * .28 + Math.sin(t * 5.1) * .1 + Math.sin(t * 11.7 + i) * .035) * (70 - i * 7)); }
    c.lineTo(x1 + 6, H); c.fill();
  });
}
// Photo (ou paysage dessiné) entre x0 et x1, sur toute la hauteur. x, y : cadrage de 0 à 1 ; z : zoom
function fond(c, d, cle, x0, x1, nom) {
  const s = d.photos?.[cle], w = x1 - x0, h = d.HF; c.save(); c.beginPath(); c.rect(x0, 0, w, h); c.clip();
  if (s?.img) {
    const iw = s.img.naturalWidth || s.img.width, ih = s.img.naturalHeight || s.img.height, e = Math.max(w / iw, h / ih) * (+s.z || 1);
    c.imageSmoothingQuality = "high"; c.drawImage(s.img, x0 - (iw * e - w) * (s.x ?? .5), -(ih * e - h) * (s.y ?? .5), iw * e, ih * e);
    const ppp = Math.round(25.4 * d.mm / e);
    if (ppp < 100) d.issues.push(`${nom} un peu petite pour ce format : ${ppp} pixels par pouce une fois imprimée. En dessous de 100, elle risque d'être floue : prenez le fichier d'origine ou réduisez son zoom.`);
  } else {
    paysage(c, x0, x1, h, cle); d.issues.push(`${nom} manque : un paysage dessiné prend sa place. Ajoutez-la dans l'onglet Photo.`);
  }
  if (d.mono) { c.globalCompositeOperation = "saturation"; c.fillStyle = "#808080"; c.fillRect(x0, 0, w, h); c.globalCompositeOperation = "source-over"; }
  // le chemin est blanc : un ciel pâle est assombri, juste ce qu'il faut
  const voile = Math.max(.08, Math.min(.66, (clair(c, d.k, x0, 0, w, h * .3) - .42) * 1.35)), g = c.createLinearGradient(0, 0, 0, h * .62), ton = d.mono ? "40,40,40" : "44,68,92";
  g.addColorStop(0, `rgba(${ton},${voile})`); g.addColorStop(.5, `rgba(${ton},${voile * .7})`); g.addColorStop(1, `rgba(${ton},0)`); c.fillStyle = g; c.fillRect(x0, 0, w, h);
  c.fillStyle = "rgba(20,16,10,.1)"; c.fillRect(x0, 0, w, h);
  if (!s?.img && d.aide) {
    const y = h * .5, t = "Votre photo ici"; c.font = `600 22px "Familjen Grotesk"`; const l = c.measureText(t).width, cx = x0 + w * (cle === "depart" ? .4 : cle === "arrivee" ? .6 : .5);
    c.fillStyle = "rgba(20,24,20,.55)"; c.beginPath(); c.rect(cx - l / 2 - 18, y - 27, l + 36, 42); c.fill(); c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(t, cx, y + 2); c.textAlign = "left";
  }
  c.restore();
}
function bas(c, d, y) { const g = c.createLinearGradient(0, y, 0, d.HF); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(.55, "rgba(0,0,0,.5)"); g.addColorStop(1, "rgba(0,0,0,.78)"); c.fillStyle = g; c.fillRect(0, y, d.WF, d.HF - y); }
const trait = (c, line, P, l, fin) => { c.lineCap = c.lineJoin = "round"; for (const [col, w] of [["rgba(20,16,10,.24)", l + 5], ["#fff", l]]) { line(c, P); fin?.(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); } };
const rond = (c, p, r, col = "#fff") => { c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); };
const HALO = "rgba(12,10,8,.5)";

// ================================================================== PARTIR, ARRIVER
export async function partir(c, d, { fit, line, fitTxt, poserNoms, nord }) {
  const { W, H, WF, HF, lg } = d, F = '"Young Serif"', M = 48, D = DIT[d.lang] || DIT.fr;
  const raw = d.samp(0, d.totalKm, .15, 2, 3500).map(p => p.slice(0, 4)), a0 = raw[0], a1 = raw.at(-1);
  // la feuille est partagée en gauche et droite : un chemin couché est tourné pour descendre la feuille (flèche du nord à l'appui)
  const an = d.loop ? 0 : Math.atan2(a1[0] - a0[0], a1[1] - a0[1]), rot = Math.abs(an) > Math.PI / 5 && Math.abs(an) < Math.PI * .8 ? an : 0, cs = Math.cos(rot), sn = Math.sin(rot), R = p => [p[0] * cs - p[1] * sn, p[0] * sn + p[1] * cs];
  const Y1 = lg.y - 92, haut = Y1 - 78, P0 = raw.map(R), f = fit(P0, W * .28, H * .13, W * .44, Math.min(H * .62, haut - 40 - H * .13)), P = P0.map(f);
  // boucle : la moitié du chemin qui va du point le plus haut au point le plus bas sert de limite
  let n = P[0][1] < P.at(-1)[1] ? P : [...P].reverse();
  if (d.loop) { let t = 0, b = 0; P.forEach((p, i) => { if (p[1] < P[t][1]) t = i; if (p[1] > P[b][1]) b = i; }); n = t < b ? P.slice(t, b + 1) : P.slice(b, t + 1).reverse(); }
  const all = [[n[0][0], -2], ...n, [n.at(-1)[0], HF + 2]], xs = all.map(p => p[0]), xg = xs.reduce((a, b) => Math.min(a, b)), xd = xs.reduce((a, b) => Math.max(a, b)), xe = xs.at(-1);
  fond(c, d, "arrivee", Math.max(0, xg - 1), WF, "La photo de l'arrivée");
  c.save(); line(c, [[-2, -2], ...all, [-2, HF + 2]]); c.closePath(); c.clip(); fond(c, d, "depart", 0, Math.min(WF, xd + 1), "La photo du départ"); c.restore();
  bas(c, d, H * .68);   // le trait s'arrête au-dessus des mentions
  trait(c, line, [...all.slice(0, -1), [n.at(-1)[0], H - 6]], 6); if (d.loop) trait(c, line, P, 6);
  // noms : les deux bouts sont écrits en bas
  const pos = s => f(R(d.at(s.km))), der = d.stops.length;
  if (d.many) d.stops.filter(s => s.onMap === false).forEach(s => rond(c, pos(s), 3.5));
  const it = d.shown.filter(s => s.n < der).map(s => ({ s, p: pos(s) })); it.forEach(o => rond(c, o.p, 7));
  rond(c, P[0], 11); rond(c, P.at(-1), 11);
  poserNoms(c, d, it, [...all.filter((_, i) => i % 3 === 0), ...(d.loop ? P.filter((_, i) => i % 3 === 0) : [])], { S: it.length > 11 ? 16 : 18, F, INK: "#fff", halo: HALO, bas: haut, r: 7, gras: 400 });
  if (rot) nord(c, 72, 84, rot, "#fff", F);
  // bas de l'affiche : départ à gauche, arrivée à droite, de part et d'autre du chemin
  const fin = d.stops.at(-1), g = Math.max(150, xe - M - 26), dr = Math.max(150, W - M - xe - 26), leg = k => d.photos?.[k]?.text || legende(k, d, d.photos?.[k]);
  const bloc = (mot, nom, l, x, al, room) => { fitTxt(c, mot, x, Y1, 400, 86, F, "#fff", al, room, 30); fitTxt(c, nom, x, Y1 + 40, 400, 23, F, "#fff", al, room, 11); c.globalAlpha = .88; fitTxt(c, l, x, Y1 + 66, 400, 16, F, "#fff", al, room, 9); c.globalAlpha = 1; };
  bloc(D.a, d.start.name, leg("depart"), M, "left", g); bloc(D.b, fin.name, leg("arrivee"), W - M, "right", dr);
  fitTxt(c, d.title, M, lg.y + lg.h / 2 - 3, 400, 17, F, "#fff", "left", g, 8); fitTxt(c, d.join(d.names, d.dist), M, lg.y + lg.h / 2 + 20, 400, 17, F, "#fff", "left", g, 8);
  return { logo: { blanc: true } };
}

// ================================================================== PLEINE PAGE
export async function pleine(c, d, { fit, line, txt, fitTxt, fitSize, poserNoms, boucler }) {
  const { W, H, WF, lg } = d, F = '"Big Shoulders Display"', M = 60, s = d.photos?.pleine || {}, T1 = (d.rest || d.title).toUpperCase();
  fond(c, d, "pleine", 0, WF, "La photo"); bas(c, d, H * .74);
  // titre sur une ligne, ou deux s'il est long
  const font = z => `800 ${z}px ${F}`, max = W - 2 * M, mots = T1.split(" "); let L = [T1], lm = 0, z = fitSize(c, T1, 104, 24, font, max);
  if (z < 78 && mots.length > 1) for (let i = 1; i < mots.length; i++) { const l = [mots.slice(0, i).join(" "), mots.slice(i).join(" ")], q = Math.min(...l.map(t => fitSize(c, t, 92, 24, font, max))); const larg = Math.max(...l.map(t => { c.font = font(q); return c.measureText(t).width; })); if (L.length === 1 ? q > z * 1.15 : q > z || q === z && larg < lm) { z = q; L = l; lm = larg; } }
  L.forEach((t, i) => txt(c, t, W / 2, 46 + z * .84 + i * z * .98, font(z), "#fff", "center"));
  const yT = 46 + z * .84 + (L.length - 1) * z * .98;
  // pied
  const leg = s.text || legende("pleine", d, s), li = [[d.join(d.rest ? d.ref : "", d.dist, d.dates), 700, 29], [d.names, 700, 26], [leg, 500, 20]].filter(l => l[0]), room = lg.x - M - 30; let y = H - 30;
  for (const [t, w, q] of [...li].reverse()) { fitTxt(c, t, M, y, w, q, F, "#fff", "left", room, 11); y -= q * 1.22; }
  // chemin, nord en haut
  const P0 = d.samp(0, d.totalKm, .08, 3), X = P0.map(p => p[0]), Y = P0.map(p => p[1]), ext = a => a.reduce((m, v) => Math.max(m, v), -9) - a.reduce((m, v) => Math.min(m, v), 9), debout = ext(Y) > ext(X) * .8;
  const y0 = yT + 62, y1 = Math.min(y, lg.y) - 46, h = Math.min((y1 - y0), H * (d.large ? .5 : debout ? .4 : .27)), yy = s.pos === "bas" ? y1 - h : s.pos === "milieu" ? (y0 + y1 - h) / 2 : y0;
  const f = fit(P0, W * .14, yy, W * .72, h), P = P0.map(f), it = [d.zero, d.stops.at(-1)].slice(d.loop ? 1 : 0).map(s => ({ s, p: f(d.at(s.km)) }));
  const ici = s.id && s.show !== false && s.km != null && s.km >= 0 && s.km <= d.totalKm ? f(d.at(s.km)) : null;
  trait(c, line, P, 7, () => { if (d.loop) boucler(c, P); });
  for (const o of it) rond(c, o.p, 10);
  if (ici) { rond(c, ici, 12); rond(c, ici, 8.5, d.mono ? "#333" : "#F0892B"); }
  const noms = poserNoms(c, d, it, P.filter((_, i) => i % 3 === 0), { S: 27, F, INK: "#fff", halo: "rgba(12,10,8,.32)", bas: y1 + 40, r: 10, gras: 700, evite: ici ? [[ici[0] - 14, ici[1] - 14, ici[0] + 14, ici[1] + 14]] : [] });
  // pointillé du point orange vers la photo, sauf s'il devait traverser le chemin ou un nom
  if (ici && !s.pos) {
    const y1 = ici[1] + 14, y2 = Math.max(ici[1] + 90, yy + h + 40), gene = P.some(p => p[1] > ici[1] + 24 && Math.abs(p[0] - ici[0]) < 22) || noms.some(b => b[0] < ici[0] + 12 && b[0] + b[2] > ici[0] - 12 && b[1] + b[3] > ici[1] + 24);
    if (!gene) { c.save(); c.strokeStyle = "#fff"; c.lineWidth = 2; c.lineCap = "round"; c.setLineDash([1, 8]); c.beginPath(); c.moveTo(ici[0], y1); c.lineTo(ici[0], y2); c.stroke(); c.restore(); }
  }
  return { logo: { blanc: true } };
}
