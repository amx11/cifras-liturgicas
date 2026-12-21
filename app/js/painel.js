// Painel à esquerda: a missa em montagem, sempre visível enquanto se escolhem os cantos
import { estado, musica, versoes, rotuloVersao } from './dados.js';
import { esc, aviso, modal, COR_TEMPO, nomeTempo } from './ui.js';
import { missaAtiva, definirAtiva, foco, definirFoco, removerCanto, novaMissa, personalizarItem, listaVersoes, salvarMissa, moverCanto, moverCantoPara, podeReceberCanto, vizinhoParaMover } from './missas.js';
import { exportarMissa } from './exportar.js';

const painel = () => document.getElementById('painel-missa');
// Canto em movimento: a pessoa segura o canto no painel e ele ganha as setas para mudar de parte ({ id da missa, posição })
let movendo = null;
const SEGURAR_MS = 450;

export function renderPainel() {
  const el = painel();
  if (!el) return;
  const x = missaAtiva();
  if (movendo && (movendo.id !== x?.id || !musica(x.itens[movendo.i]?.chave))) movendo = null;
  const missas = estado.missas.filter(m => !m.arquivada).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const seletor = `<select id="pn-troca" aria-label="Missa em montagem">
      ${x ? '' : '<option value="">Escolha uma missa…</option>'}
      ${missas.map(m => `<option value="${esc(m.id)}" ${x?.id === m.id ? 'selected' : ''}>${esc(m.titulo)}${m.data ? ' — ' + new Date(m.data + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : ''}</option>`).join('')}
      <option value="__nova">Nova missa…</option></select>`;
  atualizarBotao(x);

  if (!x) {
    el.innerHTML = `<div class="pn-cab"><b>Missa</b><button class="pn-fechar" data-pn="fechar" aria-label="Fechar painel"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></div>
      ${missas.length ? seletor : ''}
      <p class="pequeno suave">Crie uma missa: o tempo litúrgico vem da data e a lista de cantos já fica filtrada. Depois é só tocar no <b>+</b> de cada canto.</p>
      <button class="btn primario" data-pn="nova" style="width:100%">Nova missa</button>`;
    return;
  }
  const feitos = x.itens.filter(it => it.chave && musica(it.chave)).length;
  el.innerHTML = `
    <div class="pn-cab"><b>Missa</b><button class="pn-fechar" data-pn="fechar" aria-label="Fechar painel"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></div>
    ${seletor}
    <div class="pn-info">
      ${x.data ? `<span>${esc(new Date(x.data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }))}</span>` : ''}
      ${x.tempo ? `<span class="selo tempo" style="--cor:${COR_TEMPO[x.tempo]}">${esc(nomeTempo(x.tempo))}</span>` : ''}
      ${x.ano ? `<span class="selo">${esc(estado.taxonomia.anos[x.ano] || '')}</span>` : ''}
      <span class="suave">${feitos}/${x.itens.length}</span>
    </div>
    <p class="pequeno suave pn-dica">${movendo ? `Levando <b>${esc(musica(x.itens[movendo.i].chave).nome)}</b>: toque na parte de destino, ou use as setas.`
      : foco.idx != null && x.itens[foco.idx] ? `Escolhendo: <b>${esc(x.itens[foco.idx].rotulo)}</b>. Toque no <b>+</b> de um canto.` : 'Toque numa parte para ver só os cantos dela. Segure um canto para mudá-lo de parte.'}</p>
    <ol class="pn-lista${movendo ? ' escolhendo-destino' : ''}">
      ${x.itens.map((it, i) => {
        const m = it.chave && musica(it.chave);
        const tom = m ? (it.tom || estado.tons[m.chave] || m.tom || '') : '';
        const nv = m ? versoes(m).length : 0;
        const reza = it.modo === 'rezada';
        if (movendo?.i === i) return `<li class="pn-slot movendo" data-i="${i}">
          <div class="pn-linha"><span class="pn-parte">${esc(it.rotulo || 'Canto')}</span><span class="pn-nome">${esc(m.nome)}</span></div>
          <div class="pn-acoes">
            <button class="btn peq" data-pn="cima" title="Levar para a parte de cima" aria-label="Levar ${esc(m.nome)} para a parte de cima" ${vizinhoParaMover(x, i, -1) == null ? 'disabled' : ''}><svg class="ic" aria-hidden="true"><use href="#i-cima"/></svg></button>
            <button class="btn peq" data-pn="baixo" title="Levar para a parte de baixo" aria-label="Levar ${esc(m.nome)} para a parte de baixo" ${vizinhoParaMover(x, i, 1) == null ? 'disabled' : ''}><svg class="ic" aria-hidden="true"><use href="#i-baixo"/></svg></button>
            <button class="btn peq primario" data-pn="pronto">Pronto</button>
          </div>
        </li>`;
        return `<li class="pn-slot${foco.idx === i ? ' foco' : ''}${m && !reza ? ' com-canto' : ' vazio'}${reza ? ' rezada' : ''}${movendo && podeReceberCanto(it) ? ' destino' : ''}" data-i="${i}"${movendo && podeReceberCanto(it) ? ` title="Levar o canto para ${esc(it.rotulo || 'esta parte')}"` : ''}>
          <div class="pn-linha" data-pn="foco" role="button" tabindex="0" title="${foco.idx === i ? 'Parar de filtrar por esta parte' : 'Mostrar só os cantos desta parte'}">
            <span class="pn-parte">${esc(it.rotulo || 'Canto')}</span>
            ${reza ? '<span class="pn-nome suave">rezada</span>' : m ? `<a class="pn-nome" href="#/musica/${esc(m.chave)}">${esc(m.nome)}</a>` : '<span class="pn-nome suave">— escolher —</span>'}
            ${m && (nv > 1 || m.personalizada) ? `<span class="pn-versao">${esc(rotuloVersao(m).titulo)}</span>` : ''}
          </div>
          ${m && !reza ? `<div class="pn-acoes">
            ${tom ? `<span class="tom">${esc(tom)}${estado.capos[m.chave] ? ` <span class="selo" title="Capotraste na ${estado.capos[m.chave]}ª casa, como você tocou da última vez">capo ${estado.capos[m.chave]}</span>` : ''}</span>` : ''}
            ${nv > 1 ? '<button class="btn peq" data-pn="versao" title="Escolher outra versão (melodia)"><svg class="ic" aria-hidden="true"><use href="#i-notas"/></svg></button>' : ''}
            <button class="btn peq" data-pn="pers" title="Personalizar a cifra ou a letra"><svg class="ic" aria-hidden="true"><use href="#i-lapis"/></svg></button>
            <button class="btn peq" data-pn="tirar" title="Tirar o canto desta parte"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button>
          </div>` : ''}
        </li>`;
      }).join('')}
    </ol>
    <div class="pn-botoes">
      <a class="btn primario" href="#/tocar/${esc(x.id)}/0"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>Tocar</a>
      <button class="btn" data-pn="pdf">PDF</button>
      <a class="btn" href="#/missa/${esc(x.id)}">Montar</a>
    </div>`;
}

function atualizarBotao(x) {
  const b = document.getElementById('fab-missa');
  if (!b) return;
  const feitos = x ? x.itens.filter(it => it.chave && musica(it.chave)).length : 0;
  // botão da missa fica no topo: nome curto da missa + quantos cantos já estão escolhidos
  b.innerHTML = x ? `<svg class="ic" aria-hidden="true"><use href="#i-mais"/></svg><span class="tm-nome">${esc(x.titulo || 'Missa')}</span><b>${feitos}/${x.itens.length}</b>` : '<svg class="ic" aria-hidden="true"><use href="#i-mais"/></svg><span class="tm-nome">Missa</span>';
  b.title = x ? `Missa em montagem: ${x.titulo || ''} (${feitos} de ${x.itens.length} cantos)` : 'Missa em montagem';
  b.setAttribute('aria-label', b.title);
}

export function abrirPainel(abrir = true) {
  document.body.classList.toggle('painel-aberto', abrir);
  if (!abrir && movendo) { movendo = null; renderPainel(); }
}

function mover(x, i, dir) {
  const j = moverCanto(x, i, dir);          // salva e redesenha o painel (missa-mudou)
  if (j == null) return;
  movendo = { id: x.id, i: j };
  renderPainel();
  aviso(`“${musica(x.itens[j].chave).nome}” agora em ${x.itens[j].rotulo || 'Canto'}`);
  painel().querySelector('.pn-slot.movendo')?.scrollIntoView({ block: 'nearest' });
  painel().querySelector(`.pn-slot.movendo [data-pn="${dir < 0 ? 'cima' : 'baixo'}"]:not(:disabled), .pn-slot.movendo [data-pn="pronto"]`)?.focus({ preventScroll: true });
}

export function iniciarPainel() {
  const el = painel();
  el.addEventListener('change', e => {
    if (e.target.id !== 'pn-troca') return;
    if (e.target.value === '__nova') { renderPainel(); novaMissa(); return; }
    definirAtiva(e.target.value);
  });
  // Segurar um canto (dedo ou mouse parado por um instante) liga as setas para mudá-lo de parte
  let toque = null, engolir = false;
  const soltar = () => { if (toque) { clearTimeout(toque.t); toque = null; } };
  el.addEventListener('pointerdown', e => {
    soltar(); engolir = false;
    const slot = e.target.closest('.pn-slot.com-canto');
    if (!slot || e.button > 0 || e.target.closest('button, select')) return;
    const x = missaAtiva(); if (!x) return;
    toque = { x: e.clientX, y: e.clientY, t: setTimeout(() => {
      toque = null; engolir = true;            // o toque que ligou as setas não conta como clique na parte
      movendo = { id: x.id, i: +slot.dataset.i };
      try { navigator.vibrate?.(12); } catch { /* sem vibração */ }
      renderPainel();
    }, SEGURAR_MS) };
  });
  el.addEventListener('pointermove', e => { if (toque && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 10) soltar(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, soltar);
  // o clique a engolir vem logo depois de soltar; passado esse instante, os toques e o teclado voltam a valer
  for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { if (engolir) setTimeout(() => { engolir = false; }, 350); });
  el.addEventListener('scroll', soltar, { passive: true });
  el.addEventListener('contextmenu', e => { if (e.target.closest('.pn-slot') && (toque || engolir || movendo)) e.preventDefault(); });
  el.addEventListener('click', e => { if (engolir) { engolir = false; e.preventDefault(); e.stopPropagation(); } }, true);
  el.addEventListener('click', e => {
    const alvo = e.target.closest('[data-pn]');
    if (movendo && !e.target.closest('.pn-slot.movendo')) {
      // canto em movimento: tocar em outra parte leva o canto para lá; tocar fora das partes só termina
      const destino = e.target.closest('.pn-slot.destino'), x = missaAtiva(), de = movendo.i;
      movendo = null;
      e.preventDefault();
      const j = destino && x ? moverCantoPara(x, de, +destino.dataset.i) : null;     // salva e redesenha (missa-mudou)
      if (j != null) {
        aviso(`“${musica(x.itens[j].chave).nome}” agora em ${x.itens[j].rotulo || 'Canto'}`);
        painel().querySelector(`.pn-slot[data-i="${j}"]`)?.scrollIntoView({ block: 'nearest' });
      } else renderPainel();
      if (destino || !alvo || alvo.dataset.pn === 'foco') return;
    }
    if (!alvo || e.target.closest('a.pn-nome')) return;
    const acao = alvo.dataset.pn;
    if (acao === 'fechar') return abrirPainel(false);
    if (acao === 'nova') return novaMissa();
    const x = missaAtiva(); if (!x) return;
    if (acao === 'pdf') return exportarMissa(x);
    const i = +alvo.closest('[data-i]')?.dataset.i;
    if (Number.isNaN(i)) return;
    if (acao === 'pronto') { movendo = null; return renderPainel(); }
    if (acao === 'cima' || acao === 'baixo') return mover(x, i, acao === 'cima' ? -1 : 1);
    if (acao === 'foco') {
      definirFoco(foco.idx === i ? null : i); renderPainel();
      if (window.innerWidth < 1000) abrirPainel(false);
      if (location.hash !== '#/musicas') location.hash = '#/musicas';
      return;
    }
    if (acao === 'tirar') return removerCanto(x, i);
    if (acao === 'pers') { abrirPainel(false); return personalizarItem(x, i); }
    if (acao === 'versao') {
      const it = x.itens[i], m = musica(it.chave);
      const { el: md, fechar } = modal(`<div class="barra" style="justify-content:space-between;margin-top:0"><b>${esc(m.nome)}: qual versão?</b><button class="btn peq" data-fechar>Fechar</button></div><div id="v"></div>`);
      listaVersoes(md.querySelector('#v'), m, ch => { it.chave = ch; it.tom = estado.tons[ch] || null; fechar(); salvarMissa(); });
    }
  });
  el.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pn="foco"]')) { e.preventDefault(); e.target.click(); }
    // teclado: Alt + seta muda o canto de parte; Esc termina
    const slot = e.target.closest?.('.pn-slot'), x = missaAtiva();
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && slot && x?.itens[+slot.dataset.i]?.chave) { e.preventDefault(); mover(x, +slot.dataset.i, e.key === 'ArrowUp' ? -1 : 1); }
    if (e.key === 'Escape' && movendo) { movendo = null; renderPainel(); }
  });
  // nas telas com o painel (músicas, cifra) abre o painel; nas outras vai para a missa
  document.getElementById('fab-missa').onclick = () => {
    if (document.body.classList.contains('com-painel')) return abrirPainel(!document.body.classList.contains('painel-aberto'));
    const x = missaAtiva();
    location.hash = x ? `#/missa/${x.id}` : '#/missas';
  };
  document.getElementById('painel-fundo').onclick = () => abrirPainel(false);
  window.addEventListener('missa-mudou', renderPainel);
  window.addEventListener('foco-mudou', renderPainel);
  window.addEventListener('capos-mudou', renderPainel);
  renderPainel();
}
