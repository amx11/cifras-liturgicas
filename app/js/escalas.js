// Escalas: reconhecer a escala de uma melodia (maior, menor, menor harmônica, pentatônicas, dórico, mixolídio),
// "limpar" notas fora dela (a voz um pouco desafinada arredondada para a nota vizinha errada) e escrever cada nota
// com o nome certo da escala (em Ré menor harmônica a sensível é Dó♯, não Ré♭). Sem DOM: roda no Node e no celular.
export const ESCALAS = {
  maior: { pcs: [0, 2, 4, 5, 7, 9, 11], nome: 'maior', menor: false, pai: 0 },
  menor: { pcs: [0, 2, 3, 5, 7, 8, 10], nome: 'menor', menor: true, pai: 3 },
  menorHarmonica: { pcs: [0, 2, 3, 5, 7, 8, 11], nome: 'menor harmônica', menor: true, pai: 3 },
  pentaMaior: { pcs: [0, 2, 4, 7, 9], nome: 'pentatônica maior', menor: false, pai: 0 },
  pentaMenor: { pcs: [0, 3, 5, 7, 10], nome: 'pentatônica menor', menor: true, pai: 3 },
  dorico: { pcs: [0, 2, 3, 5, 7, 9, 10], nome: 'dórico', menor: true, pai: 10 },      // Ré dórico: armadura de Dó
  mixolidio: { pcs: [0, 2, 4, 5, 7, 9, 10], nome: 'mixolídio', menor: false, pai: 5 }, // Sol mixolídio: armadura de Dó
};
// pai: semitons da tônica até a tônica do tom maior que dá a armadura
const FIFTHS_MAIOR = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];   // classe de altura da tônica maior → armadura
const NOMES = { 0: 'Dó', 1: 'Dó♯', 2: 'Ré', 3: 'Mi♭', 4: 'Mi', 5: 'Fá', 6: 'Fá♯', 7: 'Sol', 8: 'Lá♭', 9: 'Lá', 10: 'Si♭', 11: 'Si' };
const CIFRA = { 0: 'C', 1: 'C#', 2: 'D', 3: 'Eb', 4: 'E', 5: 'F', 6: 'F#', 7: 'G', 8: 'Ab', 9: 'A', 10: 'Bb', 11: 'B' };
const PERFIL_MAIOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const PERFIL_MENOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const pcDe = m => ((Math.round(m) % 12) + 12) % 12;

// armadura (fifths), modo (para o MusicXML) e nomes de uma escala
export function infoEscala(tonica, tipo) {
  const e = ESCALAS[tipo] || ESCALAS.maior;
  let f = FIFTHS_MAIOR[(tonica + e.pai) % 12];
  if (f > 6) f -= 12;
  return { tonica, tipo, pcs: new Set(e.pcs.map(i => (tonica + i) % 12)), fifths: f, modo: e.menor ? 'minor' : 'major',
    nome: `${NOMES[tonica]} ${e.nome}`, cifra: CIFRA[tonica] + (e.menor ? 'm' : '') };
}

// notas: [{ midi, peso }] (peso = duração). Probabilidade: nota dentro da escala 96% (dividido entre as notas da
// escala), fora 4% — escala menor (pentatônica) só ganha se quase nada cair fora dela. A tônica, entre escalas com
// as mesmas notas (Dó maior × Lá menor × Ré dórico), sai do perfil de Krumhansl e da última nota.
export function acharEscala(notas) {
  const h = new Array(12).fill(0);
  let total = 0;
  for (const x of notas) { const w = x.peso ?? 1; h[pcDe(x.midi)] += w; total += w; }
  if (!total) return infoEscala(0, 'maior');
  const ultima = notas.length ? pcDe(notas.at(-1).midi) : null;
  let melhor = null;
  for (let t = 0; t < 12; t++) for (const [tipo, e] of Object.entries(ESCALAS)) {
    const dentro = new Set(e.pcs.map(i => (t + i) % 12)), n = e.pcs.length;
    let ll = 0;
    for (let pc = 0; pc < 12; pc++) if (h[pc]) ll += h[pc] * Math.log(dentro.has(pc) ? 0.96 / n : 0.04 / (12 - n));
    ll /= total;
    const perfil = e.menor ? PERFIL_MENOR : PERFIL_MAIOR;
    let corr = 0; for (let i = 0; i < 12; i++) corr += h[(t + i) % 12] / total * perfil[i];
    // modos, pentatônicas e menor harmônica só com evidência forte (medido nas 1117 melodias do acervo: com peso
    // menor apareciam ~200 "dórico/mixolídio" que eram maior/menor com notas cromáticas); a pessoa pode escolher à mão
    const prior = tipo === 'maior' || tipo === 'menor' ? 0 : tipo === 'menorHarmonica' ? -0.05 : -0.15;
    const v = ll + 0.06 * corr + (ultima === t ? 0.12 : 0) + prior;
    if (!melhor || v > melhor.v) melhor = { v, t, tipo };
  }
  return infoEscala(melhor.t, melhor.tipo);
}

// Limpar: a nota fora da escala vai para a nota da escala mais perto da altura cantada (float).
// modo 'duvidosas' (padrão): só quando parece desafinação — a altura cantada ficou a menos de 0,75 semitom de uma
// nota da escala, ou o app estava inseguro (conf < 0,7). Nota cromática cantada afinada fica: 2,6% das notas das
// partituras do acervo estão fora da escala de propósito (passagem, dominante secundária, modulação).
// modo 'todas': tudo vai para a escala. Devolve a nota MIDI (inteira).
export function limparNota(midi, escala, { modo = 'duvidosas', conf = 1 } = {}) {
  const base = Math.round(midi);
  if (modo === 'nao' || escala.pcs.has(pcDe(base))) return base;
  let melhor = null;
  for (let d = -2; d <= 2; d++) { const m = base + d; if (escala.pcs.has(pcDe(m)) && (melhor == null || Math.abs(m - midi) < Math.abs(melhor - midi))) melhor = m; }
  if (melhor == null) return base;
  if (modo === 'todas' || Math.abs(melhor - midi) < 0.75 || conf < 0.7) return melhor;
  return base;
}

// nome de cada classe de altura na escala (letras seguidas a partir da tônica): pc → { passo, alt }
const LETRAS = 'CDEFGAB', NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function grafiaDaEscala(escala) {
  const e = ESCALAS[escala.tipo] || ESCALAS.maior;
  // pentatônicas: escreve como a escala de 7 notas de onde vêm (maior ou menor natural)
  const sete = e.pcs.length === 7 ? e.pcs : (e.menor ? ESCALAS.menor.pcs : ESCALAS.maior.pcs);
  // letra da tônica: a que combina com a armadura (bemóis → nome com bemol)
  const nomeT = (escala.fifths < 0 ? ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] : ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])[escala.tonica];
  const i0 = LETRAS.indexOf(nomeT[0]);
  const mapa = new Map();
  sete.forEach((iv, k) => {
    const passo = LETRAS[(i0 + k) % 7], pc = (escala.tonica + iv) % 12;
    let alt = pc - NATURAL[passo]; if (alt > 6) alt -= 12; if (alt < -6) alt += 12;
    if (Math.abs(alt) <= 2) mapa.set(pc, { passo, alt });
  });
  return mapa;
}
