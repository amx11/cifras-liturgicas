// Utilidades de interface compartilhadas pelas telas
import { estado, salvarPrefs, versoes, ehFavorita, alternarFavorita } from './dados.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ordem e cores dos tempos litúrgicos (ids do site da arquidiocese)
export const ORDEM_TEMPOS = [1, 4, 5, 2, 6, 3, 7];
export const COR_TEMPO = { 1: 'var(--t-advento)', 4: 'var(--t-natal)', 5: 'var(--t-comum)', 2: 'var(--t-quaresma)',
  6: 'var(--t-semana)', 3: 'var(--t-pascal)', 7: 'var(--t-festas)' };
// ordem da missa (roteiro com cada momento separado); 19 = respostas da assembleia em geral
export const ORDEM_PARTES = [4, 21, 22, 19, 5, 1, 26, 6, 27, 3, 28, 29, 10, 20, 30, 2, 31, 23, 32, 24, 33, 34, 15, 16, 25, 90, 18];

export const nomeTempo = id => estado.taxonomia.tempos[id] || '';
export const nomeParte = id => estado.taxonomia.partes[id] || '';

let temporizador;
export function aviso(texto, ms = 2600) {
  const el = document.getElementById('aviso');
  el.textContent = texto;
  el.classList.remove('com-desfazer');
  el.classList.add('visivel');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove('visivel'), ms);
}

// Aviso com o botão "Desfazer" (uns 7 s): usado depois de excluir ou remover algo
export function avisoDesfazer(texto, aoDesfazer, ms = 7000) {
  aviso(texto, ms);
  const el = document.getElementById('aviso');
  el.classList.add('com-desfazer');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'aviso-desfazer'; b.textContent = 'Desfazer';
  b.onclick = () => { clearTimeout(temporizador); el.classList.remove('visivel', 'com-desfazer'); aoDesfazer(); };
  el.append(' ', b);
}

// Janela sobreposta; devolve { el, fechar }
export function modal(html, { aoFechar } = {}) {
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); aoFechar?.(); };
  const tecla = e => { if (e.key === 'Escape') fechar(); };
  fundo.addEventListener('click', e => { if (e.target === fundo || e.target.closest('[data-fechar]')) fechar(); });
  document.addEventListener('keydown', tecla);
  document.body.append(fundo);
  fundo.querySelector('input, select, textarea, button')?.focus();
  return { el: fundo.querySelector('.modal'), fechar };
}

export function confirmar(texto, rotulo = 'Confirmar') {
  return new Promise(ok => {
    const { el, fechar } = modal(`<p>${esc(texto)}</p><div class="barra" style="justify-content:flex-end">
      <button class="btn" data-fechar>Cancelar</button><button class="btn primario perigo-sim">${esc(rotulo)}</button></div>`,
    { aoFechar: () => ok(false) });
    el.querySelector('.perigo-sim').onclick = () => { ok(true); fechar(); };
  });
}

export function selosTempos(m) {
  return (m.tempos || []).slice().sort((a, b) => ORDEM_TEMPOS.indexOf(a) - ORDEM_TEMPOS.indexOf(b))
    .map(t => `<span class="selo tempo" style="--cor:${COR_TEMPO[t]}">${esc(nomeTempo(t))}</span>`).join('');
}

export function itemMusica(m, { href = `#/musica/${m.chave}`, tom, extra = '', mostrarVersoes = true, seloFavorita = true, acoes = '', larguraAcoes = 64 } = {}) {
  const t = tom ?? estado.tons[m.chave] ?? m.tom;
  const item = `<a class="item" href="${href}" data-chave="${esc(m.chave)}">
    <span class="tom">${esc(t || '—')}</span>
    <span class="info"><span class="nome">${m.num ? `<span class="num">${m.num}</span> ` : ''}${esc(m.nome)}</span>
      ${m.complemento ? `<div class="comp">${esc(m.complemento)}</div>` : ''}
      <div class="selos">${seloFavorita && versoes(m).some(v => ehFavorita(v.chave)) ? '<span class="selo favorita">favorita</span>' : ''}${selosTempos(m)}${m.origem === 'minha' ? '<span class="selo">minha</span>' : ''}${m.origem === 'pasta' ? '<span class="selo" title="Pasta de Cantos — versão simplificada">simplificada</span>' : ''}${m.origem === 'adicionada' ? `<span class="selo" title="${esc(m.complemento || '')}">${m.regioes?.length ? esc(m.regioes.join(' · ')) : 'adicionada'}</span>` : ''}${m.origem === 'canal' ? `<span class="selo" title="Cifra de canal do YouTube">${esc((m.complemento || '').split(' · ')[0])}</span>` : ''}${mostrarVersoes && m.totalVersoes > 1 ? `<span class="selo versoes">${m.totalVersoes} versões</span>` : ''}${m.ocr ? (m.ocr.revisar ? '<span class="selo revisar" title="Convertida do PDF escaneado; há acordes a conferir">revisar</span>' : `<span class="selo" title="Convertida do PDF escaneado">${m.ocr.revisada ? 'revisada' : 'OCR'}</span>`) : ''}${m.daPartitura ? (m.daPartitura.revisar ? '<span class="selo revisar" title="Montada a partir da partitura; há pontos a conferir">revisar</span>' : '<span class="selo" title="Cifra montada a partir da partitura">da partitura</span>') : ''}${!m.chordpro ? (m.pdfImagem ? '<span class="selo" title="Cifra em imagem (PDF escaneado): não transpõe">escaneada</span>' : m.fonteNome ? '<span class="selo" title="A letra e a cifra não ficam no acervo: abrem no hinário de origem">no hinário</span>' : '<span class="selo">sem cifra</span>') : !m.temCifra ? '<span class="selo">só letra</span>' : ''}</div>
    </span>${extra}</a>`;
  return acoes ? `<div class="desliza desliza-esq" data-largura="${larguraAcoes}">${item}${acoes}</div>` : item;
}

// Agrupa por inicial (ordem alfabética), ignorando acentos
export function listaAlfabetica(musicas, opcoes) {
  if (!musicas.length) return '<p class="vazio">Nenhuma música encontrada.</p>';
  const grupos = new Map();
  for (const m of musicas) {
    const l = (m.nome.normalize('NFD')[0] || '#').toUpperCase();
    const k = /[A-Z]/.test(l) ? l : '#';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(m);
  }
  return [...grupos].map(([l, ms]) => `<div class="letra-grupo">${l}</div><div>${ms.map(m => itemMusica(m, opcoes?.(m))).join('')}</div>`).join('');
}

// A mesma lista em pedaços, para a tela aparecer logo: o primeiro com `primeiro` músicas, os outros com 120.
// Os itens só são montados quando o pedaço é pedido.
export function* listaEmPedacos(musicas, opcoes, primeiro = 60) {
  if (!musicas.length) { yield listaAlfabetica(musicas, opcoes); return; }
  const grupos = new Map();
  for (const m of musicas) {
    const l = (m.nome.normalize('NFD')[0] || '#').toUpperCase();
    const k = /[A-Z]/.test(l) ? l : '#';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(m);
  }
  let html = '', n = 0, limite = primeiro;
  for (const [l, ms] of grupos) for (let i = 0; i < ms.length;) {
    const parte = ms.slice(i, i + limite - n);
    html += (i ? '' : `<div class="letra-grupo">${l}</div>`) + `<div>${parte.map(m => itemMusica(m, opcoes?.(m))).join('')}</div>`;
    i += parte.length; n += parte.length;
    if (n >= limite) { yield html; html = ''; n = 0; limite = 120; }
  }
  if (html) yield html;
}

// Favoritas na escolha de um canto: primeiro as que servem ao filtro (rotulo = parte/tempo), depois as outras
export function listaFavoritas({ combinam, outras, total }, opcoes, { rotulo = '', termo = '' } = {}) {
  if (!total) return termo ? '<p class="vazio">Nenhuma favorita com essas palavras.</p>'
    : '<p class="vazio">Nenhuma música favorita ainda. Abra uma música e toque no coração ao lado do nome.</p>';
  const itens = l => l.map(m => itemMusica(m, { ...opcoes?.(m), seloFavorita: false })).join('');
  if (!rotulo) return `<div>${itens(combinam)}${itens(outras)}</div>`;
  return (combinam.length ? `<div class="letra-grupo">${esc(rotulo)}</div><div>${itens(combinam)}</div>`
    : `<p class="pequeno suave">Nenhuma favorita em ${esc(rotulo)}.</p>`)
    + (outras.length ? `<div class="letra-grupo">Outras favoritas</div><div>${itens(outras)}</div>` : '');
}

// Coração da música (tela da música e modo Tocar): marca e desmarca como favorita
const rotuloFavorita = sim => (sim ? 'Tirar das favoritas' : 'Marcar como favorita');
export function botaoFavorita(chave) {
  const sim = ehFavorita(chave);
  return `<button type="button" class="fav nao-imprimir" data-favorita="${esc(chave)}" aria-pressed="${sim}" aria-label="${rotuloFavorita(sim)}" title="${rotuloFavorita(sim)}"><svg class="ic" aria-hidden="true"><use href="#i-coracao"/></svg></button>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-favorita]');
  if (!b) return;
  e.preventDefault();
  const sim = alternarFavorita(b.dataset.favorita);
  document.querySelectorAll('[data-favorita]').forEach(x => {
    if (x.dataset.favorita !== b.dataset.favorita) return;
    x.setAttribute('aria-pressed', sim); x.setAttribute('aria-label', rotuloFavorita(sim)); x.title = rotuloFavorita(sim);
  });
  aviso(sim ? 'Marcada como favorita' : 'Tirada das favoritas');
});

export function baixarArquivo(nome, conteudo, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function salvarPrefsFonte() {
  salvarPrefs();
  document.documentElement.style.setProperty('--fonte-cifra', estado.prefs.fonte + 'px');
}

// Navega para uma rota; se já estiver nela, força o redesenho (o navegador não dispara hashchange)
export function irPara(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}
