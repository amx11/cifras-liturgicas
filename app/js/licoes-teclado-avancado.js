// Teclado, níveis intermediário e avançado
import { analisarAcorde } from './instrumentos.js';
import { ouvirNotas, pararEstudo } from './estudo.js';
import { htmlLevada } from './levada.js';
import { botaoSom, embaralhar, opcoesCom, IC_PLAY } from './aprender-comum.js';
import { teclado, ligarTeclas, caixaToque, cartoesAcordes, levadaTeclado, PT } from './licoes-teclado.js';
import { conteudoHarmonia, perguntasHarmonia, TONS_12, campoMaior, tabela12, perguntasTransposicao } from './teoria.js';

const int = 'Intermediário', adv = 'Avançado';
export const LICOES_TECLADO_AV = [
  { id: 'tec-cores', nivel: int, tipo: 'pratica', titulo: 'm7, 7M, sus e 9', resumo: 'Os acordes com “cor” que aparecem nas cifras.' },
  { id: 'tec-baixo', nivel: int, tipo: 'pratica', titulo: 'Baixo trocado e passagens', resumo: 'G/B, D/F#, C/E: a esquerda faz o baixo caminhar.' },
  { id: 'tec-ritmos', nivel: int, tipo: 'pratica', titulo: 'Mais ritmos', resumo: 'Marcha, toada, balada e guarânia nas duas mãos.' },
  { id: 'tec-escalas', nivel: int, tipo: 'pratica', titulo: 'Escalas e dedilhado', resumo: 'As escalas maiores dos tons mais usados, com o número dos dedos.' },
  { id: 'tec-arpejos', nivel: int, tipo: 'pratica', titulo: 'Arpejos', resumo: 'As notas do acorde uma a uma: dedilhado das duas mãos, três desenhos de acompanhamento e treino.' },
  { id: 'tec-arpejos-av', nivel: adv, tipo: 'pratica', titulo: 'Arpejos: inversões, sétimas e mão esquerda', resumo: 'Arpejo nas três posições, com 7ª, e a esquerda aberta em 1-5-10.' },
  { id: 'tec-aberto', nivel: adv, tipo: 'pratica', titulo: 'Acordes abertos', resumo: 'Menos notas, mais espaço: a 3ª e a 7ª, e a sequência ii–V–I.' },
  { id: 'tec-melodia', nivel: adv, tipo: 'pratica', titulo: 'Melodia e acordes', resumo: 'A melodia na ponta da mão direita, com o acorde por baixo.' },
  { id: 'tec-harmonia', nivel: adv, tipo: 'teoria', titulo: 'Harmonia', resumo: 'Dominantes de passagem, substituições, diminutos e mudança de tom.' },
  { id: 'tec-arpejos-pro', nivel: 'Profissional', tipo: 'pratica', titulo: 'Arpejos: nível profissional', resumo: 'Os 12 tons, condução de vozes, nona, semicolcheias e desafio contra o relógio.' },
  { id: 'tec-pro-harmonia', nivel: 'Profissional', tipo: 'teoria', titulo: 'Os 12 tons: ii–V–I e transposição', resumo: 'Campo harmônico completo, acordes sem tônica na direita e mudança de tom de cabeça.' },
];

const NOTAS = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const nomes = v => v.map(n => NOTAS[n % 12]).join(' ');
export const CORES_TECLADO = ['Am7', 'Dm7', 'Em7', 'C7M', 'F7M', 'G7M', 'Dsus4', 'Asus4', 'C9', 'G9'];
export const BAIXOS_TECLADO = ['G/B', 'D/F#', 'C/E', 'F/A', 'Am/G', 'C/G'];
const PASSAGENS = [['C', 'G/B', 'Am'], ['G', 'D/F#', 'Em'], ['F', 'C/E', 'Dm']];
// direita: o acorde perto do Dó central; esquerda: o baixo da barra
export function comBaixo(nome) {
  const a = analisarAcorde(nome);
  const md = a.notas.slice(0, 3).map(i => 60 + ((a.raiz + i) % 12)).sort((x, y) => x - y);
  return { me: 48 + (a.baixo ?? a.raiz), md };
}
const desenhoBaixo = nome => {
  const v = comBaixo(nome);
  return `${teclado({ lo: 48, hi: 72, me: [v.me], md: v.md, toque: false })}<p class="pequeno"><span class="cor-me">M.E.: ${NOTAS[v.me % 12]}</span> · <span class="cor-md">M.D.: ${nomes(v.md)}</span></p>`;
};

// escalas maiores: notas a partir da tônica e dedilhado subindo
const MAIOR = [0, 2, 4, 5, 7, 9, 11, 12];
export const ESCALAS_TECLADO = [
  { tom: 'C', base: 60, md: '12312345', me: '54321321' }, { tom: 'G', base: 55, md: '12312345', me: '54321321' },
  { tom: 'D', base: 62, md: '12312345', me: '54321321' }, { tom: 'A', base: 57, md: '12312345', me: '54321321' },
  { tom: 'E', base: 64, md: '12312345', me: '54321321' }, { tom: 'F', base: 65, md: '12341234', me: '54321321' },
];
const notasEscala = e => MAIOR.map(i => e.base + i);
const cartaoEscala = e => {
  const v = notasEscala(e), lo = Math.floor(e.base / 12) * 12, hi = v.at(-1) + (12 - (v.at(-1) % 12)) - 1;
  return `<section class="cartao"><h2>${e.tom} maior</h2>${teclado({ lo, hi: Math.max(hi, v.at(-1)), md: v, dedos: Object.fromEntries(v.map((n, i) => [n, e.md[i]])), toque: false })}
    <p class="pequeno">${nomes(v)}<br><span class="cor-md">Direita: ${[...e.md].join(' ')}</span> · <span class="cor-me">Esquerda: ${[...e.me].join(' ')}</span></p>
    ${botaoSom(v, `${IC_PLAY}Ouvir`, 'nota', 'teclado')}</section>`;
};

export const levadasTecladoAv = () => ({
  arpejo16: levadaTeclado(4, 66, [['baixo+1', 'B0', true], ['2', '1'], ['3', '2'], ['2', '1'], ['1', '0'], ['2', '1'], ['3', '2'], ['2', '1'], ['5ª+1', '50', true], ['2', '1'], ['3', '2'], ['2', '1'], ['1', '0'], ['2', '1'], ['3', '2'], ['2', '1']], 0.7),
  sincopado: levadaTeclado(2, 80, [['baixo+1', 'B0', true], ['·', ''], ['2', '1'], ['1', '0'], ['·', ''], ['3', '2'], ['2', '1'], ['1', '0']], 0.8),
  alberti: levadaTeclado(2, 76, [['baixo+1', 'B0', true], ['3', '2'], ['2', '1'], ['3', '2'], ['1', '0'], ['3', '2'], ['2', '1'], ['3', '2']], 0.6),
  arpejo3: levadaTeclado(2, 84, [['baixo+1', 'B0', true], ['2', '1'], ['3', '2'], ['2', '1'], ['3', '2'], ['2', '1']], 0.8),
  marcha: levadaTeclado(2, 104, [['baixo', 'B', true], ['A', 'A'], ['5ª', '5'], ['A', 'A']], 0.4),
  toada: levadaTeclado(2, 80, [['baixo', 'B', true], ['·', ''], ['A', 'A'], ['A', 'A'], ['5ª', '5'], ['·', ''], ['A', 'A'], ['A', 'A']], 0.45),
  balada: levadaTeclado(2, 66, [['baixo+1', 'B0', true], ['2', '1'], ['3', '2'], ['2', '1'], ['5ª+1', '50'], ['2', '1'], ['3', '2'], ['2', '1']], 1),
  guarania: levadaTeclado(2, 84, [['baixo', 'B', true], ['·', ''], ['A', 'A'], ['A', 'A'], ['5ª', '5'], ['A', 'A']], 0.45),
});

// arpejos: a fundamental de cada acorde (oitava do Dó central); direita 1-2-3-5 e esquerda 5-4-2-1 até a oitava
export const ARPEJOS = [['C', 60], ['F', 65], ['G', 67], ['Am', 69], ['Dm', 62], ['Em', 64]];
export const notasArpejo = (nome, base) => [...analisarAcorde(nome).notas.slice(0, 3).map(i => base + i), base + 12];
export const subirEDescer = v => [...v, ...v.slice(0, -1).reverse()];
const cartaoArpejo = ([nome, base]) => {
  const v = notasArpejo(nome, base), duas = [...v, ...v.slice(1).map(n => n + 12)];
  return `<section class="cartao"><h2>${nome} <span class="suave">· ${PT[nome]}</span></h2>
    ${teclado({ lo: 60, hi: 83, md: v, dedos: Object.fromEntries(v.map((n, i) => [n, '1235'[i]])), toque: false })}
    <p class="pequeno">${nomes(v)}<br><span class="cor-md">Direita: 1 2 3 5</span> · <span class="cor-me">Esquerda: 5 4 2 1</span></p>
    <div class="barra">${botaoSom(subirEDescer(v), `${IC_PLAY}Ouvir`, 'nota', 'teclado')}${botaoSom(subirEDescer(duas), 'Ouvir em duas oitavas', 'nota', 'teclado')}</div></section>`;
};

// inversões (k = 1 ou 2): direita 1-2-4-5 na 1ª e 1-2-3-5 na 2ª, o 4 ou o 2 sempre no intervalo maior
export const inversaoArpejo = (nome, base, k) => {
  const v = analisarAcorde(nome).notas.slice(0, 3).map(i => base + i);
  const inv = [...v.slice(k), ...v.slice(0, k).map(n => n + 12)];
  return [...inv, inv[0] + 12];
};
const DEDOS_INV = ['1235', '1245', '1235'];
const NOME_INV = ['posição fundamental', '1ª inversão', '2ª inversão'];
export const INVERTIDOS = [['C', 60, 1], ['C', 60, 2], ['F', 65, 1], ['F', 53, 2], ['G', 67, 1], ['G', 55, 2], ['Am', 57, 1], ['Am', 57, 2]];
export const SETIMAS_ARPEJO = [['C7M', 60], ['Dm7', 62], ['G7', 67], ['Am7', 69]];
export const notasSetima = (nome, base) => [...analisarAcorde(nome).notas.slice(0, 4).map(i => base + i), base + 12];
export const ABERTO_ME = [['C', [36, 43, 52]], ['F', [41, 48, 57]], ['G', [43, 50, 59]], ['Am', [45, 52, 60]]];
export const DOZE_TONS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'Ebm', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm'];
export const tomDoArpejo = nome => notasArpejo(nome, 60 + analisarAcorde(nome).raiz);
const NONAS = [['C', [48, 55, 62, 64]], ['Am', [45, 52, 59, 60]], ['F', [41, 48, 55, 57]], ['G', [43, 50, 57, 59]]];
const VOZES = [['C', 48, [60, 64, 67]], ['Am', 45, [60, 64, 69]], ['F', 41, [60, 65, 69]], ['G', 43, [59, 62, 67]]];
const blocoArpejo = (titulo, v, dedos) => `<p><b>${titulo}</b> <span class="suave">· ${nomes(v)} · dedos ${[...dedos].join(' ')}</span></p>
  ${teclado({ lo: Math.floor(v[0] / 12) * 12, hi: Math.floor(v[0] / 12) * 12 + 23, md: v, dedos: Object.fromEntries(v.map((n, i) => [n, dedos[i]])), toque: false })}
  ${botaoSom(subirEDescer(v), `${IC_PLAY}Ouvir`, 'nota', 'teclado')}`;
const treinoArpejo = (modo, titulo, texto) => `<section class="cartao"><h2>${titulo}</h2><p class="pequeno suave">${texto} Toque nas teclas da tela ou no seu teclado, sem pedal e uma nota de cada vez.</p><div data-arpejo="${modo}"></div>
  <p><button type="button" class="btn peq" data-arpejo-mic><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg><span>Usar meu teclado</span></button></p>
  <p class="pequeno" data-arpejo-aviso aria-live="polite"></p></section>`;
const itemLevada = (id, titulo, texto) => `<section class="cartao"><h2>${titulo}</h2><p>${texto}</p>${htmlLevada(id, levadasTecladoAv()[id])}</section>`;

// ii–V–I de um tom: esquerda na tônica do acorde; direita com 3ª, 7ª e 9ª (sem a tônica)
export const doisCincoUm = tom => [[2, 'm7', [3, 10, 14]], [7, '7', [4, 10, 14]], [0, '7M', [4, 11, 14]]].map(([grau, tipo, iv], k) => {
  const raiz = (TONS_12.indexOf(tom) + grau) % 12;
  return { nome: campoMaior(tom)[[1, 4, 0][k]].replace(/(m7\(b5\)|m|7)$/, '') + tipo, me: 36 + raiz, md: iv.map(i => 48 + raiz + i) };
});

// acordes abertos: baixo na esquerda, 3ª e 7ª na direita
const ABERTOS = [['Dm7', [50], [65, 72]], ['G7', [43], [65, 71]], ['C7M', [48], [64, 71]]];
const COM_NONA = [['Dm9', [50, 57], [65, 72, 76]], ['G13', [43, 53], [59, 64, 69]], ['C9', [48, 55], [64, 67, 74]]];
const desenhoAberto = ([nome, me, md]) => `<p><b>${nome}</b> <span class="suave">· <span class="cor-me">${nomes(me)}</span> | <span class="cor-md">${nomes(md)}</span></span></p>
  ${teclado({ lo: 36, hi: 83, me, md, toque: false })}${botaoSom([...me, ...md], `${IC_PLAY}Ouvir`, 'junto', 'teclado')}`;

// melodia em cima: a inversão do acorde que termina na nota pedida
export function comMelodia(acorde, melodia) {
  const a = analisarAcorde(acorde);
  const outras = a.pcs.slice(0, 3).filter(p => p !== melodia % 12).map(p => melodia - (((melodia - p) % 12) + 12) % 12);
  return [...outras, melodia].sort((x, y) => x - y);
}
const MELODIA = [['C', 72], ['C', 76], ['C', 79], ['F', 77], ['G', 74], ['C', 72]];

const exercicio = '<section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>';

export const CONTEUDO_TECLADO_AV = {
  'tec-cores': () => `
    <section class="cartao"><p><b>m7</b> menor com sétima menor; <b>7M</b> sétima maior (um semitom abaixo da tônica); <b>sus4</b> troca a 3ª pela 4ª
    e pede resolução; <b>9</b> acrescenta a nota um tom acima da tônica. Na esquerda, só o baixo.</p></section>
    ${cartoesAcordes(CORES_TECLADO)}${exercicio}`,
  'tec-baixo': () => `
    <section class="cartao"><h2>A barra é o serviço da esquerda</h2>
      <p>Em <b>G/B</b> a direita toca Sol e a esquerda toca <b>Si</b>. O baixo passa a andar passo a passo.</p>
      ${PASSAGENS.map(p => `<p><b>${p.join(' – ')}</b></p>${p.map(a => `<p class="pequeno suave">${a}</p>${desenhoBaixo(a)}`).join('')}
      <button class="btn peq" data-seq-tec="${p.map(a => { const v = comBaixo(a); return [v.me, ...v.md].join('+'); }).join(',')}">${IC_PLAY}Ouvir a passagem</button>`).join('')}</section>
    <section class="cartao"><h2>Sua vez</h2><p class="pequeno">Toque o acorde com a nota certa embaixo.</p>
      ${['G/B', 'D/F#', 'C/E'].map(a => { const c = analisarAcorde(a); return caixaToque(a.split('/')[0], `${a}: o ${a.split('/')[0]} com ${NOTAS[c.baixo]} embaixo.`, c.baixo); }).join('')}</section>${exercicio}`,
  'tec-ritmos': () => {
    const l = levadasTecladoAv();
    const item = (id, titulo, texto) => `<section class="cartao"><h2>${titulo}</h2><p>${texto}</p>${htmlLevada(id, l[id])}</section>`;
    return `
    <section class="cartao"><p>Sequência <b>C – G – Am – F</b>. “baixo” e “5ª” são da mão esquerda; “A” é o acorde da direita; os números são as notas do acorde, uma a uma.</p></section>
    ${item('marcha', 'Marcha, em 2', 'Entrada e procissão.')}
    ${item('toada', 'Toada', 'Baixo, dois acordes, 5ª, dois acordes.')}
    ${item('balada', 'Balada arpejada', 'Comunhão e adoração, com pedal trocado a cada compasso.')}
    ${item('guarania', 'Guarânia, em 3', 'Três tempos balançados.')}${exercicio}`;
  },
  'tec-escalas': () => `
    <section class="cartao"><p>Comece devagar, mãos separadas, som igual em todos os dedos. Subindo, a direita passa o polegar por baixo;
    a esquerda passa o dedo 3 por cima. Descendo, é o caminho inverso.</p></section>
    ${ESCALAS_TECLADO.map(cartaoEscala).join('')}
    <section class="cartao"><h2>Jogo: toque a escala em ordem</h2><div data-escala></div></section>`,
  'tec-arpejos': () => {
    const l = levadasTecladoAv();
    const item = (id, titulo, texto) => `<section class="cartao"><h2>${titulo}</h2><p>${texto}</p>${htmlLevada(id, l[id])}</section>`;
    return `
    <section class="cartao"><h2>O acorde, uma nota de cada vez</h2>
      <p><b>Arpejo</b> é tocar as notas do acorde em sequência, em vez de juntas. Ele preenche o silêncio sem pesar: bom para
      Comunhão, adoração e salmo.</p>
      <p>Numa oitava, a <span class="cor-md">direita</span> usa <b>1 2 3 5</b> e a <span class="cor-me">esquerda</span> <b>5 4 2 1</b>.
      Em duas oitavas, o polegar passa por baixo: direita <b>1 2 3 1 2 3 5</b>, esquerda <b>5 4 2 1 4 2 1</b>.</p>
      <p class="pequeno suave">Comece com mãos separadas, devagar, todas as notas com a mesma força. O cotovelo acompanha a mão.</p></section>
    ${ARPEJOS.map(cartaoArpejo).join('')}
    <section class="cartao"><h2>Como acompanhar</h2><p>Sequência <b>C – G – Am – F</b>: o baixo na esquerda e, na direita, o acorde
      aberto em notas. Os números são a nota do acorde, da mais grave (1) para a mais aguda, e não o dedo. Pedal: troque a cada acorde.</p></section>
    ${item('arpejo3', 'Em 3', 'Para salmo e canto em compasso de três.')}
    ${item('alberti', 'Baixo de Alberti', 'Grave, agudo, meio, agudo: movimento constante para cantos mais andados.')}
    ${item('balada', 'Balada arpejada', 'Em 4, com a 5ª no meio do compasso.')}
    ${treinoArpejo('basico', 'Treino: suba e desça o arpejo', 'Um acorde de cada vez.')}`;
  },
  'tec-arpejos-av': () => `
    <section class="cartao"><h2>Arpejo nas três posições</h2><p>Começando pela 3ª ou pela 5ª, o arpejo segue de onde a mão já está.
      Na <b>1ª inversão</b> a direita usa 1 2 4 5; na <b>2ª</b>, 1 2 3 5.</p>
      ${INVERTIDOS.map(([n, base, k]) => blocoArpejo(`${n}, ${NOME_INV[k]}`, inversaoArpejo(n, base, k), DEDOS_INV[k])).join('')}</section>
    <section class="cartao"><h2>Com a sétima</h2><p>Cinco notas, cinco dedos. Em duas oitavas: <b>1 2 3 4 1 2 3 4 5</b>.</p>
      ${SETIMAS_ARPEJO.map(([n, base]) => blocoArpejo(n, notasSetima(n, base), '12345')).join('')}</section>
    <section class="cartao"><h2>Mão esquerda aberta: 1 – 5 – 10</h2>
      <p>Baixo, 5ª e a 3ª uma oitava acima, com os dedos <span class="cor-me">5 2 1</span>. Soa cheio e deixa a direita livre para a melodia.
      Gire o punho em vez de esticar a mão; se não alcançar, solte o baixo e segure no pedal.</p>
      ${ABERTO_ME.map(([n, v]) => `<p><b>${n}</b> <span class="suave">· ${nomes(v)}</span></p>${teclado({ lo: 36, hi: 71, me: v, dedos: Object.fromEntries(v.map((m, i) => [m, '521'[i]])), toque: false })}${botaoSom(v, `${IC_PLAY}Ouvir`, 'nota', 'teclado')}`).join('')}</section>
    ${treinoArpejo('avancado', 'Treino: inversões e sétimas', 'O nome diz a posição: monte sem olhar os desenhos.')}`,
  'tec-arpejos-pro': () => `
    <section class="cartao"><h2>Os 12 tons</h2><p>Estude pelo ciclo das quintas, um tom novo por semana, em duas oitavas e mãos juntas.</p>
      <ul class="pequeno"><li>Acorde começando em tecla branca: <b>1 2 3 5</b>.</li>
      <li>Começando em tecla preta e com alguma branca (Bb, Eb, Ab, Db, F#m, C#m, G#m, Bbm): comece com o <b>2</b> e ponha o polegar na primeira branca.</li>
      <li>Só teclas pretas (F# e Ebm): <b>1 2 3 5</b>.</li></ul>
      <div class="barra">${DOZE_TONS.map(n => botaoSom(subirEDescer(tomDoArpejo(n)), n, 'nota', 'teclado')).join('')}</div></section>
    <section class="cartao"><h2>Condução de vozes</h2><p>Quem toca bem não pula: em <b>C – Am – F – G</b> a direita muda só o que precisa, e a nota
      comum fica no mesmo dedo. Arpeje cada posição abaixo.</p>
      ${VOZES.map(([n, baixo, md]) => `<p><b>${n}</b> <span class="suave">· <span class="cor-me">${NOTAS[baixo % 12]}</span> | <span class="cor-md">${nomes(md)}</span></span></p>${teclado({ lo: 36, hi: 71, me: [baixo], md, toque: false })}${botaoSom([baixo, ...md], `${IC_PLAY}Ouvir`, 'nota', 'teclado')}`).join('')}</section>
    <section class="cartao"><h2>Arpejo com nona</h2><p>Baixo, 5ª, 9ª e 3ª. É a sonoridade das baladas de adoração; use onde a melodia não bate com a 9ª.</p>
      ${NONAS.map(([n, v]) => `<p><b>${n}(9)</b> <span class="suave">· ${nomes(v)}</span></p>${teclado({ lo: 36, hi: 71, md: v, toque: false })}${botaoSom(v, `${IC_PLAY}Ouvir`, 'nota', 'teclado')}`).join('')}</section>
    ${itemLevada('arpejo16', 'Semicolcheias', 'Quatro notas por tempo, todas iguais. Comece em 50 e só suba quando sair limpo três vezes seguidas; a meta é 80.')}
    ${itemLevada('sincopado', 'Sincopado', 'Os silêncios fazem parte do desenho: conte “um e dois e” em voz alta.')}
    <section class="cartao"><h2>Na missa</h2><ul class="pequeno"><li>Arpejo cheio na comunhão e na adoração; na entrada, no Santo e no Glória, o acorde firme sustenta melhor o povo.</li>
      <li>Deixe o arpejo abaixo da melodia: se a voz está no grave, suba uma oitava.</li>
      <li>Termine a frase junto com quem canta, mesmo que o desenho não tenha acabado.</li></ul></section>
    ${treinoArpejo('desafio', 'Desafio: 12 tons contra o relógio', 'Quatro acordes sorteados. Para passar: nenhum erro e até 1 segundo por nota.')}`,
  'tec-aberto': () => `
    <section class="cartao"><h2>A 3ª e a 7ª dizem quem é o acorde</h2>
      <p>Com o baixo na esquerda, bastam duas notas na direita. No <b>ii – V – I</b> de Dó, repare que de um acorde para o outro
      quase só uma nota se mexe.</p>${ABERTOS.map(desenhoAberto).join('')}</section>
    <section class="cartao"><h2>Acrescentando a cor</h2><p>Depois que o anterior estiver firme, junte a 9ª ou a 13ª. Use com moderação na liturgia:
    o canto do povo vem primeiro.</p>${COM_NONA.map(desenhoAberto).join('')}</section>${exercicio}`,
  'tec-melodia': () => `
    <section class="cartao"><h2>A melodia é a nota mais aguda</h2><ol>
      <li>Toque a melodia só com o dedo 5 (ou 4) da direita.</li>
      <li>Nos tempos fortes, encaixe embaixo dela as outras notas do acorde: é a <b>inversão</b> que termina na nota do canto.</li>
      <li>A esquerda faz o baixo.</li></ol></section>
    <section class="cartao">${MELODIA.map(([ac, m]) => { const v = comMelodia(ac, m); return `<p><b>${ac}</b> <span class="suave">· melodia em ${NOTAS[m % 12]}</span></p>${teclado({ lo: 60, hi: 83, md: v, toque: false })}`; }).join('')}
      <button class="btn peq primario" data-seq-tec="${MELODIA.map(([ac, m]) => [48 + analisarAcorde(ac).raiz, ...comMelodia(ac, m)].join('+')).join(',')}">${IC_PLAY}Ouvir a frase</button></section>${exercicio}`,
  'tec-harmonia': () => `${conteudoHarmonia()}${exercicio}`,
  'tec-pro-harmonia': () => `
    <section class="cartao"><h2>Campo harmônico nos 12 tons</h2>${tabela12()}</section>
    <section class="cartao"><h2>ii – V – I em todos os tons</h2><p>A esquerda faz a tônica; a direita, <b>3ª, 7ª e 9ª</b>. Estude um tom por dia,
      seguindo o ciclo das quintas.</p>${TONS_12.map(t => { const c = doisCincoUm(t); return `<p><b>${t}</b> <span class="suave">· ${c.map(x => x.nome).join(' – ')}</span></p>
      <button class="btn peq" data-seq-tec="${c.map(x => [x.me, ...x.md].join('+')).join(',')}">${IC_PLAY}Ouvir</button>`; }).join('')}</section>
    <section class="cartao"><h2>Transposição</h2><p>Pense em graus: se o canto é I – vi – IV – V7, basta ler esses graus no tom que a assembleia alcança.</p></section>${exercicio}`,
};

export const GERADORES_TECLADO_AV = {
  'tec-cores': () => embaralhar([...CORES_TECLADO]).slice(0, 4).map(a => {
    const tipo = a.includes('7M') ? 'Sétima maior' : a.includes('sus') ? 'Quarta no lugar da terça' : a.includes('m7') ? 'Menor com sétima' : 'Com nona';
    return { texto: `O que é o ${a}?`, ...opcoesCom(tipo, ['Sétima maior', 'Quarta no lugar da terça', 'Menor com sétima', 'Com nona']), porque: `${a}: ${PT[a]}.` };
  }),
  'tec-baixo': () => embaralhar([...BAIXOS_TECLADO]).slice(0, 4).map(a => {
    const nota = NOTAS[analisarAcorde(a).baixo];
    return { texto: `No ${a}, que nota a mão esquerda toca?`, ...opcoesCom(nota, [nota, 'Dó', 'Mi', 'Fá#', 'Sol', 'Lá', 'Si']), porque: 'É a nota depois da barra.' };
  }),
  'tec-ritmos': () => [
    { texto: 'Qual é contado em 3?', ...opcoesCom('Guarânia', ['Guarânia', 'Marcha', 'Toada', 'Balada']), porque: 'Três tempos por compasso.' },
    { texto: 'Na balada arpejada, o pedal…', ...opcoesCom('Troca a cada compasso', ['Troca a cada compasso', 'Fica abaixado o canto todo', 'Nunca é usado']), porque: 'Cada compasso tem o seu acorde.' },
  ],
  'tec-aberto': () => [
    { texto: 'No G7 aberto, o que a direita toca?', ...opcoesCom('Fá e Si', ['Fá e Si', 'Sol e Ré', 'Sol e Si']), porque: 'A 7ª (Fá) e a 3ª (Si).' },
    { texto: 'Para que servem os acordes abertos?', ...opcoesCom('Soar limpo, com menos notas', ['Soar limpo, com menos notas', 'Tocar mais forte', 'Mudar o tom']), porque: 'Menos notas deixam o canto aparecer.' },
    { texto: 'Onde fica a tônica nesses acordes?', ...opcoesCom('Na mão esquerda', ['Na mão esquerda', 'Na ponta da direita', 'Não se toca']), porque: 'O baixo é da esquerda.' },
  ],
  'tec-melodia': () => [
    { texto: 'Melodia em Mi sobre o C: que notas vão embaixo?', ...opcoesCom('Sol e Dó', ['Sol e Dó', 'Fá e Lá', 'Si e Ré']), porque: 'É a inversão do C com o Mi em cima.' },
    { texto: 'A nota da melodia deve ficar…', ...opcoesCom('Em cima, a mais aguda', ['Em cima, a mais aguda', 'No baixo', 'No meio']), porque: 'O ouvido segue a nota mais aguda.' },
  ],
  'tec-harmonia': perguntasHarmonia,
  'tec-pro-harmonia': perguntasTransposicao,
};

// jogos no teclado da tela
function jogo(box, { total, pedido, certo, proximoTexto, aoTerminar, resultado, lo, hi }) {
  let i = 0, erros = 0, inicio = 0, itens = pedido();
  box.addEventListener('tecla', e => {
    if (i >= total(itens)) return;
    const saida = box.querySelector('.ap-retorno');
    if (certo(itens, i, e.detail)) { inicio ||= Date.now(); i++; saida.textContent = 'Certo!'; mostrar(); }
    else { erros++; saida.textContent = `Essa é ${NOTAS[e.detail % 12]}. Tente de novo.`; }
  });
  const montar = () => {
    box.innerHTML = `<div data-pede></div>${teclado({ lo, hi, nomes: false })}<p class="ap-retorno" aria-live="polite"></p>`;
    ligarTeclas(box);
    mostrar();
  };
  const mostrar = () => {
    if (i < total(itens)) { box.querySelector('[data-pede]').innerHTML = proximoTexto(itens, i); return; }
    const r = resultado?.(itens, (Date.now() - inicio) / 1000, erros) || { texto: erros ? `Terminou com ${erros} ${erros === 1 ? 'erro' : 'erros'}.` : 'Acertou tudo!', passou: !erros };
    box.innerHTML = `<p><b>${r.texto}</b></p><button class="btn" data-de-novo>Fazer de novo</button>`;
    box.querySelector('[data-de-novo]').onclick = () => { i = 0; erros = 0; inicio = 0; itens = pedido(); montar(); };
    if (r.passou) aoTerminar?.();
  };
  montar();
}

let fila = [];
export function pararSequenciaTeclado() { fila.forEach(clearTimeout); fila = []; }

export function ligarTecladoAv(tela, id, marcarFeita, tocar, microfone) {
  tela.querySelectorAll('[data-seq-tec]').forEach(b => b.onclick = () => {
    pararSequenciaTeclado();
    b.dataset.seqTec.split(',').forEach((g, i) => fila.push(setTimeout(() => tocar(g.split('+').map(Number)), i * 900)));
  });
  const escala = tela.querySelector('[data-escala]');
  if (escala) jogo(escala, {
    lo: 60, hi: 83, aoTerminar: marcarFeita,
    pedido: () => ESCALAS_TECLADO[[0, 2, 4][Math.floor(Math.random() * 3)]],
    total: () => 8,
    certo: (e, i, m) => m % 12 === (e.base + MAIOR[i]) % 12,
    proximoTexto: (e, i) => `<p><b>Escala de ${e.tom} maior: toque a ${i + 1}ª nota.</b></p>`,
  });
  const arpejo = tela.querySelector('[data-arpejo]');
  if (!arpejo) return;
  const modo = arpejo.dataset.arpejo;
  let vez = 0;
  const um = (nome, v) => ({ nome, notas: subirEDescer(v) });
  const AVANCADOS = [...INVERTIDOS.map(([n, base, k]) => () => um(`${n}, ${NOME_INV[k]}`, inversaoArpejo(n, base, k))), ...SETIMAS_ARPEJO.map(([n, base]) => () => um(n, notasSetima(n, base)))];
  // o desafio junta quatro acordes numa sequência só
  const sorteio = () => embaralhar([...DOZE_TONS]).slice(0, 4).flatMap(n => subirEDescer(tomDoArpejo(n)).map((nota, k) => ({ nome: n, nota, k })));
  const pedido = {
    basico: () => { const [n, base] = ARPEJOS[vez++ % ARPEJOS.length]; return um(n, notasArpejo(n, base)); },
    avancado: () => embaralhar([...AVANCADOS])[0](),
    desafio: () => { const l = sorteio(); return { passos: l, notas: l.map(x => x.nota) }; },
  }[modo];
  jogo(arpejo, {
    lo: 60, hi: 83, aoTerminar: marcarFeita, pedido,
    total: a => a.notas.length,
    certo: (a, i, m) => m % 12 === a.notas[i] % 12,
    proximoTexto: (a, i) => (modo === 'desafio'
      ? `<p><b>Arpejo de ${a.passos[i].nome}: nota ${a.passos[i].k + 1} de 7.</b></p>`
      : `<p><b>Arpejo de ${a.nome}: toque a ${i + 1}ª de ${a.notas.length} notas.</b></p>`),
    resultado: modo === 'desafio' ? (a, segundos, erros) => {
      const media = segundos / (a.notas.length - 1), passou = !erros && media <= 1;
      return { passou, texto: `${media.toFixed(2).replace('.', ',')} s por nota, ${erros} ${erros === 1 ? 'erro' : 'erros'}. ${passou ? 'Nível profissional!' : 'Meta: nenhum erro e até 1 s por nota.'}` };
    } : null,
  });
  const botao = tela.querySelector('[data-arpejo-mic]'), aviso = tela.querySelector('[data-arpejo-aviso]');
  let parar = null;
  botao.onclick = async () => {
    if (parar) { pararEstudo(); parar = null; botao.querySelector('span').textContent = 'Usar meu teclado'; aviso.textContent = ''; return; }
    const mic = await microfone(arpejo).catch(() => null);
    if (!mic) { aviso.textContent = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
    botao.querySelector('span').textContent = 'Parar de ouvir';
    aviso.textContent = 'Ouvindo. Enquanto ouve, não toque nas teclas da tela.';
    parar = ouvirNotas(mic, m => arpejo.dispatchEvent(new CustomEvent('tecla', { detail: m })), () => arpejo.isConnected, { fMax: 1600 });
  };
}
