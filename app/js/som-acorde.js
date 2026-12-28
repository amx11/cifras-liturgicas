// Ouvir o acorde no instrumento escolhido, sintetizado no próprio aparelho (sem arquivos de som, funciona offline):
// violão = corda dedilhada (Karplus-Strong) com a batida do grave para o agudo; teclado = piano (harmônicos que
// morrem); órgão = som sustentado (registros 8', 4', 2'); flauta = uma nota de cada vez, com vibrato.
// Os botões ficam nos cartões dos acordes (data-ouvir-acorde="midi,midi,..." data-inst="..." data-modo="junto|nota").
let ctx = null, saida = null, tocando = [];

function iniciar() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  if (!saida) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    saida = ctx.createGain(); saida.gain.value = 0.9;
    saida.connect(comp).connect(ctx.destination);
  }
}
const freq = m => 440 * 2 ** ((m - 69) / 12);
function parar() {
  const t = ctx.currentTime;
  for (const { fonte, ganho } of tocando) {
    try { ganho.gain.cancelScheduledValues(t); ganho.gain.setTargetAtTime(0, t, 0.02); fonte.stop(t + 0.15); } catch { /* já parou */ }
  }
  tocando = [];
}
function guardar(fonte, ganho) {
  const item = { fonte, ganho };
  tocando.push(item);
  fonte.onended = () => { tocando = tocando.filter(x => x !== item); };
}

// corda dedilhada: ruído que circula num atraso do tamanho do período e vai sendo suavizado (Karplus-Strong)
const cacheCorda = new Map();
function bufferCorda(m) {
  if (cacheCorda.has(m)) return cacheCorda.get(m);
  const sr = ctx.sampleRate, dur = 3, n = Math.floor(sr * dur);
  const N = Math.max(2, Math.round(sr / freq(m) - 0.5));   // a média de 2 amostras atrasa meia amostra
  const anel = new Float32Array(N);
  let ant = 0;
  for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; ant = 0.6 * r + 0.4 * ant; anel[i] = ant; }   // ataque menos metálico
  const buf = ctx.createBuffer(1, n, sr), y = buf.getChannelData(0);
  const perda = 0.9985 - Math.max(0, m - 52) * 0.00012;   // cordas agudas morrem mais rápido
  for (let i = 0, k = 0; i < n; i++) {
    const a = anel[k], b = anel[(k + 1) % N];
    y[i] = a;
    anel[k] = perda * 0.5 * (a + b);
    k = (k + 1) % N;
  }
  cacheCorda.set(m, buf);
  return buf;
}
function corda(m, t, vol = 0.32) {
  const f = ctx.createBufferSource(), g = ctx.createGain(), filtro = ctx.createBiquadFilter();
  f.buffer = bufferCorda(m);
  filtro.type = 'lowpass'; filtro.frequency.value = 3200;
  g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + 2.3, 0.15);
  f.connect(filtro).connect(g).connect(saida);
  f.start(t); f.stop(t + 3);
  guardar(f, g);
}

const ondas = {};
function onda(tipo) {
  if (ondas[tipo]) return ondas[tipo];
  const harm = { piano: [1, 0.55, 0.32, 0.18, 0.12, 0.07, 0.05], orgao: [1, 0.75, 0.08, 0.45, 0, 0.05, 0, 0.22], flauta: [1, 0.18, 0.06], violino: [1, 0.5, 0.33, 0.25, 0.2, 0.16, 0.14, 0.1] }[tipo];
  const real = new Float32Array(harm.length + 1), imag = new Float32Array(harm.length + 1);
  harm.forEach((a, i) => { imag[i + 1] = a; });
  return (ondas[tipo] = ctx.createPeriodicWave(real, imag));
}
function tecla(m, t, tipo, dur) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.setPeriodicWave(onda(tipo)); o.frequency.value = freq(m);
  const vol = tipo === 'orgao' ? 0.11 : tipo === 'flauta' ? 0.2 : tipo === 'violino' ? 0.12 : 0.16;
  g.gain.setValueAtTime(0, t);
  if (tipo === 'piano') {
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.setTargetAtTime(0, t + 0.01, m > 72 ? 0.35 : 0.7);   // martelo: o som morre sozinho
  } else {
    g.gain.linearRampToValueAtTime(vol, t + (tipo === 'flauta' ? 0.07 : 0.03));
    g.gain.setValueAtTime(vol, t + dur);
    g.gain.setTargetAtTime(0, t + dur, tipo === 'flauta' ? 0.05 : 0.08);
  }
  if (tipo === 'flauta' || tipo === 'violino') {
    const lfo = ctx.createOscillator(), prof = ctx.createGain();
    lfo.frequency.value = 5; prof.gain.value = freq(m) * 0.004;
    lfo.connect(prof).connect(o.frequency); lfo.start(t + 0.15); lfo.stop(t + dur + 0.5);
  }
  o.connect(g).connect(saida);
  o.start(t); o.stop(t + (tipo === 'piano' ? 3 : dur + 0.5));
  guardar(o, g);
}

// notas: alturas MIDI do grave para o agudo; modo 'junto' (o acorde) ou 'nota' (uma de cada vez)
export function tocarAcorde(notas, instrumento = 'violao', modo = 'junto') {
  if (!notas.length) return;
  iniciar();
  parar();
  const t0 = ctx.currentTime + 0.05;
  const mono = instrumento === 'flauta' || instrumento === 'transversal';
  const passo = modo === 'nota' || mono ? (mono ? 0.55 : 0.4) : instrumento === 'violao' ? 0.035 : 0.012;
  notas.forEach((m, i) => {
    const t = t0 + i * passo;
    if (instrumento === 'violao') corda(m, t);
    else if (mono) tecla(m, t, 'flauta', 0.5);
    else tecla(m, t, instrumento === 'orgao' ? 'orgao' : 'piano', modo === 'nota' ? 0.4 : 1.8 - i * passo);
  });
}

// ---------- levadas das lições: tocar em hora marcada ----------
export function contextoAudio() { iniciar(); return ctx; }
export function pararSom() { if (ctx) parar(); }
// notas tocadas a partir de `quando` (relógio do áudio), uma atrás da outra com `espalha` segundos entre elas.
// amortecer: cala o que ainda soa naquele instante (a mão voltando às cordas / o pedal trocando)
export function agendar(notas, instrumento, quando, { espalha = 0.012, dur = 1.2, vol, amortecer = false } = {}) {
  iniciar();
  if (amortecer) for (const { ganho } of tocando) ganho.gain.setTargetAtTime(0, quando, 0.03);
  notas.forEach((m, i) => {
    if (instrumento === 'violao') corda(m, quando + i * espalha, vol);
    else tecla(m, quando + i * espalha, ['orgao', 'flauta', 'violino'].includes(instrumento) ? instrumento : 'piano', dur);
  });
}
// estalo do metrônomo (o 1º tempo do compasso é mais agudo)
export function clique(quando, forte = false) {
  iniciar();
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = forte ? 1600 : 1000;
  g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(forte ? 0.22 : 0.12, quando + 0.002);
  g.gain.setTargetAtTime(0, quando + 0.004, 0.012);
  o.connect(g).connect(saida);
  o.start(quando); o.stop(quando + 0.08);
  guardar(o, g);
}

// botões em qualquer tela (cartões dos acordes, janelinha do acorde)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ouvir-acorde]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const notas = b.dataset.ouvirAcorde.split(',').map(Number).filter(Number.isFinite);
  tocarAcorde(notas, b.dataset.inst, b.dataset.modo);
});
