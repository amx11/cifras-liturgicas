// Curso de teclado (serve também para órgão e piano): lições com teclado na tela que se toca com o dedo
import { estado, salvarPrefs } from './dados.js';
import { analisarAcorde } from './instrumentos.js';
import { agendar, contextoAudio, tocarAcorde } from './som-acorde.js';
import { htmlLevada } from './levada.js';
import { tabelaCampo, perguntasCampo } from './licoes-violao.js';
import { botaoSom, embaralhar, opcoesCom, cantosPossiveis, exemplosDeCantos, linkCanto, IC_PLAY } from './aprender-comum.js';

export const LICOES_TECLADO = [
  { id: 'tec-conhecer', tipo: 'teoria', titulo: 'Conhecendo o teclado', resumo: 'Teclas brancas e pretas, o Dó central, o nome das notas, sustenido e bemol.' },
  { id: 'tec-maos', tipo: 'pratica', titulo: 'Postura e dedos', resumo: 'Como sentar, o número dos dedos, os cinco dedos e a escala de Dó.' },
  { id: 'tec-acordes', tipo: 'pratica', titulo: 'Primeiros acordes', resumo: 'C, F, G, Am, Dm e Em: monte no teclado da tela e o app confere.' },
  { id: 'tec-ouvido', tipo: 'pratica', titulo: 'Maior ou menor?', resumo: 'O que muda entre os dois, e treinar o ouvido para reconhecer.' },
  { id: 'tec-pretas', tipo: 'pratica', titulo: 'Acordes com teclas pretas', resumo: 'D, E, A, Bb, Bm e F#m: sustenidos e bemóis.' },
  { id: 'tec-setimas', tipo: 'pratica', titulo: 'Acordes com sétima', resumo: 'G7, C7, D7, E7, A7 e B7: quatro notas, e o acorde que pede o próximo.' },
  { id: 'tec-acompanhar', tipo: 'pratica', titulo: 'Mão esquerda e acompanhamento', resumo: 'Baixo na esquerda, acorde na direita: sustentado, canção, valsa e arpejo.' },
  { id: 'tec-inversoes', tipo: 'pratica', titulo: 'Inversões: trocar sem pular', resumo: 'As inversões de todos os acordes, com teste, para a mão quase não sair do lugar.' },
  { id: 'tec-campo', tipo: 'teoria', titulo: 'Tons e campo harmônico', resumo: 'Quais acordes combinam em cada tom, no teclado.' },
  { id: 'tec-missa', tipo: 'teoria', titulo: 'Pedal, órgão e missa', resumo: 'Pedal de sustentação, o toque do órgão e como sustentar o canto do povo.' },
  { id: 'tec-musica', tipo: 'pratica', titulo: 'Tocando um canto', resumo: 'Cantos do acervo com os acordes aprendidos, e o passo a passo para estudar.' },
];

const NOTAS = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const PRETA = new Set([1, 3, 6, 8, 10]);
const nomeDe = m => NOTAS[m % 12];
export const PT = {
  C: 'Dó maior', F: 'Fá maior', G: 'Sol maior', Am: 'Lá menor', Dm: 'Ré menor', Em: 'Mi menor',
  D: 'Ré maior', E: 'Mi maior', A: 'Lá maior', Bb: 'Si bemol maior', Bm: 'Si menor', 'F#m': 'Fá sustenido menor',
  Am7: 'Lá menor com sétima', Dm7: 'Ré menor com sétima', Em7: 'Mi menor com sétima', C7M: 'Dó com sétima maior', F7M: 'Fá com sétima maior', G7M: 'Sol com sétima maior',
  Dsus4: 'Ré com quarta', Asus4: 'Lá com quarta', C9: 'Dó com nona', G9: 'Sol com nona',
  G7: 'Sol com sétima', C7: 'Dó com sétima', D7: 'Ré com sétima', E7: 'Mi com sétima', A7: 'Lá com sétima', B7: 'Si com sétima',
};
export const ACORDES_TECLADO = ['C', 'F', 'G', 'Am', 'Dm', 'Em'];
export const ACORDES_PRETAS = ['D', 'E', 'A', 'Bb', 'Bm', 'F#m'];
export const ACORDES_SETIMA = ['G7', 'C7', 'D7', 'E7', 'A7', 'B7'];
export const TODOS_TECLADO = [...ACORDES_TECLADO, ...ACORDES_PRETAS, ...ACORDES_SETIMA];
// posição fundamental na mão direita, a partir do Dó central
export const fundamental = nome => { const a = analisarAcorde(nome); return a.notas.slice(0, 4).map(i => 60 + a.raiz + i).sort((x, y) => x - y); };
export const pcsDe = nome => analisarAcorde(nome).pcs.slice(0, 4);
export const dedosMD = (nome, k = 0) => (fundamental(nome).length === 4 ? (k ? [] : [1, 2, 3, 5]) : k === 1 ? [1, 2, 5] : [1, 3, 5]);
// posição fundamental (0) e inversões: a nota de baixo sobe uma 8ª; o que passar do teclado desce inteiro
export function inversoes(nome) {
  const base = fundamental(nome);
  return base.map((_, k) => {
    let v = [...base.slice(k), ...base.slice(0, k).map(n => n + 12)];
    if (v.at(-1) > 83) v = v.map(n => n - 12);
    return { k, notas: v, dedos: dedosMD(nome, k), baixo: v[0] % 12,
      nome: k ? `${k}ª inversão (${NOTAS[v[0] % 12]} embaixo)` : 'Posição fundamental' };
  });
}
const baixoDe = nome => 36 + analisarAcorde(nome).raiz;

// ---------- teclado na tela ----------
// op: lo/hi (MIDI), md/me (teclas pintadas), dedos {midi: n}, nomes (escreve o nome nas brancas), toque (dá para tocar)
export function teclado({ lo = 60, hi = 84, md = [], me = [], dedos = {}, nomes = true, toque = true, rotulo = 'Teclado' } = {}) {
  const brancas = []; for (let n = lo; n <= hi; n++) if (!PRETA.has(n % 12)) brancas.push(n);
  const W = 24, H = 104, L = brancas.length * W;
  const x = n => brancas.indexOf(n) * W;
  const cls = n => (me.includes(n) ? ' d-me' : md.includes(n) ? ' d-md' : '');
  const attr = n => (toque ? ` data-midi="${n}" tabindex="0" role="button" aria-label="${nomeDe(n)}"` : ` data-midi="${n}"`);
  const dedo = (n, cx, cy) => (dedos[n] ? `<circle cx="${cx}" cy="${cy}" r="8" class="tk-bola"/><text x="${cx}" y="${cy + 3.8}" text-anchor="middle" class="tk-dedo">${dedos[n]}</text>` : '');
  const b = brancas.map(n => `<rect x="${x(n)}" y="0" width="${W}" height="${H}" rx="3" class="d-branca${cls(n)}"${attr(n)}/>
    ${nomes ? `<text x="${x(n) + W / 2}" y="${H - 7}" text-anchor="middle" class="tk-nome${cls(n) ? ' claro' : ''}">${nomeDe(n)}</text>` : ''}${dedo(n, x(n) + W / 2, H - 28)}`);
  const p = [];
  for (let n = lo; n <= hi; n++) if (PRETA.has(n % 12)) {
    const xp = x(n - 1) + W * 0.66;
    p.push(`<rect x="${xp}" y="0" width="${W * 0.68}" height="${H * 0.6}" rx="2" class="d-preta${cls(n)}"${attr(n)}/>${dedo(n, xp + W * 0.34, H * 0.45)}`);
  }
  const central = lo <= 60 && hi >= 60 ? `<circle cx="${x(60) + W / 2}" cy="${H + 7}" r="3" class="tk-central"/>` : '';
  return `<div class="tk-rolar"><svg viewBox="-1 -1 ${L + 2} ${H + 13}" style="min-width:${brancas.length * 20}px;max-width:${brancas.length * 34}px" class="tk${toque ? ' toque' : ''}" aria-label="${rotulo}">${b.join('')}${p.join('')}${central}</svg></div>`;
}
const soarNota = m => { const c = contextoAudio(); agendar([m], 'teclado', c.currentTime + 0.01); };

// "Toque o acorde": a pessoa marca as teclas (ou toca no instrumento, pelo microfone); o app confere as notas e,
// nas inversões, a mais grave
export const caixaToque = (alvo, texto, baixo = null) => `<div class="tk-teste" data-alvo="${alvo}"${baixo != null ? ` data-baixo="${baixo}"` : ''}>
  <p><b>${texto}</b></p>${teclado({ lo: 60, hi: 83, nomes: false })}<p class="ap-retorno" aria-live="polite">Toque as ${pcsDe(alvo).length} teclas.</p>
  <button class="btn peq" data-mic><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Testar no meu instrumento</button><div class="ap-teste" aria-live="polite"></div></div>`;

export function conferirTeclas(alvo, marcadas, baixo = null) {
  const certas = new Set(pcsDe(alvo));
  const erradas = marcadas.filter(m => !certas.has(m % 12));
  if (erradas.length) return { ok: false, texto: `${erradas.map(nomeDe).join(' e ')} não faz parte do ${alvo}.` };
  if (new Set(marcadas.map(m => m % 12)).size < certas.size) return { ok: false, texto: `Há nota repetida: o acorde tem ${certas.size} notas diferentes.` };
  if (baixo != null && Math.min(...marcadas) % 12 !== baixo) return { ok: false, texto: `As notas estão certas, mas a mais grave tem de ser ${NOTAS[baixo]}.` };
  return { ok: true, texto: `Isso! É o ${alvo}.` };
}

export function ligarToques(tela, aoAcertar) {
  tela.querySelectorAll('.tk-teste').forEach(box => {
    const marcadas = new Set(), saida = box.querySelector('.ap-retorno'), alvo = box.dataset.alvo;
    const baixo = box.dataset.baixo == null ? null : +box.dataset.baixo;
    const pintar = () => box.querySelectorAll('[data-midi]').forEach(k => k.classList.toggle('d-md', marcadas.has(+k.getAttribute('data-midi'))));
    let conferido = false;
    box.addEventListener('tecla', e => {
      const m = e.detail;
      if (conferido) { marcadas.clear(); conferido = false; }
      if (marcadas.has(m)) marcadas.delete(m); else marcadas.add(m);
      pintar();
      const n = pcsDe(alvo).length;
      if (marcadas.size < n) { saida.textContent = `${marcadas.size} de ${n}: ${[...marcadas].sort((a, b) => a - b).map(nomeDe).join(' ')}`; return; }
      const r = conferirTeclas(alvo, [...marcadas], baixo);
      conferido = true;
      saida.innerHTML = `<b class="${r.ok ? 'ap-ok' : ''}">${r.texto}</b>${r.ok ? '' : ' Toque de novo.'}`;
      if (r.ok) aoAcertar?.(alvo, box);
    });
  });
}
// teclas da tela: soam ao toque e avisam o exercício em volta
export function ligarTeclas(tela) {
  tela.querySelectorAll('.tk.toque').forEach(svg => {
    const tocar = k => {
      const m = +k.getAttribute('data-midi');
      soarNota(m); k.classList.add('batida'); setTimeout(() => k.classList.remove('batida'), 180);
      k.dispatchEvent(new CustomEvent('tecla', { detail: m, bubbles: true }));
    };
    svg.addEventListener('click', e => { const k = e.target.closest('[data-midi]'); if (k) tocar(k); });
    svg.addEventListener('keydown', e => { const k = e.target.closest('[data-midi]'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tocar(k); } });
  });
}

// ---------- levadas ----------
const PROG = ['C', 'G', 'Am', 'F'];
const acordeMD = { C: [60, 64, 67], G: [59, 62, 67], Am: [60, 64, 69], F: [60, 65, 69] };
// cada passo diz o que as mãos fazem: B = baixo, 5 = a 5ª do baixo, A = acorde, números = nota do acorde (arpejo)
export function levadaTeclado(porTempo, bpm, passos, dur) {
  return {
    instrumento: 'teclado', porTempo, bpm, voltas: PROG,
    passos: passos.map(([r, , forte]) => ({ r, forte })),
    tocarEm: (p, v) => {
      const ac = PROG[v], md = acordeMD[ac], baixo = baixoDe(ac) + 12;
      const quais = passos[p][1];
      if (!quais) return [];
      const notas = [...quais].flatMap(q => (q === 'B' ? [baixo] : q === '5' ? [baixo + 7] : q === 'A' ? md : [md[+q]]));
      return [{ notas, dur, amortecer: p === 0 }];
    },
  };
}
export const levadasTeclado = () => ({
  sustentado: levadaTeclado(1, 72, [['B+A', 'BA', true], ['2', ''], ['3', ''], ['4', '']], 2.6),
  cancao: levadaTeclado(1, 80, [['B+A', 'BA', true], ['A', 'A'], ['5+A', '5A'], ['A', 'A']], 0.7),
  valsa: levadaTeclado(1, 96, [['baixo', 'B', true], ['A', 'A'], ['A', 'A']], 0.6),
  arpejo: levadaTeclado(2, 72, [['baixo+1', 'B0', true], ['2', '1'], ['3', '2'], ['2', '1']], 0.9),
});

const exercicio = '<section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>';
export const cartoesAcordes = lista => {
  const feitos = estado.prefs.aprender?.teclado || {};
  return lista.map(a => `<section class="cartao ap-acorde ${feitos[a] ? 'feito' : ''}">
    <h2>${a} <span class="suave">· ${PT[a]}</span> <span class="ap-selo">${feitos[a] ? '✓' : ''}</span></h2>
    ${teclado({ hi: 83, md: fundamental(a), dedos: comDedos(fundamental(a), dedosMD(a)), toque: false })}
    <p>${fundamental(a).map(nomeDe).join(' · ')}</p>
    <div class="barra">${botaoSom(fundamental(a), `${IC_PLAY}Ouvir`, 'junto', 'teclado')}${botaoSom(fundamental(a), 'Nota por nota', 'nota', 'teclado')}</div>
    <details><summary>Testar</summary>${caixaToque(a, `Toque o ${a} sem olhar o desenho.`)}</details></section>`).join('');
};
// inversões do acorde escolhido
const painelInversoes = nome => inversoes(nome).map(v => `<p><b>${v.nome}</b> <span class="suave">· ${v.notas.map(nomeDe).join(' ')}${v.dedos.length ? ` · dedos ${v.dedos.join('-')}` : ''}</span></p>
  ${teclado({ hi: 83, md: v.notas, dedos: comDedos(v.notas, v.dedos), toque: false })}
  <div class="barra">${botaoSom(v.notas, `${IC_PLAY}Ouvir`, 'junto', 'teclado')}</div>
  <details><summary>Testar</summary>${caixaToque(nome, `${nome}: ${v.nome.replace(/^P/, 'p')}.`, v.baixo)}</details>`).join('');
const seqSom = (notas, texto) => botaoSom(notas, `${IC_PLAY}${texto}`, 'nota', 'teclado');
const comDedos = (notas, dedos) => Object.fromEntries(notas.map((n, i) => [n, dedos[i]]));

const INVERSOES = [
  { nome: 'Posição fundamental', notas: [60, 64, 67], dedos: [1, 3, 5] },
  { nome: '1ª inversão (Mi embaixo)', notas: [64, 67, 72], dedos: [1, 2, 5] },
  { nome: '2ª inversão (Sol embaixo)', notas: [67, 72, 76], dedos: [1, 3, 5] },
];
// C F G C sem pular (dedilhado da mão direita)
const PERTO = [['C', [60, 64, 67], [1, 3, 5]], ['F', [60, 65, 69], [1, 3, 5]], ['G', [59, 62, 67], [1, 2, 5]], ['C', [60, 64, 67], [1, 3, 5]]];

export const CONTEUDO_TECLADO = {
  'tec-conhecer': () => `
    <section class="cartao"><h2>O desenho que se repete</h2>
      <p>As teclas pretas vêm em grupos de <b>duas</b> e de <b>três</b>. É por elas que se acha qualquer nota:
      o <b>Dó</b> é a branca logo à esquerda do grupo de duas; o <b>Fá</b>, a branca logo à esquerda do grupo de três.</p>
      ${teclado({ lo: 60, hi: 83 })}
      <p>Depois do Dó vêm <b>Ré, Mi, Fá, Sol, Lá, Si</b>, e tudo recomeça (uma <b>oitava</b> acima). Na cifra: C D E F G A B.</p>
      <p class="pequeno suave">O ponto marca o <b>Dó central</b>, o Dó do meio do instrumento. Toque nas teclas para ouvir.</p>
      ${seqSom([60, 62, 64, 65, 67, 69, 71, 72], 'Do Dó ao Dó')}</section>
    <section class="cartao"><h2>As teclas pretas</h2>
      <p>De uma tecla para a vizinha (preta ou branca) há <b>meio tom</b>. A preta à direita do Dó chama-se <b>Dó sustenido</b> (C#)
      ou <b>Ré bemol</b> (Db): é a mesma tecla. Sustenido (#) sobe meio tom; bemol (b) desce.</p>
      <p class="pequeno suave">Entre Mi e Fá, e entre Si e Dó, não há tecla preta: já são meio tom.</p></section>
    <section class="cartao"><h2>Exercício: ache a nota</h2><div data-achar></div></section>`,

  'tec-maos': () => `
    <section class="cartao"><h2>Como sentar</h2><ul>
      <li>De frente para o meio do instrumento, na ponta do banco, pés no chão.</li>
      <li>Antebraço mais ou menos na altura das teclas; ombros soltos.</li>
      <li>Mão arredondada, como segurando uma bola pequena; toque com a <b>ponta</b> dos dedos, sem quebrar o punho.</li></ul></section>
    <section class="cartao"><h2>O número dos dedos</h2>
      <p>Nas duas mãos: <b>1</b> polegar, <b>2</b> indicador, <b>3</b> médio, <b>4</b> anelar, <b>5</b> mínimo.</p>
      <p class="pequeno suave">No violão a contagem é outra: lá o indicador é o 1.</p></section>
    <section class="cartao"><h2>Cinco dedos, cinco notas</h2>
      <p><span class="cor-md">Mão direita</span>: polegar no Dó central, um dedo em cada tecla até o Sol.</p>
      ${teclado({ hi: 72, md: [60, 62, 64, 65, 67], dedos: comDedos([60, 62, 64, 65, 67], [1, 2, 3, 4, 5]) })}
      ${seqSom([60, 62, 64, 65, 67, 65, 64, 62, 60], 'Ouvir: sobe e desce')}
      <p><span class="cor-me">Mão esquerda</span>: o mínimo no Dó de baixo, o polegar no Sol.</p>
      ${teclado({ lo: 48, hi: 60, me: [48, 50, 52, 53, 55], dedos: comDedos([48, 50, 52, 53, 55], [5, 4, 3, 2, 1]) })}
      <p class="pequeno suave">Treine devagar, sem levantar os outros dedos; depois as duas mãos juntas.</p></section>
    <section class="cartao"><h2>A escala de Dó: passando o polegar</h2>
      <p>Para subir 8 notas com 5 dedos, o polegar passa <b>por baixo</b>.</p>
      ${teclado({ hi: 72, md: [60, 62, 64, 65, 67, 69, 71, 72], dedos: comDedos([60, 62, 64, 65, 67, 69, 71, 72], [1, 2, 3, 1, 2, 3, 4, 5]) })}
      <p class="pequeno"><span class="cor-md">Direita, subindo: 1 2 3 · 1 2 3 4 5</span> · <span class="cor-me">Esquerda, subindo: 5 4 3 2 1 · 3 2 1</span> (o médio passa por cima do polegar).</p>
      ${seqSom([60, 62, 64, 65, 67, 69, 71, 72], 'Ouvir a escala')}</section>
    ${exercicio}`,

  'tec-acordes': () => `
    <section class="cartao"><h2>Três notas: pula uma, pula uma</h2>
      <p>Nestes seis acordes, comece na nota que dá o nome, pule uma branca, toque a 3ª, pule outra e toque a 5ª.
      Na <span class="cor-md">mão direita</span> são os dedos <b>1-3-5</b>; na <span class="cor-me">esquerda</span>, <b>5-3-1</b>.</p>
      <p>Para cada um: olhe o desenho, monte no seu teclado, ouça, e depois toque as três teclas no teclado da tela.</p></section>
    ${cartoesAcordes(ACORDES_TECLADO)}`,

  'tec-pretas': () => `
    <section class="cartao"><h2>A mesma receita, agora com pretas</h2>
      <p>Maior = <b>4 + 3</b> meios tons; menor = <b>3 + 4</b>. Contando tecla por tecla (pretas também), aparecem os sustenidos e bemóis.</p>
      <p class="pequeno suave">Dedos 1-3-5. Entre um pouco mais com a mão no teclado para os dedos alcançarem as pretas sem torcer o punho.</p></section>
    ${cartoesAcordes(ACORDES_PRETAS)}`,

  'tec-setimas': () => `
    <section class="cartao"><h2>Uma quarta nota</h2>
      <p>Ao acorde maior junta-se a nota que está <b>um tom abaixo</b> da que dá o nome: no G7, o Fá. O som fica “em suspenso” e pede o
      acorde seguinte: <b>G7 → C</b>, D7 → G, E7 → Am.</p>
      <p>Mão direita: dedos <b>1-2-3-5</b>. Se a mão for pequena, deixe a 5ª (a terceira nota) de fora: o acorde continua reconhecível.</p></section>
    ${cartoesAcordes(ACORDES_SETIMA)}`,

  'tec-ouvido': () => `
    <section class="cartao"><h2>A nota do meio decide</h2>
      <p>No acorde <b>maior</b>, da 1ª para a 2ª nota há <b>4 meios tons</b> (e depois 3). No <b>menor</b>, há <b>3</b> (e depois 4).
      Baixando meio tom a nota do meio, o maior vira menor.</p>
      <p><b>C</b> (Dó maior)</p>${teclado({ hi: 71, md: [60, 64, 67], toque: false })}
      <p><b>Cm</b> (Dó menor)</p>${teclado({ hi: 71, md: [60, 63, 67], toque: false })}
      <div class="barra">${botaoSom([60, 64, 67], `${IC_PLAY}Maior`, 'junto', 'teclado')}${botaoSom([60, 63, 67], `${IC_PLAY}Menor`, 'junto', 'teclado')}</div>
      <p class="pequeno suave">O maior costuma soar aberto, firme; o menor, recolhido.</p></section>
    <section class="cartao"><h2>Exercício de ouvido</h2><div data-ouvido></div></section>`,

  'tec-acompanhar': () => {
    const l = levadasTeclado();
    return `
    <section class="cartao"><h2>Cada mão com um serviço</h2>
      <p>A <span class="cor-me">esquerda</span> toca o <b>baixo</b> (a nota que dá nome ao acorde), mais abaixo no teclado; a
      <span class="cor-md">direita</span> toca o acorde perto do Dó central. A sequência abaixo é <b>C – G – Am – F</b>, um compasso cada.</p>
      ${teclado({ lo: 48, hi: 72, me: [48], md: [60, 64, 67], toque: false })}</section>
    <section class="cartao"><h2>1. Sustentado</h2><p>Toca no tempo 1 e segura, contando até 4. O mais seguro para começar.</p>${htmlLevada('sustentado', l.sustentado)}</section>
    <section class="cartao"><h2>2. Canção, em 4</h2><p>A direita repete o acorde nos quatro tempos; a esquerda toca o baixo no 1 e a 5ª no 3.</p>${htmlLevada('cancao', l.cancao)}</section>
    <section class="cartao"><h2>3. Valsa, em 3</h2><p>Baixo no 1; acorde leve no 2 e no 3.</p>${htmlLevada('valsa', l.valsa)}</section>
    <section class="cartao"><h2>4. Arpejo</h2><p>As notas do acorde uma a uma (os números são a nota do acorde, não o dedo), para Comunhão e momentos de oração.</p>${htmlLevada('arpejo', l.arpejo)}</section>
    ${exercicio}`;
  },

  'tec-inversoes': () => `
    <section class="cartao"><h2>O mesmo acorde, outra ordem</h2>
      <p>Se a nota de baixo sobe uma oitava, o acorde continua o mesmo: é uma <b>inversão</b>.</p>
      ${INVERSOES.map(v => `<p><b>${v.nome}</b> <span class="suave">· dedos ${v.dedos.join('-')}</span></p>
        ${teclado({ hi: 77, md: v.notas, dedos: comDedos(v.notas, v.dedos), toque: false })}${botaoSom(v.notas, `${IC_PLAY}Ouvir`, 'junto', 'teclado')}`).join('')}</section>
    <section class="cartao"><h2>C – F – G – C sem pular</h2>
      <p>Escolha a inversão mais perto do acorde anterior: o dedo que puder, fica.</p>
      ${PERTO.map(([n, notas, dedos]) => `<p><b>${n}</b> <span class="suave">· ${notas.map(nomeDe).join(' ')}</span></p>
        ${teclado({ lo: 59, hi: 72, md: notas, dedos: comDedos(notas, dedos), toque: false })}${botaoSom(notas, `${IC_PLAY}Ouvir`, 'junto', 'teclado')}`).join('')}
      <p class="pequeno suave">Nas músicas, escolha “Acordes no: Teclado”: o app já mostra a inversão mais perto de cada troca.</p></section>
    <section class="cartao"><h2>Todas as inversões</h2>
      <p>Escolha o acorde. Três notas dão duas inversões; quatro notas (com sétima) dão três.</p>
      <div class="tr-chips">${TODOS_TECLADO.map((a, i) => `<button class="btn peq ${i ? '' : 'primario'}" data-inv="${a}" aria-pressed="${!i}">${a}</button>`).join('')}</div>
      <p class="pequeno suave">Nas inversões com sétima, use 1-2-3-5 ou 1-2-4-5, o que ficar mais confortável.</p>
      <div id="tk-inversoes">${painelInversoes(TODOS_TECLADO[0])}</div></section>
    ${exercicio}`,

  'tec-campo': () => `
    <section class="cartao"><h2>Os acordes de cada tom</h2>
      <p>Num tom maior, o <b>I</b> é a casa, o <b>IV</b> abre e o <b>V7</b> chama de volta. Os menores (<b>ii, iii, vi</b>) completam a família.</p>${tabelaCampo()}</section>
    <section class="cartao"><h2>A cadência I – IV – V7 – I em Dó</h2>
      <p>Com inversões, a mão quase não anda:</p>
      ${[['C', [60, 64, 67]], ['F', [60, 65, 69]], ['G7', [59, 62, 65, 67]], ['C', [60, 64, 67]]].map(([n, notas]) => `<p><b>${n}</b> <span class="suave">· ${notas.map(nomeDe).join(' ')}</span></p>
        ${teclado({ lo: 59, hi: 72, md: notas, toque: false })}${botaoSom(notas, `${IC_PLAY}Ouvir`, 'junto', 'teclado')}`).join('')}
      <p class="pequeno suave">Toque a mesma sequência em Sol (G – C – D7 – G) e em Ré (D – G – A7 – D).</p></section>
    ${exercicio}`,

  'tec-missa': () => `
    <section class="cartao"><h2>O pedal de sustentação (piano e teclado)</h2>
      <p>O pedal deixa as notas soando depois que os dedos saem. <b>Troque o pedal a cada acorde</b>: toque o acorde novo e, logo em seguida,
      levante e abaixe o pé. Sem trocar, os acordes se misturam e o canto se perde.</p></section>
    <section class="cartao"><h2>No órgão</h2><ul>
      <li>O som não morre enquanto a tecla está abaixada e não há pedal de sustentação: ligue um acorde no outro com os dedos
      (<b>legato</b>), deixando presa a nota que se repete.</li>
      <li>Solte um instante nas <b>respirações</b> da melodia: o povo entende que é hora de respirar.</li>
      <li>Se houver pedaleira, o pé toca o baixo. Comece sem ela.</li>
      <li>Poucos registros para acompanhar um solista; mais cheio para a assembleia inteira.</li></ul></section>
    <section class="cartao"><h2>Sustentar o canto</h2><ul>
      <li>Dê o <b>tom e a velocidade</b> numa introdução curta: o final do refrão.</li>
      <li>Tom confortável para o povo: se ninguém alcança, baixe (o app transpõe).</li>
      <li>No salmo, deixe o salmista conduzir: acordes simples e discretos.</li></ul>
      <p class="pequeno suave">O botão <b>Transpose</b> do teclado muda o som sem mudar os dedos; volte para zero depois, para não confundir quem toca junto.</p></section>
    ${exercicio}`,

  'tec-musica': () => {
    const todos = cantosPossiveis(ACORDES_TECLADO);
    return `
    <section class="cartao"><h2>Como estudar um canto</h2><ol>
      <li>Ouça o canto e cante junto, sem tocar.</li>
      <li>Toque só o <b>baixo</b> com a esquerda, cantando.</li>
      <li>Depois só os acordes com a direita.</li>
      <li>Junte as mãos no <b>sustentado</b>, bem devagar; só então use outra levada.</li></ol></section>
    <section class="cartao"><h2>Escolha o seu primeiro canto</h2>
      <p>Com C, F, G, Am, Dm e Em dá para tocar <b>${todos.length} cantos do acervo</b> (mudando o tom pelo app quando preciso).</p>
      <p class="tk-cantos">${exemplosDeCantos(todos, 12).map(linkCanto).join(' · ')}</p>
      <p class="pequeno suave">Os links abrem a música com os acordes no teclado.</p></section>
    ${exercicio}`;
  },
};

export const GERADORES_TECLADO = {
  'tec-maos': () => [
    { texto: 'No teclado, qual dedo é o 1?', ...opcoesCom('Polegar', ['Polegar', 'Indicador', 'Médio', 'Mínimo']), porque: 'No piano o polegar é o 1, nas duas mãos.' },
    { texto: 'Mão esquerda nas cinco notas a partir do Dó: que dedo toca o Dó?', ...opcoesCom('O mínimo (5)', ['O mínimo (5)', 'O polegar (1)', 'O médio (3)']), porque: 'Na esquerda a nota mais grave fica com o mínimo.' },
    { texto: 'Na escala de Dó, depois do Mi (dedo 3) a mão direita…', ...opcoesCom('Passa o polegar por baixo e toca o Fá', ['Passa o polegar por baixo e toca o Fá', 'Usa o dedo 4 até o fim', 'Levanta a mão e recomeça']), porque: '1 2 3 · 1 2 3 4 5.' },
  ],
  'tec-acompanhar': () => embaralhar([...PROG]).slice(0, 3).map(a => ({ texto: `No acorde ${a}, que nota a mão esquerda toca como baixo?`,
    ...opcoesCom(NOTAS[analisarAcorde(a).raiz], ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si']), porque: 'O baixo é a nota que dá o nome ao acorde.' })),
  'tec-inversoes': () => embaralhar([...TODOS_TECLADO.slice(0, 12)]).slice(0, 4).map((a, i) => {
    const v = inversoes(a)[1 + (i % 2)];
    return { texto: `Que nota fica embaixo na ${v.k}ª inversão do ${a}?`, ...opcoesCom(NOTAS[v.baixo], pcsDe(a).map(p => NOTAS[p]).concat(NOTAS[(v.baixo + 2) % 12])),
      porque: `${a}: ${fundamental(a).map(nomeDe).join(' ')}. Cada inversão leva a nota de baixo para cima.` };
  }),
  'tec-campo': perguntasCampo,
  'tec-missa': () => [
    { texto: 'Quando trocar o pedal de sustentação?', ...opcoesCom('A cada acorde novo', ['A cada acorde novo', 'Só no fim do canto', 'Nunca']), porque: 'Senão um acorde se mistura no outro.' },
    { texto: 'No órgão, para o som ficar ligado…', ...opcoesCom('Ligue os acordes com os dedos', ['Ligue os acordes com os dedos', 'Use o pedal de sustentação', 'Toque bem forte']), porque: 'O órgão sustenta enquanto a tecla está abaixada.' },
    { texto: 'A introdução serve para…', ...opcoesCom('Dar o tom e a velocidade', ['Dar o tom e a velocidade', 'Mostrar técnica', 'Esperar a igreja encher']), porque: 'É o convite para o povo cantar.' },
  ],
  'tec-musica': () => [
    { texto: 'Qual o primeiro passo para estudar um canto?', ...opcoesCom('Ouvir e cantar junto', ['Ouvir e cantar junto', 'Tocar rápido com as duas mãos', 'Decorar o dedilhado']), porque: 'Quem sabe cantar, sabe onde o acorde muda.' },
    { texto: 'O canto está em um tom difícil para você:', ...opcoesCom('Muda o tom no app e confere se o povo alcança', ['Muda o tom no app e confere se o povo alcança', 'Toca as notas que der', 'Troca de canto sempre']), porque: 'O app transpõe a cifra e os desenhos.' },
  ],
};

// "ache a nota": pede uma nota e a pessoa toca no teclado
function ligarAchar(box, aoTerminar) {
  const pedir = () => embaralhar([...Array(12).keys()]).slice(0, 6);
  let fila = pedir(), i = 0, erros = 0;
  const mostrar = () => {
    if (i >= fila.length) {
      box.innerHTML = `<p><b>${erros ? `Terminou com ${erros} ${erros === 1 ? 'erro' : 'erros'}.` : 'Acertou tudo!'}</b></p><button class="btn" data-de-novo>Fazer de novo</button>`;
      box.querySelector('[data-de-novo]').onclick = () => { fila = pedir(); i = 0; erros = 0; montar(); };
      if (!erros) aoTerminar?.();
      return false;
    }
    box.querySelector('.tk-pede').textContent = `Toque um ${NOTAS[fila[i]]}  (${i + 1} de ${fila.length})`;
    return true;
  };
  const montar = () => {
    box.innerHTML = `<p><b class="tk-pede"></b></p>${teclado({ lo: 60, hi: 83, nomes: false })}<p class="ap-retorno" aria-live="polite"></p>`;
    ligarTeclas(box);
    mostrar();
  };
  box.addEventListener('tecla', e => {
    if (i >= fila.length) return;
    const saida = box.querySelector('.ap-retorno');
    if (e.detail % 12 === fila[i]) { i++; if (mostrar()) saida.textContent = 'Certo!'; }
    else { erros++; saida.textContent = `Essa é ${nomeDe(e.detail)}. Procure de novo.`; }
  });
  montar();
}

// "maior ou menor?": o app toca e a pessoa responde
function ligarOuvido(box, aoTerminar) {
  const TOTAL = 8;
  let i = 0, acertos = 0, notas = [], menor = false, respondido = false;
  const sortear = () => {
    const raiz = 57 + Math.floor(Math.random() * 10);
    menor = Math.random() < 0.5; respondido = false;
    notas = [raiz, raiz + (menor ? 3 : 4), raiz + 7];
  };
  const mostrar = () => {
    if (i >= TOTAL) {
      box.innerHTML = `<p><b>Você acertou ${acertos} de ${TOTAL}.</b> ${acertos >= 7 ? 'Ouvido afiado!' : 'Compare os dois de novo e tente outra vez.'}</p><button class="btn" data-de-novo>Fazer de novo</button>`;
      box.querySelector('[data-de-novo]').onclick = () => { i = 0; acertos = 0; mostrar(); };
      if (acertos >= 7) aoTerminar?.();
      return;
    }
    sortear();
    box.innerHTML = `<div class="pequeno suave">${i + 1} de ${TOTAL}</div>
      <p><button class="btn primario" data-ouvir>${IC_PLAY}Ouvir</button></p>
      <div class="ap-opcoes"><button class="btn" data-r="maior">Maior</button><button class="btn" data-r="menor">Menor</button></div>
      <p class="ap-retorno" aria-live="polite"></p>`;
    box.querySelector('[data-ouvir]').onclick = () => tocarAcorde(notas, 'teclado');
    box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      if (respondido) return;
      respondido = true;
      const certa = menor ? 'menor' : 'maior', ok = b.dataset.r === certa;
      if (ok) acertos++;
      box.querySelectorAll('[data-r]').forEach(x => { x.disabled = true; if (x.dataset.r === certa) x.classList.add('certo'); });
      if (!ok) b.classList.add('errado');
      box.querySelector('.ap-retorno').innerHTML = `${ok ? 'Certo.' : 'Não.'} <button class="btn peq primario" data-prox>${i + 1 < TOTAL ? 'Próximo' : 'Ver resultado'}</button>`;
      box.querySelector('[data-prox]').onclick = () => { i++; mostrar(); if (i < TOTAL) tocarAcorde(notas, 'teclado'); };
    });
  };
  mostrar();
}

const GRUPOS = { 'tec-acordes': ACORDES_TECLADO, 'tec-pretas': ACORDES_PRETAS, 'tec-setimas': ACORDES_SETIMA,
  'tec-cores': ['Am7', 'Dm7', 'Em7', 'C7M', 'F7M', 'G7M', 'Dsus4', 'Asus4', 'C9', 'G9'] };
// ouvir(alvo, baixo, saida, aoAcertar): o teste pelo microfone (aprender.js)
export function ligarTeclado(tela, id, marcarFeita, ouvir) {
  const acertou = (alvo, box) => {
    const grupo = GRUPOS[id], sec = box.closest('.ap-acorde');
    if (!grupo || !sec) return;
    const p = (estado.prefs.aprender.teclado ||= {});
    p[alvo] = true; salvarPrefs();
    sec.classList.add('feito'); sec.querySelector('.ap-selo').textContent = '✓';
    if (grupo.every(a => p[a])) marcarFeita();
  };
  const ligarCaixas = raiz => {
    ligarToques(raiz, acertou);
    raiz.querySelectorAll('.tk-teste [data-mic]').forEach(b => b.onclick = () => {
      const box = b.closest('.tk-teste');
      ouvir(box.dataset.alvo, box.dataset.baixo == null ? null : +box.dataset.baixo, box.querySelector('.ap-teste'), () => acertou(box.dataset.alvo, box));
    });
  };
  ligarTeclas(tela);
  ligarCaixas(tela);
  tela.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => {
    tela.querySelectorAll('[data-inv]').forEach(x => { x.classList.toggle('primario', x === b); x.setAttribute('aria-pressed', x === b); });
    const painel = tela.querySelector('#tk-inversoes');
    painel.innerHTML = painelInversoes(b.dataset.inv);
    ligarTeclas(painel); ligarCaixas(painel);
    painel.querySelectorAll('[data-som]').forEach(s => s.onclick = () => tocarAcorde(s.dataset.som.split(',').map(Number), 'teclado'));
  });
  const achar = tela.querySelector('[data-achar]');
  if (achar) ligarAchar(achar, marcarFeita);
  const ouvido = tela.querySelector('[data-ouvido]');
  if (ouvido) ligarOuvido(ouvido, marcarFeita);
  tela.querySelector('.tk-cantos')?.addEventListener('click', e => { if (e.target.closest('a')) { estado.prefs.instrumento = 'teclado'; salvarPrefs(); } });
}
