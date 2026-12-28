// Conferir um acorde de violão tocado no microfone, sabendo QUAL forma a pessoa devia tocar (lições do Aprender).
// Em vez de adivinhar o acorde entre todos (o detector geral confunde Em/E, A/E, C/Em por causa dos harmônicos),
// compara o espectro com o que a forma certa deveria soar (cada corda com seus harmônicos) e com as variações de erro
// mais comuns: uma corda uma casa ao lado, uma corda que não soou (abafada) e uma corda com × que foi tocada.
// Se alguma variação explica o som melhor que a forma certa, diz qual corda está errada.
const ABERTAS = [40, 45, 50, 55, 59, 64];
const HARM = [1, 2, 3, 4, 5, 6].map(k => ({ d: 12 * Math.log2(k), p: 1 / k }));
const freq = m => 440 * 2 ** ((m - 69) / 12);
const MIN = 36, MAX = 100;

// energia por semitom (MIDI MIN..MAX) só dos PICOS do espectro, com a frequência refinada por interpolação
// parabólica: no grave o "vazamento" da janela cai no semitom vizinho (82 Hz × 87 Hz ficam a 2 bins), e contar o
// vazamento fazia a 6ª corda solta parecer na 1ª casa. Com o ruído do ambiente (ruido[k], em dB) só conta o pico que
// fica 10 dB acima dele — ventilador e ar-condicionado viram "chão" e não notas.
function porSemitom(db, taxa, tamanho, ruido = null) {
  const e = new Float32Array(MAX - MIN + 1);
  const hz = taxa / tamanho;
  const kMin = Math.floor(freq(MIN - 0.5) / hz), kMax = Math.min(db.length - 2, Math.ceil(freq(MAX + 0.5) / hz));
  let topo = -Infinity; for (let k = kMin; k <= kMax; k++) if (db[k] > topo) topo = db[k];
  for (let k = Math.max(1, kMin); k <= kMax; k++) {
    const a = db[k - 1], b = db[k], c = db[k + 1];
    if (!(b > a && b >= c) || b < topo - 45) continue;
    if (ruido && b - ruido[k] < 12) continue;
    const p = 0.5 * (a - c) / (a - 2 * b + c || 1);
    const m = 69 + 12 * Math.log2((k + p) * hz / 440), i = Math.round(m);
    if (Math.abs(m - i) > 0.35 || i < MIN || i > MAX) continue;
    const amp = Math.sqrt(10 ** ((b - 0.25 * (a - c) * p) / 20));   // raiz: o bordão grave não pode apagar as cordas finas
    if (amp > e[i - MIN]) e[i - MIN] = amp;
  }
  return e;
}
const harmonicos = n => HARM.map(h => ({ i: Math.round(n + h.d) - MIN, p: h.p })).filter(x => x.i >= 0 && x.i <= MAX - MIN);
// evidência de que a nota n soou: média ponderada da energia nos harmônicos dela que nenhuma OUTRA corda explica
// (null = não dá para separar: todos os harmônicos coincidem com os de outras cordas, como Mi grave × Mi da 4ª corda).
// Frequência surda (ruído forte) sem pico = "não sei": fica de fora; se o pico apareceu mesmo assim, conta.
function evidencia(e, n, ocupados, surdo = null) {
  let s = 0, w = 0;
  for (const h of harmonicos(n)) { if (ocupados.has(h.i) || (surdo?.[h.i] && !(e[h.i] > 0))) continue; s += e[h.i] * h.p; w += h.p; }
  return w >= 0.45 ? s / w : null;
}

// Avalia o espectro médio (por semitom) corda por corda contra a forma esperada:
//  - corda que toca: a nota certa tem de ter mais evidência que a casa vizinha (errada) e não pode faltar (abafada);
//  - corda com ×: a nota dela solta não pode aparecer (sobrando).
// Devolve { ok, problemas: [{ corda, tipo, texto }] } — o 1º problema é o mais forte.
// surdo[i] (opcional): semitom onde o ruído do ambiente é forte demais para ouvir o violão — ali o app não julga
export function avaliar(e, trastes, surdo = null) {
  const notas = trastes.map((t, c) => (t < 0 ? null : ABERTAS[c] + t));
  // ruído alto (ventilador perto do celular): se a maioria das notas do acorde nem aparece (fundamental ou oitava),
  // não dá para conferir — avisa em vez de inventar um erro de corda
  const tocadas = notas.filter(n => n != null);
  const ouvidas = tocadas.filter(n => (e[n - MIN] || 0) > 0 || (e[n + 12 - MIN] || 0) > 0).length;
  if (ouvidas < Math.max(2, Math.ceil((surdo ? 0.5 : 0.6) * tocadas.length))) {
    const p = { corda: 0, tipo: 'ruido', forca: 0, texto: 'não consegui ouvir bem as cordas (muito ruído?) — chegue o celular perto do violão, longe do ventilador, e toque mais forte' };
    return { ok: false, inseguro: true, problemas: [p], problema: p };
  }
  // posições que não servem para julgar a corda c: harmônicos das OUTRAS cordas
  const ocupadosMenos = c => { const s = new Set(); notas.forEach((n, k) => { if (n != null && k !== c) harmonicos(n).forEach(h => s.add(h.i)); }); return s; };
  const ocup = trastes.map((t, c) => ocupadosMenos(c));
  const evs = notas.map((n, c) => (n == null ? null : evidencia(e, n, ocup[c], surdo)));
  // régua: a corda que mais "aparece" (mesma medida das outras)
  const ref = Math.max(...evs.filter(x => x != null), 1e-9);
  const problemas = [];
  trastes.forEach((t, c) => {
    const corda = 6 - c;
    if (t < 0) {
      const ev = evidencia(e, ABERTAS[c], ocup[c], surdo);
      if (ev != null && ev > 0.3 * ref) problemas.push({ corda, tipo: 'sobrando', forca: ev / ref, texto: `a ${corda}ª corda não deve tocar (×) — comece a batida na corda certa` });
      return;
    }
    const m = ABERTAS[c] + t, ev = evs[c];
    // vizinho: harmônicos livres ou, se a fundamental dele estiver livre, ela sozinha (a casa ao lado na corda aguda
    // tem harmônicos fracos e diluiria a média)
    const vizinhos = [m - 1, m + 1].filter(n => n >= ABERTAS[c]).map(n => {
      const h = evidencia(e, n, ocup[c], surdo), f = ocup[c].has(n - MIN) || (surdo?.[n - MIN] && !(e[n - MIN] > 0)) ? null : (e[n - MIN] || 0) * 0.6;
      return { n, ev: h == null && f == null ? null : Math.max(h ?? 0, f ?? 0) };
    }).filter(v => v.ev != null);
    const melhor = vizinhos.reduce((a, b) => (b.ev > (a?.ev ?? -1) ? b : a), null);
    // nota da corda que coincide com outras (oitava): só dá para ver se apareceu a casa vizinha
    const errada = melhor && (ev == null ? melhor.ev > 0.35 * ref : melhor.ev > ev * 1.35 && melhor.ev > 0.15 * ref);
    if (errada) {
      const casa = melhor.n - ABERTAS[c], onde = casa === 0 ? 'solta' : `na ${casa}ª casa`;
      problemas.push({ corda, tipo: 'errada', forca: 1 + melhor.ev / ref, texto: t === 0 ? `a ${corda}ª corda devia soar solta, mas parece apertada ${onde}` : `a ${corda}ª corda parece ${onde}; devia ser na ${t}ª casa` });
    } else if (ev != null && ev < 0.12 * ref) {
      problemas.push({ corda, tipo: 'abafada', forca: 1 - ev / ref, texto: `a ${corda}ª corda não soou (abafada) — aperte com a ponta do dedo, com o dedo em pé` });
    }
  });
  problemas.sort((a, b) => b.forca - a.forca);
  return { ok: !problemas.length, problemas, problema: problemas[0] || null };
}

// janela: 0 = soma tudo desde zerar() (lições: uma batida, deixa soar); N = só os últimos N quadros com som
// Ruído do ambiente (ventilador, ar-condicionado): para cada frequência o app guarda o nível MÉDIO do ruído, aprendido
// nas frequências onde não há violão naquele momento. O violão aparece como frequências bem acima do ruído (harmônicos);
// o ventilador fica concentrado no grave e não sobe 10 dB acima da própria média. Medidas por quadro:
//  - excesso = soma, nas frequências 78 Hz–4 kHz, do quanto passam de (ruído + 10 dB);
//  - som = excesso bem acima do "fundo" (o excesso que o próprio ruído dá);  ataque = batida nova (o excesso salta).
// Picos (notas) só contam 12 dB acima do ruído naquela frequência.
// julgar: quem avalia o espectro — o padrão é corda por corda (violão); o teclado usa avaliarNotas (conferir-notas.js)
export function criarConferidor(ctx, fonte, { janela = 0, julgar = avaliar } = {}) {
  const an = ctx.createAnalyser();
  an.fftSize = 16384; an.smoothingTimeConstant = 0.3;
  fonte.connect(an);
  const db = new Float32Array(an.frequencyBinCount);
  const hz = ctx.sampleRate / an.fftSize, k0 = Math.floor(60 / hz), k1 = Math.min(db.length - 2, Math.ceil(4000 / hz));
  const CALIBRAR = 10;   // ~1 s de silêncio no começo para medir o ruído do ambiente
  let ruido = null, cal = 0, topo = -160, historico = [], fundo = 0, soma = null, conta = null, quadros = 0, fila = [];
  // nota de verdade aparece em quase todos os quadros; pico do ruído aparece ao acaso: só vale o semitom presente em
  // pelo menos metade dos quadros somados
  const firmes = (s, c, n) => s.map((v, i) => (c[i] >= n / 2 ? v : 0));
  const medir = () => {
    an.getFloatFrequencyData(db);
    for (let k = k0; k <= k1; k++) if (!Number.isFinite(db[k])) db[k] = -160;
    ruido ||= new Float32Array(db.length).fill(-160);
    if (cal < CALIBRAR) {   // média (em dB) dos primeiros quadros, em todas as frequências
      cal++;
      for (let k = k0 - 1; k <= k1 + 1; k++) ruido[k] = cal === 1 ? db[k] : ruido[k] + (db[k] - ruido[k]) / cal;
      return { nivel: 0, ataque: false, som: false, calibrando: true, excesso: 0, fortes: 0 };
    }
    let excesso = 0, fortes = 0, maior = -160;
    for (let k = k0; k <= k1; k++) {
      const d = db[k] - ruido[k];
      if (db[k] > maior) maior = db[k];
      if (d > 10) excesso += d - 10;
      if (d > 12) fortes++;
      if (d < 6) ruido[k] = 0.92 * ruido[k] + 0.08 * db[k];   // aprende o ruído onde não há violão agora
      else ruido[k] += 0.05;                                   // e sobe bem devagar se o ambiente ficar mais barulhento
    }
    // fundo: o excesso que o próprio ruído produz (flutuações); segue o mínimo e sobe devagar
    fundo = Math.min(excesso, fundo * 1.02 + 1);
    topo = Math.max(maior, topo - 1.5);   // o pico mais forte recente (cai 15 dB/s)
    const minimo = historico.length ? Math.min(...historico) : Infinity;
    const ataque = excesso > 1.6 * minimo + 40 && excesso > 1.6 * fundo + 40;
    historico.push(excesso); if (historico.length > 3) historico.shift();
    const som = excesso > 1.6 * fundo + 40 && fortes >= 6;
    const nivel = Math.max(0, Math.min(1, Math.log10(1 + excesso) / 4));
    return { nivel, ataque, som, calibrando: false, excesso, fortes };
  };
  // semitons "surdos": o ruído ali está a menos de 30 dB do pico mais forte do violão
  const surdos = () => { const s = new Uint8Array(MAX - MIN + 1); for (let i = 0; i < s.length; i++) { const k = Math.round(freq(i + MIN) / hz); s[i] = ruido[k] > topo - 30 ? 1 : 0; } return s; };
  if (janela) return {
    analisador: an,
    zerar() { fila = []; },
    get calibrando() { return cal < CALIBRAR; },
    ler(trastes) {
      const m = medir();
      if (!m.som) return { ...m, pronto: false };
      fila.push(porSemitom(db, ctx.sampleRate, an.fftSize, ruido));
      if (fila.length > janela) fila.shift();
      if (fila.length < janela) return { ...m, pronto: false };
      const s = new Float32Array(fila[0].length), c = new Uint8Array(s.length);
      for (const e of fila) for (let i = 0; i < s.length; i++) { s[i] += e[i]; if (e[i] > 0) c[i]++; }
      return { ...m, pronto: true, ...julgar(firmes(s, c, fila.length), trastes, surdos()) };
    },
  };
  return {
    analisador: an,
    zerar() { soma = null; conta = null; quadros = 0; },
    get calibrando() { return cal < CALIBRAR; },
    // chame a cada ~100 ms; devolve o nível e, depois de ~0,8 s de som, a avaliação
    ler(trastes) {
      const m = medir();
      if (!m.som) { if (quadros < 4) { soma = null; conta = null; quadros = 0; } return { ...m, pronto: false }; }
      const e = porSemitom(db, ctx.sampleRate, an.fftSize, ruido);
      soma ||= new Float32Array(e.length); conta ||= new Uint8Array(e.length);
      for (let i = 0; i < e.length; i++) { soma[i] += e[i]; if (e[i] > 0) conta[i]++; }
      quadros++;
      if (quadros < 8) return { ...m, pronto: false };
      const esp = firmes(soma, conta, quadros);
      return { ...m, pronto: true, espectro: esp, surdo: surdos(), ...julgar(esp, trastes, surdos()) };
    },
  };
}
