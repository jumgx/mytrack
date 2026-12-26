// L'aperçu au mur : l'affiche encadrée, à sa taille réelle, dans la photo d'un salon (assets/salon.jpg).
// Toutes les mesures sont en cm, dans le plan du mur ; l'origine est le coin haut gauche de la photo.
import { V } from "./config.js";

const PHOTO = new URL("../assets/salon.jpg" + V, import.meta.url).href;
// Échelle estimée d'après le canapé (environ 2,20 m, un peu en avant du mur) : la photo montre 3,60 m de mur.
const ROOM = { w: 360, sofaTop: 0.48, centre: 0.5 };
const FRAME = 2;            // largeur de la baguette
const EYE = 52;             // centre de l'affiche au-dessus du dossier, tant que la place suffit
const GAP = 18;             // écart minimal entre le cadre et le dossier
const AIR = 9;              // mur visible au-dessus du cadre
const STILL = 12;           // haut de la vue quand tout tient

let photo = null;
export function loadSalon() {
  photo ||= new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = PHOTO; }).catch(e => { photo = null; throw e; });
  return photo;
}

// Partie de la pièce à montrer pour une affiche de w × h cm dans une vue de proportions « ratio » (largeur / hauteur).
// Sur un écran étroit, on se rapproche ; pour une très grande affiche, le mur est prolongé vers le haut (y négatif).
function frameView({ w, h, frame, ratio, roomH }) {
  const e = frame ? FRAME : 0, sofa = roomH * ROOM.sofaTop, cx = ROOM.w * ROOM.centre;
  const bottom = sofa - Math.max(GAP + e, EYE - h / 2), top = bottom - h;
  const need = { top: top - e - AIR, w: w + 2 * e + 2 * AIR };
  const minH = sofa + 45 - Math.min(need.top, sofa - 100);
  let vh = Math.max(Math.min(roomH, ROOM.w / ratio), minH), vw = vh * ratio;
  if (vw < need.w) { vw = need.w; vh = vw / ratio; }
  if (vw > ROOM.w) vw = ROOM.w;                       // vue très large : l'image est moins large que l'écran
  const y = Math.min(need.top, STILL, roomH - vh);   // même cadrage d'une taille à l'autre, pour comparer
  return { x: Math.max(0, Math.min(ROOM.w - vw, cx - vw / 2)), y, w: vw, h: vh, poster: { x: cx - w / 2, y: top, w, h } };
}

// Réduction par moitiés : une affiche ramenée d'un coup à quelques dizaines de pixels scintille
function shrink(src, w) {
  let s = src;
  while (s.width > 2 * w) {
    const c = document.createElement("canvas"); c.width = Math.ceil(s.width / 2); c.height = Math.ceil(s.height / 2);
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(s, 0, 0, c.width, c.height); s = c;
  }
  return s;
}

const WOOD = {   // teintes de la baguette : haut, droite, bas, gauche (la lumière vient de la gauche)
  noir:  ["#2b2a29", "#161616", "#1b1b1b", "#353432"],
  bois:  ["#c39a6b", "#94704a", "#a57e55", "#cfa779"],
  blanc: ["#f7f4ee", "#d9d4ca", "#e4dfd6", "#fdfbf7"],
};

// canvas : dimensionné ici, « width » px de large au plus. size : { w, h } en cm. frame : noir | bois | blanc | aucun
export function drawSalon(canvas, { room, poster, size, frame, width, height }) {
  const roomH = room ? ROOM.w * room.naturalHeight / room.naturalWidth : 240, framed = frame !== "aucun";
  const v = frameView({ ...size, frame: framed, ratio: width / height, roomH });
  const S = height / v.h, X = x => (x - v.x) * S, Y = y => (y - v.y) * S;
  canvas.width = Math.round(v.w * S); canvas.height = Math.round(height);
  const c = canvas.getContext("2d"); c.imageSmoothingQuality = "high";
  if (room) {
    // mur prolongé : le haut de la photo en miroir, sans couture visible
    if (v.y < 0) { c.save(); c.translate(X(0), Y(0)); c.scale(1, -1); c.drawImage(room, 0, 0, ROOM.w * S, roomH * S); c.restore(); }
    c.drawImage(room, X(0), Y(0), ROOM.w * S, roomH * S);
  } else { c.fillStyle = "#d9d0c4"; c.fillRect(0, 0, canvas.width, canvas.height); }

  const p = v.poster, e = framed ? FRAME : 0;
  const x = X(p.x), y = Y(p.y), w = p.w * S, h = p.h * S, b = e * S, ox = x - b, oy = y - b, ow = w + 2 * b, oh = h + 2 * b;
  // ombres sur le mur : une large et douce vers la droite, une fine au contact
  for (const [a, blur, dx, dy] of framed ? [[.26, 9, 3.5, 4], [.38, 1.6, .7, .9]] : [[.16, 2.5, .8, 1], [.3, .5, .15, .25]]) {
    c.save(); c.shadowColor = `rgba(62,48,34,${a})`; c.shadowBlur = blur * S; c.shadowOffsetX = dx * S; c.shadowOffsetY = dy * S;
    c.fillStyle = "#777"; c.fillRect(ox, oy, ow, oh); c.restore();
  }
  c.drawImage(shrink(poster, w), x, y, w, h);
  // lumière de la pièce sur le papier : chaude, plus faible à droite
  const quad = (P, fill) => { c.fillStyle = fill; c.beginPath(); P.forEach(([a, d], i) => i ? c.lineTo(a, d) : c.moveTo(a, d)); c.closePath(); c.fill(); };
  c.save(); c.globalCompositeOperation = "multiply";
  const light = c.createLinearGradient(x, y, x + w, y + h * .4); light.addColorStop(0, "#fbf6ee"); light.addColorStop(1, "#e9e1d5");
  c.fillStyle = light; c.fillRect(x, y, w, h); c.restore();
  if (!framed) return v;
  // ombre de la baguette sur l'affiche, puis léger reflet du verre
  const d = 1.1 * S;
  for (const [x1, y1, rw, rh, a] of [[x + d, y, d, h, .3], [x, y + d, w, d, .24]]) {
    const vert = rh !== d, g = vert ? c.createLinearGradient(x, 0, x + d, 0) : c.createLinearGradient(0, y, 0, y + d);
    g.addColorStop(0, `rgba(30,22,14,${a})`); g.addColorStop(1, "rgba(30,22,14,0)"); c.fillStyle = g; c.fillRect(x, y, vert ? rw : w, vert ? h : rh);
  }
  const shine = c.createLinearGradient(x, y, x + w, y + h);
  for (const [t, a] of [[0, .1], [.3, .04], [.301, 0], [1, 0]]) shine.addColorStop(t, `rgba(255,255,255,${a})`);
  c.fillStyle = shine; c.fillRect(x, y, w, h);
  // baguette : quatre côtés coupés d'onglet
  const [T, R, B, L] = WOOD[frame], x2 = x + w, y2 = y + h, ox2 = ox + ow, oy2 = oy + oh;
  quad([[ox, oy], [ox, oy2], [x, y2], [x, y]], L); quad([[ox2, oy], [ox2, oy2], [x2, y2], [x2, y]], R);
  quad([[ox, oy], [ox2, oy], [x2, y], [x, y]], T); quad([[ox, oy2], [ox2, oy2], [x2, y2], [x, y2]], B);
  c.lineWidth = Math.max(.6, .12 * S);
  c.strokeStyle = frame === "noir" ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.45)"; c.beginPath(); c.moveTo(ox, oy2); c.lineTo(ox, oy); c.lineTo(ox2, oy); c.stroke();
  c.strokeStyle = "rgba(40,28,16,.35)"; c.strokeRect(x, y, w, h);
  return v;
}
