// Melodia a partir de áudio (gravação, arquivo de áudio, som de uma aba ou YouTube).
// 1) CREPE (vendor/crepe, licença MIT; roda no TensorFlow.js em vendor/tfjs) mede a altura a cada 10 ms;
// 2) as notas são separadas pelo ataque (subida de volume) e pela mudança de altura;
// 3) o tom sai das notas (perfil de Krumhansl) e o andamento do metrônomo ou da pulsação dos ataques;
// 4) cada nota vira figura (colcheia como menor unidade; semicolcheia quando a música pede) e entra no modelo do
//    editor de partitura (js/partitura-modelo.js). Notas em que o app ficou inseguro saem com "duvida: true".
import { novoModelo, alturaTexto } from './partitura-modelo.js';
import { grafar } from './editor-partitura.js';
import { acharEscala, limparNota, grafiaDaEscala } from './escalas.js';

const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// nota MIDI → nome na escala (Ré menor harmônica: Dó♯, não Ré♭); fora da escala, pela armadura
function escrever(midi, escala, grafia) {
  const g = grafia.get(((midi % 12) + 12) % 12);
  if (!g) return grafar(midi, escala.fifths);
  return alturaTexto(g.passo, g.alt, Math.round((midi - NATURAL[g.passo] - g.alt) / 12) - 1);
}

const SR = 16000, JANELA = 1024;
const CENTS0 = 1997.3794084376191;   // bin 0 do CREPE; cada bin = 20 cents

let pronto = null;
async function crepe() {
  pronto ??= (async () => {
    const tf = await import('../vendor/tfjs/tf.fesm.min.js');
    try { if (!(await tf.setBackend('webgl'))) throw 0; } catch { await tf.setBackend('cpu'); }
    await tf.ready();
    const m = await tf.loadLayersModel(new URL('../vendor/crepe/model.json', import.meta.url).href);
    return { tf, m };
  })();
  pronto.catch(() => { pronto = null; });
  return pronto;
}

// AudioBuffer → mono 16 kHz (o CREPE foi treinado assim); de/ate em segundos
async function para16k(buffer, de = 0, ate = buffer.duration) {
  const dur = Math.max(0.1, Math.min(buffer.duration, ate) - de);
  const off = new OfflineAudioContext(1, Math.ceil(dur * SR), SR);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start(0, de, dur);
  return (await off.startRendering()).getChannelData(0);
}

// Altura, confiança e volume a cada quadro
export async function medirAlturas(buffer, { de = 0, ate, passoMs = 10, aoProgresso } = {}) {
  const { tf, m } = await crepe();
  const x = await para16k(buffer, de, ate);
  const passo = Math.round(SR * passoMs / 1000);
  const n = Math.max(0, Math.floor((x.length - JANELA) / passo) + 1);
  const r = { n, passo: passoMs / 1000, inicio: JANELA / 2 / SR, midi: new Float32Array(n), conf: new Float32Array(n), rms: new Float32Array(n) };
  const LOTE = 256;
  for (let i0 = 0; i0 < n; i0 += LOTE) {
    const k = Math.min(LOTE, n - i0);
    const quadros = new Float32Array(k * JANELA);
    for (let j = 0; j < k; j++) {
      const ini = (i0 + j) * passo;
      let s = 0, s2 = 0;
      for (let t = 0; t < JANELA; t++) { const v = x[ini + t]; s += v; s2 += v * v; }
      const media = s / JANELA, desvio = Math.sqrt(Math.max(1e-10, s2 / JANELA - media * media));
      r.rms[i0 + j] = Math.sqrt(s2 / JANELA);
      for (let t = 0; t < JANELA; t++) quadros[j * JANELA + t] = (x[ini + t] - media) / desvio;
    }
    const saida = tf.tidy(() => m.predict(tf.tensor2d(quadros, [k, JANELA])));
    const a = await saida.data();
    saida.dispose();
    for (let j = 0; j < k; j++) {
      let mx = 0, im = 0;
      for (let b = 0; b < 360; b++) { const v = a[j * 360 + b]; if (v > mx) { mx = v; im = b; } }
      let sp = 0, sc = 0;   // média ponderada perto do pico, como no CREPE
      for (let b = Math.max(0, im - 4); b <= Math.min(359, im + 4); b++) { const v = a[j * 360 + b]; sp += v; sc += v * (CENTS0 + 20 * b); }
      const freq = 10 * 2 ** ((sc / sp) / 1200);
      r.midi[i0 + j] = 69 + 12 * Math.log2(freq / 440);
      r.conf[i0 + j] = mx;
    }
    aoProgresso?.(Math.min(1, (i0 + k) / n));
    await new Promise(ok => setTimeout(ok));   // deixa a tela respirar
  }
  return r;
}

// ---------- Notas pelo caminho mais provável (Viterbi), para gravação COM acompanhamento: segue a melodia nota a
// nota; as oscilações do CREPE na mistura não viram nota nova, porque trocar de nota "custa". Medido em 4 vídeos do
// acervo: ritmo 53% (× 41% de separarNotas), alturas 78% (× 81%). Em gravação limpa separarNotas é bem melhor.
export function separarNotasHMM(p, { trocar = 6, silencio = 2.5, min = 0.18 } = {}) {
  const { n } = p, BAIXO = 33, S = 60;   // notas MIDI 33..92 + silêncio
  const topo = percentil(p.rms, 0.95) || 1e-6;
  const db = Array.from(p.rms, v => 20 * Math.log10(Math.max(v, 1e-6) / topo));
  const custo = (t, s) => {
    const c = p.conf[t], fraco = db[t] < -35 ? 3 : 0;
    if (s === S) return 2.2 * c - (fraco ? 2 : 0) + (db[t] > -20 ? 0.4 : 0);
    return c * Math.min(Math.abs(p.midi[t] - (BAIXO + s)), 2.5) * 1.6 + (1 - c) * 1.1 + fraco;
  };
  let D = new Float32Array(S + 1).fill(0);
  const de = new Uint8Array(n * (S + 1));
  for (let s = 0; s <= S; s++) D[s] = custo(0, s);
  for (let t = 1; t < n; t++) {
    let mi = 0; for (let s = 1; s <= S; s++) if (D[s] < D[mi]) mi = s;
    const N2 = new Float32Array(S + 1);
    for (let s = 0; s <= S; s++) {
      const pena = s === S || mi === S ? silencio : trocar;
      let v = D[s], o = s;
      if (D[mi] + pena < v) { v = D[mi] + pena; o = mi; }
      N2[s] = v + custo(t, s); de[t * (S + 1) + s] = o;
    }
    D = N2;
  }
  let s = 0; for (let k = 1; k <= S; k++) if (D[k] < D[s]) s = k;
  const est = new Uint8Array(n);
  for (let t = n - 1; t >= 0; t--) { est[t] = s; s = de[t * (S + 1) + s]; }
  const tQ = i => p.inicio + i * p.passo;
  const notas = [];
  let i = 0;
  while (i < n) {
    if (est[i] === S) { i++; continue; }
    let j = i; while (j < n && est[j] === est[i]) j++;
    if ((j - i) * p.passo >= min) {
      const alvo = BAIXO + est[i], cs = Array.from(p.conf.slice(i, j));
      notas.push({ ini: tQ(i), fim: tQ(j), midi: alvo, conf: cs.reduce((x, y) => x + y, 0) / cs.length, desvio: Math.abs(mediana(Array.from(p.midi.slice(i, j))) - alvo) });
    }
    i = j;
  }
  return notas;
}

const percentil = (arr, p) => { const v = Array.from(arr).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(p * v.length))] || 0; };
const mediana = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// Quadros → notas { ini, fim (s), midi (float), conf, desvio }
export function separarNotas(p, { confMin = 0.5 } = {}) {
  const { n } = p;
  const tQ = i => p.inicio + i * p.passo;
  const topo = percentil(p.rms, 0.95) || 1e-6;
  const db = Array.from(p.rms, v => 20 * Math.log10(Math.max(v, 1e-6) / topo));
  const voz = i => p.conf[i] >= confMin && db[i] > -35;
  const alt = Float32Array.from({ length: n }, (_, i) => mediana(Array.from(p.midi.slice(Math.max(0, i - 2), i + 3))));
  // ataque: o volume sobe mais de 5 dB em ~30 ms vindo de um vale (pega nota repetida na mesma altura)
  const ataque = new Uint8Array(n);
  let ultimoAtaque = -99;
  for (let i = 3; i < n; i++) {
    const vale = Math.min(db[i - 3], db[i - 2], db[i - 1]);
    if (db[i] - vale > 5 && db[i] > -30 && i - ultimoAtaque > 8) { ataque[i] = 1; ultimoAtaque = i; }
  }
  const notas = [];
  let atual = null;
  const fechar = fim => {
    if (!atual) return;
    const corpo = atual.alt.length > 6 ? atual.alt.slice(2) : atual.alt;   // tira o ataque (afinação instável)
    const altura = mediana(corpo);
    const dur = tQ(fim) - atual.ini;
    if (dur >= 0.06) notas.push({ ini: atual.ini, fim: tQ(fim), midi: altura, conf: atual.conf / atual.alt.length, desvio: Math.abs(altura - Math.round(altura)) });
    atual = null;
  };
  let silencio = 0, ataquePendente = 0, ataqueEm = 0;
  for (let i = 0; i < n; i++) {
    // no instante do ataque a confiança do CREPE cai (som ainda sem altura firme): o ataque fica valendo por alguns
    // quadros, até a nota soar — senão duas notas iguais seguidas viram uma só
    if (ataque[i]) { ataquePendente = 6; ataqueEm = i; } else if (ataquePendente) ataquePendente--;
    if (!voz(i)) { if (atual && ++silencio > 3) fechar(i - silencio + 1); continue; }
    silencio = 0;
    const m = alt[i];
    if (!atual) { atual = { ini: tQ(i), alt: [m], conf: p.conf[i], ref: m }; ataquePendente = 0; continue; }
    const mudou = Math.abs(m - atual.ref) > 0.6 && [1, 2].every(k => i + k >= n || Math.abs(alt[i + k] - atual.ref) > 0.6);
    if (mudou || (ataquePendente && atual.alt.length > 6)) {
      const corte = !mudou && ataquePendente ? ataqueEm : i;
      fechar(corte); atual = { ini: tQ(corte), alt: [m], conf: p.conf[i], ref: m }; ataquePendente = 0; continue;
    }
    atual.alt.push(m); atual.conf += p.conf[i];
    if (atual.alt.length <= 5) atual.ref = mediana(atual.alt);
  }
  fechar(n);
  // erro de oitava: nota isolada uma oitava fora das vizinhas
  for (let i = 1; i < notas.length - 1; i++) {
    const a = notas[i - 1].midi, b = notas[i].midi, c = notas[i + 1].midi;
    for (const s of [12, -12]) if (Math.abs(b + s - a) < 5 && Math.abs(b + s - c) < 5 && Math.abs(b - a) > 9) { notas[i].midi += s; notas[i].oitava = true; }
  }
  return notas;
}

// Andamento pela pulsação dos ataques (quando não houve metrônomo): o que deixa os inícios mais perto da grade de colcheias
export function acharAndamento(notas, { min = 50, max = 150 } = {}) {
  const t = notas.map(x => x.ini);
  if (t.length < 4) return { bpm: 80, t0: t[0] || 0 };
  let melhor = null;
  for (let bpm = min; bpm <= max; bpm++) {
    const u = 30 / bpm;   // colcheia
    for (let f = 0; f < 8; f++) {
      const t0 = t[0] - (f / 8) * u;
      let erro = 0;
      for (const x of t) { const q = (x - t0) / u; erro += Math.abs(q - Math.round(q)); }
      erro = erro / t.length + 0.0025 * Math.abs(bpm - 84) / 10;   // leve preferência pelos andamentos da missa
      if (!melhor || erro < melhor.erro) melhor = { bpm, t0, erro };
    }
  }
  return { bpm: melhor.bpm, t0: melhor.t0 };
}

const PECAS = [[32, 'w', 0], [24, 'h', 1], [16, 'h', 0], [12, 'q', 1], [8, 'q', 0], [6, 'e', 1], [4, 'e', 0], [3, 's', 1], [2, 's', 0]];
const pedacos = d => { const r = []; for (const [v, f, p] of PECAS) while (d >= v) { r.push({ d: f, p }); d -= v; } return r; };

// Notas (em segundos) → modelo do editor. A grade de tempo vem do metrônomo ou de acharAndamento (bpm + t0, início
// do 1º tempo). oitava: semitons somados na escrita (violão e voz masculina soam uma oitava abaixo do escrito: +12).
// escala: a da música (js/escalas.js; sem ela, achada pelas notas). limpar: 'duvidosas' (padrão: nota fora da escala
// que parece desafinação vai para a escala) | 'todas' | 'nao'.
export function notasParaModelo(notas, { bpm, t0, compasso = [4, 4], titulo = '', escala = null, limpar = 'duvidosas', oitava = 0 } = {}) {
  if (!notas.length) return null;
  const k = escala || acharEscala(notas.map(x => ({ midi: x.midi, peso: x.fim - x.ini })));
  const grafia = grafiaDaEscala(k);
  let limpas = 0;
  const batida = 60 / bpm;   // semínima
  // semicolcheia como unidade se muitas notas forem mais curtas que meia colcheia
  const curtas = notas.filter(x => x.fim - x.ini < batida / 2 * 0.6).length / notas.length;
  const porBatida = curtas > 0.25 ? 4 : 2;   // unidades por semínima
  const unidade = batida / porBatida;
  const DIV = 8 / porBatida;   // divisões do modelo por unidade (semínima = 8)
  const cap = compasso[0] * (32 / compasso[1]);
  // ajuste fino do início (latência do microfone): desloca t0 até ±150 ms para os ataques caírem melhor na grade
  let melhorT0 = t0, menor = Infinity;
  for (let d = -0.15; d <= 0.15; d += 0.01) {
    let e = 0;
    for (const x of notas) { const q = (x.ini - (t0 + d)) / unidade; e += Math.abs(q - Math.round(q)); }
    if (e < menor) { menor = e; melhorT0 = t0 + d; }
  }
  const posicao = t => (t - melhorT0) / unidade;   // tempo (s) → posição na grade (unidades)
  const pos = notas.map(x => Math.round(posicao(x.ini)));
  for (let i = 1; i < pos.length; i++) if (pos[i] <= pos[i - 1]) pos[i] = pos[i - 1] + 1;
  // começou antes do 1º tempo (anacruse): volta um compasso inteiro, com pausa no começo
  const base = Math.floor(pos[0] * DIV / cap) * cap / DIV;
  const eventos = [];
  const empurrar = (a, divs, extra = {}) => {
    const ps = pedacos(divs);
    ps.forEach((x, i) => eventos.push({ a, d: x.d, p: x.p, s: [], h: [], ...(a && i < ps.length - 1 ? { lig: true } : {}), ...extra }));
  };
  let cursor = base;
  notas.forEach((x, i) => {
    if (pos[i] > cursor) empurrar(null, (pos[i] - cursor) * DIV);
    // fim: até o fim real da nota (se houver pausa clara antes da próxima) ou até a próxima nota
    const fimReal = Math.max(pos[i] + 1, Math.round(posicao(x.fim)));
    // última nota: o som do violão morre antes do fim; ela vai até o fim do compasso
    const fimCompasso = base + Math.ceil((fimReal - base) * DIV / cap) * cap / DIV;
    const proxima = pos[i + 1] ?? fimCompasso;
    const fim = i < notas.length - 1 && proxima - fimReal >= 1 && (proxima - fimReal) * unidade > 0.2 ? fimReal : proxima;
    const duvida = x.conf < 0.6 || x.desvio > 0.35 || x.oitava || (x.fim - x.ini) < unidade * 0.45;
    const nota = limparNota(x.midi, k, { modo: limpar, conf: x.conf });
    if (nota !== Math.round(x.midi)) limpas++;
    empurrar(escrever(nota + oitava, k, grafia), (fim - pos[i]) * DIV, duvida ? { duvida: true } : {});
    cursor = fim;
  });
  return novoModelo({ titulo, fifths: k.fifths, modo: k.modo, escala: { tonica: k.tonica, tipo: k.tipo }, limpas, compasso, andamento: Math.round(bpm), eventos });
}

// Tudo junto: AudioBuffer → { modelo, notas, bpm, tom }
export async function audioParaPartitura(buffer, { bpm = null, t0 = null, compasso = [4, 4], de = 0, ate, titulo = '', oitava = 0, limpar = 'duvidosas', aoProgresso } = {}) {
  const fim = Math.min(buffer.duration, ate ?? buffer.duration);
  const p = await medirAlturas(buffer, { de, ate: fim, passoMs: fim - de > 180 ? 20 : 10, aoProgresso });
  // confiança típica do CREPE: alta (~0,9) em voz ou instrumento sozinho; baixa (~0,6) com acompanhamento
  // (banda, órgão, coro). Cada caso usa a separação de notas que mediu melhor nele.
  const comAcompanhamento = percentil(p.conf, 0.5) < 0.7;
  const notas = comAcompanhamento ? separarNotasHMM(p) : separarNotas(p);
  // para reconhecer a música no acervo, a separação simples acerta mais (as alturas importam, não o ritmo)
  const notasParaReconhecer = comAcompanhamento ? separarNotas(p) : notas;
  if (!notas.length) return { modelo: null, notas, notasParaReconhecer, comAcompanhamento };
  const tempo = bpm ? { bpm, t0: t0 ?? notas[0].ini } : acharAndamento(notas);
  const escala = acharEscala(notas.map(x => ({ midi: x.midi, peso: x.fim - x.ini })));
  const modelo = notasParaModelo(notas, { ...tempo, compasso, titulo, escala, limpar, oitava });
  return { modelo, notas, notasParaReconhecer, bpm: tempo.bpm, escala, comAcompanhamento };
}
