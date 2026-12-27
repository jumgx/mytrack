# MY TRACK Editions

_(dépôt `mytrack`, site https://mytrackeditions.com)_

Générateur d'affiches de randonnée en itinérance : le tracé d'un GR sur une carte en relief, les étapes, le profil altimétrique et les chiffres clés, prêts à imprimer en PDF, JPG ou PNG.

Tout se passe dans le navigateur : pas de serveur, pas de compte, aucun coût.

## Utilisation

1. **Accueil** : la saisie est dès l'arrivée, à côté d'une affiche d'exemple ; cinq chemins connus s'essaient d'un clic, et le style choisi est repris. Les phrases d'accroche tournent (liste `HOOKS` dans `js/app.js`).
2. **Quatre infos** : lieu de départ, lieu d'arrivée, puis premier et dernier jour, qui se déplient une fois le chemin trouvé. L'outil trouve le GR (ou le chemin balisé) qui passe par les deux lieux, propose de choisir s'il y en a plusieurs, et compte les jours de marche. Vous pouvez aussi importer vos traces GPX : s'il y en a plusieurs, un écran les met bout à bout (ordre, une étape par jour ou par sortie, vides reliés ou laissés vides). Si aucun chemin balisé ne relie les deux lieux, la personne choisit entre « Par la route la plus courte » et « À vol d'oiseau », et ajoute ses étapes si elle veut (`route.source` = `direct`). Par la route (`route.by` = `route`, `roadLine` dans `js/generate.js`) : trajet à pied calculé par OSRM, puis altitudes. À vol d'oiseau (`straightLine`) : distances indiquées comme telles sur l'affiche tant que les vrais km ne sont pas saisis, sans dénivelé ni point culminant. Sans altitudes, aucun style ne dessine de courbe (`model.flat`) et la carte prend sa place. Le trait du chemin peut être masqué dans Réglages (`state.trait` = `false`), sauf dans les styles faits du tracé lui-même (`trait` dans `STYLES`). Une seule trace GPX donne une rando à la journée : départ et arrivée avec leurs coordonnées GPS, sans nombre d'étapes ni frise.
3. **Première version** : « Générer » télécharge le tracé, puis les villages le long du chemin (les altitudes arrivent ensuite et complètent le profil et le dénivelé), et découpe le parcours en journées régulières qui s'arrêtent dans un village, de préférence avec un hébergement. Le titre, la citation et le pictogramme sont proposés selon le chemin.
4. **Affiner** dans l'éditeur :
   - **Étapes** : choisir un village de la liste ou taper un autre lieu (station, refuge, col, hébergement…) parmi ceux trouvés dans OpenStreetMap le long du chemin, garder un nom non vérifié si le lieu est introuvable, passer au village précédent ou suivant, ajouter un jour de repos, corriger les km ou la date, choisir le côté de l'étiquette (styles Carte, La frontière et Minimaliste), changer le lieu ou la date de départ (jour 0), ajouter ou supprimer une étape, redécouper, ou coller une liste depuis Excel (ville / km / date).
   - **Textes** : titre, sous-titre, marcheurs, dates, citation (suggestions selon la voie) et pictogramme (âne, coquille, croix) ; pour « Le récit », le texte de l'affiche, proposé puis modifiable en entier ou chargé depuis un fichier texte.
   - **Style**, à côté de l'aperçu : carte, le récit, la frontière, partir-arriver, pleine page, les horizons, écrit à pied, la mosaïque, la ligne de crête, minimaliste, pixel, blocs, manga, kawaii, pop. Depuis le 26/12, les horizons, écrit à pied, la mosaïque et pixel sont masqués (`MASQUES` dans `js/config.js`) : ils ne sont plus proposés, mais une affiche déjà faite dans l'un d'eux s'ouvre toujours. Les couleurs (une palette, puis une couleur libre ; pour la frontière, deux couleurs au choix) et la taille des textes (de 80 à 140 %, réglée style par style) sont juste au-dessus de l'aperçu ; « Comparer en grand » calcule les onze styles avec votre chemin. Le style peut aussi être choisi dès l'accueil.
   - **Réglages** : noir et blanc, chiffres affichés, crédits. Pour le style « Carte » : cadrage, noms de régions.
   - **Portrait ou paysage**, au-dessus de l'aperçu, pour tous les styles et tous les formats. Le nord est en haut par défaut ; pour « Le récit » et « La frontière », quand le chemin est couché, une case permet de tourner la carte pour qu'il descende la feuille.
   - **Zoom** : un clic sur l'aperçu (ou sur la loupe) l'ouvre en plein écran, agrandi à cet endroit. Molette, pincement, boutons + et − ou touches +, −, 0 et flèches. Une version plus nette (2 500 px de petit côté) est calculée à l'ouverture seulement.
   - **Voir au mur** : l'affiche encadrée dans la photo d'un salon, à l'échelle (le canapé fait environ 2,20 m). Les tailles s'essaient d'un clic sans toucher à l'affiche ; « Garder cette taille » l'applique.
   - **Télécharger** ouvre l'écran d'impression : taille de l'affiche (carte postale, A4 à A1, tailles de cadre, sur mesure), papier de l'imprimeur, fichier PDF, JPG ou PNG avec son poids estimé. La résolution est réglée toute seule. L'aperçu est en basse définition ; le fichier est recalculé en haute définition au moment du téléchargement.

**Mes cartes** : dans l'éditeur, « Enregistrer » garde la carte ; un nouvel enregistrement remplace le précédent. Chaque affiche téléchargée est gardée aussi, sur la même carte. 20 cartes au plus : au-delà, on choisit laquelle supprimer pour enregistrer la nouvelle. « Renommer » change le nom d'une carte dans cette liste, pas le titre de l'affiche (`rename` dans `js/history.js` : le nom est rangé dans le texte du projet, sans changer les règles Firestore). Seuls les réglages sont enregistrés, pas les images ni la photo. Connecté avec un compte Google (bouton « Se connecter » en haut), chacun retrouve ses cartes sur tous ses appareils (Firebase). Sans connexion, elles restent dans le navigateur, et peuvent être ajoutées au compte plus tard. « Supprimer mon compte », en bas de cette page, redemande la connexion Google puis efface les liens de partage, les cartes et le compte (`deleteAccount` dans `js/history.js`) ; les règles Firestore le permettent déjà.

« Télécharger le projet (.json) » crée un fichier `.mytrack.json` que vous pouvez rouvrir plus tard ou partager. Le travail en cours est aussi gardé dans le navigateur.

## Données utilisées

| Donnée | Source | Licence / conditions |
|---|---|---|
| Tracés des GR | [Waymarked Trails](https://hiking.waymarkedtrails.org) (OpenStreetMap) | ODbL, © contributeurs OpenStreetMap |
| Altitudes du tracé | Waymarked Trails, sinon [Open-Meteo](https://open-meteo.com), sinon [Open-Elevation](https://open-elevation.com) si Open-Meteo refuse (429) ; altitudes gardées en cache dans le navigateur | Open-Meteo : CC BY 4.0, usage non commercial gratuit |
| Route entre des étapes saisies à la main | [OSRM à pied et à vélo](https://routing.openstreetmap.de/about.html), [Valhalla en voiture ou à moto, sans autoroute](https://github.com/valhalla/valhalla#demo-server), serveurs FOSSGIS | ODbL ; 1 requête par seconde au plus, 10 par minute en moyenne pour tout le site, pas de site à fort trafic, aucune garantie de service ([conditions](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)) |
| Départements traversés | Overpass (limites administratives OpenStreetMap) | ODbL |
| Position des villes | [Nominatim](https://nominatim.org) (OpenStreetMap) | 1 requête par seconde au plus |
| Chemins autour d'un lieu | Waymarked Trails (`list/by_area`) | ODbL |
| Villages, hébergements, stations, cols et autres lieux nommés le long du tracé | [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) : serveur d'OSM France, puis overpass-api.de et d'autres en secours | ODbL ; serveurs publics, à ménager |
| Fond de carte et relief | Esri World Light Gray Base et World Shaded Relief | Conditions Esri à respecter, voir ci-dessous |
| Relief des styles « horizons », « mosaïque », « ligne de crête » et « minimaliste » (trait de côte), et des styles « pixel », « blocs », « manga », « kawaii » et « pop » | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (format Terrarium, hébergé par AWS Open Data) | Usage libre, sources à citer (liste ci-dessous) |

L'affiche occupe toute la feuille. Les mentions tiennent sur une ligne en bas (`js/credits.js`) : 6 points, 5 jusqu'à l'A5, réduites à ce que demandent les licences (Esri et ses fournisseurs pour le fond « Carte » ; © OpenStreetMap avec l'adresse openstreetmap.org/copyright ; sources du relief). La liste complète est ci-dessous. Le logo est en haut à gauche pour Carte, Ligne de crête, Minimaliste et Pixel, en bas à droite pour les autres styles (`MARGES` dans `js/styles.js`) ; il est tout blanc sur un fond vert. Sur les images à partager, les mentions sont dimensionnées pour un écran de téléphone.

**Sources du relief (Terrain Tiles, [liste d'origine](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))** : Mapzen ; Europe : *Produced using Copernicus data and information funded by the European Union - EU-DEM layers* ; Autriche : © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich ; Royaume-Uni : © Environment Agency copyright and/or database right 2015 ; Norvège : © Kartverket ; monde : 3DEP, SRTM et GMTED2010, *courtesy of the U.S. Geological Survey*, et ETOPO1, *U.S. National Oceanic and Atmospheric Administration*. D'autres sources s'ajoutent hors d'Europe (voir la liste d'origine).

**À vérifier** : les conditions d'utilisation des fonds de carte Esri pour un usage public et des tirages haute définition n'ont pas encore été confirmées. Les fonds de carte sont réglables dans `js/config.js` (`TILES`) si besoin d'en changer.

## Modifier le rendu

- `js/config.js` : couleurs, polices, formats de sortie, fonds de carte, positions de chaque bloc de l'affiche.
- `js/poster.js` : le dessin de l'affiche (le même code sert à l'aperçu et au fichier HD).
- `js/styles.js` : les autres styles ; leurs noms et leurs palettes sont dans `js/config.js` (`STYLES`). Chacun se compose d'après la taille de la feuille (portrait ou paysage) et va jusqu'au bord. Pour le style « Carte », la mise en page paysage est `LAYOUT_PAYSAGE` dans `js/config.js`.
- `js/pixel.js` (pixel), `js/blocs.js` (blocs) et `js/bd.js` (manga, kawaii, pop) : les cinq styles illustrés, appelés par `js/styles.js`. Le relief, les sommets, le tracé et le profil viennent des données ; les arbres, maisons, nuages et personnages sont décoratifs. Textures et dessins faits pour le site.
- `js/recit.js` : le texte proposé pour « Le récit » (phrases écrites à l'avance, faits historiques sourcés, données de la rando) et les phrases d'attente. Aucune intelligence artificielle n'est appelée.
- `js/zoom.js` : le zoom plein écran sur l'aperçu.
- `js/salon.js` : l'aperçu au mur. La photo `assets/salon.jpg` est une image générée par IA (Canva) ; si vous la remplacez, réglez l'échelle dans `ROOM`.
- `js/relief.js` : le chargement des altitudes du terrain pour ces styles.
- `assets/styles/` : les vignettes du choix de style (rendu du GR 70, 360 × 508 px). `assets/photos/` : les photos proposées dans les styles photo tant que la personne n'a pas mis la sienne ; elles vont aussi dans le fichier.
- `exemples/styles/` : chaque exemple dans chaque style (560 px de large), pour l'accueil et la page Exemples ; style et couleurs de chacun dans `exemples/index.json` (`style`, `colors`). À recalculer si un exemple ou un style change.
- `js/model.js` : les calculs (étapes, km, dénivelé, dates).
- `js/generate.js` : la première version automatique (chemin, villages, découpage en journées).
- `js/voies.js` : les grandes voies, leurs pictogrammes et les citations proposées (avec leur source).
- Mentions légales et confidentialité : `mentions-legales.html` et `confidentialite.html` (pages simples, avec pour seul script `js/mesure.js`, style dans `css/legal.css`). Les champs surlignés `[ENTRE CROCHETS]` sont à remplir avant la mise en ligne. Un nouveau service tiers ou une nouvelle donnée enregistrée doit y être ajouté.
- `js/polices.js` : polices des affiches, demandées au premier dessin. Celles du site (Inter, Montserrat) sont dans `assets/polices/`.
- **Avant chaque envoi : `python3 outils/version.py`.** Il change `?v=` dans toutes les pages et récrit les listes de modules d'`index.html` (un nouveau fichier de `js/` y entre tout seul). Sans lui, les navigateurs gardent l'ancien fichier jusqu'à 30 jours (`.htaccess`). Dans le code, l'adresse d'une image ou d'un fichier se termine par `V` (`js/config.js`).
- **Rapidité** : l'accueil ne charge ni jsPDF (chargé avec l'écran Télécharger), ni Firestore (compte connecté ou lien de partage), ni les polices d'affiche. La connexion attend que la page soit affichée. À garder : tout ce qui ne sert pas à l'accueil se charge au moment utile.
- `exemples/` : quatre projets d'exemple fictifs (GR 65, GR 70, GR 71C, Tour du Mont-Blanc) et `index.json` pour l'accueil et la page « Exemples » (forme du tracé, km, jours, étapes, coordonnées des deux bouts). La page « Exemples » (`#exemples`) n'est plus liée depuis l'accueil.

## Héberger sur GitHub Pages

Dans les réglages du dépôt : **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**. Le site est alors en ligne à l'adresse `https://<compte>.github.io/mytrack/`.

Pour mytrackeditions.com chez OVH, avec une préprod : voir [`hebergement/README.md`](hebergement/README.md).

**Recherche et partage** : le titre, la description et l'image d'aperçu (`assets/partage-affiches.jpg`, 1 200 × 630 px) sont en tête de `index.html`. Les pages `affiche-….html` (une par grand chemin, une pour les traces GPX), `souvenir-de-randonnee.html`, `cadeau-randonneur.html`, `cadeau-traileur.html` et `a-propos.html` sont écrites par `python3 outils/pages_chemins.py` ; à relancer quand le numéro `?v=` change ou qu'un style est ajouté : le nombre de styles, compté dans `js/config.js`, se met à jour sur ces pages et sur l'accueil. Leurs photos sont dans `assets/pages/` (720 × 540 px, crédits dans `mentions-legales.html`), leurs dessins dans `outils/dessins.py`. Les petites vignettes de l'accueil (`assets/styles/mini/`) viennent de `assets/styles/` : lancer `python3 outils/vignettes.py` quand une image de ce dossier change ou s'ajoute.

**Aperçu d'un lien d'affiche** : un lien de partage a la forme `https://mytrackeditions.com/a/CODE`. `partage.php` (adresse réécrite par `.htaccess`) y donne aux messageries le titre et l'image de l'affiche, lus dans `shares/CODE`, puis envoie la personne sur `#s=CODE`, qui ouvre l'affiche. L'image, 1 200 × 630 px, sans la photo, est dessinée à la création du lien (`linkImage` dans `js/app.js`) et déposée avec lui : mêmes 72 heures, même effacement. Sans image (règles Firestore pas encore republiées, lien expiré), l'aperçu montre l'image par défaut. Hors d'OVH, le lien garde la forme `#s=CODE`.

## Activer la connexion et les cartes en ligne (Firebase)

Sans cette configuration, l'outil marche et garde les cartes dans le navigateur.

1. Sur [console.firebase.google.com](https://console.firebase.google.com), créer un projet (Google Analytics inutile).
2. **Authentication** → Commencer → Méthode de connexion → **Google** → Activer. Puis Paramètres → **Domaines autorisés** → ajouter `mytrackeditions.com` et `jumgx.github.io`.
   Pour la connexion par e-mail : même écran → **Adresse e-mail/Mot de passe** → Activer (pas « Lien envoyé par e-mail »). Puis Paramètres → **Règles relatives aux mots de passe** → mode exiger, 14 caractères, majuscule, minuscule et chiffre (mêmes valeurs que `js/connexion.js`) ; laisser active la protection contre l'énumération des adresses et le réglage « associer les comptes qui utilisent la même adresse ».
3. **Firestore Database** → Créer une base de données → mode production, région Europe (par ex. `eur3`).
4. Firestore → **Règles** : coller le contenu de [`firestore.rules`](firestore.rules), puis Publier. Chaque personne ne voit que ses propres cartes, 20 au plus. **À republier à chaque changement de ce fichier, avant de mettre le site à jour.**
5. Paramètres du projet (roue dentée) → Vos applications → icône **Web `</>`** → enregistrer l'application (sans Hosting) → copier `apiKey`, `authDomain`, `projectId`, `appId` dans [`js/firebase-config.js`](js/firebase-config.js).

**Compte à mot de passe** (`js/connexion.js`) : tant que l'adresse n'est pas confirmée par le lien reçu, la personne est traitée comme non connectée et les règles Firestore refusent ses écritures. Une même adresse n'a qu'un compte, avec Google ou avec un mot de passe. « Supprimer mon compte » redemande le mot de passe, ou Google.

Ces valeurs ne sont pas secrètes : elles identifient le projet, et ce sont les règles de l'étape 4 qui protègent les données. L'offre gratuite (Spark) suffit largement pour un usage familial.

## Compteurs anonymes

`js/compteurs.js` ajoute 1 à un nombre du jour dans Firestore (`compteurs/{jour}.{événement}`) : visites et leur provenance (famille de sites, ou `?utm_source=…`), affiches commencées (chemin, GPX ou exemple), enregistrements (compte ou navigateur), téléchargements (style, format, type de fichier), partages (lien, menu, image, message), liens ouverts, comptes (créé, connexion, supprimé). Une visite venue d'une affiche partagée est reconnue par son lien (`#s=…`) ou par `?de=message`, ajouté à l'adresse du texte de partage ; Google Analytics la reçoit comme `utm_source=partage`, `utm_medium=lien` ou `message`, sans le code du lien. Aucun nom, lieu, identifiant ni cookie. Ce sont des événements, pas des personnes, et n'importe qui peut techniquement les gonfler. Seul le site en ligne compte, pas les essais en local ni la préprod (`SITES`).

Après un téléchargement, `js/souhait.js` demande « Auriez-vous souhaité recevoir cette affiche imprimée ? », puis le format et le prix : `imprimee.oui`, `imprimee.non`, `imprimee.detail.{format}.{euros}` (« vide » si non rempli). Répondue, la question ne revient plus sur ce navigateur ; fermée, elle revient après 90 jours. Résultats sur `#compteurs`.

Pour les lire, sur la page `#compteurs` : se connecter, copier l'identifiant affiché, puis dans la console Firebase → Firestore → Données, créer la collection `proprietaires` avec un document dont l'ID est cet identifiant (un champ quelconque suffit). La page permet aussi de ne pas compter ses propres appareils. Tout nouveau style ou événement doit être ajouté à la liste de `firestore.rules`, sinon ses téléchargements ne sont pas comptés. Les formats absents de cette liste sont comptés dans « autre », et les PNG avec les JPG.

## Page « Votre avis »

`contact.html` (texte et champs), `js/contact.js`, `js/envoi.js` et `envoyer.php`, qui envoie le message à hello@mytrackeditions.com par la fonction `mail()` d'OVH, sans mot de passe ni service tiers. « Répondre » écrit à la personne si elle a laissé son adresse. Contre les robots : un champ piège, un petit calcul fait par le navigateur (`BITS`, même valeur dans les deux fichiers) et une limite d'envois par heure (`PAR_HEURE`, `PAR_HEURE_PERSONNE`). GitHub Pages n'exécute pas PHP : là-bas, comme en cas de panne, la page propose d'écrire avec sa propre messagerie. Suivi des envois et des erreurs : espace client OVH → hébergement → Scripts e-mails.

## Avis avec étoiles

Après un téléchargement réussi, `js/avis.js` propose sous le bouton une note de 1 à 5, un commentaire, un prénom et la rando, tous facultatifs. Le même formulaire est toujours présent dans `contact.html`. La question ne revient pas après une réponse, et seulement après 90 jours si elle a été fermée.

Une adresse e-mail facultative permet de recevoir la réponse. L'avis est déposé dans Firestore (`avis/{code}`), toujours en attente, et annoncé par e-mail. **Pour le publier ou le refuser** : page `#avis-recus` (`js/avis-recus.js`), avec le même compte que `#compteurs`. « Répondre » enregistre une réponse montrée sous l'avis publié, et à son auteur dans `contact.html` ; si une adresse a été laissée, elle ouvre aussi la messagerie avec le texte prêt (`envoyer.php` n'écrit jamais à un visiteur). Les règles Firestore n'autorisent personne à changer une note ou un texte, même la propriétaire. À chaque décision, la liste publique est réécrite dans un seul document, `vitrine/avis` (1 Mo au plus).

`js/avis-publies.js` lit ce document et remplit chaque élément `[data-avis]` : bande à faire défiler à l'accueil et sur les pages `affiche-….html` (avis du chemin d'abord, puis les mieux notés), liste complète dans `avis.html`, qui contient aussi les règles de publication. Sans avis publié, la bande reste cachée. Nouvelle page de chemin : ajouter sa clé à `TRAILS`.

## Google Analytics, avec accord

`js/mesure.js` affiche le bandeau de cookies et ne charge Google Analytics (`G-0PWLM9NLFZ`) qu'après un clic sur « Accepter ». Refuser a le même poids, ne pas répondre vaut refus, et « Gérer les cookies », en bas des pages, permet de changer d'avis (règles de la CNIL). Le choix est gardé 6 mois. Actif sur mytrackeditions.com seulement, et pas sur les appareils exclus depuis `#compteurs`.

Sont envoyés : les écrans vus, `affiche_commencee` (origine), `affiche_enregistree` (emplacement), `affiche_telechargee` (style, format, fichier), `share` (method, format_partage), `lien_partage_ouvert`, `sign_up`, `login` et `compte_supprime` (method). Jamais ce qui suit `#` dans l'adresse, car un lien de partage ouvre l'affiche. Tout nouvel envoi doit être ajouté à `confidentialite.html`.

Dans la console Google Analytics : « Mesures améliorées » (Flux de données) ajoute seul les défilements, les liens cliqués vers d'autres sites et l'usage des formulaires, sans le texte saisi ; Admin → Conservation des données → 14 mois au plus. Les paramètres `origine`, `emplacement`, `style`, `format`, `fichier`, `method`, `format_partage` se déclarent dans Admin → Définitions personnalisées pour apparaître dans les rapports.

## Licences des bibliothèques

- [jsPDF](https://github.com/parallax/jsPDF) (MIT), copiée dans `lib/`.
- Polices Oswald, IBM Plex Sans Condensed, Cormorant Garamond et celles des styles illustrés (Tiny5, Micro 5, Press Start 2P, Dela Gothic One, Mochiy Pop One, Fredoka, Bangers, Comic Neue) (SIL Open Font License), Luckiest Guy (Apache 2.0), chargées depuis Google Fonts. Inter et Montserrat (SIL Open Font License), copiées dans `assets/polices/`.

## Fonctions de l'éditeur

- **Photo** facultative, en Polaroid ou en médaillon rond, placée automatiquement dans un coin libre de la carte (ou à la main). Elle reste dans le navigateur (IndexedDB) : ni le compte en ligne ni les liens de partage ne la contiennent.
- **Styles faits avec des photos** (`js/photos.js`) : « Partir, arriver » (photo du départ, photo de l'arrivée, le chemin entre les deux) et « Pleine page » (une photo sur toute la feuille). Onglet Photo : choix, cadrage, zoom, légende. La date et la position GPS du fichier, si elles existent, sont lues dans le navigateur (`js/exif.js`) pour proposer la légende et placer un point blanc sur le chemin. Images, dates et positions restent dans IndexedDB (clés `photo-<numéro>`, 40 au plus) ; l'affiche enregistrée ne contient que le numéro, le cadrage et la légende, et le lien de partage n'a rien de tout cela. Sans photo, un paysage dessiné tient la place.
- **Langue de l'affiche** : français, anglais ou espagnol (dates, chiffres, mentions, noms de régions).
- **Annuler / rétablir** (boutons ↶ ↷, Ctrl+Z / Ctrl+Maj+Z hors des champs de texte).
- **Écran Télécharger** (`js/telecharger.js`) : trois usages : Imprimer (PDF HD au format exact, proposé d'abord), Tirage photo (JPG HD), Réseaux sociaux (JPG léger). A4 par défaut. Le volet « Papier, PNG et réglages avancés » garde le reste : papier, PNG, version plus légère (`lowDpiFor` : 150 dpi jusqu'à l'A3, 100 au-delà), fonds perdus ; le style affiché ou les onze, en 1 à 20 exemplaires. Les affiches sont réunies sur le moins de feuilles possible, A4 d'abord, puis A3 et plus (`js/print.js`), avec traits de coupe. Plusieurs feuilles : un PDF de plusieurs pages, ou un ZIP de JPG ou de PNG (`js/zip.js`). Les poids annoncés viennent de mesures faites sur la rando Stevenson (`WEIGHTS`) : à refaire si un style change beaucoup. Sur iPhone et iPad, le fichier créé passe par le menu de partage (« Enregistrer le PDF »), jamais par un téléchargement direct, qui faisait partir un lien `blob:` mort ; sur téléphone, « Envoyer avec un message » joint le fichier et la bonne adresse du site.
- **Partager** : images légères pour e-mail (1 200 px de large), publication Instagram (1 080 × 1 350) ou story (1 080 × 1 920), téléchargées ou envoyées par le menu de partage de l'appareil. Pour rouvrir et modifier l'affiche, un **lien court** (`#s=…`) valable 72 heures : l'affiche, sans la photo, est déposée dans Firestore (`shares/`). Il faut un compte pour créer un lien, pas pour l'ouvrir ; 20 liens valables au plus par personne. Passé 72 heures, les règles Firestore refusent la lecture ; la copie est effacée à la visite suivante de la personne ou quand quelqu'un ouvre le lien expiré (l'effacement automatique de Firestore est payant). Si les coordonnées du départ sont masquées, le lien ne contient rien du tracé à moins de 1 km du départ. Les anciens liens (`#p=…`) s'ouvrent jusqu'au 25 décembre 2026 inclus.
- **Dupliquer** : l'original est rangé dans Mes cartes, on continue sur la copie.
- **Voir au mur** : l'affiche à l'échelle au-dessus d'un canapé de 2 m.
- **Contrôle qualité** avant export (noms qui se chevauchent, frise, titre, citation, photo trop petite, morceaux de carte manquants).
- **PDF pour imprimeur** : fonds perdus de 3 mm et traits de coupe.
- **Taille de cadre libre**, de 8 cm à 100 × 140 cm. Résolution (`dpiFor`) : 300 dpi jusqu'au 50 × 70 (jusqu'à l'A2 sur téléphone), 200 jusqu'à l'A1, 150 au-delà ; si l'appareil refuse une image aussi grande, le site réessaie un cran plus bas.
- **Où l'imprimer** : liens vérifiés le 21/12/2026 (`PRINT_TIPS` dans `js/config.js`), à revoir de temps en temps.
