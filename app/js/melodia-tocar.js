// "Escutar melodia": toca no navegador as notas da partitura (MusicXML), só a voz de cima da parte cantada.
// Leitura por expressões (sem DOM), para o mesmo código ser conferido no Node (tools/testes/melodia.mjs).

const PASSO = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const UNIDADE = { whole: 4, half: 2, quarter: 1, eighth: 0.5 };
const tag = (x, t) => new RegExp(`<${t}[^>]*>([^<]*)</${t}>`).exec(x)?.[1].trim();

function lerCompasso(x) {
  const casa = /<ending\b[^>]*number="([^"]+)"[^>]*type="start"|<ending\b[^>]*type="start"[^>]*number="([^"]+)"/.exec(x);
  const volta = /<repeat\b[^>]*direction="backward"[^>]*>/.exec(x)?.[0];
  return {
    x,
    frente: /<repeat\b[^>]*direction="forward"/.test(x),
    tras: volta ? +(/times="(\d+)"/.exec(volta)?.[1] || 2) : 0,
    casa: casa ? (casa[1] || casa[2]).split(/[,\s]+/).map(Number) : null,
    fimCasa: /<ending\b[^>]*type="(stop|discontinue)"/.test(x),
  };
}

// compassos na ordem em que são cantados (ritornelos e casas 1, 2...)
function ordemDeExecucao(comp) {
  const ordem = [], feitos = [];
  let i = 0, inicio = 0, volta = 1, pulando = false, naCasa = false;
  while (i < comp.length && ordem.length < 2000) {
    const c = comp[i];
    if (c.frente && inicio !== i) { inicio = i; volta = 1; }
    if (c.casa) { pulando = !c.casa.includes(volta); naCasa = true; }
    const pula = pulando, ultimaCasa = naCasa && c.fimCasa && !c.tras && volta > 1;
    if (c.fimCasa) { pulando = false; naCasa = false; }
    if (!pula) {
      ordem.push(c);
      if (c.tras && (feitos[i] || 0) < c.tras - 1) { feitos[i] = (feitos[i] || 0) + 1; volta++; i = inicio; continue; }
      if (c.tras || ultimaCasa) { inicio = i + 1; volta = 1; }
    }
    i++;
  }
  return ordem;
}

// devolve [{ midi, inicio, dur }] em segundos
export function notasDaMelodia(xml) {
  const partes = [...xml.matchAll(/<part\s+id="[^"]*"[^>]*>([\s\S]*?)<\/part>/g)].map(m => m[1]);
  const parte = partes.find(p => p.includes('<lyric')) || partes[0] || '';
  const voz = tag(parte, 'voice') || '1';
  const notas = [];
  let divisoes = 1, bpm = 90, tempo = 0;
  for (const c of ordemDeExecucao([...parte.matchAll(/<measure\b[^>]*>([\s\S]*?)<\/measure>/g)].map(m => lerCompasso(m[1])))) {
    for (const [el] of c.x.matchAll(/<divisions>\d+<\/divisions>|<metronome\b[\s\S]*?<\/metronome>|<sound\b[^>]*tempo="[\d.]+"[^>]*>|<note\b[\s\S]*?<\/note>/g)) {
      if (el.startsWith('<divisions')) { divisoes = +tag(el, 'divisions'); continue; }
      if (el.startsWith('<metronome')) { const v = +tag(el, 'per-minute'); if (v) bpm = v * (UNIDADE[tag(el, 'beat-unit')] || 1) * (el.includes('<beat-unit-dot') ? 1.5 : 1); continue; }
      if (el.startsWith('<sound')) { bpm = +/tempo="([\d.]+)"/.exec(el)[1]; continue; }
      if (/<grace\b/.test(el) || (tag(el, 'voice') || voz) !== voz) continue;
      const passo = tag(el, 'step');
      const midi = passo ? 12 * (+tag(el, 'octave') + 1) + PASSO[passo] + +(tag(el, 'alter') || 0) : null;
      const anterior = notas[notas.length - 1];
      if (/<chord\s*\/>/.test(el)) { if (midi && anterior && midi > anterior.midi) anterior.midi = midi; continue; }
      const dur = (+tag(el, 'duration') || 0) / divisoes * 60 / bpm;
      if (midi && /<tie\b[^>]*type="stop"/.test(el) && anterior?.midi === midi && Math.abs(anterior.inicio + anterior.dur - tempo) < 1e-6) anterior.dur += dur;
      else if (midi && dur) notas.push({ midi, inicio: tempo, dur });
      tempo += dur;
    }
  }
  return notas;
}

// os acordes escritos na partitura, na ordem cantada: [{ raiz (0–11), menor, tempos (semínimas até o próximo) }]
export function acordesDaPartitura(xml) {
  const partes = [...xml.matchAll(/<part\s+id="[^"]*"[^>]*>([\s\S]*?)<\/part>/g)].map(m => m[1]);
  const parte = partes.find(p => p.includes('<harmony')) || '';
  const voz = tag(parte, 'voice') || '1';
  const acordes = [];
  let divisoes = 1, tempo = 0;
  const comps = [...parte.matchAll(/<measure\b[^>]*>([\s\S]*?)<\/measure>/g)].map(m => lerCompasso(m[1]));
  for (const c of ordemDeExecucao(comps)) {
    for (const [el] of c.x.matchAll(/<divisions>\d+<\/divisions>|<harmony\b[\s\S]*?<\/harmony>|<note\b[\s\S]*?<\/note>/g)) {
      if (el.startsWith('<divisions')) { divisoes = +tag(el, 'divisions'); continue; }
      if (el.startsWith('<harmony')) {
        const passo = tag(el, 'root-step');
        if (!passo) continue;
        const raiz = (PASSO[passo] + +(tag(el, 'root-alter') || 0) + 12) % 12, menor = /^(minor|half-diminished|diminished)/.test(tag(el, 'kind') || '');
        const ant = acordes[acordes.length - 1];
        if (!ant || ant.raiz !== raiz || ant.menor !== menor) acordes.push({ raiz, menor, inicio: tempo });
        continue;
      }
      if (/<grace\b|<chord\s*\/>/.test(el) || (tag(el, 'voice') || voz) !== voz) continue;
      tempo += (+tag(el, 'duration') || 0) / divisoes;
    }
  }
  return acordes.map((a, i) => ({ raiz: a.raiz, menor: a.menor, tempos: (acordes[i + 1]?.inicio ?? tempo) - a.inicio }));
}

let tocando = null;

export function pararMelodia() {
  if (!tocando) return;
  const { ctx, aoParar, relogio } = tocando;
  tocando = null;
  clearTimeout(relogio);
  ctx.close().catch(() => {});
  aoParar?.();
}

// toca a partitura, deslocada em "semitons"; aoParar é chamado no fim ou na interrupção
export function tocarMelodia(xml, { semitons = 0, aoParar } = {}) {
  pararMelodia();
  const notas = notasDaMelodia(xml);
  if (!notas.length) return false;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume();
  const t0 = ctx.currentTime + 0.15;
  for (const n of notas) {
    const t = t0 + n.inicio, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((n.midi + semitons - 69) / 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.015);
    g.gain.setTargetAtTime(0.2, t + 0.05, 0.1); g.gain.setTargetAtTime(0, t + Math.max(0.05, n.dur - 0.05), 0.025);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + n.dur + 0.2);
  }
  const ultima = notas[notas.length - 1];
  tocando = { ctx, aoParar, relogio: setTimeout(pararMelodia, (ultima.inicio + ultima.dur + 0.6) * 1000) };
  addEventListener('hashchange', pararMelodia, { once: true });
  return true;
}
