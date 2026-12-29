// Violão, níveis intermediário e avançado
import { svgViolao, formaViolao, analisarAcorde } from './instrumentos.js';
import { tocarAcorde } from './som-acorde.js';
import { htmlLevada } from './levada.js';
import { botaoSom, notasDaForma, passoAPasso, embaralhar, opcoesCom, ABERTAS, IC_PLAY } from './aprender-comum.js';
import { braco, tablatura, midiDaTab, conteudoHarmonia, perguntasHarmonia, tabela12, perguntasTransposicao } from './teoria.js';

const int = 'Intermediário', adv = 'Avançado';
export const LICOES_VIOLAO_AV = [
  { id: 'v-movel', nivel: int, tipo: 'pratica', titulo: 'Pestana móvel', resumo: 'Quatro formas que viram qualquer acorde, deslizando pelo braço.' },
  { id: 'v-cores', nivel: int, tipo: 'pratica', titulo: 'm7, 7M, sus e 9', resumo: 'Os acordes com “cor” que aparecem nas cifras.' },
  { id: 'v-baixo', nivel: int, tipo: 'pratica', titulo: 'Baixo trocado e passagens', resumo: 'G/B, D/F#, C/E e o baixo que caminha de um acorde ao outro.' },
  { id: 'v-ritmos', nivel: int, tipo: 'pratica', titulo: 'Mais ritmos', resumo: 'Toada, marcha, balada, guarânia e a batida abafada.' },
  { id: 'v-tab', nivel: int, tipo: 'pratica', titulo: 'Tablatura e introduções', resumo: 'Ler a tablatura e tocar introduções dedilhadas.' },
  { id: 'v-escalas', nivel: adv, tipo: 'pratica', titulo: 'Escalas no braço', resumo: 'Escala maior e pentatônica, e achar qualquer nota no braço.' },
  { id: 'v-melodia', nivel: adv, tipo: 'pratica', titulo: 'Melodia com acompanhamento', resumo: 'Tocar a melodia e o baixo ao mesmo tempo.' },
  { id: 'v-harmonia', nivel: adv, tipo: 'teoria', titulo: 'Harmonia', resumo: 'Dominantes de passagem, substituições, diminutos e mudança de tom.' },
  { id: 'v-pro-triades', nivel: 'Profissional', tipo: 'pratica', titulo: 'Tríades pelo braço e os 12 tons', resumo: 'Inversões nas três cordas finas, campo harmônico em todos os tons e transposição.' },
  { id: 'v-pro-dedilhado', nivel: 'Profissional', tipo: 'pratica', titulo: 'Dedilhado profissional', resumo: 'Arpejo em seis, baixo alternado, ligados e introduções.' },
];

// ---------- pestana móvel ----------
const RAIZES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MOVEIS = [
  { id: 'E', nome: 'Forma de E (maior)', sufixo: '', corda: 6, casas: [0, 2, 2, 1, 0, 0] },
  { id: 'Em', nome: 'Forma de Em (menor)', sufixo: 'm', corda: 6, casas: [0, 2, 2, 0, 0, 0] },
  { id: 'A', nome: 'Forma de A (maior)', sufixo: '', corda: 5, casas: [null, 0, 2, 2, 2, 0] },
  { id: 'Am', nome: 'Forma de Am (menor)', sufixo: 'm', corda: 5, casas: [null, 0, 2, 2, 1, 0] },
];
// a forma empurrada até que a tônica caia na nota pedida (casa 1 a 12)
export function formaMovel(formaId, raiz) {
  const f = MOVEIS.find(x => x.id === formaId), solta = ABERTAS[f.corda === 6 ? 0 : 1];
  const casa = ((analisarAcorde(raiz).raiz - solta) % 12 + 12) % 12 || 12;
  return { nome: raiz + f.sufixo, casa, trastes: f.casas.map(c => (c == null ? -1 : c + casa)), pestana: { casa, de: f.corda === 6 ? 0 : 1 }, inicio: casa };
}
const cartaoMovel = (formaId, raiz) => {
  const f = formaMovel(formaId, raiz);
  return `<div class="ap-mini">${svgViolao(f.nome, f)}<b>${f.nome}</b><br><span class="pequeno suave">${f.casa}ª casa</span><br>${botaoSom(notasDaForma(f), `${IC_PLAY}Ouvir`)}</div>`;
};

// ---------- cartões de acordes com teste ----------
const cartaoAcorde = (nome, dica) => {
  const f = formaViolao(nome);
  return `<section class="cartao ap-acorde"><h2>${nome} <span class="ap-selo"></span></h2>
    <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao(nome, f)}</div>
    <div><p>${dica}</p><ul class="pequeno">${passoAPasso(f).map(s => `<li>${s}</li>`).join('')}</ul>
    <div class="barra">${botaoSom(notasDaForma(f), `${IC_PLAY}Ouvir`)}${botaoSom(notasDaForma(f), 'Nota por nota', 'nota')}<button class="btn primario" data-testar="${nome}"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Testar</button></div>
    <div class="ap-teste" aria-live="polite"></div></div></div></section>`;
};
export const CORES = [
  ['Am7', 'Menor com sétima: mais macio que o Am.'], ['Dm7', 'Comum antes do G.'], ['Em7', 'Mi menor com sétima: suave antes do Am ou do A7.'],
  ['C7M', 'Sétima maior: som aberto, de oração.'], ['F7M', 'O Fá sem pestana: 4 cordas.'], ['G7M', 'Cuidado: não é o G7.'],
  ['Dsus4', 'Resolve no D: toque Dsus4 e depois D.'], ['Asus4', 'Resolve no A.'], ['Esus4', 'Resolve no E.'],
  ['C9', 'Dó com nona.'], ['G9', 'Sol com nona.'],
];
export const BAIXOS = [
  ['G/B', 'Sol com o Si no baixo: liga C e Am.'], ['D/F#', 'Ré com o Fá# no baixo: liga G e Em. O baixo pode ser com o polegar.'],
  ['C/E', 'Dó com o Mi no baixo: liga Dm e F.'], ['Am/G', 'Lá menor descendo o baixo: Am – Am/G – F.'],
  ['C/G', 'Dó firme, para o final antes do G7.'], ['D/A', 'Ré com o Lá no baixo.'],
];
const PASSAGENS = [['C', 'G/B', 'Am'], ['G', 'D/F#', 'Em'], ['Am', 'Am/G', 'F'], ['F', 'C/E', 'Dm']];

// ---------- ritmos ----------
function toques(acorde, tipo) {
  const f = formaViolao(acorde), notas = notasDaForma(f);
  const desce = { notas, espalha: 0.016, vol: 0.25, amortecer: true };
  if (tipo === 'd') return [desce];
  if (tipo === 'u') return [{ notas: notas.slice(-4).reverse(), espalha: 0.013, vol: 0.16, amortecer: true }];
  if (tipo === 'p') return [{ notas: [notas[0]], vol: 0.34, amortecer: true }];
  if (tipo === 'q') return [{ notas: [notas[1]], vol: 0.3, amortecer: true }];   // 2º baixo
  if (tipo === 'x') return [{ ...desce, vol: 0.2 }, { notas: [], amortecer: true, atraso: 0.06 }];
  return [];
}
const ritmo = (acorde, porTempo, bpm, desenho) => ({
  instrumento: 'violao', porTempo, bpm,
  passos: desenho.map(([r, tipo, forte]) => ({ r, forte, toques: tipo ? toques(acorde, tipo) : [] })),
});
export const levadasViolaoAv = () => ({
  toada: ritmo('G', 2, 80, [['baixo', 'p', true], ['·'], ['↓', 'd'], ['↑', 'u'], ['baixo 2', 'q'], ['·'], ['↓', 'd'], ['↑', 'u']]),
  marcha: ritmo('C', 2, 104, [['baixo', 'p', true], ['↓', 'd'], ['baixo 2', 'q'], ['↓', 'd']]),
  balada: ritmo('Am', 2, 68, [['↓', 'd', true], ['·'], ['·'], ['↑', 'u'], ['·'], ['↑', 'u'], ['↓', 'd'], ['·']]),
  guarania: ritmo('D', 2, 84, [['baixo', 'p', true], ['·'], ['↓', 'd'], ['↑', 'u'], ['↓', 'd'], ['·']]),
  abafada: ritmo('E', 2, 80, [['↓', 'd', true], ['·'], ['✕', 'x'], ['↑', 'u'], ['·'], ['↑', 'u'], ['✕', 'x'], ['↑', 'u']]),
});

// ---------- tablatura: introduções simples (dedilhados do próprio app) ----------
export const INTRODUCOES = [
  { nome: 'Em Dó: C – F – G – C', notas: [[5, 3], [3, 0], [2, 1], [1, 0], [4, 3], [3, 2], [2, 1], [1, 1], [6, 3], [4, 0], [3, 0], [2, 0], [[5, 3], [2, 1]]] },
  { nome: 'Em Sol: G – C – D – G', notas: [[6, 3], [4, 0], [3, 0], [2, 0], [5, 3], [3, 0], [2, 1], [1, 0], [4, 0], [3, 2], [2, 3], [1, 2], [[6, 3], [1, 3]]] },
  { nome: 'Em Ré menor para pedido de perdão: Dm – A7 – Dm', notas: [[4, 0], [3, 2], [2, 3], [1, 1], [5, 0], [3, 0], [2, 2], [1, 0], [4, 0], [3, 2], [2, 3], [[4, 0], [1, 1]]] },
];

// ---------- escalas ----------
const posicoes = cordas => cordas.flatMap((casas, i) => casas.map(casa => ({ corda: 6 - i, casa })));
export const ESCALAS = {
  maiorG: { nome: 'Sol maior (forma móvel, começa na 3ª casa)', de: 2, ate: 5, tonica: 7, pos: posicoes([[3, 5], [2, 3, 5], [2, 4, 5], [2, 4, 5], [3, 5], [2, 3]]) },
  pentaAm: { nome: 'Pentatônica de Lá menor (5ª casa)', de: 5, ate: 8, tonica: 9, pos: posicoes([[5, 8], [5, 7], [5, 7], [5, 7], [5, 8], [5, 8]]) },
  maiorC: { nome: 'Dó maior (cordas soltas)', de: 0, ate: 3, tonica: 0, pos: posicoes([[0, 1, 3], [0, 2, 3], [0, 2, 3], [0, 2], [0, 1, 3], [0, 1, 3]]) },
};
const midiDe = p => ABERTAS[6 - p.corda] + p.casa;
const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const cartaoEscala = e => {
  const sobe = [...e.pos].sort((a, b) => midiDe(a) - midiDe(b));
  return `<section class="cartao"><h2>${e.nome}</h2>
    ${braco({ de: e.de, ate: e.ate, marcas: e.pos.map(p => ({ ...p, forte: midiDe(p) % 12 === e.tonica, texto: NOMES[midiDe(p) % 12] })) })}
    ${botaoSom(sobe.map(midiDe), `${IC_PLAY}Ouvir subindo`, 'nota')}</section>`;
};

// ---------- melodia com baixo (exemplos do próprio app) ----------
const MELODIAS = [
  { nome: 'Escala sobre o acorde: C – G – C', notas: [[[5, 3], [2, 1]], [2, 3], [1, 0], [1, 1], [[6, 3], [1, 3]], [1, 1], [1, 0], [2, 3], [[5, 3], [2, 1]]] },
  { nome: 'Melodia em terças sobre Sol', notas: [[[3, 0], [2, 0]], [[3, 2], [2, 1]], [[3, 4], [2, 3]], [[3, 2], [2, 1]], [[6, 3], [3, 0], [2, 0]]] },
];
const cartaoTab = t => `<p><b>${t.nome}</b></p>${tablatura(t.notas)}<button class="btn peq" data-tab="${t.notas.map(n => midiDaTab(n).join('+')).join(',')}">${IC_PLAY}Ouvir</button>`;

const exercicio = '<section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>';

// ---------- nível profissional ----------
// tríade nas cordas 3, 2 e 1: a inversão põe cada nota numa corda, com as casas juntas
export function triadeAguda(nome, inv) {
  const pcs = analisarAcorde(nome).pcs.slice(0, 3), ordem = [...pcs.slice(inv), ...pcs.slice(0, inv)];
  let casas = ordem.map((p, i) => ((p - ABERTAS[3 + i]) % 12 + 12) % 12);
  if (Math.max(...casas) - Math.min(...casas) > 4) casas = casas.map(c => (c < 6 ? c + 12 : c));
  return casas.map((casa, i) => ({ corda: 3 - i, casa }));
}
const cartaoTriade = (nome, inv) => {
  const t = triadeAguda(nome, inv), midis = t.map(p => ABERTAS[6 - p.corda] + p.casa), de = Math.max(0, Math.min(...t.map(p => p.casa)) - 1);
  return `<p><b>${nome}, ${['fundamental', '1ª inversão', '2ª inversão'][inv]}</b></p>${braco({ de, ate: de + 5, marcas: t.map(p => ({ ...p, texto: NOMES[(ABERTAS[6 - p.corda] + p.casa) % 12], forte: (ABERTAS[6 - p.corda] + p.casa) % 12 === analisarAcorde(nome).raiz })) })}
    ${botaoSom(midis, `${IC_PLAY}Ouvir`)}`;
};
export const DEDILHADOS = [
  { nome: 'Arpejo em seis: C – Am (p i m a m i)', notas: [[5, 3], [3, 0], [2, 1], [1, 0], [2, 1], [3, 0], [5, 0], [3, 2], [2, 1], [1, 0], [2, 1], [3, 2]] },
  { nome: 'Baixo alternado: G (o polegar não para)', notas: [[[6, 3], [1, 3]], [3, 0], [4, 0], [2, 0], [6, 3], [3, 0], [4, 0], [[2, 0], [1, 3]]] },
  { nome: 'Com pinça: F – G', notas: [[[4, 3], [1, 1]], [3, 2], [2, 1], [3, 2], [[6, 3], [1, 3]], [3, 0], [2, 0], [3, 0]] },
  { nome: 'Introdução em sextas: Sol maior', notas: [[[3, 0], [1, 0]], [[3, 2], [1, 2]], [[3, 4], [1, 3]], [[3, 5], [1, 5]], [[3, 4], [1, 3]], [[3, 2], [1, 2]], [[3, 0], [1, 0]]] },
];

export const CONTEUDO_VIOLAO_AV = {
  'v-movel': () => `
    <section class="cartao"><h2>A pestana faz o papel da “pestana” do braço</h2>
      <p>Pegue a forma de E, Em, A ou Am, use os dedos 2, 3 e 4 no lugar dos 1, 2 e 3, e deite o indicador atrás deles.
      A nota da <b>6ª corda</b> (formas de E) ou da <b>5ª corda</b> (formas de A) dá o nome ao acorde.</p>
      <p class="pequeno">6ª corda: ${[1, 3, 5, 7, 8, 10, 12].map(c => `${c} = ${NOMES[(40 + c) % 12]}`).join(' · ')}<br>5ª corda: ${[2, 3, 5, 7, 8, 10, 12].map(c => `${c} = ${NOMES[(45 + c) % 12]}`).join(' · ')}</p></section>
    <section class="cartao"><h2>Escolha a nota</h2>
      <div class="tr-chips">${RAIZES.map(r => `<button class="btn peq ${r === 'G' ? 'primario' : ''}" data-raiz="${r}" aria-pressed="${r === 'G'}">${r}</button>`).join('')}</div>
      <div id="v-moveis" class="ap-par">${MOVEIS.map(f => cartaoMovel(f.id, 'G')).join('')}</div></section>
    ${exercicio}`,
  'v-cores': () => `
    <section class="cartao"><p>A letra diz o acorde; o que vem depois diz a cor: <b>m7</b> menor com sétima, <b>7M</b> sétima maior,
    <b>sus4</b> troca a terça pela quarta (pede resolução), <b>9</b> acrescenta a nona. Na dúvida, o acorde simples também serve.</p></section>
    ${CORES.map(([a, d]) => cartaoAcorde(a, d)).join('')}${exercicio}`,
  'v-baixo': () => `
    <section class="cartao"><h2>A barra manda no baixo</h2>
      <p>Em <b>G/B</b>, toque o Sol, mas a nota mais grave é o <b>Si</b>. Serve para o baixo andar passo a passo em vez de pular.</p>
      ${PASSAGENS.map(p => `<p><b>${p.join(' – ')}</b></p><div class="ap-par">${p.map(a => `<div class="ap-mini">${svgViolao(a, formaViolao(a))}<b>${a}</b></div>`).join('')}</div>
      <button class="btn peq" data-seq="${p.map(a => notasDaForma(formaViolao(a)).join('+')).join(',')}">${IC_PLAY}Ouvir a passagem</button>`).join('')}</section>
    ${BAIXOS.map(([a, d]) => cartaoAcorde(a, d)).join('')}${exercicio}`,
  'v-ritmos': () => {
    const l = levadasViolaoAv();
    const item = (id, titulo, texto) => `<section class="cartao"><h2>${titulo}</h2><p>${texto}</p>${htmlLevada(id, l[id])}</section>`;
    return `
    <section class="cartao"><p>São versões simples e comuns de cada ritmo; cada região tem o seu jeito. <b>baixo 2</b> é a segunda corda do acorde,
    contando da mais grave. <b>✕</b> é a batida abafada: desça e encoste a palma nas cordas.</p></section>
    ${item('toada', 'Toada', 'Baixo alternado e batida. Cantos populares e de ofertório.')}
    ${item('marcha', 'Marcha, em 2', 'Para entrada e procissão.')}
    ${item('balada', 'Balada lenta', 'Comunhão e adoração.')}
    ${item('guarania', 'Guarânia, em 3', 'Três tempos balançados.')}
    ${item('abafada', 'Com batida abafada', 'Marca o 2 e o 4: cantos alegres, como Glória e Aclamação.')}
    ${exercicio}`;
  },
  'v-tab': () => `
    <section class="cartao"><h2>Como ler</h2>
      <p>Cada linha é uma corda: a de cima é a <b>mais fina</b> (e) e a de baixo a <b>mais grossa</b> (E). O número é a <b>casa</b>; 0 é corda solta.
      Lê-se da esquerda para a direita; números um sobre o outro tocam juntos.</p></section>
    <section class="cartao"><h2>Introduções para treinar</h2>${INTRODUCOES.map(cartaoTab).join('')}</section>${exercicio}`,
  'v-escalas': () => `
    <section class="cartao"><p>Toque devagar, um dedo por casa, palhetando para baixo e para cima. A bolinha escura é a <b>tônica</b>.
    A forma móvel vale para qualquer tom: deslize para que a tônica caia na nota desejada.</p></section>
    ${Object.values(ESCALAS).map(cartaoEscala).join('')}
    <section class="cartao"><h2>Jogo: ache a nota no braço</h2><div data-achar-braco></div></section>`,
  'v-melodia': () => `
    <section class="cartao"><h2>Dois papéis em um violão</h2><ol>
      <li>Ache a melodia nas cordas <b>1, 2 e 3</b>.</li>
      <li>No tempo forte, junte o <b>baixo</b> do acorde com o polegar.</li>
      <li>Mantenha o desenho do acorde e mude só o dedo que faz a melodia.</li></ol>
      <p class="pequeno suave">Para tirar a melodia de um canto do acervo, abra-o e use “Escutar melodia” no menu Mais.</p></section>
    <section class="cartao">${MELODIAS.map(cartaoTab).join('')}</section>${exercicio}`,
  'v-harmonia': () => `${conteudoHarmonia()}${exercicio}`,
  'v-pro-triades': () => `
    <section class="cartao"><h2>Três cordas, qualquer lugar do braço</h2><p>A mesma tríade mora em três lugares nas cordas 3, 2 e 1. Quem domina isso
      troca de acorde sem pular e toca por cima de outro violão sem embolar. A bolinha escura é a tônica.</p>
      ${['C', 'F', 'G', 'Am'].map(n => [0, 1, 2].map(k => cartaoTriade(n, k)).join('')).join('')}</section>
    <section class="cartao"><h2>Campo harmônico nos 12 tons</h2><p class="pequeno">Decore os graus, não os tons: com I, IV, V7 e vi se acompanha quase todo canto.</p>${tabela12()}</section>
    <section class="cartao"><h2>Transposição de cabeça</h2><p>Escreva o canto em graus (I, vi, IV, V7) e leia os graus no tom novo.</p></section>${exercicio}`,
  'v-pro-dedilhado': () => `
    <section class="cartao"><h2>As regras do dedilhado limpo</h2><ul><li><b>p</b> nos bordões; <b>i, m, a</b> nas cordas 3, 2 e 1.</li>
      <li><b>Ligado ascendente</b> (martelo): toque uma nota e bata o dedo da esquerda na casa de cima, sem palhetar. <b>Descendente</b>: puxe a corda ao levantar o dedo.</li>
      <li>Comece em 60 no <a href="#/aprender/metronomo">metrônomo</a> e suba 4 por vez, só depois de três vezes sem ruído.</li></ul></section>
    <section class="cartao"><h2>Estudos</h2>${DEDILHADOS.map(cartaoTab).join('')}</section>${exercicio}`,
};

export const GERADORES_VIOLAO_AV = {
  'v-movel': () => embaralhar([...RAIZES]).slice(0, 4).map((raiz, i) => {
    const f = MOVEIS[i], m = formaMovel(f.id, raiz);
    return { texto: `${f.nome}: em que casa fica a pestana para soar ${m.nome}?`, ...opcoesCom(`${m.casa}ª`, [`${m.casa}ª`, ...[1, 2, 3, 5, 7, 8, 10].map(c => `${c}ª`)]),
      porque: `A nota ${raiz} está na ${m.casa}ª casa da ${f.corda}ª corda.` };
  }),
  'v-cores': () => [
    { texto: 'Qual é o acorde de sétima maior?', ...opcoesCom('C7M', ['C7M', 'C7', 'Cm7', 'C9']), porque: '7M (ou 7+) é a sétima maior.' },
    { texto: 'O acorde sus4 costuma…', ...opcoesCom('Resolver no acorde normal', ['Resolver no acorde normal', 'Terminar o canto', 'Mudar o tom']), porque: 'A quarta “pede” a terça.' },
    { texto: 'Em Am7, a letra A com m quer dizer…', ...opcoesCom('Lá menor', ['Lá menor', 'Lá maior', 'Si menor']), porque: 'm = menor; 7 = com sétima.' },
  ],
  'v-baixo': () => embaralhar([...BAIXOS]).slice(0, 4).map(([a]) => {
    const nota = NOMES[analisarAcorde(a).baixo];
    return { texto: `No acorde ${a}, qual é a nota mais grave?`, ...opcoesCom(nota, [nota, 'Dó', 'Mi', 'Fá#', 'Sol', 'Lá', 'Si']), porque: 'É a nota depois da barra.' };
  }),
  'v-ritmos': () => [
    { texto: 'Qual destes é contado em 3?', ...opcoesCom('Guarânia', ['Guarânia', 'Marcha', 'Toada', 'Balada']), porque: 'A guarânia e a valsa são em 3.' },
    { texto: 'O sinal ✕ quer dizer…', ...opcoesCom('Batida abafada', ['Batida abafada', 'Não tocar o compasso', 'Corda solta']), porque: 'A palma corta o som.' },
    { texto: 'Para uma procissão de entrada, combina…', ...opcoesCom('Marcha', ['Marcha', 'Balada lenta', 'Dedilhado muito lento']), porque: 'A marcha acompanha o passo.' },
  ],
  'v-tab': () => embaralhar([[6, 3], [5, 2], [4, 2], [3, 2], [2, 1], [1, 3], [5, 3], [2, 3]]).slice(0, 4).map(([corda, casa]) => {
    const nota = NOMES[(ABERTAS[6 - corda] + casa) % 12];
    return { svg: tablatura([[corda, casa]]), texto: 'Que nota esta tablatura manda tocar?', ...opcoesCom(nota, [nota, 'Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si']),
      porque: `${corda}ª corda, ${casa}ª casa.` };
  }),
  'v-melodia': () => [
    { texto: 'Onde fica melhor a melodia?', ...opcoesCom('Nas cordas finas', ['Nas cordas finas', 'No baixo', 'Só na 6ª corda']), porque: 'A nota mais aguda é a que o ouvido segue.' },
    { texto: 'Quando tocar o baixo junto?', ...opcoesCom('No tempo forte', ['No tempo forte', 'Em toda nota', 'Só no fim']), porque: 'O baixo marca o compasso sem pesar.' },
  ],
  'v-harmonia': perguntasHarmonia,
  'v-pro-triades': perguntasTransposicao,
  'v-pro-dedilhado': () => [
    { texto: 'No dedilhado, que dedo toca a 2ª corda?', ...opcoesCom('m', ['m', 'p', 'i', 'a']), porque: 'p nos bordões, i na 3ª, m na 2ª, a na 1ª.' },
    { texto: 'No ligado ascendente, a segunda nota soa por causa de…', ...opcoesCom('O dedo da esquerda batendo', ['O dedo da esquerda batendo', 'Outra palhetada', 'O polegar no baixo']), porque: 'É o martelo: a direita toca só uma vez.' },
    { texto: 'Quando aumentar a velocidade?', ...opcoesCom('Depois de três vezes limpas', ['Depois de três vezes limpas', 'Logo que conseguir uma vez', 'Nunca']), porque: 'Velocidade vem da limpeza.' },
  ],
};

// "ache a nota no braço"
function ligarAcharBraco(box, aoTerminar) {
  const pedir = () => embaralhar([0, 2, 4, 5, 7, 9, 11, 1, 6]).slice(0, 6);
  let fila = pedir(), i = 0, erros = 0;
  const montar = () => {
    box.innerHTML = `<p><b class="tk-pede"></b></p>${braco({ de: 0, ate: 5, toque: true })}<p class="ap-retorno" aria-live="polite"></p>`;
    pedirProxima();
    const svg = box.querySelector('svg');
    const tocar = e => {
      const k = e.target.closest('[data-midi]');
      if (!k || i >= fila.length) return;
      const m = +k.getAttribute('data-midi'), saida = box.querySelector('.ap-retorno');
      tocarAcorde([m], 'violao');
      if (m % 12 === fila[i]) { i++; saida.textContent = 'Certo!'; pedirProxima(); }
      else { erros++; saida.textContent = `Essa é ${NOMES[m % 12]}. Procure de novo.`; }
    };
    svg.addEventListener('click', tocar);
    svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocar(e); } });
  };
  const pedirProxima = () => {
    if (i < fila.length) { box.querySelector('.tk-pede').textContent = `Toque um ${NOMES[fila[i]]}  (${i + 1} de ${fila.length})`; return; }
    box.innerHTML = `<p><b>${erros ? `Terminou com ${erros} ${erros === 1 ? 'erro' : 'erros'}.` : 'Acertou tudo!'}</b></p><button class="btn" data-de-novo>Fazer de novo</button>`;
    box.querySelector('[data-de-novo]').onclick = () => { fila = pedir(); i = 0; erros = 0; montar(); };
    if (!erros) aoTerminar?.();
  };
  montar();
}

// uma sequência de acordes ou de notas de tablatura, uma depois da outra
let fila = [];
export function pararSequencia() { fila.forEach(clearTimeout); fila = []; }
const tocarEmFila = (texto, passo) => { pararSequencia(); texto.split(',').forEach((g, i) => fila.push(setTimeout(() => tocarAcorde(g.split('+').map(Number), 'violao'), i * passo))); };

export function ligarViolaoAv(tela, id, marcarFeita) {
  tela.querySelectorAll('[data-seq]').forEach(b => b.onclick = () => tocarEmFila(b.dataset.seq, 900));
  tela.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => tocarEmFila(b.dataset.tab, 420));
  tela.querySelectorAll('[data-raiz]').forEach(b => b.onclick = () => {
    tela.querySelectorAll('[data-raiz]').forEach(x => { x.classList.toggle('primario', x === b); x.setAttribute('aria-pressed', x === b); });
    const box = tela.querySelector('#v-moveis');
    box.innerHTML = MOVEIS.map(f => cartaoMovel(f.id, b.dataset.raiz)).join('');
    box.querySelectorAll('[data-som]').forEach(s => s.onclick = () => tocarAcorde(s.dataset.som.split(',').map(Number), 'violao'));
  });
  const achar = tela.querySelector('[data-achar-braco]');
  if (achar) ligarAcharBraco(achar, marcarFeita);
}
