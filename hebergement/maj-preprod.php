<?php
// Copie la branche « preprod » du dépôt public dans le dossier de la préprod.
// L'offre OVH Perso n'autorise qu'un seul site relié à Git, déjà pris par la prod.
// À déposer une fois dans mytrack-preprod/site/. Aucun mot de passe ici. Appelé par GitHub à chaque envoi sur la branche.
// Ouvert sans mot de passe (voir .htaccess) : un appel ne peut que recopier la branche publique.
declare(strict_types=1);

const DEPOT = 'jumgx/mytrack';
const BRANCHE = 'preprod';
const GARDER = ['maj-preprod.php', '.well-known'];

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
@set_time_limit(120);
ignore_user_abort(true); // GitHub n'attend que 10 secondes

function fin(int $code, string $texte): void { http_response_code($code); exit($texte . "\n"); }

function lire(string $url, $fichier = null): string {
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_FAILONERROR => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 90, CURLOPT_USERAGENT => 'preprod']
    + ($fichier ? [CURLOPT_FILE => $fichier] : [CURLOPT_RETURNTRANSFER => true]));
  $r = curl_exec($c);
  if ($r === false) fin(502, 'GitHub ne répond pas : ' . curl_error($c));
  return $fichier ? '' : $r;
}

$site = __DIR__;
// Garde-fou : ce fichier ne fait rien ailleurs que dans le dossier de la préprod, donc jamais dans www.
if (basename($site) !== 'site' || basename(dirname($site)) !== 'mytrack-preprod') fin(404, 'Introuvable');
if (!function_exists('curl_init') || !class_exists('ZipArchive')) fin(500, 'Il manque curl ou zip à ce serveur PHP.');

$etat = dirname($site) . '/.version-preprod';
$verrou = @fopen($etat, 'c+');
if (!$verrou) fin(500, 'Écriture impossible dans le dossier mytrack-preprod.');
flock($verrou, LOCK_EX);

$refs = lire('https://github.com/' . DEPOT . '.git/info/refs?service=git-upload-pack');
if (!preg_match('~([0-9a-f]{40}) refs/heads/' . BRANCHE . '\n~', $refs, $m)) fin(502, 'Branche introuvable.');
$version = $m[1];
$courte = substr($version, 0, 7);
if (trim((string) stream_get_contents($verrou)) === $version) fin(200, "Déjà à jour ($courte).");

$archive = tmpfile();
lire('https://codeload.github.com/' . DEPOT . '/zip/' . $version, $archive);
fflush($archive);
$zip = new ZipArchive();
if ($zip->open(stream_get_meta_data($archive)['uri']) !== true) fin(502, 'Archive illisible.');

// Tout lire et contrôler avant d'écrire.
$fichiers = [];
for ($i = 0; $i < $zip->numFiles; $i++) {
  $nom = $zip->getNameIndex($i);
  $chemin = substr($nom, strpos($nom, '/') + 1); // le premier dossier de l'archive porte le nom du dépôt
  if ($chemin === '' || str_ends_with($chemin, '/')) continue;
  if (preg_match('~(^|/)\.\.?(/|$)|\\\\|^/~', $chemin)) fin(502, 'Archive refusée.');
  if (in_array(explode('/', $chemin)[0], GARDER, true)) continue;
  $fichiers[$chemin] = $i;
}
if (!isset($fichiers['index.html'], $fichiers['.htaccess'])) fin(502, 'Archive incomplète.');

// Écrire à côté puis renommer : un visiteur ne reçoit jamais un fichier à moitié copié.
foreach ($fichiers as $chemin => $i) {
  $cible = "$site/$chemin";
  $dossier = dirname($cible);
  if (!is_dir($dossier) && !@mkdir($dossier, 0755, true)) fin(500, "Dossier impossible à créer : $chemin");
  $contenu = $zip->getFromIndex($i);
  if ($contenu === false || @file_put_contents("$cible.tmp", $contenu) !== strlen($contenu) || !@rename("$cible.tmp", $cible)) fin(500, "Écriture impossible : $chemin");
}

// Retirer ce qui n'est plus dans la branche.
$retires = 0;
$parcours = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($site, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
foreach ($parcours as $f) {
  $chemin = substr($f->getPathname(), strlen($site) + 1);
  if (in_array(explode('/', $chemin)[0], GARDER, true)) continue;
  if ($f->isDir() && !$f->isLink()) @rmdir($f->getPathname()); // sans effet si le dossier n'est pas vide
  elseif (!isset($fichiers[$chemin]) && @unlink($f->getPathname())) $retires++;
}

ftruncate($verrou, 0); rewind($verrou); fwrite($verrou, $version); fflush($verrou);
fin(200, "Préprod mise à jour ($courte) : " . count($fichiers) . " fichiers copiés, $retires retirés.");
