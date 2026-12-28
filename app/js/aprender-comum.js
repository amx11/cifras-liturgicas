// Peças usadas pelas lições de violão e de teclado (aprender.js, licoes-violao.js, licoes-teclado.js)
import { estado } from './dados.js';
import { esc } from './ui.js';
import { analisarAcorde, dedosDaForma } from './instrumentos.js';
import { detectarTom, transporTom } from './cifra.js';

export const ABERTAS = [40, 45, 50, 55, 59, 64];
export const CORDAS = [
  { n: 6, nome: 'Mi', letra: 'E', midi: 40, obs: 'a mais grossa, em cima' },
  { n: 5, nome: 'Lá', letra: 'A', midi: 45 }, { n: 4, nome: 'Ré', letra: 'D', midi: 50 }, { n: 3, nome: 'Sol', letra: 'G', midi: 55 },
  { n: 2, nome: 'Si', letra: 'B', midi: 59 },
  { n: 1, nome: 'Mi', letra: 'E', midi: 64, obs: 'a mais fina, embaixo' },
];
export const NOME_DEDO = { 1: 'indicador', 2: 'médio', 3: 'anelar', 4: 'mínimo' };
export const notasDaForma = f => f.trastes.flatMap((t, c) => (t < 0 ? [] : [ABERTAS[c] + t]));

export const IC_PLAY = '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>';
export const botaoSom = (notas, texto, modo = 'junto', inst = 'violao') => `<button class="btn peq" data-som="${notas.join(',')}" data-modo="${modo}" data-inst="${inst}">${texto}</button>`;

export const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const opcoesCom = (certa, todas, n = 4) => {
  const outras = embaralhar([...new Set(todas)].filter(x => x !== certa)).slice(0, n - 1);
  const ops = embaralhar([certa, ...outras]);
  return { opcoes: ops, certa: ops.indexOf(certa) };
};

// Passo a passo de uma forma de violão, em frases ("6ª corda: não toque", "4ª corda: dedo 1 na 2ª casa"...)
export function passoAPasso(f) {
  if (!f) return [];
  const d = dedosDaForma(f), out = [];
  if (f.pestana) out.push(`<b>Pestana:</b> dedo 1 (indicador) deitado na ${f.pestana.casa}ª casa, apertando da ${6 - f.pestana.de}ª à 1ª corda.`);
  f.trastes.forEach((t, c) => {
    const corda = `<b>${6 - c}ª corda</b> (${CORDAS[c].nome})`;
    if (t < 0) out.push(`${corda}: não toque <span class="suave">(×)</span>.`);
    else if (t === 0) out.push(`${corda}: toca solta, sem apertar <span class="suave">(○)</span>.`);
    else if (!(f.pestana && t === f.pestana.casa && c >= f.pestana.de)) out.push(`${corda}: dedo ${d[c]} (${NOME_DEDO[d[c]]}) na ${t}ª casa.`);
  });
  return out;
}

// ---------- cantos do acervo que dá para tocar com um conjunto de acordes (em algum tom) ----------
const tipoTriade = a => `${a.raiz}:${a.notas[1] === 3 ? 'm' : ''}`;
export function cantosPossiveis(acordes) {
  const temos = new Set(acordes.map(a => tipoTriade(analisarAcorde(a))));
  const out = [], vistos = new Set();
  for (const m of estado.musicas) {
    if (!m.chordpro) continue;
    const nomeBase = (m.nome || '').toLowerCase().replace(/\s+(i+|\d+)$/, '').trim();
    if (vistos.has(nomeBase)) continue;   // versões da mesma música contam uma vez
    const usados = new Set();
    for (const x of m.chordpro.matchAll(/\[([^\]]+)\]/g)) {
      const a = analisarAcorde(x[1].trim().replace(/^\(|\)$/g, ''));
      if (a) usados.add(tipoTriade(a));
    }
    if (usados.size < 2) continue;
    for (let s = 0; s < 12; s++) {
      if ([...usados].every(u => { const [r, t] = u.split(':'); return temos.has(`${(+r + s) % 12}:${t}`); })) {
        const tom = detectarTom(m.chordpro);
        out.push({ m, s, tom: tom ? transporTom(tom, s) : '' });
        vistos.add(nomeBase);
        break;
      }
    }
  }
  return out;
}
// até n exemplos variados: os que já estão no tom certo primeiro, espalhados pelo alfabeto
export function exemplosDeCantos(lista, n = 8) {
  const passo = Math.max(1, Math.floor(lista.length / n));
  return [...lista.filter(x => !x.s), ...lista.filter(x => x.s)].filter((x, i) => i % passo === 0).slice(0, n);
}
export const linkCanto = x => `<a href="#/musica/${encodeURIComponent(x.m.chave)}">${esc(x.m.nome)}</a>${x.s && x.tom ? ` <span class="suave">(em ${esc(x.tom)})</span>` : ''}`;
