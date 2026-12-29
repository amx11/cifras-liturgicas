// "Aprendendo uma música": escolhe um canto do acervo e aprende em 5 passos com os acordes dele (violão ou teclado).
// Progresso em estado.prefs.aprender.musicas[chave] = { feitos: { passo: true }, trocas: { "A>B": melhor } }
import { registrar } from './metas.js';
import { estado, salvarPrefs, buscar, musica } from './dados.js';
import { esc } from './ui.js';
import { analisarAcorde, formaViolao, svgViolao } from './instrumentos.js';
import { ehAcorde, transporAcorde, transporTom, detectarTom, preferirBemol } from './cifra.js';
import { tocarAcorde } from './som-acorde.js';
import { htmlLevada, ligarLevadas } from './levada.js';
import { teclado } from './licoes-teclado.js';
import { botaoSom, notasDaForma, cantosPossiveis, exemplosDeCantos, IC_PLAY } from './aprender-comum.js';

const FACEIS = { violao: ['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em'], teclado: ['C', 'F', 'G', 'Am', 'Dm', 'Em'] };
const triade = a => { const x = analisarAcorde(a); return `${x.raiz}:${x.notas[1] === 3 ? 'm' : ''}`; };

// os acordes do canto na ordem em que aparecem (sem repetir o mesmo em seguida)
export function acordesDaMusica(chordpro) {
  const seq = [];
  for (const x of (chordpro || '').matchAll(/\[([^\]]+)\]/g)) {
    for (const t of x[1].trim().split(/\s+/)) {
      const a = t.replace(/^\(+|\)+$|[.,;:]+$/g, '');
      if (a && ehAcorde(a) && analisarAcorde(a) && seq.at(-1) !== a) seq.push(a);
    }
  }
  return seq;
}
// quantos semitons subir para o canto ficar com os acordes mais fáceis (0 = o tom original já é o melhor)
export function melhorTom(seq, curso) {
  const faceis = new Set(FACEIS[curso].map(triade));
  const dificeis = s => seq.filter(a => !faceis.has(triade(transporAcorde(a, s)))).length;
  let melhor = 0, menor = dificeis(0);
  for (const s of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
    const d = dificeis(s);
    if (d < menor) { melhor = s; menor = d; }
  }
  return melhor;
}

// o tom em que o canto é ensinado: o mais fácil, a não ser que a pessoa tenha pedido o original
export function tomDoCanto(m, curso, reg) {
  const original = m.tom || detectarTom(m.chordpro) || '';
  const facil = melhorTom(acordesDaMusica(m.chordpro), curso);
  const s = facil && reg.tomOriginal !== true ? facil : 0;
  return { original, facil, s, tom: s && original ? transporTom(original, s) : original };
}

let relogio = null;
export function pararMusica() { clearInterval(relogio); relogio = null; }

const progresso = () => (estado.prefs.aprender ||= { feitas: {}, acordes: {} });
const registro = chave => ((progresso().musicas ||= {})[chave] ||= { feitos: {}, trocas: {} });
const PASSOS = ['Conhecer o canto', 'Os acordes', 'As trocas', 'O ritmo', 'Tocar inteiro'];
const linkAprender = chave => `#/aprender/musica:${encodeURIComponent(chave)}`;
const botoesCurso = curso => `<div class="ap-cursos" role="group" aria-label="Instrumento">${[['violao', 'Violão'], ['teclado', 'Teclado']].map(([c, n]) => `<button type="button" class="btn ${c === curso ? 'primario' : ''}" data-curso="${c}" aria-pressed="${c === curso}">${n}</button>`).join('')}</div>`;

// api = { curso(), trocarCurso(c), abas(), testarViolao(nome, saida, ok), testarTeclas(nome, baixo, saida, ok), pararTudo() }
export function telaAprenderMusica(tela, chave, api) {
  pararMusica();
  const m = chave ? musica(chave) : null;
  return m?.chordpro ? telaCanto(tela, m, api) : telaEscolher(tela, api);
}

function telaEscolher(tela, api) {
  const curso = api.curso();
  const item = (m, extra = '') => {
    const r = progresso().musicas?.[m.chave], n = Object.values(r?.feitos || {}).filter(Boolean).length;
    const info = [extra, n ? `${n} de ${PASSOS.length} passos` : ''].filter(Boolean).join(' · ');
    return `<a class="cartao ap-item ${n === PASSOS.length ? 'feita' : ''}" href="${linkAprender(m.chave)}"><span><b>${esc(m.nome)}</b>${info ? `<br><span class="pequeno suave">${esc(info)}</span>` : ''}</span></a>`;
  };
  const andamento = Object.entries(progresso().musicas || {}).filter(([, r]) => Object.values(r.feitos).some(Boolean)).map(([k]) => musica(k)).filter(m => m?.chordpro);
  const faceis = exemplosDeCantos(cantosPossiveis(FACEIS[curso]), 8);
  tela.innerHTML = `${api.abas()}
    <p class="pequeno"><a href="#/aprender/${curso}">← Lições de ${curso === 'violao' ? 'violão' : 'teclado'}</a></p>
    ${botoesCurso(curso)}
    <h1>Aprendendo uma música</h1>
    <p>Escolha um canto. O app mostra os acordes dele e leva você em ${PASSOS.length} passos até tocar inteiro.</p>
    <input type="search" id="am-busca" placeholder="Procurar canto pelo nome, número ou letra" aria-label="Procurar canto">
    <div id="am-achados" class="ap-lista" aria-live="polite"></div>
    ${andamento.length ? `<h2 class="ap-nivel">Continuar</h2><div class="ap-lista">${andamento.map(m => item(m)).join('')}</div>` : ''}
    ${faceis.length ? `<h2 class="ap-nivel">Fáceis para começar</h2><div class="ap-lista">${faceis.map(x => item(x.m, x.s && x.tom ? `mais fácil em ${x.tom}` : '')).join('')}</div>` : ''}`;
  const achados = tela.querySelector('#am-achados');
  tela.querySelector('#am-busca').oninput = e => {
    const termo = e.target.value.trim();
    if (!termo) { achados.innerHTML = ''; return; }
    const lista = buscar({ termo, agrupar: true }).filter(x => x.chordpro).slice(0, 15);
    achados.innerHTML = lista.map(x => item(x)).join('') || '<p class="vazio">Nenhum canto com cifra para essa busca.</p>';
  };
  tela.querySelectorAll('[data-curso]').forEach(b => b.onclick = () => { api.trocarCurso(b.dataset.curso); telaEscolher(tela, api); });
}

// posição fechada perto do Dó central
const notasTeclado = nome => { const a = analisarAcorde(nome); return a.notas.slice(0, 4).map(i => 60 + ((a.raiz + i) % 12)).sort((x, y) => x - y); };
const notasDe = (nome, curso) => { if (curso === 'teclado') return notasTeclado(nome); const f = formaViolao(nome); return f ? notasDaForma(f) : []; };

function ritmoDaMusica(acordes, curso) {
  const voltas = acordes.slice(0, 8);
  if (curso === 'teclado') {
    const passos = [['baixo+A', true], ['A'], ['5ª+A'], ['A']];
    return { instrumento: 'teclado', porTempo: 1, bpm: 72, voltas: voltas.map(esc), passos: passos.map(([r, forte]) => ({ r, forte })),
      tocarEm: (p, v) => {
        const a = analisarAcorde(voltas[v]), baixo = 48 + (a.baixo ?? a.raiz), md = notasTeclado(voltas[v]);
        return [{ notas: p === 0 ? [baixo, ...md] : p === 2 ? [48 + ((a.raiz + 7) % 12), ...md] : md, dur: 0.7, amortecer: p === 0 }];
      } };
  }
  const passos = [['↓', true], ['·'], ['↓'], ['↑'], ['·'], ['↑'], ['↓'], ['↑']];
  return { instrumento: 'violao', porTempo: 2, bpm: 72, voltas: voltas.map(esc), passos: passos.map(([r, forte]) => ({ r, forte })),
    tocarEm: (p, v) => {
      const notas = notasDe(voltas[v], 'violao'), r = passos[p][0];
      if (r === '·' || !notas.length) return [];
      return [r === '↓' ? { notas, espalha: 0.016, vol: 0.25, amortecer: true } : { notas: notas.slice(-4).reverse(), espalha: 0.013, vol: 0.16, amortecer: true }];
    } };
}

function telaCanto(tela, m, api) {
  const curso = api.curso(), reg = registro(m.chave);
  const original = acordesDaMusica(m.chordpro);
  const { original: tomOriginal, facil, s, tom } = tomDoCanto(m, curso, reg);
  const usaFacil = s !== 0;
  const linkJunto = `#/aprender/tocar:${encodeURIComponent(m.chave)}`;
  const seq = s ? original.map(a => transporAcorde(a, s, preferirBemol(tom))) : original;
  const unicos = [...new Set(seq)];
  const contagem = new Map();
  for (let i = 1; i < seq.length; i++) { const k = [seq[i - 1], seq[i]].sort().join('>'); contagem.set(k, (contagem.get(k) || 0) + 1); }
  const pares = [...contagem].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k.split('>'));
  const linkCanto = `#/musica/${encodeURIComponent(m.chave)}`;

  const desenho = a => (curso === 'teclado'
    ? teclado({ lo: 60, hi: 83, md: notasTeclado(a), toque: false })
    : `<div class="ap-diag-grande">${svgViolao(a, formaViolao(a))}</div>`);
  const passo = (n, corpo) => `<section class="cartao am-passo ${reg.feitos[n] ? 'feito' : ''}" data-passo="${n}">
    <h2>${n}. ${PASSOS[n - 1]} <span class="ap-selo">${reg.feitos[n] ? '✓' : ''}</span></h2>${corpo}
    <button type="button" class="btn peq ${reg.feitos[n] ? '' : 'primario'}" data-fiz="${n}">${reg.feitos[n] ? 'Feito' : 'Marcar como feito'}</button></section>`;

  tela.innerHTML = `${api.abas()}
    <p class="pequeno"><a href="#/aprender/musica">← Escolher outro canto</a></p>
    ${botoesCurso(curso)}
    <h1>${esc(m.nome)}</h1>
    <p class="suave">${unicos.length} ${unicos.length === 1 ? 'acorde' : 'acordes'}${tom ? ` · tom ${esc(tom)}` : ''}</p>
    ${facil ? `<p class="pequeno">${usaFacil ? `Mostrando no tom <b>${esc(tom)}</b>, com acordes mais fáceis (o original é ${esc(tomOriginal)}).` : 'Mostrando no tom original.'}
      <button type="button" class="btn peq" id="am-tom">${usaFacil ? 'Usar o tom original' : 'Usar o tom mais fácil'}</button></p>` : ''}
    ${unicos.length ? `
    <p><a class="btn primario" href="${linkJunto}">${IC_PLAY}Tocar junto: o canto todo, com a letra</a></p>
    ${passo(1, `<p>Ouça e cante antes de tocar: saber onde a melodia vai ajuda a sentir a hora de cada troca.</p>
      <p><a class="btn" href="${linkCanto}">Abrir o canto</a></p>
      <p class="pequeno suave">${m.musicxml || m.partituraEditor ? 'Neste canto há melodia: no menu Mais, toque em “Escutar melodia”.' : 'No canto, procure os links de áudio ou vídeo, se houver.'}${s ? ` Lá, mude o tom para ${esc(tom)}.` : ''}</p>`)}
    ${passo(2, `<p>Monte cada um, ouça e teste no seu instrumento.</p><div class="am-acordes">${unicos.map(a => `<div class="am-acorde"><b>${esc(a)}</b> <span class="am-ok"></span>${desenho(a)}
      <div class="barra">${botaoSom(notasDe(a, curso), `${IC_PLAY}Ouvir`, 'junto', curso)}<button type="button" class="btn peq" data-testar="${esc(a)}"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Testar</button></div>
      <div class="ap-teste" aria-live="polite"></div></div>`).join('')}</div>`)}
    ${passo(3, pares.length ? `<p>Estas são as trocas que mais aparecem no canto. Alterne entre os dois por 30 segundos e toque no botão a cada troca limpa.</p>
      ${pares.map(([a, b]) => `<div class="am-troca" data-par="${esc(a)}>${esc(b)}"><b>${esc(a)} ⇄ ${esc(b)}</b>
        <span class="pequeno suave am-melhor">${reg.trocas[`${a}>${b}`] ? `melhor: ${reg.trocas[`${a}>${b}`]}` : ''}</span><br>
        <button type="button" class="btn peq" data-cronometro>Começar 30 s</button> <span class="am-visor" aria-live="polite"></span></div>`).join('')}
      <p class="pequeno suave">Meta: 20 trocas em 30 segundos.</p>` : '<p>Este canto tem um acorde só: não há trocas para treinar.</p>')}
    ${passo(4, `<p>Toque junto, um compasso para cada acorde. Comece devagar e aumente a velocidade.</p>${htmlLevada('canto', ritmoDaMusica(seq, curso))}
      <p class="pequeno suave">É um treino com os primeiros acordes do canto. Na música de verdade, alguns duram mais ou menos: siga a letra.</p>`)}
    ${passo(5, `<p>Agora o canto inteiro. No <b>Tocar junto</b> o app marca o acorde na letra, no tempo, ou espera você acertar cada um. Não pare quando errar: volte no próximo acorde.</p>
      <div class="barra"><a class="btn primario" href="${linkJunto}">Tocar junto</a><a class="btn" href="${linkCanto}">Só a cifra</a></div>`)}` : '<p class="vazio">Não encontrei acordes na cifra deste canto.</p>'}`;

  const redesenhar = () => { const y = window.scrollY; api.pararTudo(); telaCanto(tela, m, api); window.scrollTo(0, y); };
  tela.querySelectorAll('[data-curso]').forEach(b => b.onclick = () => { api.trocarCurso(b.dataset.curso); redesenhar(); });
  const bTom = tela.querySelector('#am-tom');
  if (bTom) bTom.onclick = () => { reg.tomOriginal = usaFacil; salvarPrefs(); redesenhar(); };
  tela.querySelectorAll('[data-som]').forEach(b => b.onclick = () => tocarAcorde(b.dataset.som.split(',').map(Number), b.dataset.inst, 'junto'));
  tela.querySelectorAll('[data-testar]').forEach(b => b.onclick = () => {
    const nome = b.dataset.testar, box = b.closest('.am-acorde'), saida = box.querySelector('.ap-teste');
    const ok = () => { box.querySelector('.am-ok').textContent = '✓'; };
    if (curso === 'teclado') api.testarTeclas(nome, analisarAcorde(nome).baixo, saida, ok);
    else api.testarViolao(nome, saida, ok);
  });
  tela.querySelectorAll('[data-fiz]').forEach(b => b.onclick = () => {
    const n = b.dataset.fiz, sec = b.closest('.am-passo');
    reg.feitos[n] = !reg.feitos[n]; salvarPrefs();
    if (reg.feitos[n]) registrar(`passo:${m.chave}:${n}`, 10, { umaVez: true });
    sec.classList.toggle('feito', reg.feitos[n]); sec.querySelector('.ap-selo').textContent = reg.feitos[n] ? '✓' : '';
    b.textContent = reg.feitos[n] ? 'Feito' : 'Marcar como feito'; b.classList.toggle('primario', !reg.feitos[n]);
  });
  tela.querySelectorAll('[data-cronometro]').forEach(b => b.onclick = () => cronometro(b, reg));
  if (unicos.length) ligarLevadas(tela, { canto: ritmoDaMusica(seq, curso) });
}

// 30 segundos: cada toque no botão grande é uma troca
function cronometro(botao, reg) {
  pararMusica();
  const box = botao.closest('.am-troca'), visor = box.querySelector('.am-visor'), par = box.dataset.par;
  document.querySelectorAll('.am-visor').forEach(v => { v.innerHTML = ''; });
  const fim = Date.now() + 30000;
  let n = 0;
  visor.innerHTML = '<button type="button" class="btn primario am-contar">Troquei (0)</button> <span class="am-resta">30 s</span>';
  const contar = visor.querySelector('.am-contar'), resta = visor.querySelector('.am-resta');
  contar.onclick = () => { contar.textContent = `Troquei (${++n})`; };
  relogio = setInterval(() => {
    if (!box.isConnected) return pararMusica();
    const s = Math.ceil((fim - Date.now()) / 1000);
    if (s > 0) { resta.textContent = `${s} s`; return; }
    pararMusica();
    if (n > (reg.trocas[par] || 0)) { reg.trocas[par] = n; salvarPrefs(); box.querySelector('.am-melhor').textContent = `melhor: ${n}`; }
    visor.innerHTML = `<b>${n} ${n === 1 ? 'troca' : 'trocas'}.</b> ${n >= 20 ? 'Meta batida!' : 'Repita até chegar a 20.'}`;
  }, 200);
}
