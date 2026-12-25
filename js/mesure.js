// Google Analytics, seulement après accord. Tant que la personne n'a pas cliqué sur « Accepter », rien n'est demandé à
// Google et aucun cookie n'est posé. « Refuser » a le même poids ; ne pas répondre vaut refus.
// Ce fichier n'importe rien : les pages sans application (chemins, mentions légales, confidentialité) l'utilisent aussi.
// Tout nouveau renseignement envoyé d'ici doit être ajouté à confidentialite.html.

const ID = "G-0PWLM9NLFZ";                       // identifiant de mesure du projet Firebase mytrack-3c062
const SITES = ["mytrackeditions.com"];           // ni la préprod, ni l'ancienne adresse, ni les essais en local
const KEY = "mytrack:mesure";                    // { ok: true|false, t: date du choix }
const MUTE = "mytrack:ne-pas-compter";           // appareils de la propriétaire (page #compteurs, js/compteurs.js)
const KEEP = 180 * 864e5;                        // 6 mois, durée conseillée par la CNIL pour garder un choix
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };

const live = SITES.includes(location.hostname) && !get(MUTE);
let on = false, loaded = false, last = null, asked = null;

function choice() {
  try { const c = JSON.parse(get(KEY)); return c && Date.now() - c.t < KEEP ? c.ok : null; } catch { return null; }
}
function gtag() { window.dataLayer.push(arguments); }

// Arrivée depuis une affiche partagée : lien « #s=… » ou adresse du message (?de=message). Lu une fois, car l'application change ensuite l'adresse.
const SHARED = /^#[sp]=/.test(location.hash) ? "lien" : new URLSearchParams(location.search).get("de") === "message" ? "message" : "";
// Adresse envoyée : jamais ce qui suit « # » (un lien de partage y ouvre l'affiche) ni les paramètres, sauf ceux de campagne.
function address(screen) {
  const utm = [...new URLSearchParams(location.search)].filter(([k]) => /^utm_(source|medium|campaign|content|term)$/.test(k));
  if (!utm.length && SHARED) utm.push(["utm_source", "partage"], ["utm_medium", SHARED], ["utm_campaign", "affiche"]);
  return location.origin + location.pathname + (screen && screen !== "accueil" ? screen : "") + (utm.length ? "?" + new URLSearchParams(utm) : "");
}

function start() {
  on = true; window["ga-disable-" + ID] = false;
  if (!loaded) {
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    gtag("set", { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: KEEP / 1000, page_location: address(last?.screen), page_title: last?.title || document.title });
    gtag("js", new Date());
    gtag("config", ID);   // réglages dans « set » : ceux mis ici sont ignorés (vérifié le 24/12/2026)
    const s = document.createElement("script");
    s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
    document.head.append(s);
  }
  if (last) sendPage();
}
function stop() {
  on = false; window["ga-disable-" + ID] = true;
  const host = location.hostname;
  for (const c of document.cookie.split("; ")) {
    const name = c.split("=")[0];
    if (/^_ga(_|$)/.test(name)) for (const d of ["", `;domain=${host}`, `;domain=.${host}`]) document.cookie = `${name}=;path=/;max-age=0${d}`;
  }
}

function sendPage() {
  const page = { page_location: address(last.screen), page_title: last.title };
  gtag("set", page); gtag("event", "page_view", page);
}
// Écran affiché. L'application n'a qu'une page : elle annonce chaque écran.
export function trackScreen(screen, title) {
  if (last?.screen === screen) return;
  last = { screen, title: title || document.title };
  if (on) sendPage();
}
export function track(event, params) { if (on) gtag("event", event, params); }

// ---------------------------------------------------------------- bandeau
function ask(from) {
  if (asked) { asked.querySelector("button").focus(); return; }
  const now = choice(), b = document.createElement("section");
  b.className = "cookies"; b.setAttribute("aria-label", "Cookies de mesure d'audience");
  b.innerHTML = `<p><b>Des cookies pour mesurer l'audience&nbsp;?</b> Avec votre accord, Google Analytics nous aide à savoir quelles pages et quels styles servent. Google reçoit ces données. Si vous refusez, le site marche pareil. <a href="confidentialite.html#cookies">En savoir plus</a></p>
    ${now === null ? "" : `<p class="now">Votre choix actuel&nbsp;: ${now ? "accepté" : "refusé"}.</p>`}
    <div><button type="button" data-ok="0">Refuser</button><button type="button" data-ok="1">Accepter</button></div>`;
  for (const x of b.querySelectorAll("button")) x.addEventListener("click", () => {
    const ok = x.dataset.ok === "1";
    try { localStorage.setItem(KEY, JSON.stringify({ ok, t: Date.now() })); } catch { /* mémoire désactivée : la question reviendra */ }
    b.remove(); asked = null; from?.focus();
    if (ok !== on) ok ? start() : stop();
  });
  asked = b; document.body.append(b);
  if (from) b.querySelector("button").focus();
}

if (live) {
  // Une page simple s'annonce elle-même ; l'application (index.html) appelle trackScreen.
  if (!document.getElementById("accueil")) last = { screen: "", title: document.title };
  const c = choice();
  if (c) start(); else stop();
  if (c === null) ask();
  for (const x of document.querySelectorAll("[data-cookies]")) { x.hidden = false; x.addEventListener("click", () => ask(x)); }
}
