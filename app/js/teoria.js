// Peças dos níveis intermediário e avançado, comuns a violão e teclado: tablatura, braço do violão e harmonia
import { transporAcorde } from './cifra.js';
import { ABERTAS, embaralhar, opcoesCom } from './aprender-comum.js';

// ---------- tablatura ----------
// notas: [corda 1..6, casa] ou [[corda, casa], ...] tocadas juntas
const juntas = n => (Array.isArray(n[0]) ? n : [n]);
export const midiDaTab = n => juntas(n).map(([corda, casa]) => ABERTAS[6 - corda] + casa);
export function tablatura(notas) {
  const nomes = ['e', 'B', 'G', 'D', 'A', 'E'];
  return `<pre class="tab">${nomes.map((nome, i) => `${nome}|-${notas.map(n => {
    const x = juntas(n).find(([corda]) => corda === i + 1);
    return String(x ? x[1] : '').padEnd(3, '-');
  }).join('')}|`).join('\n')}</pre>`;
}

// ---------- braço do violão ----------
// marcas: [{ corda 1..6, casa, texto, forte }]; toque: cada posição da 0ª à última casa pode ser tocada
export function braco({ de = 0, ate = 5, marcas = [], toque = false }) {
  const W = 40, H = 18, x0 = 30, n = ate - de + 1, L = x0 + n * W + 6, A = 6 * H + 22;
  const y = corda => 8 + (corda - 1) * H + H / 2;
  const x = casa => x0 + (casa - de) * W + W / 2;
  const cordas = [1, 2, 3, 4, 5, 6].map(c => `<line x1="${x0}" y1="${y(c)}" x2="${x0 + n * W}" y2="${y(c)}" class="br-corda" stroke-width="${0.6 + c * 0.25}"/><text x="14" y="${y(c) + 4}" text-anchor="middle" class="br-txt">${['E', 'B', 'G', 'D', 'A', 'E'][c - 1]}</text>`);
  const trastes = Array.from({ length: n + 1 }, (_, k) => `<line x1="${x0 + k * W}" y1="${y(1)}" x2="${x0 + k * W}" y2="${y(6)}" class="${k === 1 && de === 0 ? 'br-pestana' : 'br-traste'}"/>`);
  const casas = Array.from({ length: n }, (_, k) => `<text x="${x(de + k)}" y="${A - 2}" text-anchor="middle" class="br-txt">${de + k || 'solta'}</text>`);
  const bolas = marcas.map(m => `<circle cx="${x(m.casa)}" cy="${y(m.corda)}" r="8" class="br-bola${m.forte ? ' forte' : ''}"/><text x="${x(m.casa)}" y="${y(m.corda) + 3.5}" text-anchor="middle" class="br-num">${m.texto ?? ''}</text>`);
  const alvos = toque ? [1, 2, 3, 4, 5, 6].flatMap(c => Array.from({ length: n }, (_, k) => `<rect x="${x0 + k * W}" y="${y(c) - H / 2}" width="${W}" height="${H}" class="br-alvo" data-midi="${ABERTAS[6 - c] + de + k}" tabindex="0" role="button" aria-label="${c}ª corda, casa ${de + k}"/>`)) : [];
  return `<div class="tk-rolar"><svg viewBox="0 0 ${L} ${A}" style="min-width:${L}px;max-width:${L * 1.8}px" class="braco" aria-label="Braço do violão">${trastes.join('')}${cordas.join('')}${casas.join('')}${bolas.join('')}${alvos.join('')}</svg></div>`;
}

// ---------- os 12 tons ----------
export const TONS_12 = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const COM_BEMOL = ['F', 'Bb', 'Eb', 'Ab', 'Db'];
const GRAUS_12 = [['I', 0, ''], ['ii', 2, 'm'], ['iii', 4, 'm'], ['IV', 5, ''], ['V7', 7, '7'], ['vi', 9, 'm'], ['vii', 11, 'm7(b5)']];
export const campoMaior = tom => GRAUS_12.map(([, semi, tipo]) => transporAcorde('C', TONS_12.indexOf(tom) + semi, COM_BEMOL.includes(tom)) + tipo);
export const tabela12 = () => `<div class="ap-tabela"><table><thead><tr><th>Tom</th>${GRAUS_12.map(g => `<th>${g[0]}</th>`).join('')}</tr></thead>
  <tbody>${TONS_12.map(t => `<tr><th>${t}</th>${campoMaior(t).map(a => `<td>${a}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const perguntasTransposicao = () => embaralhar([...TONS_12]).slice(0, 5).map((para, i) => {
  const de = ['C', 'G', 'D', 'F', 'A'][i], destino = para === de ? 'E' : para, k = [3, 4, 5, 1, 2][i];
  const certo = campoMaior(destino)[k];
  return { texto: `Um canto em ${de} passa para ${destino}. O acorde ${campoMaior(de)[k]} vira qual?`,
    ...opcoesCom(certo, [certo, ...campoMaior(destino), ...campoMaior(de)]), porque: `É o mesmo grau nos dois tons. Campo de ${destino}: ${campoMaior(destino).join(' · ')}.` };
});

// ---------- harmonia ----------
export const conteudoHarmonia = () => `
  <section class="cartao"><h2>Dominantes de passagem</h2>
    <p>Qualquer acorde do tom pode ser “chamado” pelo seu próprio <b>V7</b>. Em Dó: <b>E7 → Am</b>, <b>A7 → Dm</b>, <b>B7 → Em</b>,
    <b>D7 → G</b>, <b>C7 → F</b>. Ponha-o no último tempo antes do acorde de chegada.</p>
    <p class="pequeno">C – <b>E7</b> – Am – <b>C7</b> – F – <b>D7</b> – G – C</p></section>
  <section class="cartao"><h2>Trocar um acorde por um parente</h2>
    <p>Acordes com duas notas em comum podem se substituir: <b>C ↔ Am ↔ Em</b>, <b>F ↔ Dm</b>, <b>G ↔ Bm(b5)</b>.
    Use na repetição de um verso, para variar, e confira se a melodia continua combinando.</p></section>
  <section class="cartao"><h2>Diminutos de passagem</h2>
    <p>Entre dois acordes a um tom de distância cabe um diminuto meio tom acima do primeiro: <b>C – C#º – Dm</b>, <b>F – F#º – G</b>.</p></section>
  <section class="cartao"><h2>Subir o tom no último refrão</h2>
    <p>Para ir de C para D, toque o <b>A7</b> (o V7 do tom novo) no fim do refrão. Só faça se o povo alcançar as notas mais altas,
    e combine antes com quem canta.</p></section>`;

const TONS = ['C', 'D', 'E', 'G', 'A'];
const SEMI = { C: 0, D: 2, E: 4, G: 7, A: 9 };
const em = (acorde, tom) => transporAcorde(acorde, SEMI[tom], false);
export const perguntasHarmonia = () => {
  const [a, b, c, d] = embaralhar([...TONS]);
  const p = (texto, certa, outras, porque) => ({ texto, ...opcoesCom(certa, [certa, ...outras]), porque });
  return [
    p(`No tom de ${a}, que acorde prepara o ${em('Am', a)}?`, em('E7', a), ['A7', 'D7', 'B7'].map(x => em(x, a)), `O V7 do ${em('Am', a)} é o ${em('E7', a)}.`),
    p(`No tom de ${b}, qual pode substituir o ${em('C', b)}?`, em('Am', b), ['Dm', 'G', 'F'].map(x => em(x, b)), `${em('C', b)} e ${em('Am', b)} têm duas notas em comum.`),
    p(`Que diminuto liga ${em('C', c)} a ${em('Dm', c)}?`, `${em('C#', c)}º`, ['D#', 'F#', 'B'].map(x => `${em(x, c)}º`), 'Meio tom acima do primeiro.'),
    p(`Para subir de ${d} um tom inteiro, que acorde anuncia o tom novo?`, em('A7', d), ['G7', 'E7', 'D7'].map(x => em(x, d)), `É o V7 de ${em('D', d)}.`),
  ];
};
