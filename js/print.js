// PDF d'impression : affiche seule, avec fonds perdus, ou posée à taille réelle sur une feuille A.

import { BLEED_MM, MARKS_MM } from "./config.js";

// Série A (ISO 216), en mm, portrait
const SHEETS = [["A6", 105, 148], ["A5", 148, 210], ["A4", 210, 297], ["A3", 297, 420], ["A2", 420, 594], ["A1", 594, 841], ["A0", 841, 1189]];
const MARK_LEN = 5, NEED = BLEED_MM + MARK_LEN;   // place des traits de coupe autour de l'affiche

// Plus petite feuille A qui contient l'affiche (w × h mm) et ses traits de coupe.
// exact : l'affiche est déjà au format A, rien à couper. null : plus grand que A0.
export function sheetFor({ w, h }) {
  if (w > h) { const s = sheetFor({ w: h, h: w }); return s && { ...s, w: s.h, h: s.w }; }   // paysage : feuille couchée
  const same = SHEETS.find(([, W, H]) => W === w && H === h);
  if (same) return { name: same[0], w, h, exact: true };
  const s = SHEETS.find(([, W, H]) => W - w >= 2 * NEED && H - h >= 2 * NEED);
  return s ? { name: s[0], w: s[1], h: s[2], exact: false } : null;
}

// jpg : image de l'affiche ; f : format de l'affiche ; sheet : feuille A (ou null) ;
// bled : image agrandie de BLEED_MM de chaque côté, pour les styles dont la couleur va jusqu'au bord (ou null) ;
// pdf : document déjà commencé, auquel ajouter l'affiche sur une nouvelle page
export function posterPdf(jsPDF, jpg, f, { sheet = null, bleed = false, bled = null, pdf = null } = {}) {
  // Style « Carte » : les bords sont blancs, le blanc autour prolonge exactement l'image (fond perdu).
  const o = bleed ? BLEED_MM + MARKS_MM : 0;
  const W = sheet ? sheet.w : f.w + 2 * o, H = sheet ? sheet.h : f.h + 2 * o;
  const x0 = (W - f.w) / 2, y0 = (H - f.h) / 2;
  const orientation = W > H ? "landscape" : "portrait";
  if (pdf) pdf.addPage([W, H], orientation);
  else pdf = new jsPDF({ orientation, unit: "mm", format: [W, H], compress: true });
  // « taille réelle » proposée par défaut à l'impression (les lecteurs PDF peuvent l'ignorer)
  if (sheet) pdf.viewerPreferences({ PrintScaling: "None" });
  if (bled) pdf.addImage(bled, "JPEG", x0 - BLEED_MM, y0 - BLEED_MM, f.w + 2 * BLEED_MM, f.h + 2 * BLEED_MM, undefined, "NONE");
  else pdf.addImage(jpg, "JPEG", x0, y0, f.w, f.h, undefined, "NONE");
  if (sheet || bleed) {
    // traits de coupe : 5 mm de long, à 3 mm de la coupe (hors du fond perdu)
    pdf.setDrawColor(0); pdf.setLineWidth(0.1);
    for (const [x, sx] of [[x0, -1], [x0 + f.w, 1]]) for (const [y, sy] of [[y0, -1], [y0 + f.h, 1]]) {
      pdf.line(x + sx * BLEED_MM, y, x + sx * NEED, y);
      pdf.line(x, y + sy * BLEED_MM, x, y + sy * NEED);
    }
  }
  if (sheet) {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.setTextColor(110);
    pdf.text(`Imprimer sur ${sheet.name} à 100 %, sans ajuster à la page. Couper aux traits : ${f.label}.`, W / 2, y0 + f.h + 6.5, { align: "center" });
  }
  return pdf;
}
