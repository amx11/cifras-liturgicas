// Teclado, níveis intermediário e avançado
import { analisarAcorde } from './instrumentos.js';
import { htmlLevada } from './levada.js';
import { botaoSom, embaralhar, opcoesCom, IC_PLAY } from './aprender-comum.js';
import { teclado, ligarTeclas, caixaToque, cartoesAcordes, levadaTeclado, PT } from './licoes-teclado.js';
import { conteudoHarmonia, perguntasHarmonia, conteudoPartitura, perguntasPauta, pauta } from './teoria.js';

const int = 'Intermediário', adv = 'Avançado';
export const LICOES_TECLADO_AV = [
  { id: 'tec-cores', nivel: int, tipo: 'pratica', titulo: 'm7, 7M, sus e 9', resumo: 'Os acordes com “cor” que aparecem nas cifras.' },
  { id: 'tec-baixo', nivel: int, tipo: 'pratica', titulo: 'Baixo trocado e passagens', resumo: 'G/B, D/F#, C/E: a esquerda faz o baixo caminhar.' },
  { id: 'tec-ritmos', nivel: int, tipo: 'pratica', titulo: 'Mais ritmos', resumo: 'Marcha, toada, balada e guarânia nas duas mãos.' },
  { id: 'tec-escalas', nivel: int, tipo: 'pratica', titulo: 'Escalas e dedilhado', resumo: 'As escalas maiores dos tons mais usados, com o número dos dedos.' },
  { id: 'tec-aberto', nivel: adv, tipo: 'pratica', titulo: 'Acordes abertos', resumo: 'Menos notas, mais espaço: a 3ª e a 7ª, e a sequência ii–V–I.' },
  { id: 'tec-melodia', nivel: adv, tipo: 'pratica', titulo: 'Melodia e acordes', resumo: 'A melodia na ponta da mão direita, com o acorde por baixo.' },
  { id: 'tec-harmonia', nivel: adv, tipo: 'teoria', titulo: 'Harmonia', resumo: 'Dominantes de passagem, substituições, diminutos e mudança de tom.' },
  { id: 'tec-partitura', nivel: adv, tipo: 'teoria', titulo: 'Leitura de partitura', resumo: 'Claves de Sol e de Fá, notas e figuras.' },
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
  marcha: levadaTeclado(2, 104, [['baixo', 'B', true], ['A', 'A'], ['5ª', '5'], ['A', 'A']], 0.4),
  toada: levadaTeclado(2, 80, [['baixo', 'B', true], ['·', ''], ['A', 'A'], ['A', 'A'], ['5ª', '5'], ['·', ''], ['A', 'A'], ['A', 'A']], 0.45),
  balada: levadaTeclado(2, 66, [['baixo+1', 'B0', true], ['2', '1'], ['3', '2'], ['2', '1'], ['5ª+1', '50'], ['2', '1'], ['3', '2'], ['2', '1']], 1),
  guarania: levadaTeclado(2, 84, [['baixo', 'B', true], ['·', ''], ['A', 'A'], ['A', 'A'], ['5ª', '5'], ['A', 'A']], 0.45),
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
  'tec-partitura': () => `${conteudoPartitura(true)}<section class="cartao"><h2>Jogo: leia e toque</h2><div data-ler></div></section>${exercicio}`,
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
  'tec-partitura': perguntasPauta(['sol', 'fa']),
};

// jogos no teclado da tela
function jogo(box, { total, pedido, certo, proximoTexto, aoTerminar, lo, hi }) {
  let i = 0, erros = 0, itens = pedido();
  box.addEventListener('tecla', e => {
    if (i >= total(itens)) return;
    const saida = box.querySelector('.ap-retorno');
    if (certo(itens, i, e.detail)) { i++; saida.textContent = 'Certo!'; mostrar(); }
    else { erros++; saida.textContent = `Essa é ${NOTAS[e.detail % 12]}. Tente de novo.`; }
  });
  const montar = () => {
    box.innerHTML = `<div data-pede></div>${teclado({ lo, hi, nomes: false })}<p class="ap-retorno" aria-live="polite"></p>`;
    ligarTeclas(box);
    mostrar();
  };
  const mostrar = () => {
    if (i < total(itens)) { box.querySelector('[data-pede]').innerHTML = proximoTexto(itens, i); return; }
    box.innerHTML = `<p><b>${erros ? `Terminou com ${erros} ${erros === 1 ? 'erro' : 'erros'}.` : 'Acertou tudo!'}</b></p><button class="btn" data-de-novo>Fazer de novo</button>`;
    box.querySelector('[data-de-novo]').onclick = () => { i = 0; erros = 0; itens = pedido(); montar(); };
    if (!erros) aoTerminar?.();
  };
  montar();
}

let fila = [];
export function pararSequenciaTeclado() { fila.forEach(clearTimeout); fila = []; }

export function ligarTecladoAv(tela, id, marcarFeita, tocar) {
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
  const ler = tela.querySelector('[data-ler]');
  if (ler) jogo(ler, {
    lo: 48, hi: 83,
    pedido: () => embaralhar([60, 62, 64, 65, 67, 69, 71, 72, 74, 76]).slice(0, 6),
    total: v => v.length,
    certo: (v, i, m) => m === v[i],
    proximoTexto: (v, i) => `${pauta([v[i]])}<p><b>Toque esta nota, na altura certa (${i + 1} de ${v.length}).</b></p>`,
  });
}
