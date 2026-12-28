// Lições 5 a 9 de violão: troca de acordes, batidas, pestana, capotraste e tocar na missa
import { svgViolao, formaViolao, dedosDaForma } from './instrumentos.js';
import { transporTom, transporAcorde } from './cifra.js';
import { htmlLevada } from './levada.js';
import { CORDAS, botaoSom, notasDaForma, passoAPasso, embaralhar, opcoesCom, cantosPossiveis, exemplosDeCantos, linkCanto, IC_PLAY } from './aprender-comum.js';

export const LICOES_VIOLAO_2 = [
  { id: 'troca', tipo: 'pratica', titulo: 'Trocando de acorde', resumo: 'O dedo que fica e a troca sem parar a batida.' },
  { id: 'batidas', tipo: 'pratica', titulo: 'Batidas e dedilhado', resumo: 'Compasso, 4 para baixo, batida de canção, valsa e dedilhado, com som e velocidade.' },
  { id: 'pestana', tipo: 'pratica', titulo: 'Pestana', resumo: 'O Fá pequeno, o Fá inteiro e o Si menor, sem machucar a mão.' },
  { id: 'capotraste', tipo: 'teoria', titulo: 'Capotraste', resumo: 'Mudar o tom sem mudar os desenhos dos acordes.' },
  { id: 'setimas', tipo: 'pratica', titulo: 'Acordes com sétima', resumo: 'E7, A7, D7, G7, C7 e B7: o acorde que “pede” o próximo.' },
  { id: 'campo', tipo: 'teoria', titulo: 'Tons e campo harmônico', resumo: 'Quais acordes combinam em cada tom, e como achar o tom de um canto.' },
  { id: 'na-missa', tipo: 'pratica', titulo: 'Tocando um canto na missa', resumo: 'Escolher o canto, o tom para o povo, a introdução e o final.' },
];

const PARES = [['Am', 'C'], ['Am', 'E'], ['Em', 'Am'], ['C', 'G'], ['G', 'D'], ['D', 'A']];
// dedos que ficam no lugar (mesmo dedo, mesma corda, mesma casa) entre dois acordes
export function dedosParados(a, b) {
  const fa = formaViolao(a), fb = formaViolao(b), da = dedosDaForma(fa), db = dedosDaForma(fb), out = [];
  fa.trastes.forEach((t, c) => { if (t > 0 && fb.trastes[c] === t && da[c] && da[c] === db[c]) out.push({ dedo: da[c], corda: 6 - c, casa: t }); });
  return out;
}
const fraseParados = (a, b) => {
  const p = dedosParados(a, b);
  return p.length
    ? `Não tire ${p.length === 1 ? 'o dedo' : 'os dedos'} ${p.map(x => `<b>${x.dedo}</b> (${x.corda}ª corda, ${x.casa}ª casa)`).join(' e ')}: ${p.length === 1 ? 'ele fica' : 'eles ficam'} no mesmo lugar nos dois acordes.`
    : 'Nenhum dedo fica: levante todos juntos, monte o próximo no ar e desça a mão já no formato.';
};

// batida: os toques de um acorde. d = para baixo (do grave ao agudo), u = para cima (só as 4 finas), p = só o baixo
function toques(acorde, tipo) {
  const notas = notasDaForma(formaViolao(acorde));
  if (tipo === 'd') return [{ notas, espalha: 0.018, vol: 0.26, amortecer: true }];
  if (tipo === 'u') return [{ notas: notas.slice(-4).reverse(), espalha: 0.014, vol: 0.17, amortecer: true }];
  if (tipo === 'p') return [{ notas: [notas[0]], vol: 0.34, amortecer: true }];
  return [];
}
const levada = (acorde, porTempo, bpm, passos) => ({
  instrumento: 'violao', porTempo, bpm,
  passos: passos.map(([r, tipo, forte]) => ({ r, forte, toques: tipo ? toques(acorde, tipo) : [] })),
});
// dedilhado: p no baixo, i na 3ª, m na 2ª, a na 1ª
const dedilhado = acorde => {
  const f = formaViolao(acorde), n = c => CORDAS[c].midi + f.trastes[c], baixo = notasDaForma(f)[0];
  return {
    instrumento: 'violao', porTempo: 2, bpm: 72,
    passos: [['p', baixo, true], ['i', n(3)], ['m', n(4)], ['a', n(5)], ['m', n(4)], ['i', n(3)]]
      .map(([r, nota, forte]) => ({ r, forte, toques: [{ notas: [nota], vol: r === 'p' ? 0.34 : 0.26 }] })),
  };
};

export const levadasViolao = () => ({
  quatro: levada('G', 1, 76, [['↓', 'd', true], ['↓', 'd'], ['↓', 'd'], ['↓', 'd']]),
  cancao: levada('C', 2, 76, [['↓', 'd', true], ['·'], ['↓', 'd'], ['↑', 'u'], ['·'], ['↑', 'u'], ['↓', 'd'], ['↑', 'u']]),
  valsa: levada('D', 1, 92, [['baixo', 'p', true], ['↓', 'd'], ['↓', 'd']]),
  dedilhado: dedilhado('Am'),
});

const SETIMAS = [['E7', 'Am'], ['A7', 'D'], ['D7', 'G'], ['G7', 'C'], ['C7', 'F'], ['B7', 'E']];
const TONS_CAMPO = ['C', 'D', 'E', 'F', 'G', 'A'];
const GRAUS = [['I', 0, ''], ['ii', 2, 'm'], ['iii', 4, 'm'], ['IV', 5, ''], ['V7', 7, '7'], ['vi', 9, 'm']];
// os acordes que "moram" num tom maior (F usa bemol: Bb)
const ALTURA = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9 };
export const campoHarmonico = tom => GRAUS.map(([, semi, tipo]) => transporAcorde('C', ALTURA[tom] + semi, tom === 'F') + tipo);
export const tabelaCampo = () => `<div class="ap-tabela"><table><thead><tr><th>Tom</th>${GRAUS.map(g => `<th>${g[0]}</th>`).join('')}</tr></thead>
  <tbody>${TONS_CAMPO.map(t => `<tr><th>${t}</th>${campoHarmonico(t).map(a => `<td>${a}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const perguntasCampo = () => embaralhar([...TONS_CAMPO]).slice(0, 4).map((tom, i) => {
  const c = campoHarmonico(tom), [nome, k] = [['o IV (quarto)', 3], ['o V7 (quinto com sétima)', 4], ['o vi (relativo menor)', 5], ['o ii (segundo)', 1]][i];
  return { texto: `No tom de ${tom}, qual é ${nome}?`, ...opcoesCom(c[k], [c[k], ...TONS_CAMPO.map(t => campoHarmonico(t)[k])]), porque: `Campo de ${tom}: ${c.join(' · ')}.` };
});

const cartaoForma = nome => `<div class="ap-mini">${svgViolao(nome, formaViolao(nome))}<b>${nome}</b></div>`;
const exercicio = '<section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>';

export const CONTEUDO_VIOLAO_2 = {
  troca: () => `
    <section class="cartao"><h2>O que trava a música é a troca</h2>
      <p>Saber o acorde parado não basta: na missa o povo continua cantando enquanto a mão muda. Três truques:</p>
      <ul><li><b>Dedo parado:</b> se um dedo está no mesmo lugar nos dois acordes, não o levante.</li>
      <li><b>Juntos:</b> os outros dedos saem e chegam ao mesmo tempo, não um de cada vez.</li>
      <li><b>A mão direita não para:</b> mantenha a batida mesmo que o primeiro toque do acorde novo saia sujo.</li></ul></section>
    ${PARES.map(([a, b]) => `<section class="cartao"><h2>${a} → ${b}</h2>
      <div class="ap-par">${cartaoForma(a)}${cartaoForma(b)}</div>
      <p>${fraseParados(a, b)}</p>
      <div class="barra">${botaoSom(notasDaForma(formaViolao(a)), `${IC_PLAY}${a}`)}${botaoSom(notasDaForma(formaViolao(b)), `${IC_PLAY}${b}`)}
      <a class="btn primario" href="#/treino/troca?${a},${b}">Treinar essa troca</a></div></section>`).join('')}
    ${exercicio}`,

  batidas: () => {
    const l = levadasViolao();
    return `
    <section class="cartao"><h2>O compasso</h2>
      <p>A música anda em grupos de tempos iguais: os <b>compassos</b>. A maioria dos cantos conta <b>1 2 3 4</b>; as valsas contam <b>1 2 3</b>.
      O tempo 1 é o mais forte, e é nele que o acorde costuma mudar. Antes de tocar, conte um compasso em voz baixa.</p>
      <p class="pequeno suave">↓ = a mão desce (do grave para o agudo) · ↑ = a mão sobe · · = a mão passa sem tocar (não pare o vaivém).</p></section>
    <section class="cartao"><h2>1. Quatro para baixo <span class="suave">(G)</span></h2>
      <p>Uma descida por tempo. Serve para quase todo canto enquanto você aprende.</p>${htmlLevada('quatro', l.quatro)}</section>
    <section class="cartao"><h2>2. Batida de canção <span class="suave">(C)</span></h2>
      <p>Conte “1 e 2 e 3 e 4 e”. A mão sobe e desce sem parar; nas pontas (·) ela não encosta nas cordas.</p>${htmlLevada('cancao', l.cancao)}</section>
    <section class="cartao"><h2>3. Valsa, em 3 <span class="suave">(D)</span></h2>
      <p>No tempo 1 só o <b>baixo</b> (a corda mais grave do acorde); nos tempos 2 e 3, duas descidas leves.</p>${htmlLevada('valsa', l.valsa)}</section>
    <section class="cartao"><h2>4. Dedilhado <span class="suave">(Am)</span></h2>
      <p>Para Comunhão e momentos de oração: <b>p</b> polegar no baixo, <b>i</b> na 3ª corda, <b>m</b> na 2ª, <b>a</b> na 1ª.</p>${htmlLevada('dedilhado', l.dedilhado)}</section>
    ${exercicio}`;
  },

  pestana: () => {
    const fa = formaViolao('F'), sim = formaViolao('Bm');
    const pequeno = { trastes: [-1, -1, 3, 2, 1, 1], pestana: { casa: 1, de: 4 }, inicio: 1 };
    return `
    <section class="cartao"><h2>Como fazer força sem sofrer</h2><ul>
      <li>Dedo 1 <b>bem junto do traste</b>, um pouco <b>virado de lado</b> (a lateral é mais firme que o meio do dedo).</li>
      <li>Polegar atrás do braço, na altura do dedo 1 ou 2: a mão funciona como uma pinça.</li>
      <li>Cotovelo perto do corpo: o peso do braço ajuda a apertar.</li>
      <li>Treine <b>1 minuto e descanse</b>. Dor forte é sinal de parar.</li></ul></section>
    <section class="cartao"><h2>Passo 1: o Fá pequeno</h2>
      <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao('F', pequeno)}</div>
      <div><p>Meia pestana: o dedo 1 aperta só a 1ª e a 2ª corda, na 1ª casa. Toque <b>apenas as 4 cordas finas</b>. Já é um Fá completo.</p>
      <div class="barra">${botaoSom(notasDaForma(pequeno), `${IC_PLAY}Ouvir`)}${botaoSom(notasDaForma(pequeno), 'Nota por nota', 'nota')}</div></div></div></section>
    ${[['F', 'Passo 2: o Fá inteiro', fa], ['Bm', 'Passo 3: o Si menor', sim]].map(([nome, titulo, f]) => `
    <section class="cartao ap-acorde"><h2>${titulo} <span class="ap-selo"></span></h2>
      <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao(nome, f)}</div>
      <div><ul class="pequeno">${passoAPasso(f).map(s => `<li>${s}</li>`).join('')}</ul>
      <div class="barra">${botaoSom(notasDaForma(f), `${IC_PLAY}Ouvir`)}${botaoSom(notasDaForma(f), 'Nota por nota', 'nota')}<button class="btn primario" data-testar="${nome}"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Testar</button></div>
      <div class="ap-teste" aria-live="polite"></div></div></div></section>`).join('')}
    <p class="pequeno suave">Enquanto a pestana não sai, use o nível <b>Simplificado</b> nos acordes da música, ou o capotraste (próxima lição).</p>
    ${exercicio}`;
  },

  capotraste: () => `
    <section class="cartao"><h2>O que ele faz</h2>
      <p>O capotraste é uma pestana presa no braço: <b>cada casa sobe meio tom</b>. Você continua fazendo os desenhos que sabe,
      e o som sai mais agudo. A casa onde ele está passa a ser o começo do braço: conte as casas a partir dele.</p>
      <p>Coloque-o <b>logo atrás do traste</b>, reto, e confira a afinação depois: apertado demais, ele desafina as cordas.</p></section>
    <section class="cartao"><h2>Tabela: a forma que você faz → o acorde que soa</h2>
      <div class="ap-tabela"><table><thead><tr><th>Capotraste</th>${['C', 'D', 'E', 'G', 'A', 'Am', 'Em'].map(f => `<th>faz ${f}</th>`).join('')}</tr></thead>
      <tbody>${[1, 2, 3, 4, 5].map(casa => `<tr><th>${casa}ª casa</th>${['C', 'D', 'E', 'G', 'A', 'Am', 'Em'].map(f => `<td>${transporTom(f, casa)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
    <section class="cartao"><h2>No app</h2>
      <p>Na tela da música, escolha o tom em que o povo canta e ajuste <b>Capotraste</b> com − e +: o app lembra a casa que você usou naquele canto.</p>
      <p>Exemplo: o canto está em <b>Eb</b> (difícil). Com capotraste na <b>1ª casa</b> você faz as formas de <b>D</b>, e soa Eb.</p></section>
    ${exercicio}`,

  setimas: () => `
    <section class="cartao"><h2>O acorde que pede resposta</h2>
      <p>O acorde com <b>7</b> tem uma nota a mais e soa “em suspenso”: ele empurra para o próximo. Quase sempre resolve no acorde
      que fica <b>cinco notas abaixo</b> dele: <b>G7 → C</b>, D7 → G, A7 → D.</p>
      <p class="pequeno suave">Cuidado na cifra: <b>G7</b> é a sétima menor (a mais comum); <b>G7M</b> ou <b>G7+</b> é a sétima maior, outro som.</p></section>
    ${SETIMAS.map(([a, alvo]) => {
      const f = formaViolao(a);
      return `<section class="cartao ap-acorde"><h2>${a} <span class="suave">→ ${alvo}</span> <span class="ap-selo"></span></h2>
      <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao(a, f)}</div>
      <div><ul class="pequeno">${passoAPasso(f).map(s => `<li>${s}</li>`).join('')}</ul>
      <div class="barra">${botaoSom(notasDaForma(f), `${IC_PLAY}${a}`)}${botaoSom(notasDaForma(formaViolao(alvo)), `${IC_PLAY}${alvo}`)}<button class="btn primario" data-testar="${a}"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Testar</button>
      <a class="btn" href="#/treino/troca?${a},${alvo}">Treinar ${a} → ${alvo}</a></div>
      <div class="ap-teste" aria-live="polite"></div></div></div></section>`;
    }).join('')}
    ${exercicio}`,

  campo: () => `
    <section class="cartao"><h2>Cada tom tem a sua família</h2>
      <p>Num tom maior, seis acordes usam só as notas da escala. Os três principais são o <b>I</b> (a casa), o <b>IV</b> e o <b>V</b>:
      com eles se acompanha muito canto. Os menores (<b>ii, iii, vi</b>) dão o colorido.</p>${tabelaCampo()}</section>
    <section class="cartao"><h2>Como achar o tom de um canto</h2><ul>
      <li>Veja o <b>último acorde</b>: quase sempre é a casa (o I, ou o vi nos cantos em tom menor).</li>
      <li>O <b>V7</b> aparece logo antes dele.</li>
      <li>No app, o tom vem marcado em cima da cifra; mude ali e os acordes mudam juntos.</li></ul>
      <p>Tom menor: o <b>vi</b> vira a casa (no campo de C, a casa é Am) e costuma aparecer o <b>III7</b> puxando para ela (E7 → Am).</p></section>
    ${exercicio}`,

  'na-missa': () => {
    const todos = cantosPossiveis(['Em', 'Am', 'E', 'A', 'D', 'G', 'C']);
    return `
    <section class="cartao"><h2>Antes da missa</h2><ol>
      <li>Monte a missa em <a href="#/missas"><b>Missas</b></a>, com um canto em cada parte.</li>
      <li><b>Escolha o tom para o povo</b>, não para você: se a assembleia se esgoela no agudo, baixe; se some no grave, suba.</li>
      <li><a href="#/afinador"><b>Afine</b></a> no lugar onde vai tocar, e confira o tom com quem canta.</li>
      <li>Toque cada canto do começo ao fim, sem parar nos erros.</li></ol></section>
    <section class="cartao"><h2>Durante a missa</h2><ul>
      <li><b>Introdução:</b> o final do refrão basta para o povo pegar o tom e a velocidade.</li>
      <li>Toque para <b>sustentar o canto</b>, não para aparecer. Errou o acorde? Não pare: siga no próximo tempo 1.</li>
      <li><b>Acompanhe o rito:</b> na procissão, termine quando o rito acabar, sempre no fim de uma frase.</li>
      <li><b>Final:</b> diminua a velocidade no último compasso e termine junto com o povo.</li></ul></section>
    <section class="cartao"><h2>Escolha o seu primeiro canto</h2>
      <p>Com os sete primeiros acordes dá para tocar <b>${todos.length} cantos do acervo</b> (mudando o tom pelo app quando preciso).</p>
      <p>${exemplosDeCantos(todos, 12).map(linkCanto).join(' · ')}</p>
      <p class="pequeno suave">Na música, use “Acordes no: Violão” e o nível Simplificado. Comece com 4 para baixo, devagar.</p></section>
    ${exercicio}`;
  },
};

export const GERADORES_VIOLAO_2 = {
  troca: () => embaralhar([...PARES]).slice(0, 4).map(([a, b]) => {
    const p = dedosParados(a, b);
    const certa = p.length ? p.map(x => x.dedo).sort().join(' e ') : 'Nenhum';
    return { svg: `<div class="ap-par">${cartaoForma(a)}${cartaoForma(b)}</div>`, texto: `Na troca ${a} → ${b}, que dedos ficam parados?`,
      ...opcoesCom(certa, ['Nenhum', '1', '2', '3', '1 e 2', '2 e 3', '1 e 3']), porque: fraseParados(a, b) };
  }),
  batidas: () => [
    { texto: 'Na valsa, quantos tempos tem cada compasso?', ...opcoesCom('3', ['2', '3', '4', '6']), porque: 'Conta-se 1 2 3: baixo, batida, batida.' },
    { texto: 'Em que tempo o acorde costuma mudar?', ...opcoesCom('No 1', ['No 1', 'No 2', 'No 3', 'No último']), porque: 'O tempo 1 é o apoio do compasso.' },
    { texto: 'O sinal ↓ quer dizer…', ...opcoesCom('A mão desce, do grave para o agudo', ['A mão desce, do grave para o agudo', 'A mão sobe, do agudo para o grave', 'Abaixar o tom']), porque: 'A descida passa primeiro pelas cordas grossas.' },
    { texto: 'No dedilhado, o polegar (p) toca…', ...opcoesCom('O baixo', ['O baixo', 'A 1ª corda', 'A 2ª corda', 'Todas as cordas']), porque: 'p nos bordões; i, m, a nas cordas finas.' },
  ],
  pestana: () => [
    { texto: 'Onde fica o dedo 1 na pestana?', ...opcoesCom('Junto do traste', ['Junto do traste', 'No meio da casa', 'Em cima do traste de trás']), porque: 'Perto do traste precisa de muito menos força.' },
    { texto: 'No Fá pequeno, quantas cordas tocam?', ...opcoesCom('4', ['3', '4', '5', '6']), porque: 'Só as 4 mais finas.' },
    { texto: 'Uma corda da pestana saiu abafada. O que fazer primeiro?', ...opcoesCom('Virar um pouco o dedo 1 de lado e aproximar do traste', ['Virar um pouco o dedo 1 de lado e aproximar do traste', 'Apertar com toda a força', 'Afrouxar a corda']), porque: 'Posição resolve mais que força.' },
  ],
  capotraste: () => embaralhar(['C', 'D', 'E', 'G', 'A', 'Am', 'Em']).slice(0, 4).map(forma => {
    const casa = 1 + Math.floor(Math.random() * 5), soa = transporTom(forma, casa);
    return { texto: `Capotraste na ${casa}ª casa, você faz o desenho de ${forma}. Que acorde soa?`,
      ...opcoesCom(soa, [0, 1, 2, 3, 4, 5, 6, 7].map(k => transporTom(forma, k))), porque: `${forma} + ${casa} ${casa === 1 ? 'meio tom' : 'meios tons'} = ${soa}.` };
  }),
  setimas: () => embaralhar([...SETIMAS]).slice(0, 4).map(([a, alvo]) => ({ texto: `O ${a} costuma resolver em qual acorde?`,
    ...opcoesCom(alvo, SETIMAS.map(x => x[1])), porque: `${a} → ${alvo}: o acorde cinco notas abaixo.` })),
  campo: perguntasCampo,
  'na-missa': () => [
    { texto: 'A assembleia não alcança as notas agudas. O que fazer?', ...opcoesCom('Baixar o tom', ['Baixar o tom', 'Tocar mais forte', 'Tocar mais rápido']), porque: 'O tom é escolhido para o povo cantar.' },
    { texto: 'Você errou um acorde no meio do canto:', ...opcoesCom('Segue no tempo e acerta no próximo', ['Segue no tempo e acerta no próximo', 'Para e recomeça', 'Para até achar o acorde']), porque: 'O povo continua cantando: o pulso não pode parar.' },
    { texto: 'A procissão acabou no meio da estrofe:', ...opcoesCom('Termina a frase ou a estrofe e encerra', ['Termina a frase ou a estrofe e encerra', 'Para na hora', 'Canta todas as estrofes assim mesmo']), porque: 'O canto acompanha o rito, mas não se corta no meio da frase.' },
  ],
};
