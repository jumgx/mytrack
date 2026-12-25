<?php
// Reçoit le formulaire de contact.html et la note demandée après un téléchargement (js/avis.js), et les envoie par e-mail avec la fonction mail() de l'hébergement OVH.
// Pas de mot de passe ici : le dépôt est public. Le destinataire est fixe et la personne ne reçoit jamais de copie,
// pour que le formulaire ne puisse pas servir à écrire à quelqu'un d'autre.
// Contre les robots : champ piège, petit calcul fait par le navigateur (js/envoi.js) et nombre d'envois limité.

const DESTINATAIRE = 'hello@mytrackeditions.com';
const TYPES = ['probleme' => 'Problème', 'amelioration' => 'Amélioration', 'merci' => 'Merci', 'autre' => 'Autre', 'note' => 'Note'];
const BITS = 14;               // même valeur dans js/envoi.js
const PAR_HEURE = 40;          // messages par heure, tout le monde compris
const PAR_HEURE_PERSONNE = 6;  // messages par heure depuis une même adresse IP

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function repondre(int $code, ?string $erreur = null): void {
  http_response_code($code);
  echo json_encode($erreur === null ? ['ok' => true] : ['ok' => false, 'erreur' => $erreur], JSON_UNESCAPED_UNICODE);
  exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Allow: POST'); repondre(405, "Le formulaire est sur la page contact.html."); }
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origine !== '' && parse_url($origine, PHP_URL_HOST) !== explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]) repondre(403, "L'envoi a été refusé.");

$d = json_decode((string) file_get_contents('php://input', false, null, 0, 60000), true);
if (!is_array($d)) repondre(400, "L'envoi n'a pas marché.");
$lire = fn(string $k): string => is_string($d[$k] ?? null) ? trim($d[$k]) : '';

if ($lire('site') !== '') repondre(200);   // piège rempli : un robot, à qui on ne dit rien

$type = $lire('type'); $message = $lire('message'); $nom = $lire('nom'); $email = $lire('email'); $rando = $lire('rando');
if (!isset(TYPES[$type])) repondre(400, "Choisissez le type de message.");
$note = $type === 'note' ? ($d['note'] ?? null) : null;
if ($type === 'note' && (!is_int($note) || $note < 0 || $note > 5)) repondre(400, "Choisissez une note.");
if (!($note && $message === '') && !preg_match('/^.{1,5000}$/us', $message)) repondre(400, "Le message est vide ou dépasse 5 000 caractères.");
if (!preg_match('/^[^\x00-\x1f\x7f]{0,80}$/u', $nom)) repondre(400, "Le prénom est trop long.");
if (!preg_match('/^[^\x00-\x1f\x7f]{0,80}$/u', $rando)) repondre(400, "Le nom de la rando est trop long.");
// seule l'adresse va dans les en-têtes de l'e-mail : aucun retour à la ligne ni caractère qui en ajouterait une autre
if ($email !== '' && (strlen($email) > 200 || !filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\s,;<>"()]/', $email))) repondre(400, "L'adresse e-mail semble incomplète.");

$t = $d['t'] ?? null; $n = $d['n'] ?? null;
if (!is_int($t) || !is_int($n)) repondre(400, "L'envoi n'a pas marché.");
$h = hash('sha256', "$t\n$message\n$n", true);
if ((((ord($h[0]) << 16) | (ord($h[1]) << 8) | ord($h[2])) >> (24 - BITS)) !== 0) repondre(400, "L'envoi n'a pas marché.");
// date du calcul : tolérante, l'horloge des appareils n'est pas toujours à l'heure
if (abs(microtime(true) * 1000 - $t) > 86400000) repondre(400, "L'horloge de votre appareil semble déréglée.");

// Envois de la dernière heure : date, empreinte de l'adresse IP, empreinte du message (la même personne ne l'envoie pas deux fois).
$qui = substr(hash('sha256', __DIR__ . '|' . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 16);
$quoi = substr(hash('sha256', $qui . $type . $note . $message), 0, 16);
$journal = @fopen(sys_get_temp_dir() . '/mytrack-envois-' . substr(md5(__DIR__), 0, 8) . '.json', 'c+');
$envois = [];
if ($journal && flock($journal, LOCK_EX)) {
  $lus = json_decode((string) stream_get_contents($journal), true);
  $envois = array_values(array_filter(is_array($lus) ? $lus : [], fn($e) => is_array($e) && ($e[0] ?? 0) > time() - 3600));
}
if (in_array($quoi, array_column($envois, 2), true)) repondre(200);   // double clic ou nouvel essai : déjà parti
if (count($envois) >= PAR_HEURE || count(array_keys(array_column($envois, 1), $qui, true)) >= PAR_HEURE_PERSONNE) {
  repondre(429, "Trop de messages sont partis en peu de temps. Réessayez dans une heure.");
}

$intitule = $type === 'note' ? ($note ? "Note $note/5" : 'Commentaire sans note') : TYPES[$type];
$corps = ($message !== '' ? $message : '(sans commentaire)') . "\n\n__________\nType : " . $intitule
  . "\nPrénom : " . ($nom !== '' ? $nom : 'non donné')
  . "\nE-mail : " . ($email !== '' ? $email . ' (« Répondre » lui écrit directement)' : 'non donné, pas de réponse possible');
if ($type === 'probleme' && ($d['appareil'] ?? false) === true) {
  $corps .= "\nNavigateur : " . substr(preg_replace('/[^\x20-\x7e]/', '', $_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300);
}
if ($type === 'note') {
  $corps .= "\nRando : " . ($rando !== '' ? $rando : 'non donnée') . "\n\n" . (($d['garde'] ?? false) === true
    ? 'Pour le publier ou le refuser : https://mytrackeditions.com/#avis-recus'
    : "Cet avis n'a pas pu être enregistré en ligne : il n'existe que dans cet e-mail et ne peut pas être publié depuis le site.");
}
$corps .= "\nEnvoyé depuis " . ($type === 'note' && ($d['apres'] ?? false) === true ? "l'écran Télécharger de mytrackeditions.com" : 'https://mytrackeditions.com/contact.html') . "\n";

$entetes = [
  'From' => 'MY TRACK Editions <' . DESTINATAIRE . '>',   // OVH exige une adresse du domaine
  'Reply-To' => $email !== '' ? $email : DESTINATAIRE,
  'MIME-Version' => '1.0',
  'Content-Type' => 'text/plain; charset=utf-8',
  'Content-Transfer-Encoding' => 'base64',
];
$sujet = '=?UTF-8?B?' . base64_encode('[Avis] ' . $intitule) . '?=';
if (!@mail(DESTINATAIRE, $sujet, chunk_split(base64_encode($corps)), $entetes)) repondre(502, "L'envoi n'a pas marché.");

if ($journal) {
  $envois[] = [time(), $qui, $quoi];
  ftruncate($journal, 0); rewind($journal); fwrite($journal, json_encode($envois)); fclose($journal);
}
repondre(200);
