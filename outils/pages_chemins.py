#!/usr/bin/env python3
"""Écrit les pages « affiche-….html » (une par grand chemin), lisibles sans JavaScript par les moteurs et les IA.
Depuis la racine du dépôt : python3 outils/pages_chemins.py
Les étapes et les km sont ceux des affiches d'exemple (exemples/). Adresse officielle : SITE, vide tant que le .com ne répond pas."""
import html, os, re
SITE = "https://mytrackeditions.com/"
# Les avis publiés (js/avis-publies.js) sont ajoutés à la lecture : ceux du chemin d'abord, reconnus par la clé `key`.
V = re.search(r"css/app\.css\?v=(\d+)", open("index.html", encoding="utf-8").read()).group(1)
# Les styles et leur nombre viennent de js/config.js : un style ajouté là-bas arrive partout ici, sans rien écrire à la main.
STYLES = dict(re.findall(r'^  (\w+):\s+\{ label: "([^"]+)"', open("js/config.js", encoding="utf-8").read().split("export const STYLES = {")[1].split("\n};")[0], re.M))
N = len(STYLES)
LETTRES = dict(enumerate("dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt".split(), 10)).get(N, str(N))
PAGES = [
 dict(file="affiche-chemin-de-stevenson.html", key="gr70", img="gr70-stevenson", hero="frontiere", nom="chemin de Stevenson", court="Chemin de Stevenson",
  title="Affiche du chemin de Stevenson à personnaliser",
  desc="Créez l'affiche de votre chemin de Stevenson : vos étapes, vos dates, vos prénoms. Exemple en 12 jours et 228 km, du Monastier à Saint-Jean-du-Gard. Gratuit, à imprimer.",
  lead="Vos étapes entre le Velay et les Cévennes, avec vos dates et vos prénoms (celui de l'âne aussi). Vous téléchargez le fichier et vous l'imprimez où vous voulez.",
  start="Le Monastier-sur-Gazeille", total="228 km en 12 jours",
  intro="Cet exemple suit le trajet du livre : Robert Louis Stevenson part du Monastier-sur-Gazeille en 1878 avec l'ânesse Modestine et s'arrête à Saint-Jean-du-Gard.",
  stages=[("Le Bouchet-Saint-Nicolas","23,6"),("Pradelles","21,1"),("Cheylard-l'Évêque","23,0"),("Laveyrune","13,9"),("La Bastide","13,9"),("Chasseradès","11,4"),("Le Bleymard","17,7"),("Le Pont-de-Montvert","19,5"),("Cocurès","23,0"),("Saint-Julien-d'Arpaon","15,7"),("Saint-Germain-de-Calberte","22,8"),("Saint-Jean-du-Gard","22,3")],
  faq=[("Je suis parti du Puy ou arrivé à Alès, ça marche ?","Oui. L'itinéraire balisé complet va du Puy-en-Velay à Alès, soit 272 km selon <a href=\"https://www.chemin-stevenson.org/\" rel=\"noopener\">l'association Sur le chemin de Robert Louis Stevenson</a>. Vous saisissez votre départ et votre arrivée, et l'affiche ne montre que la partie parcourue."),
       ("Mes étapes ne sont pas celles de l'exemple.","Le site propose un découpage en journées à partir de vos dates. Vous changez ensuite chaque village, vous ajoutez un jour de repos ou vous collez votre liste depuis Excel."),
       ("Peut-on mettre une citation de Stevenson ?","Oui. Quand le site reconnaît ce chemin, il propose des citations, par exemple un extrait de <i>Travels with a Donkey in the Cévennes</i> (1879). Vous pouvez aussi écrire votre propre phrase.")]),
 dict(file="affiche-chemin-de-compostelle.html", key="gr65", img="gr65-compostelle", hero="recit", nom="chemin de Compostelle", court="Chemin de Compostelle",
  title="Affiche du chemin de Compostelle à personnaliser",
  desc="Créez l'affiche de votre chemin de Compostelle, en entier ou par tronçon : étapes, dates, prénoms. Exemple du Puy-en-Velay à Conques, 206 km en 10 jours. Gratuit, à imprimer.",
  lead="Une semaine jusqu'à Conques ou plusieurs mois jusqu'à Saint-Jacques : l'affiche reprend la partie que vous avez marchée, étape par étape.",
  start="Le Puy-en-Velay", total="206 km en 10 jours",
  intro="Cet exemple couvre le début de la voie du Puy, de la cathédrale du Puy-en-Velay jusqu'à l'abbatiale de Conques, en passant par la Margeride et l'Aubrac.",
  stages=[("Saint-Privat-d'Allier","23,6"),("Saugues","19,8"),("Chanaleilles","14,1"),("Saint-Alban-sur-Limagnole","18,5"),("La Chaze-de-Peyre","20,1"),("Nasbinals","21,0"),("Saint-Chély-d'Aubrac","16,5"),("Espalion","24,8"),("Golinhac","26,9"),("Conques","20,9")],
  faq=[("Je marche une semaine par an. Puis-je faire une seule affiche ?","Oui, avec vos traces GPX : vous déposez les fichiers de chaque année et le site les met bout à bout. Sans GPX, vous pouvez faire une affiche par tronçon, avec son départ et son arrivée."),
       ("Le site connaît-il les chemins espagnols ?","Il relie la voie du Puy au Camino Francés à Saint-Jean-Pied-de-Port, et connaît aussi le Camino del Norte depuis Irun. Un trajet du Puy à Santiago tient donc sur une seule affiche."),
       ("Avec plus de trente étapes, l'affiche reste-t-elle lisible ?","Au-delà d'une douzaine d'étapes, le site n'écrit que les noms des principales et marque les autres d'un point. Vous choisissez ensuite celles à afficher."),
       ("Peut-on ajouter la coquille ?","Oui. La coquille est proposée d'office sur les chemins de Compostelle. Vous pouvez la remplacer ou la retirer.")]),
 dict(file="affiche-tour-du-mont-blanc.html", key="tmb", img="tmb-mont-blanc", hero="horizons", nom="Tour du Mont-Blanc", court="Tour du Mont-Blanc",
  title="Affiche du Tour du Mont-Blanc à personnaliser",
  desc="Créez l'affiche de votre Tour du Mont-Blanc, à pied ou en trail : étapes, dates, prénoms et relief. Exemple au départ des Houches, 166 km en 10 jours. Gratuit, à imprimer.",
  lead="La boucle, les villages des trois pays et le relief de chaque journée. L'affiche se règle avec vos dates et vos prénoms, puis vous l'imprimez.",
  start="Les Houches", total="166 km en 10 jours",
  intro="Cet exemple part des Houches et tourne par le sud : les Contamines, le val Veny, Courmayeur, puis le val Ferret suisse et Champex. Il s'arrête parfois dans un hameau, là où beaucoup de marcheurs dorment en refuge.",
  stages=[("Les Contamines-Montjoie","17,1"),("Les Chapieux","18,8"),("Lex Blanche","14,0"),("Courmayeur","15,9"),("Lavachey","11,2"),("La Fouly","20,4"),("Champex-Lac","14,9"),("Trient","16,0"),("Tré-le-Champ","13,6"),("Les Houches","24,0")],
  faq=[("Pourquoi 166 km et pas 170 ?","L'office de tourisme et les guides arrondissent souvent <a href=\"https://www.montourdumontblanc.com/\" rel=\"noopener\">à 170 km environ</a>. Le chiffre de l'exemple est mesuré sur le tracé d'OpenStreetMap, sans les variantes. Vous pouvez le corriger sur l'affiche."),
       ("J'ai dormi en refuge ou pris une variante.","Tapez le nom du refuge ou du col : le site le cherche dans OpenStreetMap le long du chemin. Pour une variante, importez plutôt la trace GPX de votre montre, car l'affiche suivra alors votre parcours réel."),
       ("Je l'ai fait en courant.","Importez votre trace GPX. Le tracé, la distance et le relief viennent de votre fichier. Il n'y a pas encore de champ pour le temps ou le dossard, mais vous pouvez les écrire dans le sous-titre.")]),
]
e = html.escape
def page(p):
    def im(s):   # « carte » est l'image principale de l'exemple ; une image qui manque arrête tout
        f = f"exemples/{p['img']}.jpg" if s == "carte" else f"exemples/styles/{p['img']}-{s}.jpg"
        assert os.path.exists(f), f
        return f"{f}?v={V}"
    go = f"./#essayer-{p['key']}"
    url = SITE + p["file"]
    head = f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">\n<script>if (location.hostname === "jumgx.github.io") location.replace("{url}");</script>\n' if SITE else ""
    base = SITE or "https://jumgx.github.io/mytrack/"
    rows = "".join(f"<tr><td>{i}</td><td>{e(n, False)}</td><td>{k} km</td></tr>" for i, (n, k) in enumerate(p["stages"], 1))
    cards = "".join(f'<figure><img src="{im(s)}" alt="Affiche {e(p["court"])}, style {STYLES[s]}" width="560" height="747" loading="lazy" decoding="async"><figcaption>{STYLES[s]}</figcaption></figure>' for s in STYLES)
    faq = "".join(f"<h3>{q}</h3><p>{a}</p>" for q, a in p["faq"])
    others = " · ".join(f'<a href="{o["file"]}">{o["court"]}</a>' for o in PAGES if o is not p)
    out = f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{p['title']} · MY TRACK Editions</title>
<meta name="description" content="{e(p['desc'])}">
{head}<meta property="og:type" content="website">
<meta property="og:site_name" content="MY TRACK Editions">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="{p['title']}">
<meta property="og:description" content="{e(p['lead'])}">
<meta property="og:image" content="{base}assets/partage-logo.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#f6f5f1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/app.css?v={V}">
<link rel="stylesheet" href="css/chemins.css?v={V}">
<link rel="stylesheet" href="css/avis.css?v={V}">
<script type="importmap">{{ "imports": {{ "./js/firebase-config.js": "./js/firebase-config.js?v={V}" }} }}</script>
</head>
<body>
<!-- page écrite par outils/pages_chemins.py : modifier le script, pas ce fichier -->
<nav class="bar">
  <a class="brand" href="./"><img src="assets/logo-horizontal.svg" alt="MY TRACK Editions, accueil" width="275" height="80"></a>
  <div class="bar-links"><a href="./">Créer mon affiche ›</a></div>
</nav>
<main class="ch">
<header class="ch-hero">
  <div>
    <h1>L'affiche de votre {p['nom']}</h1>
    <p class="ch-lead">{p['lead']}</p>
    <a class="h-cta" href="{go}">Créer mon affiche</a>
    <p class="muted small">Gratuit en version Beta, sans compte. Fichier PDF, JPG ou PNG, de la carte postale au 50 × 70 cm et plus.</p>
  </div>
  <img src="{im(p['hero'])}" alt="Affiche {e(p['court'])}, style {STYLES[p['hero']]}" width="560" height="747" fetchpriority="high">
</header>
<section>
  <h2>Les étapes de l'exemple</h2>
  <p>{p['intro']}</p>
  <table><caption>Départ : {p['start']}. Total : {p['total']}.</caption><thead><tr><th scope="col">Jour</th><th scope="col">Arrivée</th><th scope="col">Distance</th></tr></thead><tbody>{rows}</tbody></table>
  <p class="muted small">Distances calculées par le site sur le tracé d'OpenStreetMap (© contributeurs OpenStreetMap). Les marcheurs et les dates des affiches d'exemple sont fictifs. Cette liste sert à montrer une affiche, pas à préparer une randonnée.</p>
</section>
<section>
  <h2>Le même chemin, en {N} styles</h2>
  <div class="ch-grid">{cards}<a class="ch-mine" href="{go}"><b>Et le vôtre ?</b><span>Créer mon affiche</span></a></div>
  <p>Vous pouvez changer de style à tout moment, avec les couleurs, le format et les textes.</p>
</section>
<section data-avis="{p['key']}" hidden></section>
<section class="ch-faq">
  <h2>Questions sur cette affiche</h2>
  {faq}
</section>
<section class="ch-end">
  <a class="h-cta" href="{go}">Créer mon affiche</a>
  <p>Autres chemins : {others} · <a href="./">le vôtre</a></p>
</section>
</main>
<p class="foot"><a href="./">Accueil</a> · <a href="contact.html">Votre avis</a> · <a href="mentions-legales.html">Mentions légales</a> · <a href="confidentialite.html">Confidentialité</a> · <button type="button" class="foot-b" data-cookies hidden>Gérer les cookies</button></p>
<script type="module" src="js/mesure.js?v={V}"></script>
<script type="module" src="js/avis-publies.js?v={V}"></script>
</body>
</html>
"""
    # espaces insécables devant la ponctuation double, dans le texte seulement
    h, b = out.split("<body>")
    b = re.sub(r"(>[^<]*)", lambda m: re.sub(r" ([?:;!»])", "\u00a0\\1", m.group(1)), b)
    open(p["file"], "w", encoding="utf-8").write(h + "<body>" + b)
for p in PAGES:
    km = sum(float(k.replace(",", ".")) for _, k in p["stages"])
    assert abs(km - int(p["total"].split()[0])) < 1, (p["file"], km)
    page(p); print(p["file"], round(km, 1), "km, titre", len(p["title"]) + 20, "car., description", len(p["desc"]))
# le nombre écrit en lettres sur l'accueil (index.html) suit aussi
s = open("index.html", encoding="utf-8").read()
s, n = re.subn(r"(<span data-nb-styles>)[^<]*(</span>)", rf"\g<1>{LETTRES}\g<2>", s)
assert n == 4, n
open("index.html", "w", encoding="utf-8").write(s)
print(N, "styles")
