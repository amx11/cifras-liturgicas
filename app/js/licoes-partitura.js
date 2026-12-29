// "Ler partitura": curso do zero, para violão e teclado. Progresso em estado.prefs.aprender.feitas['pv-…' | 'pt-…']
import { estado, salvarPrefs } from './dados.js';
import { esc } from './ui.js';
import { tocarAcorde, agendar, clique, contextoAudio, pararSom } from './som-acorde.js';
import { teclado, ligarTeclas } from './licoes-teclado.js';
import { braco } from './teoria.js';
import { ouvirNotas, pararEstudo } from './estudo.js';
import { registrar } from './metas.js';
import { embaralhar, opcoesCom, IC_PLAY } from './aprender-comum.js';

// ---------- desenho ----------
const LETRAS = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
const GRAU = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };
const natural = (m, ac) => (ac === '#' ? m - 1 : ac === 'b' ? m + 1 : m);
export const posicaoNaPauta = (m, ac) => { const n = natural(m, ac); return (Math.floor(n / 12) - 1) * 7 + GRAU[n % 12]; };
const nomeDe = (m, ac) => LETRAS[GRAU[natural(m, ac) % 12]] + (ac === '#' ? ' sustenido' : ac === 'b' ? ' bemol' : '');
const BASE = { sol: posicaoNaPauta(64), fa: posicaoNaPauta(43) };
const ARMADURA = { '#': { sol: [77, 72, 79, 74], fa: [53, 48, 55, 50] }, b: { sol: [71, 76, 69, 74], fa: [47, 52, 45, 50] } };
const SINAL = { '#': '♯', b: '♭', n: '♮' };

// itens: { m, ac, d } nota, { pausa: true, d } ou { barra: true }; d em tempos (4, 2, 1, 0.5)
export function desenhar(itens, { clave = 'sol', armadura = null, compasso = null } = {}) {
  const base = BASE[clave], y = p => 62 - (p - base) * 5, partes = [];
  let x = 48;
  if (armadura) for (const m of ARMADURA[armadura[0]][clave].slice(0, armadura[1])) { partes.push(`<text x="${x}" y="${y(posicaoNaPauta(m)) + 5}" class="pt-sinal">${SINAL[armadura[0]]}</text>`); x += 9; }
  if (compasso) { partes.push(`<text x="${x + 8}" y="41" class="pt-compasso">${compasso}</text><text x="${x + 8}" y="61" class="pt-compasso">4</text>`); x += 20; }
  x += 14;
  let topo = -4;   // cresce para caber as notas muito agudas
  for (const it of itens) {
    if (it.barra) { partes.push(`<line x1="${x - 8}" y1="22" x2="${x - 8}" y2="62" class="pt-linha"/>`); x += 8; continue; }
    if (it.pausa) {
      if (it.d === 4) partes.push(`<rect x="${x - 6}" y="32" width="12" height="5" class="pt-nota"/>`);
      else if (it.d === 2) partes.push(`<rect x="${x - 6}" y="37" width="12" height="5" class="pt-nota"/>`);
      else if (it.d === 1) partes.push(`<path class="pt-traco" d="M${x - 3} 30l7 8-5 6 6 8c-6-2-9 1-4 6"/>`);
      else partes.push(`<circle cx="${x - 3}" cy="37" r="2.6" class="pt-nota"/><path class="pt-traco" d="M${x - 3} 39q5 2 9-3l-6 18"/>`);
    } else {
      const p = posicaoNaPauta(it.m, it.ac), sobe = p < base + 4, hx = sobe ? x + 5.4 : x - 5.4, fim = y(p) + (sobe ? -28 : 28);
      for (let k = base - 2; k >= p; k -= 2) partes.push(`<line x1="${x - 9}" y1="${y(k)}" x2="${x + 9}" y2="${y(k)}" class="pt-linha"/>`);
      for (let k = base + 10; k <= p; k += 2) partes.push(`<line x1="${x - 9}" y1="${y(k)}" x2="${x + 9}" y2="${y(k)}" class="pt-linha"/>`);
      topo = Math.min(topo, y(p) - 8);
      if (it.ac) partes.push(`<text x="${x - 16}" y="${y(p) + 5}" class="pt-sinal">${SINAL[it.ac]}</text>`);
      partes.push(`<ellipse cx="${x}" cy="${y(p)}" rx="5.8" ry="4.4" class="${it.d >= 2 ? 'pt-vazia' : 'pt-nota'}"/>`);
      if (it.d < 4) partes.push(`<line x1="${hx}" y1="${y(p)}" x2="${hx}" y2="${fim}" class="pt-haste"/>`);
      if (it.d === 0.5) partes.push(`<path class="pt-traco" d="M${hx} ${fim}q9 ${sobe ? 7 : -7} 5 ${sobe ? 17 : -17}"/>`);
    }
    x += 16 + Math.max(it.d, 1) * 10 + (it.ac ? 6 : 0);
  }
  const L = x + 6;
  const linhas = [0, 1, 2, 3, 4].map(k => `<line x1="4" y1="${62 - k * 10}" x2="${L - 4}" y2="${62 - k * 10}" class="pt-linha"/>`);
  const desenhoClave = clave === 'sol'
    ? '<path class="pt-clave" d="M22 74c-6 4-11-3-6-6 M22 74c3 0 4-4 3-9L19 26c-2-9 3-17 6-14 3 4 1 12-5 18-8 7-13 13-10 21 3 9 19 8 19-2 0-8-12-10-14-2-1 4 2 7 5 7"/>'
    : '<path class="pt-clave" d="M12 34c2-9 18-9 18 3 0 13-10 20-19 24"/><circle cx="12" cy="34" r="3.5"/><circle cx="36" cy="27" r="2"/><circle cx="36" cy="37" r="2"/>';
  return `<svg viewBox="0 ${topo} ${L} ${96 - topo}" style="max-width:${Math.round(L * 1.5)}px" class="pauta" role="img" aria-label="Trecho de partitura, clave de ${clave === 'sol' ? 'Sol' : 'Fá'}">${linhas.join('')}${desenhoClave}${partes.join('')}</svg>`;
}
const notas = (midis, d = 1) => midis.map(m => ({ m, d }));

// ---------- aulas ----------
const AULAS = [
  { id: 'pauta', titulo: 'A pauta e a clave de Sol', resumo: 'As cinco linhas, onde fica cada nota e um jogo de reconhecer.' },
  { id: 'figuras', titulo: 'Figuras e pausas', resumo: 'Quanto dura cada nota e cada silêncio.' },
  { id: 'compasso', titulo: 'Compasso', resumo: 'Contar em 2, 3 e 4, e as barras de compasso.' },
  { id: 'ritmo', titulo: 'Ler o ritmo', resumo: 'Ouvir um ritmo e achar qual está escrito.' },
  { id: 'tocar', titulo: 'Da pauta para o instrumento', resumo: 'Onde tocar cada nota que você lê.' },
  { id: 'grave', titulo: 'As notas graves', resumo: '' },
  { id: 'acidentes', titulo: 'Sustenido, bemol e armadura', resumo: 'Os sinais que sobem ou descem meio tom.' },
  { id: 'melodia', titulo: 'Ler uma melodia', resumo: 'Tocar frases inteiras e abrir a partitura dos cantos.' },
];
export const AULAS_PARTITURA = curso => AULAS.map(a => (a.id !== 'grave' ? a : curso === 'violao'
  ? { ...a, titulo: 'As notas graves', resumo: 'Linhas suplementares embaixo: os bordões do violão.' }
  : { ...a, titulo: 'A clave de Fá', resumo: 'A pauta da mão esquerda.' }));
const prefixo = curso => (curso === 'violao' ? 'pv-' : 'pt-');

// notas do jogo "leia e toque"; no violão a escrita fica uma oitava acima do som
const AGUDAS = { violao: [55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79], teclado: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79] };
const GRAVES = { violao: [52, 53, 55, 57, 59, 60], teclado: [48, 50, 52, 53, 55, 57, 59, 60] };
const soa = (m, curso) => (curso === 'violao' ? m - 12 : m);
// onde fica cada nota na primeira posição do violão (midi escrito)
function lugarNoViolao(m) {
  const real = m - 12, soltas = [64, 59, 55, 50, 45, 40];
  const corda = soltas.findIndex(s => real >= s && real - s <= 4);
  return corda < 0 ? null : { corda: corda + 1, casa: real - soltas[corda] };
}
const tabelaLugares = (lista, curso, clave) => (curso === 'violao'
  ? `<div class="ap-par">${lista.map(m => { const l = lugarNoViolao(m); return `<div class="ap-mini">${desenhar(notas([m]))}<b>${nomeDe(m)}</b><br><span class="pequeno suave">${l.corda}ª corda, ${l.casa ? `${l.casa}ª casa` : 'solta'}</span></div>`; }).join('')}</div>`
  : `${desenhar(notas(lista), { clave })}${teclado({ lo: clave === 'fa' ? 48 : 60, hi: clave === 'fa' ? 71 : 83, md: lista, toque: false })}`);

const perguntasNome = (lista, clave = 'sol') => () => embaralhar([...lista]).slice(0, 6).map(m => ({
  svg: desenhar(notas([m]), { clave }), texto: 'Que nota é esta?', ...opcoesCom(nomeDe(m), LETRAS), porque: `É ${nomeDe(m)}.` }));

const FIGURAS = [[4, 'Semibreve', '4 tempos'], [2, 'Mínima', '2 tempos'], [1, 'Semínima', '1 tempo'], [0.5, 'Colcheia', 'meio tempo']];
function perguntasFiguras() {
  const nomes = FIGURAS.map(f => f[1]), duracoes = FIGURAS.map(f => f[2]);
  const nota = embaralhar([...FIGURAS]).slice(0, 3).map(([d, nome, dura]) => ({ svg: desenhar([{ m: 71, d }]), texto: 'Quanto dura esta figura?', ...opcoesCom(dura, duracoes), porque: `É a ${nome.toLowerCase()}: ${dura}.` }));
  const pausa = embaralhar([...FIGURAS]).slice(0, 2).map(([d, nome, dura]) => ({ svg: desenhar([{ pausa: true, d }]), texto: 'Esta pausa é o silêncio de qual figura?', ...opcoesCom(nome, nomes), porque: `Pausa de ${nome.toLowerCase()}: ${dura} de silêncio.` }));
  return [...nota, ...pausa];
}
const completa = (compasso, ds) => compasso - ds.reduce((a, b) => a + b, 0);
function perguntasCompasso() {
  const casos = embaralhar([[4, [2, 1]], [4, [1, 1]], [3, [2]], [3, [1]], [2, [1]], [4, [2]]]).slice(0, 4);
  return casos.map(([c, ds]) => {
    const falta = completa(c, ds), nome = FIGURAS.find(f => f[0] === falta)[1];
    return { svg: desenhar(ds.map(d => ({ m: 71, d })), { compasso: c }), texto: 'Que figura completa este compasso?', ...opcoesCom(nome, FIGURAS.map(f => f[1])),
      porque: `Faltam ${falta} ${falta === 1 ? 'tempo' : 'tempos'} para completar ${c}.` };
  });
}

// ritmos de um compasso de 4 tempos; a lista de durações é o que soa e o que se lê
const RITMOS = [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [4], [0.5, 0.5, 1, 1, 1], [1, 0.5, 0.5, 2], [1, 2, 1], [0.5, 0.5, 0.5, 0.5, 2]];
const escritaRitmo = ds => desenhar(ds.map(d => ({ m: 71, d })), { compasso: 4 });
let tocando = [];
export function pararPartitura() { tocando.forEach(clearTimeout); tocando = []; pararSom(); }
function tocarRitmo(ds) {
  pararPartitura();
  const ctx = contextoAudio(), tempo = 60 / 76, inicio = ctx.currentTime + 0.1;
  for (let k = 0; k < 4; k++) clique(inicio + k * tempo, k === 0);   // um compasso de contagem
  let t = inicio + 4 * tempo;
  for (const d of ds) { agendar([72], 'teclado', t, { dur: d * tempo * 0.9, amortecer: true }); t += d * tempo; }
  for (let k = 0; k < 4; k++) clique(inicio + (4 + k) * tempo, k === 0);
}
function jogoRitmo(box, aoTerminar) {
  let fila = embaralhar([...RITMOS]).slice(0, 4), i = 0, erros = 0;
  const montar = () => {
    if (i >= fila.length) {
      box.innerHTML = `<p><b>${erros ? `Terminou com ${erros} ${erros === 1 ? 'erro' : 'erros'}.` : 'Acertou tudo!'}</b></p><button class="btn" data-de-novo>Fazer de novo</button>`;
      box.querySelector('[data-de-novo]').onclick = () => { fila = embaralhar([...RITMOS]).slice(0, 4); i = 0; erros = 0; montar(); };
      if (!erros) aoTerminar();
      return;
    }
    const certo = fila[i], ops = embaralhar([certo, ...embaralhar(RITMOS.filter(r => r !== certo)).slice(0, 2)]);
    box.innerHTML = `<div class="pequeno suave">Ritmo ${i + 1} de ${fila.length}: depois de 4 estalos, ouça e escolha o que está escrito.</div>
      <p><button class="btn primario" data-ouvir>${IC_PLAY}Ouvir</button></p>
      <div class="pt-opcoes">${ops.map((r, k) => `<button class="btn" data-op="${k}">${escritaRitmo(r)}</button>`).join('')}</div><p class="ap-retorno" aria-live="polite"></p>`;
    box.querySelector('[data-ouvir]').onclick = () => tocarRitmo(certo);
    box.querySelectorAll('[data-op]').forEach(b => b.onclick = () => {
      if (ops[+b.dataset.op] === certo) { b.classList.add('certo'); box.querySelectorAll('[data-op]').forEach(x => { x.disabled = true; }); pararPartitura(); tocando.push(setTimeout(() => { i++; if (box.isConnected) montar(); }, 800)); }
      else { erros++; b.classList.add('errado'); b.disabled = true; box.querySelector('.ap-retorno').textContent = 'Não é esse. Ouça de novo.'; }
    });
  };
  montar();
}

// "leia e toque": no braço (violão) ou no teclado da tela; itens = [{ m, ac }] em midi escrito
function jogoTocar(box, curso, { itens, clave = 'sol', armadura = null, emFrase = false }, aoTerminar, ouvir) {
  let fila = itens(), i = 0, erros = 0, pararOuvir = null;
  const calar = () => { pararOuvir?.(); pararOuvir = null; };
  const instrumento = () => (curso === 'violao' ? braco({ de: 0, ate: 4, toque: true }) : teclado({ lo: clave === 'fa' ? 48 : 60, hi: clave === 'fa' ? 71 : 83, nomes: false }));
  // nota alterada pela armadura: a pauta desenha a natural (o sinal está no começo)
  const naPauta = n => ({ ...n, m: n.naArmadura ? n.m - 1 : n.m, d: 1 });
  const escrita = () => (emFrase ? `${desenhar(fila.map(naPauta), { clave, armadura })}<p class="pequeno">Nota ${i + 1} de ${fila.length}</p>`
    : `${desenhar([naPauta(fila[i])], { clave, armadura })}<p class="pequeno">${i + 1} de ${fila.length}</p>`);
  const montar = () => {
    if (i >= fila.length) {
      calar();
      box.innerHTML = `<p><b>${erros ? `Terminou com ${erros} ${erros === 1 ? 'erro' : 'erros'}.` : 'Acertou tudo!'}</b></p><button class="btn" data-de-novo>Fazer de novo</button>`;
      box.querySelector('[data-de-novo]').onclick = () => { fila = itens(); i = 0; erros = 0; montar(); };
      if (!erros) aoTerminar();
      return;
    }
    box.innerHTML = `<div data-pede>${escrita()}</div>${instrumento()}<p class="ap-retorno" aria-live="polite">Toque a nota escrita.</p>
      <p><button type="button" class="btn peq" data-mic><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Usar meu instrumento</button></p>`;
    calar();
    const responder = tocada => {
      const alvo = soa(fila[i].m, curso), saida = box.querySelector('.ap-retorno');
      if (tocada === alvo) { i++; if (i >= fila.length) return montar(); box.querySelector('[data-pede]').innerHTML = escrita(); saida.textContent = 'Certo!'; return; }
      erros++;
      const escrito = curso === 'violao' ? tocada + 12 : tocada, preta = !(escrito % 12 in GRAU);
      saida.textContent = tocada % 12 === alvo % 12 ? 'A nota é essa, mas em outra altura.' : `Essa é ${nomeDe(escrito, preta ? '#' : undefined)}. Tente de novo.`;
    };
    box.querySelector('[data-mic]').onclick = async e => {
      const botao = e.currentTarget, saida = box.querySelector('.ap-retorno');
      if (pararOuvir) { calar(); botao.lastChild.textContent = 'Usar meu instrumento'; saida.textContent = 'Toque a nota escrita.'; return; }
      pararSom();
      const mic = await ouvir(box);
      if (!mic) { saida.textContent = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
      botao.lastChild.textContent = 'Parar de ouvir';
      saida.textContent = 'Ouvindo: toque uma nota de cada vez e deixe soar.';
      pararOuvir = ouvirNotas(mic, m => { if (i < fila.length) responder(m); }, () => box.isConnected);
    };
    if (curso === 'violao') {
      const svg = box.querySelector('.braco');
      const tocar = e => { const k = e.target.closest('[data-midi]'); if (!k || i >= fila.length || pararOuvir) return; const m = +k.getAttribute('data-midi'); tocarAcorde([m], 'violao'); responder(m); };
      svg.addEventListener('click', tocar);
      svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocar(e); } });
    } else {
      ligarTeclas(box);
      box.querySelector('.tk').addEventListener('tecla', e => { if (i < fila.length && !pararOuvir) responder(e.detail); });
    }
  };
  montar();
}

// frases de treino (escritas para o app)
const FRASES = [
  { nome: 'Subindo e voltando', midis: [60, 62, 64, 65, 67, 65, 64, 62] },
  { nome: 'Em saltos', midis: [60, 64, 67, 72, 67, 64, 60] },
  { nome: 'Frase calma', midis: [64, 64, 65, 67, 67, 65, 64, 62] },
];
const jogo = (id, titulo) => `<section class="cartao"><h2>${titulo}</h2><div data-jogo="${id}"></div></section>`;
const exercicio = '<section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>';

function conteudo(id, curso) {
  const violao = curso === 'violao';
  return {
    pauta: () => `<section class="cartao"><p>A música se escreve em <b>cinco linhas</b>: quanto mais alto a bolinha, mais agudo o som. Linhas e espaços seguem a ordem
      <b>Dó Ré Mi Fá Sol Lá Si</b>. A <b>clave de Sol</b> marca que a 2ª linha, de baixo para cima, é o Sol.</p>
      ${desenhar(notas([60, 62, 64, 65, 67, 69, 71, 72]))}
      <p><b>Nas linhas</b> (de baixo para cima): Mi, Sol, Si, Ré, Fá.</p>${desenhar(notas([64, 67, 71, 74, 77]))}
      <p><b>Nos espaços</b>: Fá, Lá, Dó, Mi.</p>${desenhar(notas([65, 69, 72, 76]))}
      ${violao ? '<p class="pequeno suave">O violão lê na clave de Sol e soa uma oitava abaixo do que está escrito.</p>' : ''}</section>${exercicio}`,
    figuras: () => `<section class="cartao"><p>O desenho da nota diz <b>quanto tempo</b> ela dura. Cada figura vale a metade da anterior, e cada uma tem a sua pausa.</p>
      ${FIGURAS.map(([d, nome, dura]) => `<p><b>${nome}</b> e sua pausa: ${dura}</p>${desenhar([{ m: 71, d }, { barra: true }, { pausa: true, d }])}`).join('')}
      <p class="pequeno suave">Um <b>ponto</b> depois da figura soma metade do valor: mínima com ponto = 3 tempos.</p></section>${exercicio}`,
    compasso: () => `<section class="cartao"><p>Os tempos se juntam em <b>compassos</b>, separados por barras. O número no começo diz quantos tempos cabem em cada um:
      <b>2</b> (marcha), <b>3</b> (valsa, guarânia) ou <b>4</b> (a maioria dos cantos). O número de baixo, 4, diz que a semínima vale um tempo.</p>
      <p>Em 4: conte 1, 2, 3, 4.</p>${desenhar([...[1, 1, 1, 1].map(d => ({ m: 71, d })), { barra: true }, { m: 71, d: 2 }, { m: 71, d: 2 }], { compasso: 4 })}
      <p>Em 3: conte 1, 2, 3.</p>${desenhar([{ m: 71, d: 2 }, { m: 71, d: 1 }, { barra: true }, ...[1, 1, 1].map(d => ({ m: 71, d }))], { compasso: 3 })}
      <p class="pequeno">O primeiro tempo de cada compasso é o mais forte.</p></section>${exercicio}`,
    ritmo: () => `<section class="cartao"><p>Antes de ouvir, leia cada opção batendo palma e contando. Duas <b>colcheias</b> cabem em um tempo.</p></section>${jogo('ritmo', 'Que ritmo é este?')}`,
    tocar: () => `<section class="cartao"><p>${violao ? 'Primeira posição: dedo 1 na 1ª casa, dedo 2 na 2ª, dedo 3 na 3ª. Aprenda primeiro as três cordas finas.' : 'O Dó da linha suplementar de baixo é o <b>Dó central</b> do teclado. A mão direita lê na clave de Sol.'}</p>
      ${tabelaLugares(violao ? [55, 57, 59, 60, 62, 64, 65, 67] : [60, 62, 64, 65, 67, 69, 71, 72], curso, 'sol')}</section>${jogo('tocar', 'Leia e toque')}`,
    grave: () => `<section class="cartao"><p>${violao ? 'As notas dos bordões (4ª, 5ª e 6ª cordas) ficam abaixo da pauta, em <b>linhas suplementares</b>. Conte para baixo a partir do Mi da 1ª linha: Ré, Dó, Si, Lá, Sol...' : 'A mão esquerda lê na <b>clave de Fá</b>: os dois pontos abraçam a 4ª linha, que é o Fá. O Dó central fica numa linha suplementar, em cima.'}</p>
      ${tabelaLugares(GRAVES[curso], curso, violao ? 'sol' : 'fa')}</section>${jogo('grave', 'Leia e toque')}`,
    acidentes: () => `<section class="cartao"><p><b>♯ sustenido</b> sobe meio tom; <b>♭ bemol</b> desce meio tom; <b>♮ bequadro</b> desfaz. O sinal ao lado da nota vale até o fim do compasso.</p>
      ${desenhar([{ m: 66, ac: '#', d: 1 }, { m: 70, ac: 'b', d: 1 }, { m: 65, ac: 'n', d: 1 }])}
      <p>Sinais no começo da pauta formam a <b>armadura</b> e valem para o canto inteiro.</p>
      <p><b>Um sustenido</b> (todo Fá é Fá♯): tom de Sol maior ou Mi menor.</p>${desenhar(notas([67, 71, 74]), { armadura: ['#', 1] })}
      <p><b>Dois sustenidos</b> (Fá♯ e Dó♯): Ré maior ou Si menor.</p>${desenhar(notas([62, 65, 69]), { armadura: ['#', 2] })}
      <p><b>Um bemol</b> (todo Si é Si♭): Fá maior ou Ré menor.</p>${desenhar(notas([65, 69, 72]), { armadura: ['b', 1] })}</section>
      ${jogo('acidentes', 'Leia e toque, com um sustenido na armadura')}${exercicio}`,
    melodia: () => {
      const cantos = estado.musicas.filter(m => m.musicxml || m.partituraEditor).slice(0, 12);
      return `${FRASES.map((f, k) => `<section class="cartao"><h2>${f.nome}</h2><button class="btn peq" data-frase="${k}">${IC_PLAY}Ouvir</button><div data-jogo="frase${k}"></div></section>`).join('')}
      <section class="cartao"><h2>Partituras dos cantos</h2><p>Abra o canto e, no menu Mais, toque em <b>Partitura</b>. Leia o nome das primeiras notas antes de ouvir a melodia.</p>
      ${cantos.length ? `<p class="pequeno">${cantos.map(m => `<a href="#/musica/${encodeURIComponent(m.chave)}">${esc(m.nome)}</a>`).join(' · ')}</p>` : ''}</section>`;
    },
  }[id]();
}
const PERGUNTAS = {
  pauta: perguntasNome([60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77]),
  figuras: perguntasFiguras,
  compasso: perguntasCompasso,
  acidentes: () => [
    { texto: 'O sustenido…', ...opcoesCom('Sobe meio tom', ['Sobe meio tom', 'Desce meio tom', 'Sobe um tom']), porque: 'Uma casa ou uma tecla para cima.' },
    { texto: 'Com um bemol na armadura, todo Si é…', ...opcoesCom('Si bemol', ['Si bemol', 'Si natural', 'Si sustenido']), porque: 'A armadura vale o canto inteiro.' },
    { svg: desenhar(notas([67]), { armadura: ['#', 2] }), texto: 'Quantos sustenidos tem esta armadura?', ...opcoesCom('2', ['1', '2', '3']), porque: 'Fá♯ e Dó♯.' },
  ],
};
const sortear = (lista, n) => () => embaralhar([...lista]).slice(0, n).map(m => ({ m }));
function opcoesDoJogo(id, curso) {
  if (id === 'tocar') return { itens: sortear(AGUDAS[curso], 8) };
  if (id === 'grave') return { itens: sortear(GRAVES[curso], 6), clave: curso === 'violao' ? 'sol' : 'fa' };
  // com um sustenido na armadura, o Fá escrito soa Fá#: o item guarda a nota que soa e a pauta desenha o Fá
  if (id === 'acidentes') return { armadura: ['#', 1], itens: () => embaralhar([60, 62, 64, 66, 67, 69, 71, 72]).slice(0, 7).map(m => (m === 66 ? { m: 66, naArmadura: true } : { m })) };
  const f = FRASES[+id.slice(5)];
  return { emFrase: true, itens: () => f.midis.map(m => ({ m })) };
}

// ---------- telas ----------
// api = { curso(), trocarCurso(c), abas(), exercicio(box, gerar, aoTerminar), microfone(el), pararTudo() }
export function telaPartitura(tela, id, api) {
  pararPartitura();
  const curso = api.curso(), aulas = AULAS_PARTITURA(curso), aula = aulas.find(a => a.id === id);
  const feitas = () => (estado.prefs.aprender.feitas ||= {});
  const feita = a => !!estado.prefs.aprender?.feitas?.[prefixo(curso) + a];
  const botoes = `<div class="ap-cursos" role="group" aria-label="Instrumento">${[['violao', 'Violão'], ['teclado', 'Teclado']].map(([c, n]) => `<button type="button" class="btn ${c === curso ? 'primario' : ''}" data-curso="${c}" aria-pressed="${c === curso}">${n}</button>`).join('')}</div>`;
  const trocar = () => tela.querySelectorAll('[data-curso]').forEach(b => b.onclick = () => { api.trocarCurso(b.dataset.curso); api.pararTudo(); telaPartitura(tela, id, api); });

  if (!aula) {
    tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="#/aprender/${curso}">← Lições de ${curso === 'violao' ? 'violão' : 'teclado'}</a></p>${botoes}
      <h1>Ler partitura</h1><p>Do zero: as notas, o tempo delas e onde tocar no ${curso === 'violao' ? 'violão' : 'teclado'}. <span class="suave">${aulas.filter(a => feita(a.id)).length} de ${aulas.length} feitas.</span></p>
      <div class="ap-lista">${aulas.map((a, i) => `<a class="cartao ap-item ${feita(a.id) ? 'feita' : ''}" href="#/aprender/partitura:${a.id}"><span class="ap-n">${feita(a.id) ? '✓' : i + 1}</span><span><b>${a.titulo}</b><br><span class="pequeno suave">${a.resumo}</span></span></a>`).join('')}</div>`;
    trocar();
    return;
  }
  const n = aulas.indexOf(aula), prox = aulas[n + 1];
  tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="#/aprender/partitura">← Ler partitura</a></p>${botoes}
    <h1>${n + 1}. ${aula.titulo}</h1><div class="aprender">${conteudo(aula.id, curso)}</div>
    <div class="barra ap-fim"><button class="btn ${feita(aula.id) ? '' : 'primario'}" id="ap-feita">${feita(aula.id) ? 'Lição feita' : 'Marcar como feita'}</button>
    ${prox ? `<a class="btn" href="#/aprender/partitura:${prox.id}">Próxima: ${prox.titulo}</a>` : ''}</div>`;
  const botao = tela.querySelector('#ap-feita');
  const marcar = sim => { feitas()[prefixo(curso) + aula.id] = sim; salvarPrefs(); if (sim) registrar(`licao:${prefixo(curso)}${aula.id}`, 20, { umaVez: true }); botao.textContent = sim ? 'Lição feita' : 'Marcar como feita'; botao.classList.toggle('primario', !sim); };
  botao.onclick = () => marcar(!feita(aula.id));
  trocar();
  const ex = tela.querySelector('[data-exercicio]');
  if (ex) api.exercicio(ex, PERGUNTAS[aula.id], () => marcar(true));
  tela.querySelectorAll('[data-jogo]').forEach(box => {
    if (box.dataset.jogo === 'ritmo') jogoRitmo(box, () => marcar(true));
    else jogoTocar(box, curso, opcoesDoJogo(box.dataset.jogo, curso), () => marcar(true), api.microfone);
  });
  tela.querySelectorAll('[data-frase]').forEach(b => b.onclick = () => {
    pararPartitura();
    FRASES[+b.dataset.frase].midis.forEach((m, i) => tocando.push(setTimeout(() => tocarAcorde([soa(m, curso)], curso), i * 550)));
  });
}
