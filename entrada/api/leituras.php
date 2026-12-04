<?php
// Leituras da missa do dia para a Liturgia diária do app (Missas → Liturgia diária).
// GET ?fonte=1|2&data=AAAA-MM-DD → JSON { fonte, data, titulo, leituras: [{ tipo, ref, linhas: [{ t, f? (negrito), r? (refrão) }] }] }
// O texto não fica no app nem no repositório: é buscado na hora, na página pública do dia, e guardado só em cache
// temporário no servidor (fora do public_html), para não repetir a busca a cada abertura.
//   fonte 1: qualquer data (página do dia por ?date=)
//   fonte 2: só os dias que a página inicial lista (o mês atual)

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('X-Content-Type-Options: nosniff');
date_default_timezone_set('America/Sao_Paulo');

function responder($dados, $codigo = 200, $maxAge = 3600) {
  http_response_code($codigo);
  header('Cache-Control: ' . ($codigo === 200 ? "public, max-age=$maxAge" : 'no-store'));
  echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function erro($msg, $codigo = 502) { responder(['erro' => $msg], $codigo); }

$fonte = $_GET['fonte'] ?? '1';
$data = $_GET['data'] ?? date('Y-m-d');
if (!in_array($fonte, ['1', '2'], true)) erro('Opção inválida.', 400);
if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $data, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) erro('Data inválida.', 400);
[$ano, $mes, $dia] = [(int)$m[1], (int)$m[2], (int)$m[3]];

// cache: dias passados mudam raramente (30 dias); hoje e futuros podem ser corrigidos pela fonte (6 h)
$pasta = dirname(__DIR__, 2) . '/cache-leituras';
if (!is_dir($pasta)) @mkdir($pasta, 0700, true);
if (!is_dir($pasta) || !is_writable($pasta)) $pasta = sys_get_temp_dir() . '/cifraorante-leituras';
if (!is_dir($pasta)) @mkdir($pasta, 0700, true);
$arq = "$pasta/f$fonte-$data.json";
$passado = $data < date('Y-m-d');
$validade = $passado ? 30 * 86400 : 6 * 3600;
if (is_file($arq) && time() - filemtime($arq) < $validade) {
  $c = json_decode(file_get_contents($arq), true);
  if ($c) responder($c, 200, $passado ? 86400 : 3600);
}

function baixar($url) {
  $ch = curl_init($url);
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3,
    CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
    CURLOPT_USERAGENT => 'Mozilla/5.0 (Linux; Android 14) CifraOrante/1.0',
  ]);
  $h = curl_exec($ch);
  $cod = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  curl_close($ch);
  return ($h !== false && $cod === 200) ? $h : null;
}
function limpo($s) {
  $s = html_entity_decode(strip_tags($s), ENT_QUOTES | ENT_HTML5, 'UTF-8');
  $s = str_replace("\u{00A0}", ' ', $s);
  return trim(preg_replace('/\s+/u', ' ', $s));
}
function tipoDe($rotulo) {
  $r = mb_strtolower($rotulo, 'UTF-8');
  if (preg_match('/^(1|primeira)/u', $r)) return '1ª Leitura';
  if (preg_match('/^(2|segunda)/u', $r)) return '2ª Leitura';
  if (str_starts_with($r, 'salmo') || str_starts_with($r, 'respons')) return 'Salmo';
  if (str_starts_with($r, 'evangelho') || str_starts_with($r, 'proclama')) return 'Evangelho';
  return null;
}

// ---- fonte 1: página do dia; cabeçalhos em <b>, linhas separadas por <br> ----
function fonte1($data) {
  $h = baixar('https://sagradaliturgia.com.br/liturgia_diaria.php?date=' . $data);
  if (!$h) return null;
  if (!preg_match('~<center>(.*?)</center>\s*<hr>(.*)~s', $h, $p)) return null;
  $cab = array_values(array_filter(array_map('limpo', preg_split('~<br\s*/?>~i', $p[1]))));
  $titulo = $cab[1] ?? '';
  $corpo = preg_split('~<div data-role="footer"~', $p[2])[0];
  $refEv = preg_match('~Evangelho do dia:\s*([^<]+)~u', $corpo, $e) ? limpo($e[1]) : '';
  // divide em blocos pelos <b>...</b>
  $partes = preg_split('~<b>(.*?)</b>~s', $corpo, -1, PREG_SPLIT_DELIM_CAPTURE);
  $leituras = [];
  $atual = null;
  for ($i = 1; $i < count($partes); $i += 2) {
    $cabeca = limpo($partes[$i]);
    $texto = $partes[$i + 1] ?? '';
    if (preg_match('/^coment/iu', $cabeca)) break;
    $tipo = tipoDe($cabeca);
    if ($tipo === 'Evangelho' && $atual && $atual['tipo'] === 'Evangelho') {
      $atual['linhas'][] = ['t' => $cabeca, 'f' => true];        // "Proclamação do Evangelho..." no mesmo bloco
    } elseif ($tipo) {
      if ($atual) $leituras[] = $atual;
      $ref = $tipo === 'Evangelho' ? $refEv : (str_contains($cabeca, ':') ? trim(explode(':', $cabeca, 2)[1]) : $cabeca);
      $atual = ['tipo' => $tipo, 'ref' => $ref, 'linhas' => []];
      if ($tipo === 'Evangelho') $atual['linhas'][] = ['t' => $cabeca, 'f' => true];
    } elseif ($atual && $cabeca !== '') {
      $atual['linhas'][] = ['t' => $cabeca, 'f' => true];
    }
    if (!$atual) continue;
    foreach (preg_split('~<br\s*/?>~i', $texto) as $l) {
      $l = limpo($l);
      if ($l === '') continue;
      if (preg_match('/^R\s*[:.]\s*(.*)$/u', $l, $r)) $atual['linhas'][] = ['t' => $r[1], 'r' => true];
      else $atual['linhas'][] = ['t' => $l];
    }
  }
  if ($atual) $leituras[] = $atual;
  return $leituras ? ['titulo' => $titulo, 'leituras' => $leituras] : null;
}

// ---- fonte 2: abas (rótulo + referência) e um painel por leitura com parágrafos ----
function fonte2($ano, $mes, $dia) {
  $inicio = baixar('https://liturgia.cancaonova.com/pb/');
  if (!$inicio) return null;
  $h = null;
  $q = "sDia=$dia&(?:amp;)?sMes=$mes&(?:amp;)?sAno=$ano";
  if (preg_match('~href="(https://liturgia\.cancaonova\.com/pb/liturgia/[a-z0-9-]+/\?' . $q . ')"~', $inicio, $l)) {
    $h = baixar(html_entity_decode($l[1]));
  }
  if (!$h) return ['fora' => true];
  $doc = new DOMDocument();
  libxml_use_internal_errors(true);
  $doc->loadHTML('<?xml encoding="UTF-8">' . $h);
  libxml_clear_errors();
  $x = new DOMXPath($doc);
  $tit = $x->query('//h1[contains(@class,"entry-title")]')->item(0);
  $titulo = $tit ? trim(preg_replace('/\s*\|\s*$/u', '', limpo($tit->textContent))) : '';
  $leituras = [];
  foreach ($x->query('//ul[@id="leituraTab"]/li/a') as $a) {
    $alvo = ltrim($a->getAttribute('href'), '#');
    if (!preg_match('/^[a-z0-9-]+$/', $alvo)) continue;
    $rot = $x->query('.//label', $a)->item(0);
    $ref = $x->query('.//div[contains(@class,"referencia")]', $a)->item(0);
    $tipo = tipoDe($rot ? limpo($rot->textContent) : '');
    $painel = $x->query('//div[@id="' . $alvo . '"]')->item(0);
    if (!$tipo || !$painel) continue;
    $linhas = [];
    foreach ($x->query('.//p', $painel) as $p) {
      if ($x->query('.//iframe', $p)->length) continue;
      $t = limpo($doc->saveHTML($p));
      if ($t === '') continue;
      $negrito = 0;
      foreach ($x->query('.//strong|.//b', $p) as $s) $negrito += mb_strlen(limpo($s->textContent), 'UTF-8');
      $linha = ['t' => $t];
      if ($negrito >= mb_strlen($t, 'UTF-8') * 0.9) $linha['f'] = true;
      // o título repetido no início ("Primeira Leitura (Is 26,1-6)", "Responsório Sl ...") já vai na referência
      if (!$linhas && preg_match('/^(primeira leitura|segunda leitura|evangelho|respons[óo]rio)\b.*\(?[0-9]/iu', $t)) continue;
      $linhas[] = $linha;
    }
    $leituras[] = ['tipo' => $tipo, 'ref' => $ref ? limpo($ref->textContent) : '', 'linhas' => $linhas];
  }
  return $leituras ? ['titulo' => $titulo, 'leituras' => $leituras] : null;
}

$r = $fonte === '1' ? fonte1($data) : fonte2($ano, $mes, $dia);
if (!empty($r['fora'])) erro('A opção 2 só tem os dias do mês atual. Use a opção 1 para este dia.', 404);
if (!$r) erro('Não foi possível buscar as leituras agora. Tente de novo em instantes.');
$r = ['fonte' => (int)$fonte, 'data' => $data] + $r;
@file_put_contents($arq, json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
responder($r, 200, $passado ? 86400 : 3600);
