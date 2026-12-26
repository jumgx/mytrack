// Polices des affiches (Google Fonts), chargées seulement quand une affiche en a besoin : chaque feuille n'est demandée qu'une fois.
// Celles du site (Inter, Montserrat) sont dans assets/polices/ et déclarées dans css/app.css.
const sheets = new Map();
function loadSheet(href) {
  if (!sheets.has(href)) sheets.set(href, new Promise(res => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href;
    l.onload = () => res(); l.onerror = () => { sheets.delete(href); l.remove(); res(); };   // hors ligne : police de secours, nouvel essai au prochain dessin
    document.head.appendChild(l);
  }));
  return sheets.get(href);
}
// `sample` : texte de l'affiche ; toutes les lettres accentuées utiles sont chargées
export async function loadFonts(href, fonts, sample) {
  await loadSheet(href);
  await Promise.all(fonts.map(f => document.fonts.load(f, sample).catch(() => null)));
}
