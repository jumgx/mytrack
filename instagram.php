<?php
// Dernières publications de @mytrackeditions, pour le bloc « Instagram » de l'accueil (js/instagram.js).
//   instagram.php            liste (JSON)        instagram.php?image=ID   image d'une publication
//   instagram.php?reglage    page où coller la clé d'accès, sur la préprod seulement
// Le serveur lit Instagram au plus une fois par heure et garde une copie : le navigateur des visiteurs ne contacte jamais Meta.
// La clé et la copie sont hors du site, dans ~/mytrack-instagram/, commun à la prod et à la préprod. Rien de secret ici : le dépôt est public.
// La clé dure 60 jours et se renouvelle toute seule, voir hebergement/README.md.
declare(strict_types=1);

const COMPTE = 'mytrackeditions';
const NOMBRE = 4;                 // publications montrées
const LECTURE = 3600;             // secondes entre deux lectures d'Instagram
const RENOUVELER = 7 * 86400;     // âge de la clé à partir duquel on la prolonge de 60 jours
const PREVENIR = 2 * 86400;       // panne assez longue pour écrire à hello@
const LARGEUR = 640;              // pixels, images copiées
const CONTACT = 'hello@mytrackeditions.com';
define('API', PHP_SAPI === 'cli-server' ? (getenv('INSTAGRAM_API') ?: '') : 'https://graph.instagram.com/');   // remplacée seulement par les essais en local

$preprod = basename(__DIR__) === 'site' && basename(dirname(__DIR__)) === 'mytrack-preprod';
$dossier = dirname(__DIR__, $preprod ? 2 : 1) . '/mytrack-instagram';

header('X-Robots-Tag: noindex');
header('X-Content-Type-Options: nosniff');

function garder(string $chemin, string $contenu): bool {
  $tmp = $chemin . '.' . bin2hex(random_bytes(4)) . '.tmp';
  if (@file_put_contents($tmp, $contenu) !== strlen($contenu)) { @unlink($tmp); return false; }
  @chmod($tmp, 0600);
  return @rename($tmp, $chemin);
}
function charger(string $chemin): array {
  $d = json_decode((string) @file_get_contents($chemin), true);
  return is_array($d) ? $d : [];
}
function ecrire(string $chemin, array $d): bool {
  $j = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
  return $j !== false && garder($chemin, $j);
}

/** Réponse d'Instagram, ou ['error' => [...]]. */
function instagram(string $chemin, array $parametres): array {
  $c = curl_init(API . $chemin . '?' . http_build_query($parametres));
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 12]);
  $r = curl_exec($c);
  $d = is_string($r) ? json_decode($r, true) : null;
  if (!is_array($d)) return ['error' => ['code' => 0, 'message' => 'Instagram ne répond pas.']];
  return $d;
}

/** Copie réduite d'une image d'Instagram. */
function copier(string $url, string $cible): bool {
  $hote = strtolower((string) parse_url($url, PHP_URL_HOST));
  if (PHP_SAPI !== 'cli-server' && (parse_url($url, PHP_URL_SCHEME) !== 'https' || !preg_match('/(^|\.)(cdninstagram\.com|fbcdn\.net)$/D', $hote))) return false;
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 15, CURLOPT_FAILONERROR => true,
    CURLOPT_NOPROGRESS => false, CURLOPT_PROGRESSFUNCTION => fn($c, $total, $recu) => $recu > 12_000_000 ? 1 : 0]);
  $octets = curl_exec($c);
  $taille = is_string($octets) ? @getimagesizefromstring($octets) : false;
  if (!$taille || $taille[0] < 50 || $taille[0] * $taille[1] > 12_000_000) return false;
  if (!function_exists('imagecreatefromstring')) return $taille[2] === IMAGETYPE_JPEG && garder($cible, $octets);
  $image = @imagecreatefromstring($octets);
  if (!$image) return false;
  if ($taille[0] > LARGEUR) $image = imagescale($image, LARGEUR, -1, IMG_BICUBIC);
  if (!$image) return false;
  imageinterlace($image, true);
  ob_start(); $bon = imagejpeg($image, null, 82); $jpg = (string) ob_get_clean();
  return $bon && $jpg !== '' && garder($cible, $jpg);
}

/** Lit Instagram et réécrit la copie. Une panne laisse la copie précédente en place. Rend null, ou l'erreur. */
function lire_instagram(string $dossier): ?string {
  $cle = charger("$dossier/cle.json");
  if (!is_string($cle['cle'] ?? null)) return 'Aucune clé.';
  if (time() - ($cle['le'] ?? 0) > RENOUVELER) {
    $r = instagram('refresh_access_token', ['grant_type' => 'ig_refresh_token', 'access_token' => $cle['cle']]);
    if (is_string($r['access_token'] ?? null)) {
      $cle = ['cle' => $r['access_token'], 'le' => time(), 'fin' => time() + (int) ($r['expires_in'] ?? 0)];
      ecrire("$dossier/cle.json", $cle);
    }
  }
  $champs = 'id,media_type,media_url,thumbnail_url,permalink,timestamp';
  $r = instagram('me/media', ['fields' => "$champs,caption,alt_text", 'limit' => NOMBRE + 4, 'access_token' => $cle['cle']]);
  // code 100 : champ refusé. La légende et le texte alternatif sont un plus, pas une condition.
  if (($r['error']['code'] ?? null) === 100) $r = instagram('me/media', ['fields' => $champs, 'limit' => NOMBRE + 4, 'access_token' => $cle['cle']]);

  $flux = charger("$dossier/flux.json");
  if (!is_array($r['data'] ?? null)) {
    $erreur = is_string($r['error']['message'] ?? null) ? $r['error']['message'] : 'Réponse illisible.';
    $flux['panne'] ??= time();
    $flux['erreur'] = mb_substr($erreur, 0, 300);
    if (time() - $flux['panne'] > PREVENIR && empty($flux['prevenu'])) {
      $flux['prevenu'] = @mail(CONTACT, '=?UTF-8?B?' . base64_encode('[Site] Le flux Instagram ne se met plus à jour') . '?=',
        chunk_split(base64_encode("Le site montre toujours les dernières publications connues, mais Instagram refuse la clé d'accès ou ne répond plus.\n\n"
          . "Réponse d'Instagram : {$flux['erreur']}\n\nPour remettre une clé : https://preprod.mytrackeditions.com/instagram.php?reglage\n")),
        ['From' => 'MY TRACK Editions <' . CONTACT . '>', 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=utf-8', 'Content-Transfer-Encoding' => 'base64']);
    }
    ecrire("$dossier/flux.json", $flux);
    return $flux['erreur'];
  }

  $posts = [];
  foreach ($r['data'] as $p) {
    if (count($posts) === NOMBRE) break;
    $id = (string) ($p['id'] ?? ''); $lien = (string) ($p['permalink'] ?? '');
    $video = ($p['media_type'] ?? '') === 'VIDEO';
    $source = (string) ($p['thumbnail_url'] ?? ($video ? '' : ($p['media_url'] ?? '')));
    if (!preg_match('/^\d{1,30}$/D', $id) || !preg_match('~^https://www\.instagram\.com/[\w./-]+$~D', $lien)) continue;
    if (!is_file("$dossier/$id.jpg") && !($source !== '' && copier($source, "$dossier/$id.jpg"))) continue;
    $texte = trim((string) ($p['alt_text'] ?? '')) ?: trim(strtok(trim((string) ($p['caption'] ?? '')), "\n") ?: '');
    $posts[] = ['id' => $id, 'lien' => $lien, 'video' => $video, 'date' => substr((string) ($p['timestamp'] ?? ''), 0, 10), 'texte' => mb_substr($texte, 0, 200)];
  }
  // Images impossibles à copier : on garde l'ancienne liste. Compte sans publication : liste vide.
  if (!$posts && $r['data']) return 'Les images n\'ont pas pu être copiées.';
  if (!ecrire("$dossier/flux.json", ['posts' => $posts, 'lu' => time()])) return "Écriture impossible dans $dossier.";
  // Une publication supprimée ou archivée sur Instagram disparaît aussi d'ici.
  foreach (glob("$dossier/*.jpg") ?: [] as $f) if (!in_array(basename($f, '.jpg'), array_column($posts, 'id'), true)) @unlink($f);
  return null;
}

/* ------------------------------------------------ image */
if (isset($_GET['image'])) {
  $id = is_string($_GET['image']) ? $_GET['image'] : '';
  $f = "$dossier/$id.jpg";
  if (!preg_match('/^\d{1,30}$/D', $id) || !is_file($f)) { http_response_code(404); header('Cache-Control: no-store'); exit; }
  header('Content-Type: image/jpeg');
  header('Content-Length: ' . filesize($f));
  header('Cache-Control: public, max-age=604800');
  readfile($f);
  exit;
}

/* ------------------------------------------------ page de réglage : préprod seulement, derrière son mot de passe */
if (isset($_GET['reglage'])) {
  header('Cache-Control: no-store');
  if (!$preprod) { http_response_code(404); exit('Introuvable'); }
  $e = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
  $message = ''; $bon = false;
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $cle = is_string($_POST['cle'] ?? null) ? preg_replace('/\s+/', '', $_POST['cle']) : '';
    if (!preg_match('/^[\w.|-]{40,1000}$/D', (string) $cle)) $message = "Ce n'est pas une clé complète. Copiez-la en entier depuis Meta, puis collez-la de nouveau.";
    elseif (str_starts_with($cle, 'EA')) $message = "Cette clé vient de la connexion Facebook. Il faut celle de « API setup with Instagram login » : elle commence par IG.";
    else {
      // Seule une clé du compte @mytrackeditions est acceptée : cette page ne peut donc pas servir à afficher un autre compte.
      $moi = instagram('me', ['fields' => 'username', 'access_token' => $cle]);
      $nom = $moi['username'] ?? $moi['data'][0]['username'] ?? null;
      if ($nom !== COMPTE) $message = is_string($nom) ? "Cette clé est celle de @$nom, pas de @" . COMPTE . '.' : 'Instagram refuse cette clé : ' . (is_string($moi['error']['message'] ?? null) ? $moi['error']['message'] : 'réponse illisible') . '.';
      else {
        if (!is_dir($dossier)) @mkdir($dossier, 0700, true);
        // Neuve, la clé vaut 60 jours. « le » sert à savoir quand la prolonger.
        if (!garder("$dossier/.htaccess", "Require all denied\n") || !ecrire("$dossier/cle.json", ['cle' => $cle, 'le' => time(), 'fin' => time() + 60 * 86400])) $message = "La clé est bonne, mais le serveur n'a pas pu l'enregistrer.";
        else { $erreur = lire_instagram($dossier); $bon = $erreur === null; $message = $bon ? "C'est relié. L'accueil montre maintenant vos dernières publications." : "La clé est enregistrée, mais la lecture a échoué : $erreur"; }
      }
    }
  }
  $flux = charger("$dossier/flux.json"); $cle = charger("$dossier/cle.json");
  $jour = fn(int $t): string => (new DateTime("@$t"))->setTimezone(new DateTimeZone('Europe/Paris'))->format('d/m/Y à H:i');
  header('Content-Type: text/html; charset=utf-8');
  header('Referrer-Policy: no-referrer');
  header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
?>
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relier Instagram · MY TRACK Editions</title>
<style>
body{margin:0 auto;padding:32px 20px;max-width:620px;font:17px/1.5 system-ui,sans-serif;color:#1a1c19;background:#fff}
h1{font-size:28px;line-height:1.2}label{display:block;font-weight:600;margin:24px 0 8px}
textarea{box-sizing:border-box;width:100%;height:120px;padding:12px;border:1px solid #8d8c84;border-radius:12px;font:15px/1.4 monospace}
button{margin-top:14px;min-height:52px;padding:0 26px;border:0;border-radius:999px;background:#1a1c19;color:#fff;font:600 17px system-ui,sans-serif}
.m{padding:14px 16px;border-radius:12px;background:#fdecea;color:#7a1c12}.m.ok{background:#e7f5ec;color:#14532d}
.g{display:grid;grid-template-columns:repeat(4,1fr);margin-top:16px}.g img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover}
</style>
</head>
<body>
<h1>Relier le site à @<?= COMPTE ?></h1>
<?php if ($message !== '') { ?><p class="m<?= $bon ? ' ok' : '' ?>" role="status"><?= $e($message) ?></p><?php } ?>
<p><?php if (isset($cle['cle'])) { ?>Clé en place, prolongée automatiquement. Fin actuelle&nbsp;: <?= $e($jour((int) $cle['fin'])) ?>.<?php } else { ?>Aucune clé pour l'instant&nbsp;: l'accueil montre les publications du 28 décembre 2026.<?php } ?></p>
<?php if (isset($flux['lu'])) { ?><p>Dernière lecture d'Instagram&nbsp;: <?= $e($jour((int) $flux['lu'])) ?>.</p><?php } ?>
<?php if (isset($flux['erreur'])) { ?><p class="m">Dernière erreur&nbsp;: <?= $e($flux['erreur']) ?></p><?php } ?>
<?php if (!empty($flux['posts'])) { ?><div class="g"><?php foreach ($flux['posts'] as $p) { ?><img src="instagram.php?image=<?= $e($p['id']) ?>" alt="<?= $e($p['texte']) ?>"><?php } ?></div><?php } ?>
<form method="post" action="instagram.php?reglage" autocomplete="off">
  <label for="cle">Clé d'accès Instagram</label>
  <textarea id="cle" name="cle" required spellcheck="false" autocapitalize="off"></textarea>
  <button type="submit">Relier</button>
</form>
<p>La clé reste sur votre hébergement OVH, hors du site. Ne l'envoyez à personne, ni par message.</p>
</body>
</html>
<?php
  exit;
}

/* ------------------------------------------------ liste */
$flux = charger("$dossier/flux.json");
$sortie = json_encode(['posts' => $flux['posts'] ?? null], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=300');
header('Content-Length: ' . strlen($sortie));
echo $sortie;

// La réponse est partie : si la copie a plus d'une heure, on relit Instagram sans faire attendre la personne.
if (!is_file("$dossier/cle.json")) exit;
ignore_user_abort(true);
if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); else { while (ob_get_level()) ob_end_flush(); flush(); }
$verrou = @fopen("$dossier/verrou", 'c+');
if (!$verrou || !flock($verrou, LOCK_EX | LOCK_NB)) exit;             // une autre visite s'en occupe
if (time() - (int) stream_get_contents($verrou) < LECTURE) exit;      // date du dernier essai, réussi ou non
ftruncate($verrou, 0); rewind($verrou); fwrite($verrou, (string) time()); fflush($verrou);
@set_time_limit(120);
lire_instagram($dossier);
