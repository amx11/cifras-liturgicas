// Peças dos níveis intermediário e avançado, comuns a violão e teclado: pauta (partitura), tablatura, braço do
// violão e harmonia
import { transporAcorde } from './cifra.js';
import { ABERTAS, embaralhar, opcoesCom } from './aprender-comum.js';

// ---------- pauta ----------
const LETRAS = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
const GRAU = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };   // só notas naturais
const posicao = m => (Math.floor(m / 12) - 1) * 7 + GRAU[m % 12];
export const nomeNatural = m => LETRAS[GRAU[m % 12]];
const LINHA_DE_BAIXO = { sol: posicao(64), fa: posicao(43) };   // Mi4 na clave de Sol; Sol2 na de Fá
export function pauta(midis, clave = 'sol') {
  const base = LINHA_DE_BAIXO[clave], y = p => 62 - (p - base) * 5, L = 70 + midis.length * 30;
  const linhas = [0, 2, 4, 6, 8].map(k => `<line x1="4" y1="${y(base + k)}" x2="${L - 4}" y2="${y(base + k)}" class="pt-linha"/>`);
  // a clave: o laço gira na linha do Sol (2ª) e os dois pontos abraçam a linha do Fá (4ª)
  const desenho = clave === 'sol'
    ? `<path class="pt-clave" d="M22 74c-6 4-11-3-6-6 M22 74c3 0 4-4 3-9L19 26c-2-9 3-17 6-14 3 4 1 12-5 18-8 7-13 13-10 21 3 9 19 8 19-2 0-8-12-10-14-2-1 4 2 7 5 7"/>`
    : `<path class="pt-clave" d="M12 34c2-9 18-9 18 3 0 13-10 20-19 24"/><circle cx="12" cy="34" r="3.5"/><circle cx="36" cy="27" r="2"/><circle cx="36" cy="37" r="2"/>`;
  const notas = midis.map((m, i) => {
    const p = posicao(m), x = 62 + i * 30, extra = [];
    for (let k = base - 2; k >= p; k -= 2) extra.push(k);
    for (let k = base + 10; k <= p; k += 2) extra.push(k);
    const sobe = p < base + 4;
    return `${extra.map(k => `<line x1="${x - 9}" y1="${y(k)}" x2="${x + 9}" y2="${y(k)}" class="pt-linha"/>`).join('')}
      <ellipse cx="${x}" cy="${y(p)}" rx="5.8" ry="4.4" class="pt-nota"/><line x1="${sobe ? x + 5.4 : x - 5.4}" y1="${y(p)}" x2="${sobe ? x + 5.4 : x - 5.4}" y2="${y(p) + (sobe ? -28 : 28)}" class="pt-haste"/>`;
  });
  return `<svg viewBox="0 -4 ${L} 100" style="max-width:${L * 2}px" class="pauta" role="img" aria-label="Pauta com clave de ${clave === 'sol' ? 'Sol' : 'Fá'}">${linhas.join('')}${desenho}${notas.join('')}</svg>`;
}
const NATURAIS = { sol: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79], fa: [43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60] };
export const perguntasPauta = claves => () => Array.from({ length: 8 }, (_, i) => {
  const clave = claves[i % claves.length], m = NATURAIS[clave][Math.floor(Math.random() * NATURAIS[clave].length)];
  return { svg: pauta([m], clave), texto: `Que nota é esta, na clave de ${clave === 'sol' ? 'Sol' : 'Fá'}?`, ...opcoesCom(nomeNatural(m), LETRAS),
    porque: `É ${nomeNatural(m)}.` };
});
export const conteudoPartitura = comFa => `
  <section class="cartao"><h2>A pauta</h2>
    <p>São cinco linhas. Quanto mais alto a bolinha, mais agudo o som. Cada linha e cada espaço é uma nota, na ordem Dó Ré Mi Fá Sol Lá Si.
    Notas mais altas ou mais baixas usam <b>linhas suplementares</b>.</p>
    <p><b>Clave de Sol</b>: a 2ª linha (de baixo para cima) é o Sol. O Dó central fica numa linha suplementar, embaixo.</p>
    ${pauta([60, 62, 64, 65, 67, 69, 71, 72])}
    ${comFa ? `<p><b>Clave de Fá</b> (mão esquerda): a 4ª linha é o Fá. O Dó central fica numa linha suplementar, em cima.</p>${pauta([48, 50, 52, 53, 55, 57, 59, 60], 'fa')}` : '<p class="pequeno suave">O violão lê na clave de Sol e soa uma oitava abaixo do que está escrito.</p>'}
    <p class="pequeno">Para decorar na clave de Sol: nas linhas, <b>Mi Sol Si Ré Fá</b>; nos espaços, <b>Fá Lá Dó Mi</b>.</p></section>
  <section class="cartao"><h2>As figuras</h2><ul>
    <li><b>Semibreve</b> (oval vazia, sem haste): 4 tempos.</li><li><b>Mínima</b> (vazia, com haste): 2 tempos.</li>
    <li><b>Semínima</b> (cheia, com haste): 1 tempo.</li><li><b>Colcheia</b> (com um colchete): meio tempo.</li></ul>
    <p class="pequeno suave">No app, muitos cantos têm a partitura: abra o canto e, no menu Mais, toque em “Partitura” para ler junto com “Escutar melodia”.</p></section>`;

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
