#!/usr/bin/env python3
"""Écrit les pages « affiche-….html » (une par grand chemin, une pour les traces GPX) et « a-propos.html », lisibles sans JavaScript par les moteurs et les IA.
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
 dict(file="affiche-chemin-de-stevenson.html", key="gr70", img="gr70-stevenson", hero="frontiere", nom="GR 70, chemin de Stevenson", court="GR 70 · Chemin de Stevenson",
  title="Affiche du chemin de Stevenson à personnaliser",
  desc="Créez l'affiche de votre chemin de Stevenson : vos étapes, vos dates, vos prénoms. Exemple en 12 jours et 228 km, du Monastier à Saint-Jean-du-Gard. À imprimer.",
  lead="Vos étapes entre le Velay et les Cévennes, avec vos dates et vos prénoms (celui de l'âne aussi). Vous téléchargez le fichier et vous l'imprimez où vous voulez.",
  start="Le Monastier-sur-Gazeille", total="228 km en 12 jours",
  intro="Cet exemple suit le GR 70 sur le trajet du livre : Robert Louis Stevenson part du Monastier-sur-Gazeille en 1878 avec l'ânesse Modestine et s'arrête à Saint-Jean-du-Gard.",
  stages=[("Le Bouchet-Saint-Nicolas","23,6"),("Pradelles","21,1"),("Cheylard-l'Évêque","23,0"),("Laveyrune","13,9"),("La Bastide","13,9"),("Chasseradès","11,4"),("Le Bleymard","17,7"),("Le Pont-de-Montvert","19,5"),("Cocurès","23,0"),("Saint-Julien-d'Arpaon","15,7"),("Saint-Germain-de-Calberte","22,8"),("Saint-Jean-du-Gard","22,3")],
  faq=[("Je suis parti du Puy ou arrivé à Alès, ça marche ?","Oui. L'itinéraire balisé complet va du Puy-en-Velay à Alès, soit 272 km selon <a href=\"https://www.chemin-stevenson.org/\" rel=\"noopener\">l'association Sur le chemin de Robert Louis Stevenson</a>. Vous saisissez votre départ et votre arrivée, et l'affiche ne montre que la partie parcourue."),
       ("Mes étapes ne sont pas celles de l'exemple.","Le site propose un découpage en journées à partir de vos dates. Vous changez ensuite chaque village, vous ajoutez un jour de repos ou vous collez votre liste depuis Excel."),
       ("Peut-on mettre une citation de Stevenson ?","Oui. Quand le site reconnaît ce chemin, il propose des citations, par exemple un extrait de <i>Travels with a Donkey in the Cévennes</i> (1879). Vous pouvez aussi écrire votre propre phrase.")]),
 dict(file="affiche-chemin-de-compostelle.html", key="gr65", img="gr65-compostelle", hero="recit", nom="chemin de Compostelle", court="Chemin de Compostelle",
  title="Affiche du chemin de Compostelle à personnaliser",
  desc="Créez l'affiche de votre chemin de Compostelle, en entier ou par tronçon : étapes, dates, prénoms. Exemple du Puy-en-Velay à Conques, 206 km en 10 jours. À garder ou à offrir.",
  lead="Une semaine jusqu'à Conques ou plusieurs mois jusqu'à Saint-Jacques : l'affiche reprend la partie que vous avez marchée, étape par étape.",
  start="Le Puy-en-Velay", total="206 km en 10 jours",
  cadeau="""<section id="cadeau">
  <h2>Un cadeau pour un pèlerin de Compostelle</h2>
  <p>Avant le départ, beaucoup de pèlerins surveillent le poids de leur sac. Au retour, c'est différent : une affiche de son chemin trouve sa place au mur. Pour la préparer sans lui en parler, il vous faut :</p>
  <ul class="ch-steps"><li>sa ville de départ et sa ville d'arrivée ;</li><li>ses dates, même approximatives ;</li><li>son prénom, et ceux des personnes qui ont marché avec lui.</li></ul>
  <p>Le site propose un découpage en étapes. S'il vous a envoyé des photos ou des messages en route, ils vous aideront à corriger les villages où il a dormi. Vous pouvez aussi ajouter une phrase ou une photo.</p>
  <p>Vous recevez un fichier à faire imprimer : comptez le délai de l'imprimeur, et celui du cadre.</p>
</section>""",
  intro="Cet exemple couvre le début du GR 65, la voie du Puy, de la cathédrale du Puy-en-Velay jusqu'à l'abbatiale de Conques, en passant par la Margeride et l'Aubrac.",
  stages=[("Saint-Privat-d'Allier","23,6"),("Saugues","19,8"),("Chanaleilles","14,1"),("Saint-Alban-sur-Limagnole","18,5"),("La Chaze-de-Peyre","20,1"),("Nasbinals","21,0"),("Saint-Chély-d'Aubrac","16,5"),("Espalion","24,8"),("Golinhac","26,9"),("Conques","20,9")],
  faq=[("Je marche une semaine par an. Puis-je faire une seule affiche ?","Oui, avec vos traces GPX : vous déposez les fichiers de chaque année et le site les met bout à bout. Sans GPX, vous pouvez faire une affiche par tronçon, avec son départ et son arrivée."),
       ("Le site connaît-il les chemins espagnols ?","Il relie la voie du Puy au Camino Francés à Saint-Jean-Pied-de-Port, et connaît aussi le Camino del Norte depuis Irun. Un trajet du Puy à Santiago tient donc sur une seule affiche."),
       ("Avec plus de trente étapes, l'affiche reste-t-elle lisible ?","Au-delà d'une douzaine d'étapes, le site n'écrit que les noms des principales et marque les autres d'un point. Vous choisissez ensuite celles à afficher."),
       ("Peut-on ajouter la coquille ?","Oui. La coquille est proposée d'office sur les chemins de Compostelle. Vous pouvez la remplacer ou la retirer.")]),
 dict(file="affiche-tour-du-mont-blanc.html", key="tmb", img="tmb-mont-blanc", hero="horizons", nom="Tour du Mont-Blanc", court="Tour du Mont-Blanc",
  title="Affiche du Tour du Mont-Blanc à personnaliser",
  desc="Créez l'affiche de votre Tour du Mont-Blanc, à pied ou en trail : étapes, dates, prénoms et relief. Exemple au départ des Houches, 166 km en 10 jours. À imprimer.",
  lead="La boucle, les villages des trois pays et le relief de chaque journée. L'affiche se règle avec vos dates et vos prénoms, puis vous l'imprimez.",
  start="Les Houches", total="166 km en 10 jours",
  intro="Cet exemple part des Houches et tourne par le sud : les Contamines, le val Veny, Courmayeur, puis le val Ferret suisse et Champex. Il s'arrête parfois dans un hameau, là où beaucoup de marcheurs dorment en refuge.",
  stages=[("Les Contamines-Montjoie","17,1"),("Les Chapieux","18,8"),("Lex Blanche","14,0"),("Courmayeur","15,9"),("Lavachey","11,2"),("La Fouly","20,4"),("Champex-Lac","14,9"),("Trient","16,0"),("Tré-le-Champ","13,6"),("Les Houches","24,0")],
  faq=[("Pourquoi 166 km et pas 170 ?","L'office de tourisme et les guides arrondissent souvent <a href=\"https://www.montourdumontblanc.com/\" rel=\"noopener\">à 170 km environ</a>. Le chiffre de l'exemple est mesuré sur le tracé d'OpenStreetMap, sans les variantes. Vous pouvez le corriger sur l'affiche."),
       ("J'ai dormi en refuge ou pris une variante.","Tapez le nom du refuge ou du col : le site le cherche dans OpenStreetMap le long du chemin. Pour une variante, importez plutôt la trace GPX de votre montre, car l'affiche suivra alors votre parcours réel."),
       ("Je l'ai fait en courant.","Importez votre trace GPX. Le tracé, la distance et le relief viennent de votre fichier. Il n'y a pas encore de champ pour le temps ou le dossard, mais vous pouvez les écrire dans le sous-titre.")]),
]
e = html.escape
PRIX = ("Combien ça coûte ?", "Aucun paiement n'est demandé pendant la version Beta. L'impression se règle à part, chez l'imprimeur de votre choix.")
def questions(faq): return "".join(f"<h3>{q}</h3><p>{a}</p>" for q, a in faq)
# Gabarit commun : en-tête, pied et mesures. `avis` ajoute les avis publiés.
def ecrire(file, title, desc, lead, body, avis=True, cta="./", css=""):
    url = SITE + file
    head = f'<link rel="canonical" href="{url}">\n<meta property="og:url" content="{url}">\n<script>if (location.hostname === "jumgx.github.io") location.replace("{url}");</script>\n' if SITE else ""
    base = SITE or "https://jumgx.github.io/mytrack/"
    out = f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · MY TRACK Editions</title>
<meta name="description" content="{e(desc)}">
{head}<meta property="og:type" content="website">
<meta property="og:site_name" content="MY TRACK Editions">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{e(lead)}">
<meta property="og:image" content="{base}assets/partage-affiches.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#f6f5f1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/app.css?v={V}">
<link rel="stylesheet" href="css/chemins.css?v={V}">
{css}""" + (f"""<link rel="stylesheet" href="css/avis.css?v={V}">
<script type="importmap">{{ "imports": {{ "./js/firebase-config.js": "./js/firebase-config.js?v={V}" }} }}</script>
""" if avis else "") + f"""</head>
<body>
<!-- page écrite par outils/pages_chemins.py : modifier le script, pas ce fichier -->
<nav class="bar">
  <a class="brand" href="./"><img src="assets/logo-horizontal.svg" alt="MY TRACK Editions, accueil" width="275" height="80"></a>
  <div class="bar-links"><a href="{cta}">Créer mon affiche ›</a></div>
</nav>
<main class="{"ch ap" if css else "ch"}">
{body}
</main>
<p class="foot"><a href="./">Accueil</a> · <a href="a-propos.html">À propos</a> · <a href="contact.html">Votre avis</a> · <a href="mentions-legales.html">Mentions légales</a> · <a href="confidentialite.html">Confidentialité</a> · <button type="button" class="foot-b" data-cookies hidden>Gérer les cookies</button></p>
<script type="module" src="js/mesure.js?v={V}"></script>
""" + (f'<script type="module" src="js/avis-publies.js?v={V}"></script>\n' if avis else "") + """</body>
</html>
"""
    # espaces insécables devant la ponctuation double, dans le texte seulement
    h, b = out.split("<body>")
    b = re.sub(r"(>[^<]*)", lambda m: re.sub(r" ([?:;!»])", "\u00a0\\1", m.group(1)), b)
    open(file, "w", encoding="utf-8").write(h + "<body>" + b)
def page(p):
    def im(s):   # « carte » est l'image principale de l'exemple ; une image qui manque arrête tout
        f = f"exemples/{p['img']}.jpg" if s == "carte" else f"exemples/styles/{p['img']}-{s}.jpg"
        assert os.path.exists(f), f
        return f"{f}?v={V}"
    go = f"./#essayer-{p['key']}"
    rows = "".join(f"<tr><td>{i}</td><td>{e(n, False)}</td><td>{k} km</td></tr>" for i, (n, k) in enumerate(p["stages"], 1))
    cards = "".join(f'<figure><img src="{im(s)}" alt="Affiche {e(p["court"])}, style {STYLES[s]}" width="560" height="747" loading="lazy" decoding="async"><figcaption>{STYLES[s]}</figcaption></figure>' for s in STYLES)
    others = " · ".join(f'<a href="{o["file"]}">{o["court"]}</a>' for o in PAGES if o is not p)
    ecrire(p["file"], p["title"], p["desc"], p["lead"], f"""<header class="ch-hero">
  <div>
    <h1>L'affiche de votre {p['nom']}</h1>
    <p class="ch-lead">{p['lead']}</p>
    <a class="h-cta" href="{go}">Créer mon affiche</a>
    <p class="muted small">Version Beta, sans compte. Fichier PDF, JPG ou PNG, de la carte postale au 50 × 70 cm et plus.</p>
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
{p.get('cadeau','')}
<section class="ch-faq">
  <h2>Questions sur cette affiche</h2>
  {questions(p['faq'] + [PRIX])}
</section>
<section class="ch-end">
  <a class="h-cta" href="{go}">Créer mon affiche</a>
  <p>Autres chemins : {others} · <a href="affiche-trace-gpx.html">votre trace GPX</a></p>
  <p><a href="souvenir-de-randonnee.html">Cinq idées pour garder ou offrir un souvenir de rando</a></p>
</section>""")
for p in PAGES:
    km = sum(float(k.replace(",", ".")) for _, k in p["stages"])
    assert abs(km - int(p["total"].split()[0])) < 1, (p["file"], km)
    page(p); print(p["file"], round(km, 1), "km, titre", len(p["title"]) + 20, "car., description", len(p["desc"]))
# ---------------------------------------------------------------- traces GPX (exemple à vélo : itinéraire d'OpenStreetMap, cinq fichiers importés dans le site)
G = lambda s: f"exemples/gpx/canal-du-midi-{s}.jpg?v={V}"
ETAPES = [("Castelnaudary","60,9"),("Carcassonne","41,4"),("Homps","40,6"),("Béziers","62,2"),("Sète","51,6")]
gpx_lead = "À vélo, en trail ou à pied, votre montre ou votre compteur a déjà tout noté. Déposez le fichier : l'affiche reprend le tracé, la distance et le relief de votre sortie."
gpx_faq = [
 ("Puis-je réunir plusieurs fichiers GPX sur une seule affiche ?", "Oui. Le site range les traces par date et les met bout à bout. Vous choisissez une étape par jour, une étape par sortie ou un seul trait. S'il manque un morceau entre deux traces, vous décidez de le relier ou de laisser un blanc."),
 ("Où trouver mon fichier GPX sur Strava ?", "Sur le site de Strava, depuis un ordinateur, car <a href=\"https://support.strava.com/en-us/articles/15401919-exporting-your-data-and-bulk-export\" rel=\"noopener\">l'export n'existe pas dans l'application</a>. Ouvrez votre activité, cliquez sur le menu « … », puis sur l'export GPX."),
 ("Et sur Komoot ?", "Dans votre profil, ouvrez l'activité terminée puis choisissez de télécharger le fichier GPX, <a href=\"https://support.komoot.com/hc/en-us/articles/10115477099674-Export-and-import-Routes-and-Activities\" rel=\"noopener\">sur le site ou dans l'application</a>."),
 ("Mon fichier GPX est-il envoyé quelque part ?", "Le fichier est lu dans votre navigateur. Le tracé n'est gardé en ligne que si vous enregistrez l'affiche dans votre compte ou créez un lien de partage. Pour dessiner la carte et trouver le nom des villages, le navigateur interroge des services de cartographie sur la zone parcourue. Le détail est dans la <a href=\"confidentialite.html\">politique de confidentialité</a>."),
 ("Peut-on afficher mon temps ou mon numéro de dossard ?", "Il n'y a pas encore de champ pour cela. Vous pouvez les écrire dans le sous-titre de l'affiche."),
 ("Et si je n'ai pas de trace GPX ?", "Pour un chemin balisé, donnez votre départ et votre arrivée : le site cherche l'itinéraire. Pour un road trip, saisissez vos étapes, elles sont reliées en ligne droite."),
 ("Où faire imprimer l'affiche ?", "Vous téléchargez un fichier PDF, JPG ou PNG, de la carte postale au A1, ou à la taille de votre cadre. Le site indique des imprimeurs adaptés au format choisi."),
 PRIX]
ecrire("affiche-trace-gpx.html", "Affiche à partir d'une trace GPX",
 "Transformez une trace GPX de vélo, de trail ou de rando en affiche : tracé, étapes, distance et relief. Un ou plusieurs fichiers, Strava ou Komoot. À imprimer.", gpx_lead, f"""<header class="ch-hero">
  <div>
    <h1>Votre trace GPX devient une affiche</h1>
    <p class="ch-lead">{gpx_lead}</p>
    <a class="h-cta" href="./#gpx">Importer ma trace GPX</a>
    <p class="muted small">Version Beta, sans compte. Fichier PDF, JPG ou PNG, de la carte postale au 50 × 70 cm et plus.</p>
  </div>
  <img src="{G("crete")}" alt="Affiche du canal du Midi à vélo, de Toulouse à Sète, style {STYLES["crete"]}" width="560" height="747" fetchpriority="high">
</header>
<section>
  <h2>De la trace au mur, en trois temps</h2>
  <ol class="ch-steps">
    <li><b>Déposez vos fichiers.</b> Un seul pour une course ou une sortie, plusieurs pour un voyage.</li>
    <li><b>Vérifiez les étapes.</b> Le site propose les villages de départ et d'arrivée. Vous corrigez ce que vous voulez.</li>
    <li><b>Choisissez le style et le format.</b> Vous téléchargez ensuite le fichier et vous l'imprimez où vous voulez.</li>
  </ol>
</section>
<section>
  <h2>Un exemple à vélo : le canal du Midi</h2>
  <p>Cinq fichiers GPX, un par jour, de Toulouse à Sète. Le site les a mis bout à bout et a retrouvé le nom des villes.</p>
  <table><caption>Départ : Toulouse. Total : 257 km en 5 jours.</caption><thead><tr><th scope="col">Jour</th><th scope="col">Arrivée</th><th scope="col">Distance</th></tr></thead><tbody>{"".join(f"<tr><td>{i}</td><td>{n}</td><td>{k} km</td></tr>" for i, (n, k) in enumerate(ETAPES, 1))}</tbody></table>
  <p class="muted small">Tracé de l'itinéraire cyclable d'OpenStreetMap (© contributeurs OpenStreetMap). Les cyclistes et les dates sont fictifs. Cette liste sert à montrer une affiche, pas à préparer un voyage.</p>
</section>
<section>
  <h2>La même trace, dans quatre autres styles</h2>
  <div class="ch-grid">{"".join(f'<figure><img src="{G(s)}" alt="Affiche du canal du Midi à vélo, style {STYLES[s]}" width="560" height="747" loading="lazy" decoding="async"><figcaption>{STYLES[s]}</figcaption></figure>' for s in ("carte", "frontiere", "minimal", "horizons"))}</div>
  <p>Le site propose {N} styles. Certains textes parlent surtout de marche : vous pouvez les réécrire ou choisir un style sans texte.</p>
</section>
<section data-avis="gpx" hidden></section>
<section class="ch-faq">
  <h2>Questions sur les traces GPX</h2>
  {questions(gpx_faq)}
</section>
<section class="ch-end">
  <a class="h-cta" href="./#gpx">Importer ma trace GPX</a>
  <p>Vous avez suivi un chemin connu ? {" · ".join(f'<a href="{o["file"]}">{o["court"]}</a>' for o in PAGES)}</p>
</section>""", cta="./#gpx")

# ---------------------------------------------------------------- souvenir et cadeau (26/12) : on compare, sans prétendre que l'affiche est le seul choix
sv_lead = "Une fois les chaussures rangées, que garder du chemin ? Cinq idées pour une grande marche, un voyage à vélo ou une course, avec ce que chacune raconte et le temps qu'elle demande."
sv_faq = [
 ("Comment garder un souvenir de Compostelle ?", "Beaucoup de choses se complètent : la credencial et ses tampons pour les lieux de passage, un carnet pour les rencontres, une affiche pour voir le chemin entier. <a href=\"affiche-chemin-de-compostelle.html\">Voir l'affiche du chemin de Compostelle</a>."),
 ("Je n'ai pas enregistré ma trace. Est-ce trop tard ?", "Non. Si vous avez suivi un chemin balisé, votre départ, votre arrivée et vos dates suffisent : le site cherche le tracé et vous corrigez les étapes. Sinon, notez vos étapes, elles seront reliées en ligne droite."),
 ("Peut-on mettre une photo sur l'affiche ?", "Oui. Vous pouvez en ajouter une petite, ou choisir un style construit autour de vos photos."),
 PRIX]
ecrire("souvenir-de-randonnee.html", "Garder un souvenir de sa rando : cinq idées",
 "Carnet, album photo, credencial encadrée, objet du chemin ou affiche du parcours : cinq idées pour garder ou offrir un souvenir de rando, de Compostelle ou de vélo.", sv_lead, f"""<header class="ch-hero">
  <div>
    <h1>Garder un souvenir de sa rando ou de son voyage à vélo</h1>
    <p class="ch-lead">{sv_lead}</p>
  </div>
  <img src="exemples/{PAGES[1]['img']}.jpg?v={V}" alt="Affiche Chemin de Compostelle, style {STYLES['carte']}" width="560" height="747" fetchpriority="high">
</header>
<section>
  <h2>Les cinq idées en un coup d'œil</h2>
  <table><thead><tr><th scope="col">Souvenir</th><th scope="col">Ce qu'il garde</th><th scope="col">À faire</th></tr></thead><tbody>
  <tr><td>Le carnet</td><td>Les rencontres, les pensées</td><td>En chemin</td></tr>
  <tr><td>L'album photo</td><td>Les visages, les paysages</td><td>Au retour</td></tr>
  <tr><td>La credencial encadrée</td><td>Les lieux de passage</td><td>En chemin</td></tr>
  <tr><td>L'objet du chemin</td><td>Un moment précis</td><td>En chemin</td></tr>
  <tr><td>L'affiche du parcours</td><td>Le trajet entier</td><td>Au retour</td></tr></tbody></table>
</section>
<section>
  <h2>Ce que chacune raconte</h2>
  <h3>Le carnet de route</h3><p>Trois lignes chaque soir suffisent : le temps, une phrase entendue, ce que vous avez mangé. C'est le plus personnel, mais il s'écrit sur place. Au retour, les détails s'effacent vite.</p>
  <h3>L'album photo</h3><p>Il raconte bien les gens et la lumière. Le plus long est le tri. Une méthode simple : trois photos par jour, dans l'ordre du chemin, avec le nom du village.</p>
  <h3>La credencial et la Compostela</h3><p>Sur les chemins de Saint-Jacques, la <a href="https://www.chemins-compostelle.com/la-credencial/" rel="noopener">credencial</a> est le carnet que l'on fait tamponner à chaque étape. Dépliée dans un cadre, elle devient un beau souvenir. Placez-la loin du soleil direct, car les encres peuvent pâlir.</p>
  <h3>L'objet du chemin</h3><p>La coquille accrochée au sac, une carte annotée, un dossard de course. Un seul objet bien choisi raconte plus qu'une boîte pleine.</p>
  <h3>L'affiche du parcours</h3><p>Elle montre ce que les photos ne montrent pas : la ligne entière, les étapes et le relief. Elle dit moins les émotions, à moins d'y ajouter une phrase ou une photo. C'est ce que nous faisons ici : vous donnez un départ, une arrivée et des dates, ou votre <a href="affiche-trace-gpx.html">trace GPX</a>, et vous recevez un fichier à imprimer.</p>
</section>
<section>
  <h2>L'offrir à quelqu'un qui revient</h2>
  <p>L'affiche se prépare aussi pour un proche, après un premier Compostelle, une traversée ou une course. Il vous faut peu de choses :</p>
  <ol class="ch-steps">
    <li><b>Le départ et l'arrivée.</b> Une carte postale ou un message envoyé en route les donne souvent.</li>
    <li><b>Les dates.</b> Le premier et le dernier jour suffisent pour proposer des étapes.</li>
    <li><b>Les prénoms</b> et, si vous l'avez, une phrase dite pendant le voyage.</li>
  </ol>
  <p>Vous recevez un fichier, pas un colis : prévoyez le délai de l'imprimeur et du cadre. Pour un cadeau pressé, un format A4 ou une carte postale s'imprime plus facilement.</p>
</section>
<section class="ch-faq">
  <h2>Questions fréquentes</h2>
  {questions(sv_faq)}
</section>
<section class="ch-end">
  <a class="h-cta" href="./">Créer une affiche</a>
  <p>Voir des exemples : {" · ".join(f'<a href="{o["file"]}">{o["court"]}</a>' for o in PAGES)} · <a href="affiche-trace-gpx.html">Trace GPX</a></p>
</section>""", avis=False)

# ---------------------------------------------------------------- à propos : prénoms seuls, aucun nom de famille (demandes du 26/12). Photos sans métadonnées dans assets/a-propos/
ap_lead = "MY TRACK Editions est un site français qui transforme un parcours à pied, à vélo ou en trail en affiche à imprimer."
def ap_photo(f, alt, lieu, w=825, h=1100, lazy=True):
    return f'<figure><img src="assets/a-propos/{f}.jpg" alt="{alt}" width="{w}" height="{h}"{" loading=" + chr(34) + "lazy" + chr(34) if lazy else ""} decoding="async"><figcaption>{lieu}</figcaption></figure>'
ecrire("a-propos.html", "À propos",
 "MY TRACK Editions, site français d'affiches personnalisées de rando, de vélo et de trail : ce que fait le site, d'où viennent les cartes et comment nous écrire.", ap_lead, f"""<header class="ap-hero">
  <picture><source media="(max-width:760px)" srcset="assets/a-propos/aube-haut.jpg"><img src="assets/a-propos/aube-large.jpg" alt="Un chemin de terre au soleil levant, sur le plateau de l'Aubrac" width="2000" height="1200" fetchpriority="high"></picture>
  <div class="ap-w">
    <h1>Un sac trop lourd, dix jours de marche et une affiche introuvable</h1>
    <p>Je m'appelle Julie. Voici comment un chemin que je regardais de très loin est devenu MY TRACK Editions.</p>
    <p class="ap-lieu">Photo : plateau de l'Aubrac, Lozère</p>
  </div>
</header>
<div class="ap-w ap-route">
<section class="ap-step ap-debut">
  <div class="ap-txt">
    <p class="ap-km">2026, sur mon écran</p>
    <h2>Le chemin des autres</h2>
    <p>Véro, une de mes proches, part du Puy pour rejoindre Saint-Jacques à pied. C'est sa façon de fêter son départ à la retraite. D'autres choisissent une croisière.</p>
    <p>Je la suis en ligne, étape après étape, avec attention, amusement, fascination. Et de très loin. Un périple pareil, je ne m'en voyais pas les ressources.</p>
    <p>Puis je découvre qu'on n'est pas obligé de tout faire d'une traite. On peut partir dix jours. Au début de l'été, c'est décidé : en septembre, j'y vais.</p>
    <p>C'est Véro qui me coache, et je ne suis pas sûre que je serais partie sans elle. Nadège, elle, sait déjà que je vais aimer et que je vais y arriver. À ce stade, elle est la seule au courant.</p>
  </div>
  <div class="ap-side">
    {ap_photo("ombre", "Ombre d'une marcheuse avec ses bâtons sur une route de l'Aubrac", "Moi, en version longue. Marchastel, Aubrac", 975, 1300)}
  </div>
</section>
<section class="ap-step">
  <div class="ap-txt">
    <p class="ap-km">Septembre, Le Puy-en-Velay</p>
    <h2>Chaque gramme pesé, et trop lourd quand même</h2>
    <p>J'ai testé mon équipement dans les Pyrénées. J'ai pesé chaque gramme. J'ai obtenu un sac trop lourd, mais avec une grande précision.</p>
    <p>Première rando itinérante. Premières vacances seule. Bientôt, premier dortoir mixte. Cela faisait beaucoup de premières fois à porter, en plus du sac.</p>
    <p>Mon conjoint et les enfants prennent le relais à la maison, et m'encouragent. Alors je pars.</p>
    <p class="ap-fort">Je pensais rentrer le lendemain.</p>
  </div>
  <div class="ap-side">
    {ap_photo("sac", "Sac à dos de randonnée et bâtons posés contre un mur", "L'accusé, avant le départ")}
    <aside class="ap-tampon"><p>Tout ce qu'on emporte « au cas où » se porte à coup sûr.</p><p>Loi du sac à dos</p></aside>
  </div>
</section>
<section class="ap-step">
  <div class="ap-txt">
    <p class="ap-km">Premier soir, Saint-Privat-d'Allier</p>
    <h2>Partie seule, entourée dès le premier soir</h2>
    <p>J'arrive au gîte d'étape La Cabourne. La première journée est faite, et c'est moi qui l'ai faite. Immense fierté. Finalement, je ne rentrerai pas demain.</p>
    <p>Autour de moi, il y a Jeanne, Virginie, Mel, Noémie, Thierry et Jean-Mich. Une formidable équipe. Mon sac devient leur blague, et il va le rester.</p>
    <p>Ensuite, il y en a eu des dizaines d'autres. Des gens du coin, des gens venus d'Australie, du Canada, d'Autriche, de Corée. Des croyants, des sportifs, des profs, des infirmières, des gendarmes, un géologue, des apprentis séminaristes et une mamie de 84 ans. On dirait le début d'une histoire drôle. C'était juste le chemin.</p>
    <p class="ap-fort">Des gens qui, un jour, ont décidé de faire un bout de chemin.</p>
    <p>Pour prendre des nouvelles, il y a Radio Camino. Elle n'a ni antenne ni batterie : les histoires passent de pèlerin en pèlerin. On apprend ainsi comment vont ceux qu'on a croisés trois jours plus tôt, sur une autre étape. Et parfois des choses très improbables.</p>
  </div>
  <div class="ap-side">
    {ap_photo("puy", "Toits et cathédrale du Puy-en-Velay vus par une petite ouverture", "La veille du départ, Le Puy-en-Velay")}
    <aside class="ap-tampon"><p>Au dortoir, il y a ceux qui ronflent et ceux qui le racontent au petit-déjeuner.</p><p>Sagesse de pèlerin</p></aside>
  </div>
</section>
</div>
<figure class="ap-pause"><img src="assets/a-propos/anneau-large.jpg" alt="Soleil levant au centre d'un grand anneau de pierre sur le plateau" width="2000" height="1300" loading="lazy" decoding="async"><figcaption>Marchastel, Aubrac</figcaption></figure>
<div class="ap-w ap-route">
<section class="ap-step">
  <div class="ap-txt">
    <p class="ap-km">Sixième jour, 7 h 46, Marchastel</p>
    <h2>Le soleil dans l'oculus</h2>
    <p>Je marche dans l'Aubrac et le jour se lève. Sur le plateau, il y a ce grand anneau, l'oculus. Le soleil est juste au milieu.</p>
    <p>Grosse émotion.</p>
    <p class="ap-fort">Six jours plus tôt, je pensais rentrer le lendemain.</p>
  </div>
</section>
<section class="ap-step">
  <div class="ap-txt">
    <p class="ap-km">Dixième jour, Conques</p>
    <h2>Vivre à 4 km/h</h2>
    <p>J'arrive à Conques à pied, depuis Le Puy. La même immense fierté qu'au premier soir, avec neuf jours de plus dans les jambes.</p>
    <p>J'ai traversé l'Aubrac et des villages où le temps est suspendu. J'ai entendu des centaines de « bon chemin ! ». C'était à la fois exigeant et reposant. Je sais, ça paraît étrange.</p>
    <p>Chaque jour, il y a eu de la bienveillance, des rires, quelqu'un pour aider. J'ai ressenti beaucoup d'émotions, et j'en garde deux : la joie de vivre l'instant présent, et la fierté du dépassement de soi.</p>
    <p class="ap-fort">Moi qui ne m'en voyais pas les ressources.</p>
    <p>Le retour a pris un bus, deux trains et huit heures. À la maison, ils avaient géré comme des chefs.</p>
  </div>
  <div class="ap-side">
    <aside class="ap-tampon"><p>On part chercher le sens de la vie. On passe surtout ses journées à chercher le sens du balisage.</p><p>Proverbe de randonneur</p></aside>
  </div>
  <div class="ap-large">
    <dl class="ap-bilan">
      <div><dt>km, selon mon guide</dt><dd>205</dd></div>
      <div><dt>ampoules</dt><dd>4</dd></div>
      <div><dt>courbature</dt><dd>0</dd></div>
      <div><dt>lits</dt><dd>11</dd></div>
      <div><dt>tampons sur la crédenciale</dt><dd>16</dd></div>
      <div><dt>aligots</dt><dd>2</dd></div>
    </dl>
    <p>Et des centaines de vaches, de toutes les couleurs. Aucune n'a voulu tamponner la crédenciale.</p>
  </div>
</section>
<section class="ap-step">
  <div class="ap-txt">
    <p class="ap-km">Octobre, voie d'Arles</p>
    <h2>Évidemment, je suis repartie</h2>
    <p>Cette fois avec Magali, une amie rencontrée il y a 21 ans, à l'époque des adresses mail en @libertysurf. Six jours d'Arles à Saint-Guilhem-le-Désert, avec des milliers (milliards) de moustiques. Un matin, nous sommes parties dans le mauvais sens, ce qui nous a permis de croiser deux fois le même chasseur. Ça l'a bien fait marrer.</p>
    <p>Et Jeanne était là. Jeanne, du premier soir à Saint-Privat. Un mois après, elle nous a emmenées dîner à Aigues-Mortes, et le lendemain elle est venue prendre le petit-déjeuner avec nous. On croit croiser des gens pour une soirée.</p>
  </div>
  <div class="ap-side">
    <aside class="ap-tampon"><p>« C'est encore loin ? » Sur un chemin, la réponse est toujours : « Deux petits kilomètres. »</p><p>Mensonge de randonneur</p></aside>
  </div>
  <div class="ap-large ap-trio">
    {ap_photo("deux", "Ombres de deux marcheuses sur une mare ocre", "À deux, Saint-Gilles, Gard")}
    {ap_photo("chat", "Chat endormi dans une boîte marquée « La Feuille du Mois, servez-vous », dans une église", "Servez-vous, Saint-Gilles, Gard")}
    {ap_photo("clou", "Chaussures de part et d'autre d'un clou de bronze « Camin Roumieu, Montpellier »", "Dans le bon sens, Montpellier")}
  </div>
</section>
<section class="ap-step ap-fin">
  <div class="ap-txt">
    <p class="ap-km">Décembre 2026, MY TRACK Editions</p>
    <h2>L'affiche que je ne trouvais pas</h2>
    <p>Nadège, celle qui savait avant moi, avait fait le chemin de Stevenson en 2022. Pour son anniversaire, je voulais lui offrir un souvenir de ce chemin. Le sien, avec ses étapes.</p>
    <p>J'ai cherché, et j'ai eu du mal à trouver. Alors je l'ai créée à ma façon, avec l'aide de l'IA, et grâce à Damien et Stéphanie pour les étapes de 2022.</p>
    <p>Il y a eu une première affiche. Puis une seconde. Puis une idée : et si d'autres que moi en avaient envie ? MY TRACK Editions est né de cette question.</p>
    <p>On part pour la foi, pour le sport, pour voir du pays. Quelle que soit la raison, on revient rarement tout à fait pareil. Ensuite le quotidien reprend, et le chemin finit dans un téléphone, entre deux captures d'écran.</p>
    <p class="ap-fort">Je voulais qu'on puisse passer devant tous les jours, et se rappeler qu'on l'a fait.</p>
    <p>J'espère que ce site vous rendra un peu de ces moments vécus sur les chemins. Et si votre sac était trop lourd, sachez que ça arrive à des gens très bien.</p>
    <p>Quant à Nadège, au moment où j'écris ces mots, elle n'a encore rien vu, ni l'affiche, ni ce site. Je lui offrirai son affiche dans quelques jours. Elle savait avant moi que j'y arriverais.</p>
    <p class="ap-fort">Cette fois, c'est moi qui sais quelque chose avant elle.</p>
    <p class="ap-sign">Julie</p>
    <a class="h-cta" href="./">Créer mon affiche</a>
  </div>
  <div class="ap-side">
    <figure class="ap-poster"><img src="exemples/styles/gr70-stevenson-frontiere.jpg?v={V}" alt="Affiche d'exemple du chemin de Stevenson, style {STYLES["frontiere"]}" width="560" height="747" loading="lazy" decoding="async"><figcaption>Le chemin de Stevenson, exemple d'affiche du site</figcaption></figure>
  </div>
</section>
</div>
<div class="ap-pratique"><div class="ap-w">
<section>
  <h2>Ce que fait le site, et ce qu'il ne fait pas</h2>
  <p>{ap_lead}</p>
  <ul class="ch-steps">
    <li>Il retrouve un chemin balisé entre un départ et une arrivée, ou reprend votre trace GPX.</li>
    <li>Il propose des étapes, que vous corrigez, puis dessine l'affiche dans l'un de ses {N} styles.</li>
    <li>Il peut y mettre vos photos : une petite photo sur la carte, ou une affiche entière faite avec elles. Elles restent dans votre navigateur. Deux styles proposent une photo du site en attendant la vôtre.</li>
    <li>Il garde vos affiches dans « Mes cartes », sur votre appareil, ou dans un compte facultatif pour les retrouver ailleurs, avec Google ou une adresse e-mail.</li>
    <li>Il vous donne un fichier PDF, JPG ou PNG. Il n'imprime pas et n'expédie rien.</li>
    <li>Il ne sert pas à préparer une randonnée : pour cela, prenez un topo-guide et une carte à jour.</li>
  </ul>
</section>
<section>
  <h2>D'où viennent les cartes</h2>
  <p>Les tracés des chemins balisés et les villages viennent surtout d'<a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap</a>, une carte libre écrite par ses contributeurs. Les sources du fond de carte et du relief sont écrites en bas des affiches qui les utilisent. Les distances et les dénivelés sont calculés : ils peuvent différer de ceux d'un topo-guide.</p>
</section>
<section>
  <h2>Où en est le site</h2>
  <p>Il a ouvert en décembre 2026 et il est en version Beta : il change souvent, au fil des retours. {PRIX[1]}</p>
</section>
<section>
  <h2>Nous écrire</h2>
  <p>Une erreur sur un chemin, une idée, une question d'association, de gîte ou de blog : <a href="mailto:hello@mytrackeditions.com">hello@mytrackeditions.com</a> ou la page <a href="contact.html">Votre avis</a>. L'hébergeur et le statut du site sont dans les <a href="mentions-legales.html">mentions légales</a>, et ce que deviennent vos données dans la <a href="confidentialite.html">politique de confidentialité</a>.</p>
</section>
</div></div>
<div class="ap-w">
<section class="ch-end">
  <a class="h-cta" href="./">Créer mon affiche</a>
  <p>Voir des exemples : {" · ".join(f'<a href="{o["file"]}">{o["court"]}</a>' for o in PAGES)} · <a href="affiche-trace-gpx.html">Trace GPX</a></p>
</section>
</div>""", avis=False, css='<link rel="stylesheet" href="css/a-propos.css?v=2">\n')
# le nombre écrit en lettres sur l'accueil (index.html) suit aussi
s = open("index.html", encoding="utf-8").read()
s, n = re.subn(r"(<span data-nb-styles>)[^<]*(</span>)", rf"\g<1>{LETTRES}\g<2>", s)
assert n == 4, n
open("index.html", "w", encoding="utf-8").write(s)
print(N, "styles")
