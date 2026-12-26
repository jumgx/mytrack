<?php
// Aperçu d'un lien de partage. Les messageries et les réseaux ne lancent pas le JavaScript du site : ils lisent ici le titre
// et l'image de l'affiche. Une personne qui ouvre le lien est envoyée aussitôt sur le site (#s=CODE), qui ouvre l'affiche.
//   /a/CODE       page d'aperçu        /a/CODE.jpg   image de l'aperçu        (adresses réécrites par .htaccess)
// Rien n'est gardé sur ce serveur : tout est lu dans Firestore (shares/{code}), dont les règles refusent la lecture après 72 h.
// Lien expiré, inconnu ou sans image : l'aperçu montre l'image par défaut, et c'est le site qui explique.

const PROJETS = ['mytrackeditions.com' => 'mytrack-3c062', 'preprod.mytrackeditions.com' => ''];   // mêmes projets que js/firebase-config.js
const IMAGE = 'assets/partage-affiches.jpg';

$hote = strtolower(explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]);
$connu = array_key_exists($hote, PROJETS);
$base = 'https://' . ($connu ? $hote : 'mytrackeditions.com') . '/';
$code = is_string($_GET['code'] ?? null) ? $_GET['code'] : '';
if (!preg_match('/^[A-Za-z0-9]{10}$/D', $code)) { header('Location: ' . $base, true, 302); exit; }

header('X-Robots-Tag: noindex');
header('Referrer-Policy: no-referrer');   // le code du lien ne part ni vers d'autres sites, ni vers la mesure d'audience
header('X-Content-Type-Options: nosniff');

/** Champs demandés du partage, ou null s'il n'est pas lisible. */
function lire(string $projet, string $code, array $champs): ?array {
  if ($projet === '') return null;
  $url = "https://firestore.googleapis.com/v1/projects/$projet/databases/(default)/documents/shares/$code?"
    . implode('&', array_map(fn($c) => 'mask.fieldPaths=' . $c, $champs));
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4]);
  $r = curl_exec($c);
  if ($r === false || curl_getinfo($c, CURLINFO_RESPONSE_CODE) !== 200) return null;
  return json_decode($r, true)['fields'] ?? null;
}
$projet = PROJETS[$hote] ?? '';

if (isset($_GET['image'])) {
  $jpg = base64_decode(lire($projet, $code, ['image'])['image']['bytesValue'] ?? '', true);
  if (!$jpg || substr($jpg, 0, 3) !== "\xff\xd8\xff") { header('Cache-Control: no-store'); header('Location: ' . $base . IMAGE, true, 302); exit; }
  header('Content-Type: image/jpeg');
  header('Content-Length: ' . strlen($jpg));
  header('Cache-Control: private, max-age=600');
  echo $jpg;
  exit;
}

$lu = lire($projet, $code, ['project', 'image']);
$titre = json_decode($lu['project']['stringValue'] ?? '', true)['title'] ?? '';
$titre = is_string($titre) ? trim(preg_replace('/\s+/u', ' ', $titre) ?? '') : '';
$titre = $titre !== '' ? mb_substr($titre, 0, 120) : 'Votre parcours, en une affiche.';
$image = $base . (isset($lu['image']['bytesValue']) ? "a/$code.jpg" : IMAGE);
$texte = $lu ? "Une affiche faite avec MY TRACK Editions. Ouvrez le lien pour la voir et la modifier : il est valable 72 heures." : 'Un chemin balisé ou votre trace GPX, à pied ou à vélo : le site dessine le tracé, les étapes et le relief.';
$e = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$cible = './../#s=' . $code;
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
?>
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= $e($titre) ?> · MY TRACK Editions</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="MY TRACK Editions">
<meta property="og:locale" content="fr_FR">
<meta property="og:url" content="<?= $e("{$base}a/$code") ?>">
<meta property="og:title" content="<?= $e($titre) ?>">
<meta property="og:description" content="<?= $e($texte) ?>">
<meta property="og:image" content="<?= $e($image) ?>">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace(<?= json_encode($cible) ?>);</script>
</head>
<body><p><a href="<?= $e($cible) ?>">Ouvrir l'affiche</a></p></body>
</html>
