<?php
// POW! Paws of War — leaderboard global sederhana (tanpa database).
// Taruh folder api/ di hosting PHP 7.4+. Data disimpan di api/data/scores.json (dibuat otomatis).
// GET  -> {"top":[...20 teratas]}
// POST -> body JSON {name,score,time,kills,level,loop,bosses,bossPts,weapon,wave}  (v0.5: + wave)

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const MAX_KEEP = 100;
const SHOW = 20;
const RATE_SEC = 20;

$dir = __DIR__ . '/data';
if (!is_dir($dir)) { @mkdir($dir, 0755, true); @file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n"); }
$file = $dir . '/scores.json';
$rateFile = $dir . '/rate.json';

function out($code, $arr) { http_response_code($code); echo json_encode($arr, JSON_UNESCAPED_UNICODE); exit; }

function load_scores($fp) {
  rewind($fp);
  $raw = stream_get_contents($fp);
  $a = json_decode($raw ?: '[]', true);
  return is_array($a) ? $a : [];
}
function public_row($r) {
  return ['name' => $r['name'], 'score' => $r['score'], 'time' => $r['time'], 'kills' => $r['kills'], 'level' => $r['level'], 'loop' => $r['loop'], 'bosses' => $r['bosses'], 'weapon' => $r['weapon'], 'date' => $r['date'], 'wave' => isset($r['wave']) ? $r['wave'] : 0];
}

$fp = @fopen($file, 'c+');
if (!$fp) out(500, ['ok' => false, 'err' => 'storage']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  flock($fp, LOCK_SH);
  $s = load_scores($fp);
  flock($fp, LOCK_UN); fclose($fp);
  out(200, ['top' => array_map('public_row', array_slice($s, 0, SHOW))]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['ok' => false, 'err' => 'method']);

$body = file_get_contents('php://input', false, null, 0, 2048);
$in = json_decode($body ?: '', true);
if (!is_array($in)) out(400, ['ok' => false, 'err' => 'json']);

$name = isset($in['name']) ? trim((string)$in['name']) : '';
if (!preg_match('/^[\p{L}\p{N} _\-]{1,12}$/u', $name)) out(400, ['ok' => false, 'err' => 'name']);
$int = function ($k, $max) use ($in) { $v = isset($in[$k]) ? $in[$k] : -1; if (!is_numeric($v)) return -1; $v = (int)floor($v); return ($v < 0 || $v > $max) ? -1 : $v; };
$time = $int('time', 7200); $kills = $int('kills', 400000); $level = $int('level', 500);
$loop = $int('loop', 50); $bosses = $int('bosses', 200); $bossPts = $int('bossPts', 6000); $score = $int('score', 100000000);
$wave = $int('wave', 2000);
foreach ([$time, $kills, $level, $loop, $bosses, $bossPts, $score, $wave] as $v) if ($v < 0) out(400, ['ok' => false, 'err' => 'range']);
$weapon = isset($in['weapon']) && in_array($in['weapon'], ['spear', 'sword', 'bow', 'staff'], true) ? $in['weapon'] : 'sword';

// cek kewajaran (bukan anti-cheat sempurna — game berjalan di browser)
$expect = 10 * $kills + 5 * $time + 1000 * $bossPts + 50 * $level + 300 * $wave;
if (abs($expect - $score) > 60) out(400, ['ok' => false, 'err' => 'score']);
if ($kills > $time * 45 + 50) out(400, ['ok' => false, 'err' => 'kills']);
if ($bosses > floor($wave / 5) + 1) out(400, ['ok' => false, 'err' => 'boss']);
if ($wave > floor($time / 6) + 2) out(400, ['ok' => false, 'err' => 'wave']);
if ($level > $time / 3 + 5) out(400, ['ok' => false, 'err' => 'level']);

// rate limit per IP (di-hash)
// garam hash acak per server (tidak ada nilai rahasia di kode): dari env POW_SALT, atau dibuat sekali di data/salt.txt
$saltFile = $dir . '/salt.txt';
$salt = getenv('POW_SALT') ?: (is_file($saltFile) ? trim((string)@file_get_contents($saltFile)) : '');
if ($salt === '') { $salt = bin2hex(random_bytes(16)); @file_put_contents($saltFile, $salt, LOCK_EX); }
$ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . $salt);
$rf = @fopen($rateFile, 'c+');
if ($rf) {
  flock($rf, LOCK_EX);
  $rate = json_decode(stream_get_contents($rf) ?: '{}', true); if (!is_array($rate)) $rate = [];
  $now = time();
  foreach ($rate as $k => $tm) if ($now - $tm > 3600) unset($rate[$k]);
  if (isset($rate[$ip]) && $now - $rate[$ip] < RATE_SEC) { flock($rf, LOCK_UN); fclose($rf); out(429, ['ok' => false, 'err' => 'rate']); }
  $rate[$ip] = $now;
  ftruncate($rf, 0); rewind($rf); fwrite($rf, json_encode($rate)); fflush($rf);
  flock($rf, LOCK_UN); fclose($rf);
}

flock($fp, LOCK_EX);
$s = load_scores($fp);
$row = ['name' => $name, 'score' => $score, 'time' => $time, 'kills' => $kills, 'level' => $level, 'loop' => $loop, 'bosses' => $bosses, 'weapon' => $weapon, 'date' => time() * 1000, 'wave' => $wave];
$s[] = $row;
usort($s, function ($a, $b) { return $b['score'] <=> $a['score']; });
$s = array_slice($s, 0, MAX_KEEP);
$rank = -1;
foreach ($s as $i => $r) if ($r === $row) { $rank = $i; break; }
ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($s, JSON_UNESCAPED_UNICODE)); fflush($fp);
flock($fp, LOCK_UN); fclose($fp);

out(200, ['ok' => true, 'rank' => $rank, 'top' => array_map('public_row', array_slice($s, 0, SHOW))]);
