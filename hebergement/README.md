# Prod et préprod chez OVH

| | Prod | Préprod |
|---|---|---|
| Adresse | https://mytrackeditions.com | https://preprod.mytrackeditions.com |
| Branche GitHub | `main` | `preprod` |
| Dossier racine chez OVH | `www` | `mytrack-preprod/site` |
| Firebase | projet actuel | projet séparé, à créer |
| Accès | public | mot de passe, et consigne « ne pas indexer » |

Le même code sert aux deux : l'adresse demandée décide (`.htaccess`, `js/firebase-config.js`, `js/compteurs.js`).

**Aucun mot de passe ne va dans ce dépôt, qui est public.** Celui de la préprod reste dans l'espace de fichiers OVH, un dossier au-dessus du site (`mytrack-preprod/`), là où Git n'écrit pas.

## Mise en place

1. **Domaines et certificats.** Dans OVH, onglet « Mes sites », `mytrackeditions.com` existe déjà avec l'hébergement ; c'est le domaine principal, son dossier racine ne se change pas (normalement `www`, à lire dans le tableau). Y rattacher `www.mytrackeditions.com`, `mytrackeditions.fr` et `www.mytrackeditions.fr`. Vérifier que le certificat SSL est actif sur les quatre avant de continuer : le site renvoie tout vers https.
2. **Préprod.** Ajouter le sous-domaine `preprod.mytrackeditions.com`, dossier racine `mytrack-preprod/site`.
3. **Mot de passe de la préprod.** Déposer `.htaccess` et `.htpasswd` dans `mytrack-preprod/` (pas dans `site/`), **avant** de relier Git. Contenu du `.htaccess` :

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

4. **Git.** Pour chaque site, menu « ⋮ » → Git → Configurer : dépôt `https://github.com/jumgx/mytrack.git`, branche `main` ou `preprod`. Le dossier racine doit être vide : supprimer d'abord la page « Site en construction » s'il y en a une dans `www`. Copier l'adresse du webhook de chaque site dans GitHub (Settings → Webhooks) pour une mise à jour automatique.
5. **Firebase.** Projet actuel : ajouter `mytrackeditions.com` aux domaines autorisés (Authentication → Paramètres). Projet de préprod : le créer comme décrit dans le README principal, autoriser `preprod.mytrackeditions.com`, publier `firestore.rules`, puis remplir `preprod` dans `js/firebase-config.js`.
6. **Bascule.** Seulement quand https://mytrackeditions.com affiche le site : adresse officielle, plan du site, `robots.txt` et renvoi depuis l'ancienne adresse GitHub.

## Publier une nouveauté

Pull request vers `preprod` → essai sur la préprod → pull request de `preprod` vers `main`.

## À vérifier sur le vrai serveur

- Qu'OVH accepte un dossier racine à deux niveaux (`mytrack-preprod/site`) : sa documentation ne le dit pas clairement. Sinon, placer le `.htaccess` du mot de passe à la racine de l'espace de fichiers, en entourant son contenu de `<If "%{HTTP_HOST} =~ /^preprod\./"> … </If>`.
- `https://preprod.mytrackeditions.com` demande le mot de passe, et `https://mytrackeditions.com` ne le demande pas.
- `http://`, `www.` et `.fr` arrivent sur `https://mytrackeditions.com`.
