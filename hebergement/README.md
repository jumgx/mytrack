# Prod et préprod chez OVH

| | Prod | Préprod |
|---|---|---|
| Adresse | https://mytrackeditions.com | https://preprod.mytrackeditions.com |
| Branche GitHub | `main` | `preprod` |
| Dossier racine chez OVH | `www` | `mytrack-preprod/site` |
| Firebase | projet actuel | projet séparé, à créer |
| Accès | public | mot de passe, et consigne « ne pas indexer » |

Le même code sert aux deux : l'adresse demandée décide (`.htaccess`, `js/firebase-config.js`, `js/compteurs.js`).

**Aucun mot de passe ne va dans ce dépôt, qui est public.** Celui de la préprod reste dans l'espace de fichiers OVH, un dossier au-dessus du site (`mytrack-preprod/`), que les mises à jour ne remplacent pas.

## Mise en place

1. **Domaines et certificats.** Dans OVH, onglet « Mes sites », `mytrackeditions.com` existe déjà avec l'hébergement ; c'est le domaine principal, son dossier racine ne se change pas (normalement `www`, à lire dans le tableau). Y rattacher `www.mytrackeditions.com`, `mytrackeditions.fr` et `www.mytrackeditions.fr`. Vérifier que le certificat SSL est actif sur les quatre avant de continuer : le site renvoie tout vers https.
2. **Préprod.** Ajouter le sous-domaine `preprod.mytrackeditions.com`, dossier racine `mytrack-preprod/site`.
3. **Mot de passe de la préprod.** Déposer `.htaccess` et `.htpasswd` dans `mytrack-preprod/` (pas dans `site/`), **avant** d'y mettre le site. Contenu du `.htaccess` :

   ```apache
   AuthType Basic
   AuthName "Preprod MY TRACK Editions"
   AuthUserFile "/home/IDENTIFIANT_FTP/mytrack-preprod/.htpasswd"
   <RequireAny>
     Require valid-user
     # http:// passe sans mot de passe, mais seulement pour être renvoyé vers https (voir le .htaccess du site)
     Require expr %{SERVER_PORT} -eq 80
     Require expr %{REQUEST_URI} =~ m#^/\.well-known/acme-challenge/#
   </RequireAny>
   ```

   `.htpasswd` contient une ligne `identifiant:mot de passe chiffré` (bcrypt, commence par `$2`).

4. **Git, prod seulement.** L'offre Perso n'autorise qu'un seul site relié à Git (vérifié le 26/12/2026 : `allowedVcsWebsites` = 1), et la prod l'utilise. Menu « ⋮ » → Git → Configurer : dépôt `https://github.com/jumgx/mytrack.git`, branche `main`. Le dossier racine doit être vide. Copier l'adresse du webhook dans GitHub (Settings → Webhooks).
5. **Mise à jour de la préprod.** Déposer `hebergement/maj-preprod.php` dans `mytrack-preprod/site/`, puis ouvrir `https://preprod.mytrackeditions.com/maj-preprod.php` : il copie la branche `preprod`. Ajouter cette adresse comme second webhook dans GitHub (`application/json`, « Just the push event ») pour une mise à jour automatique. Il ne contient aucun mot de passe et ne fait rien en dehors de ce dossier. Si ce fichier change, le redéposer à la main.
6. **Firebase.** Projet actuel : ajouter `mytrackeditions.com` aux domaines autorisés (Authentication → Paramètres). Projet de préprod : le créer comme décrit dans le README principal, autoriser `preprod.mytrackeditions.com`, publier `firestore.rules`, puis remplir `preprod` dans `js/firebase-config.js`.
7. **Bascule.** Seulement quand https://mytrackeditions.com affiche le site : adresse officielle, plan du site, `robots.txt` et renvoi depuis l'ancienne adresse GitHub.

## Flux Instagram de l'accueil

`instagram.php` lit les 4 dernières publications de @mytrackeditions au plus une fois par heure, quand quelqu'un visite l'accueil, et garde une copie réduite des images. Le navigateur des visiteurs ne contacte jamais Meta. Tant qu'aucune clé n'est en place, l'accueil montre les publications écrites dans `index.html`.

- **Clé d'accès.** Elle se colle sur `https://preprod.mytrackeditions.com/instagram.php?reglage` (404 en prod). Elle est gardée, avec les copies, dans `~/mytrack-instagram/`, hors du site et commun à la prod et à la préprod. Jamais dans ce dépôt.
- **D'où elle vient.** Application Meta en mode Développement, sans portefeuille d'entreprise, cas d'utilisation « Manage messaging & content on Instagram », « API setup with Instagram login », « Generate access tokens ». Pas d'examen par Meta : l'application ne lit que le compte de sa propriétaire ([doc](https://developers.facebook.com/documentation/instagram-platform/overview), lue le 28/12/2026).
- **Durée.** 60 jours, prolongée automatiquement chaque semaine s'il y a des visites. Si la lecture échoue pendant plus de deux jours, un e-mail part à hello@ et le site garde les dernières publications connues. Il faut alors refaire une clé.
- **Retirer une publication du site** : l'archiver ou la supprimer sur Instagram ; elle disparaît à la lecture suivante.

## Publier une nouveauté

Pull request vers `preprod` → essai sur la préprod → pull request de `preprod` vers `main`.

## Vérifié sur le vrai serveur le 26/12/2026

- `https://preprod.mytrackeditions.com` demande le mot de passe, `https://mytrackeditions.com` ne le demande pas.
- `http://preprod.mytrackeditions.com` renvoie vers `https://`, et la préprod porte la consigne « ne pas indexer ».
- `maj-preprod.php` copie la branche chez OVH ; il répond 404 en prod.
- Si la préprod ne se met pas à jour : GitHub, Settings → Webhooks doit montrer deux lignes, une pour OVH (prod) et une pour `maj-preprod.php`. En secours, ouvrir `https://preprod.mytrackeditions.com/maj-preprod.php`.
