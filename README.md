# MyTrack

Générateur d'affiches de randonnée en itinérance : le tracé d'un GR sur une carte en relief, les étapes, le profil altimétrique et les chiffres clés, prêts à imprimer en JPG ou PDF.

Tout se passe dans le navigateur : pas de serveur, pas de compte, aucun coût.

## Utilisation

1. **Itinéraire** : tapez « GR 70 » (ou le nom du chemin), cliquez « Chercher », choisissez l'itinéraire complet, puis « Utiliser cet itinéraire ». Vous pouvez aussi importer votre propre GPX (un fichier par jour, c'est possible).
2. **Départ** : la ville de départ et le premier jour de marche.
3. **Étapes** : la ville d'arrivée de chaque jour. Chaque ville est retrouvée sur la carte, puis calée sur le tracé. Les km de chaque jour sont calculés ; vous pouvez les remplacer par les vôtres. Le bouton « Coller depuis Excel » accepte des colonnes ville / km / date.
4. **Textes**, **Chiffres**, **Carte** : titre, marcheurs, citation, couleur, cadrage, noms de régions.
5. **Télécharger** : choisissez le format (carte postale, A4, A3, 30 × 40, 50 × 70), JPG ou PDF, et la résolution. L'aperçu est en basse définition ; le fichier est recalculé en haute définition au moment du téléchargement.

**Historique** : chaque affiche téléchargée est gardée dans le navigateur de l'appareil (miniature et projet). Les 10 dernières gardent aussi leur fichier HD, à retélécharger tel quel ; les plus anciennes se rouvrent et se recréent. L'historique n'est pas partagé entre appareils, et il disparaît si l'on efface les données du site.

« Enregistrer le projet » télécharge un fichier `.mytrack.json` que vous pouvez rouvrir plus tard ou partager. Le travail en cours est aussi gardé dans le navigateur.

## Données utilisées

| Donnée | Source | Licence / conditions |
|---|---|---|
| Tracés des GR | [Waymarked Trails](https://hiking.waymarkedtrails.org) (OpenStreetMap) | ODbL, © contributeurs OpenStreetMap |
| Altitudes du tracé | Waymarked Trails, sinon [Open-Meteo](https://open-meteo.com) | Open-Meteo : CC BY 4.0, usage non commercial gratuit |
| Position des villes | [Nominatim](https://nominatim.org) (OpenStreetMap) | 1 requête par seconde au plus |
| Fond de carte et relief | Esri World Light Gray Base et World Shaded Relief | Conditions Esri à respecter, voir ci-dessous |

Les crédits sont imprimés en bas de chaque affiche.

**À vérifier** : les conditions d'utilisation des fonds de carte Esri pour un usage public et des tirages haute définition n'ont pas encore été confirmées. Les fonds de carte sont réglables dans `js/config.js` (`TILES`) si besoin d'en changer.

## Modifier le rendu

- `js/config.js` : couleurs, polices, formats de sortie, fonds de carte, positions de chaque bloc de l'affiche.
- `js/poster.js` : le dessin de l'affiche (le même code sert à l'aperçu et au fichier HD).
- `js/model.js` : les calculs (étapes, km, dénivelé, dates).
- `exemples/` : projets d'exemple, chargés à la première visite.

## Héberger sur GitHub Pages

Dans les réglages du dépôt : **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**. Le site est alors en ligne à l'adresse `https://<compte>.github.io/mytrack/`.

## Licences des bibliothèques

- [jsPDF](https://github.com/parallax/jsPDF) (MIT), copiée dans `lib/`.
- Polices Oswald, IBM Plex Sans Condensed et Cormorant Garamond (SIL Open Font License), chargées depuis Google Fonts.
