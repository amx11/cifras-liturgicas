// Editor de partituras. Fluxo: 1) escrever a MELODIA nota por nota (piano na tela ou teclado do computador);
// 2) colar a LETRA de cada estrofe (pode ter acordes como na cifra: "[G]Louvai o Se[C]nhor") — o app separa as
// sílabas e põe uma em cada nota; 3) ajustar: nota que só continua a sílaba anterior (melisma) ou que leva duas
// sílabas (elisão). Toca a melodia, mostra como fica no violão/teclado/órgão, salva como música própria (a cifra é
// gerada da partitura) e exporta MusicXML.
// Teclado do computador: A–G escreve a nota (na oitava mais perto da anterior) · 2 3 4 5 6 = semicolcheia…semibreve
// · . ponto · 0 pausa · L ligadura · ↑ ↓ meio tom (Ctrl: oitava) · ← → anda · Backspace apaga · Espaço toca.
import { musica, salvarMinha, buscar, estado } from './dados.js';
import { esc, aviso, baixarArquivo, modal } from './ui.js';
import { novoModelo, modeloParaMusicXML, aplicarLetras, silabasDoTexto, linhaDoTempo, lerAltura, alturaTexto, tomDoModelo, TONS_EDITOR, alteracaoDaArmadura } from './partitura-modelo.js';
import { toolkit, desenharPartitura } from './partitura-viva.js';
import { musicxmlParaChordPro } from './musicxml.js';

const COMPASSOS = [[4, 4], [3, 4], [2, 4], [2, 2], [6, 8], [3, 8], [12, 8]];
const FIGURAS = [['w', 'Semibreve', '6'], ['h', 'Mínima', '5'], ['q', 'Semínima', '4'], ['e', 'Colcheia', '3'], ['s', 'Semicolcheia', '2']];
const NOMES_NOTA = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
const PC_SUST = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PC_BEM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const INSTRUMENTOS_PARTITURA = [['canto', 'Canto'], ['violao', 'Violão'], ['teclado', 'Teclado / piano'], ['orgao', 'Órgão'], ['flauta', 'Flauta']];

// Exemplo pronto (melodia e letra feitas para o exemplo, a partir do Salmo 116/117): mostra a melodia, a letra
// encaixada sozinha com os acordes da cifra, uma nota em melisma ("vos" em duas notas) e duas estrofes.
const n = (a, d, o = {}) => ({ a, d, p: 0, s: [], h: [], ...o });
export const EXEMPLO = {
  v: 1, titulo: 'Louvai o Senhor (exemplo)', fifths: 1, modo: 'major', compasso: [4, 4], clave: 'G', andamento: 84, estrofes: 2,
  letras: ['[G]Louvai o Senhor, [C]todos os [D]povos, [G]cantai ao Se[Em]nhor com a[Am]le[D]gri[G]a.',
    'Pois é forte o seu amor por nós, sua verdade é para sempre.'],
  eventos: [n('D4', 'q'), n('G4', 'q'), n('G4', 'q'), n('A4', 'q'),
    n('B4', 'h'), n('C5', 'q'), n('C5', 'q'),
    n('G4', 'q'), n('A4', 'q'), n('A4', 'q'), n('F#4', 'q', { mel: true }),
    n('G4', 'q'), n('B4', 'q'), n('B4', 'q'), n('A4', 'q'),
    n('G4', 'h'), n('E4', 'q'), n('F#4', 'q'),
    n('A4', 'h'), n('F#4', 'h'),
    n('G4', 'w')],
};

// desenho pequeno de cada figura (botões)
function iconeFigura(d) {
  const cabeca = d === 'w' || d === 'h' ? '<ellipse cx="9" cy="19" rx="5.2" ry="3.8" fill="none" stroke="currentColor" stroke-width="1.8" transform="rotate(-20 9 19)"/>'
    : '<ellipse cx="9" cy="19" rx="5.2" ry="3.8" fill="currentColor" transform="rotate(-20 9 19)"/>';
  const haste = d === 'w' ? '' : '<line x1="13.6" y1="18" x2="13.6" y2="3" stroke="currentColor" stroke-width="1.6"/>';
  const band = y => `<path d="M13.6 ${y} q6 4 3.5 10" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
  return `<svg viewBox="0 0 24 26" width="20" height="22" aria-hidden="true">${cabeca}${haste}${d === 'e' || d === 's' ? band(3) : ''}${d === 's' ? band(8) : ''}</svg>`;
}

const chaveRascunho = chave => 'cl.rascunhoPartitura.' + (chave || 'nova');
const lerRascunho = chave => { try { return JSON.parse(localStorage.getItem(chaveRascunho(chave))); } catch { return null; } };
const gravarRascunho = (chave, md) => { try { localStorage.setItem(chaveRascunho(chave), JSON.stringify(md)); } catch { /* sem espaço */ } };
const apagarRascunho = chave => { try { localStorage.removeItem(chaveRascunho(chave)); } catch { /* nada */ } };

// grafia de uma altura MIDI no tom: nota da escala com o nome da escala; fora dela, # (tom com sustenidos) ou b
export function grafar(midi, fifths) {
  const pc = ((midi % 12) + 12) % 12, oitava = Math.floor(midi / 12) - 1;
  for (const nome of [PC_SUST[pc], PC_BEM[pc]]) {
    const passo = nome[0], alt = nome.length > 1 ? (nome[1] === '#' ? 1 : -1) : 0;
    if (alteracaoDaArmadura(fifths, passo) === alt) return alturaTexto(passo, alt, oitava);
  }
  if (fifths >= 6 && pc === 5) return alturaTexto('E', 1, oitava);       // Mi sustenido
  if (fifths >= 7 && pc === 0) return alturaTexto('B', 1, oitava - 1);   // Si sustenido
  const nome = (fifths < 0 ? PC_BEM : PC_SUST)[pc];
  return alturaTexto(nome[0], nome.length > 1 ? (nome[1] === '#' ? 1 : -1) : 0, oitava);
}

let audio = null;
function somNota(midi, inicio = 0, dur = 0.35) {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  const t0 = audio.currentTime + inicio, o = audio.createOscillator(), g = audio.createGain();
  o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.28, t0 + 0.015);
  g.gain.setTargetAtTime(0.18, t0 + 0.05, 0.1); g.gain.setTargetAtTime(0, t0 + Math.max(0.05, dur - 0.04), 0.03);
  o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + dur + 0.2);
  return o;
}

// Parágrafos de uma cifra (para usar a letra e os acordes de uma música do acervo como estrofes)
function paragrafos(chordpro) {
  return (chordpro || '').replace(/\r/g, '').split(/\n\s*\n/).map(p => p.split('\n').map(l => l.trim()).filter(Boolean)
    .filter(l => !/^\(.*\)$/.test(l.replace(/\[[^\]]*\]/g, '').trim()))   // legendas "(† = ...)"
    .join(' ').replace(/^(R\.|\d+\.)\s*/, '').replace(/\s+R\.\s*$/, '').trim()).filter(t => t.replace(/\[[^\]]*\]/g, '').trim());
}

export async function telaEditorPartitura(tela, chave = null, { deMusica = null } = {}) {
  const existente = chave ? musica(chave) : null;
  if (chave && !existente?.partituraEditor) { tela.innerHTML = '<p class="vazio">Partitura não encontrada.</p>'; return; }
  const salvo = existente?.partituraEditor;
  const rascunho = lerRascunho(chave);
  const base = deMusica ? musica(deMusica) : null;
  const md = novoModelo(structuredClone(rascunho || salvo || (base ? { titulo: base.nome } : {})));
  md.letras ||= [];
  let sel = md.eventos.length - 1, escolhida = false, dur = 'q', ponto = 0, oitava = md.clave === 'F' ? 2 : 4, estrofe = 0, tocando = null, pecas = [];
  let instrumentoPrevia = 'canto';
  const voltar = chave ? '#/musica/' + encodeURIComponent(chave) : deMusica ? '#/musica/' + encodeURIComponent(deMusica) : '#/importar';

  tela.innerHTML = `
    <h1>${chave ? 'Editar partitura' : 'Escrever partitura'}</h1>
    ${rascunho && salvo ? '<p class="cartao pequeno">Continuando o rascunho que não foi salvo. <button class="btn peq" id="ed-descartar">Voltar ao que estava salvo</button></p>' : ''}
    <details class="cartao ed-ajuda nao-imprimir" ${md.eventos.length ? '' : 'open'}><summary><b>Como funciona</b></summary>
      <ol class="pequeno">
        <li><b>Melodia:</b> escolha a figura (duração) e toque as notas no piano. Toque numa nota da partitura para corrigir: as figuras, o ponto e ♯ ♭ mudam a nota escolhida.</li>
        <li><b>Letra:</b> escreva ou cole a letra de cada estrofe. O app separa as sílabas e põe uma em cada nota. Pode pôr os acordes como na cifra: <code>[G]Louvai o Se[C]nhor</code> — o acorde vai para a nota da sílaba.</li>
        <li><b>Ajuste:</b> se uma sílaba se estende por mais de uma nota, toque na nota e marque <b>“continua a sílaba”</b>; as sílabas seguintes andam uma nota. Duas sílabas numa nota só: <b>“duas sílabas”</b> (ou escreva <code>que_eu</code>).</li>
        <li><b>Instrumento:</b> em “Ver no instrumento”, veja como a partitura fica no violão, teclado ou órgão. Depois de salvar, a partitura troca de tom junto com a cifra.</li>
      </ol>
      <button class="btn peq" id="ed-exemplo">Abrir um exemplo pronto</button>
    </details>
    <div class="cartao editor-cabecalho nao-imprimir">
      <label class="campo ed-titulo"><span>Título</span><input type="text" id="ed-titulo" value="${esc(md.titulo)}" placeholder="Nome da música"></label>
      <label class="campo"><span>Tom</span><select id="ed-tom">${TONS_EDITOR.map(t => `<option value="${t.fifths}|${t.modo}" ${t.fifths === md.fifths && t.modo === md.modo ? 'selected' : ''}>${t.nome}</option>`).join('')}</select></label>
      <label class="campo"><span>Compasso</span><select id="ed-compasso">${COMPASSOS.map(c => `<option value="${c.join('/')}" ${c.join('/') === md.compasso.join('/') ? 'selected' : ''}>${c.join('/')}</option>`).join('')}</select></label>
      <label class="campo"><span>Clave</span><select id="ed-clave"><option value="G" ${md.clave !== 'F' ? 'selected' : ''}>Sol</option><option value="F" ${md.clave === 'F' ? 'selected' : ''}>Fá</option></select></label>
      <label class="campo"><span>Andamento</span><input type="number" id="ed-andamento" min="30" max="240" value="${md.andamento}"></label>
      <button type="button" class="btn peq" id="ed-escala" title="Leva as notas fora da escala para a nota da escala mais perto">Ajustar à escala</button>
    </div>
    <div id="ed-gravacao" class="nao-imprimir"></div>
    <div class="cartao editor-folha"><h2 class="so-imprimir">${esc(md.titulo)}</h2><div id="ed-svg" class="partitura-viva"></div>
      <p class="pequeno suave nao-imprimir" id="ed-vazio" ${md.eventos.length ? 'hidden' : ''}>Escolha a figura e toque nas teclas do piano para escrever a melodia.</p></div>
    <div class="cartao editor-controles nao-imprimir">
      <div class="barra ed-figuras" role="group" aria-label="Duração">
        ${FIGURAS.map(([d, nome, tecla]) => `<button type="button" class="btn peq" data-dur="${d}" title="${nome} (tecla ${tecla})" aria-label="${nome}">${iconeFigura(d)}</button>`).join('')}
        <button type="button" class="btn peq" data-acao="ponto" title="Ponto de aumento (tecla .)" aria-label="Ponto de aumento">•</button>
        <span class="ed-sep"></span>
        <button type="button" class="btn peq" data-acao="pausa" title="Pausa (tecla 0)">Pausa</button>
        <button type="button" class="btn peq" data-acao="ligar" title="Ligar à próxima nota (tecla L)">Ligar</button>
        <button type="button" class="btn peq" data-acao="baixo" title="Meio tom abaixo (↓)" aria-label="Meio tom abaixo">♭ ↓</button>
        <button type="button" class="btn peq" data-acao="cima" title="Meio tom acima (↑)" aria-label="Meio tom acima">♯ ↑</button>
        <button type="button" class="btn peq perigo" data-acao="apagar" title="Apagar a nota selecionada (Backspace)" aria-label="Apagar nota"><svg class="ic" aria-hidden="true"><use href="#i-apagar"/></svg></button>
        <button type="button" class="btn peq primario" data-acao="tocar" id="ed-tocar"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>Tocar</button>
      </div>
      <div class="ed-piano-linha">
        <button type="button" class="btn peq" data-acao="oitava-" aria-label="Oitava abaixo">−</button>
        <div class="ed-piano" id="ed-piano" role="group" aria-label="Teclado de piano"></div>
        <button type="button" class="btn peq" data-acao="oitava+" aria-label="Oitava acima">+</button>
      </div>
      <p class="pequeno suave" id="ed-sel-info" aria-live="polite"></p>
      <div class="barra ed-nota" role="group" aria-label="Letra e acorde da nota escolhida">
        <button type="button" class="btn peq" data-acao="melisma" title="Esta nota continua a sílaba da nota anterior">⌒ continua a sílaba</button>
        <button type="button" class="btn peq" data-acao="juntar" title="Esta nota leva duas sílabas (elisão)">‿ duas sílabas</button>
        <button type="button" class="btn peq" data-acao="conferida" hidden title="A nota ouvida do áudio está certa">conferida</button>
        <label class="campo ed-acorde"><span>Acorde</span><input type="text" id="ed-acorde" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ex.: G7"></label>
      </div>
    </div>
    <div class="cartao nao-imprimir ed-letras">
      <div class="barra" style="justify-content:space-between;margin:0 0 6px"><b>Letra</b>
        <span class="barra" style="margin:0"><button type="button" class="btn peq" id="ed-da-musica">Pegar a letra de uma música</button></span></div>
      <div class="barra ed-estrofes" role="tablist" aria-label="Estrofe" id="ed-abas"></div>
      <textarea id="ed-letra" rows="4" spellcheck="true" placeholder="Escreva ou cole a letra desta estrofe. Acordes como na cifra: [G]Louvai o Se[C]nhor, todos os [D]povos"></textarea>
      <p class="pequeno" id="ed-letra-info" aria-live="polite"></p>
    </div>
    <div class="cartao nao-imprimir">
      <div class="barra" style="margin:0 0 6px"><b>Ver no instrumento</b>
        <span class="barra instrumentos" role="group" aria-label="Instrumento" style="margin:0">${INSTRUMENTOS_PARTITURA.map(([k, v]) => `<button type="button" class="btn peq${k === 'canto' ? ' primario' : ''}" data-inst="${k}" aria-pressed="${k === 'canto'}">${v}</button>`).join('')}</span></div>
      <div id="ed-previa" class="partitura-viva"><p class="pequeno suave">Escolha um instrumento para ver como a partitura fica para ele.</p></div>
    </div>
    <div class="barra nao-imprimir">
      <button class="btn primario" id="ed-salvar">Salvar</button>
      <button class="btn" id="ed-xml">Baixar MusicXML</button>
      <button class="btn" id="ed-imprimir">Imprimir / PDF</button>
      <a class="btn" href="${voltar}">Voltar</a>
    </div>
    <p class="pequeno suave nao-imprimir">No computador: letras A a G escrevem a nota · 2 3 4 5 6 escolhem a figura (semicolcheia a semibreve) · . ponto · 0 pausa · L ligar · ↑ ↓ meio tom (com Ctrl, oitava) · ← → andam · Backspace apaga · Espaço toca.</p>`;
  const $ = s => tela.querySelector(s);
  const folha = $('#ed-svg');

  // ---- piano: duas oitavas a partir da oitava escolhida
  const desenharPiano = () => {
    const brancas = [0, 2, 4, 5, 7, 9, 11], pretas = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
    let html = '';
    for (let o = 0; o < 2; o++) {
      brancas.forEach((s, i) => { html += `<button type="button" class="tecla branca" style="--i:${o * 7 + i}" data-midi="${12 * (oitava + 1 + o) + s}" aria-label="${NOMES_NOTA['CDEFGAB'[i]]} ${oitava + o}">${i === 0 ? `<span>Dó${oitava + o}</span>` : ''}</button>`; });
      for (const [s, i] of pretas) html += `<button type="button" class="tecla preta" style="--i:${o * 7 + i}" data-midi="${12 * (oitava + 1 + o) + s}" aria-label="${NOMES_NOTA['CDEFGAB'[i]]} sustenido ${oitava + o}"></button>`;
    }
    html += `<button type="button" class="tecla branca" style="--i:14" data-midi="${12 * (oitava + 3)}" aria-label="Dó ${oitava + 2}"><span>Dó${oitava + 2}</span></button>`;
    $('#ed-piano').innerHTML = html;
  };

  // ---- desenho da partitura (sempre a do canto, para escrever; a prévia por instrumento é à parte)
  let pendente = 0;
  const elementos = () => [...folha.querySelectorAll('g.note, g.rest, g.mRest')];
  const marcar = (tocandoIdx = null) => {
    elementos().forEach((el, i) => {
      el.classList.toggle('ed-sel', sel >= 0 && pecas[i] === sel);
      el.classList.toggle('ed-tocando', tocandoIdx != null && pecas[i] === tocandoIdx);
      el.classList.toggle('ed-duvida', !!md.eventos[pecas[i]]?.duvida);   // partitura ouvida do áudio: nota a conferir
    });
  };
  const desenhar = async () => {
    const meu = ++pendente;
    const tk = await toolkit();
    if (meu !== pendente || !document.body.contains(folha)) return;
    const r = modeloParaMusicXML(md);
    pecas = r.pecas;
    const largura = Math.max(320, folha.clientWidth || 600), zoom = largura < 520 ? 36 : 44;
    tk.setOptions({ scale: zoom, pageWidth: Math.round(largura * 100 / zoom), adjustPageHeight: true, breaks: 'auto', header: 'none', footer: 'none',
      pageMarginLeft: 30, pageMarginRight: 30, pageMarginTop: 30, pageMarginBottom: 30, svgViewBox: true, transpose: '' });
    tk.loadData(r.xml);
    const paginas = tk.getPageCount();
    folha.innerHTML = Array.from({ length: paginas }, (_, i) => `<div class="pagina-partitura">${tk.renderToSVG(i + 1)}</div>`).join('');
    $('#ed-vazio').hidden = md.eventos.length > 0;
    marcar();
    infoLetra();
    if (instrumentoPrevia !== 'canto') desenharPrevia();
  };
  const infoLetra = () => {
    const el = $('#ed-letra-info'), texto = (md.letras[estrofe] || '').trim();
    if (!texto) { el.textContent = md.eventos.length ? 'Sem letra nesta estrofe.' : ''; el.className = 'pequeno suave'; return; }
    const r = aplicarLetras(md), total = silabasDoTexto(texto).length, sobra = r.sobras[estrofe] || 0;
    const comNota = total - sobra;
    if (sobra) {
      const restantes = silabasDoTexto(texto).slice(-sobra).map(x => x.s).join(' ');
      el.innerHTML = `${sobra === 1 ? 'Sobrou' : 'Sobraram'} <b>${sobra}</b> ${sobra === 1 ? 'sílaba' : 'sílabas'} sem nota (<i>${esc(restantes)}</i>): escreva mais notas, ou marque “duas sílabas” onde couber.`;
      el.className = 'pequeno aviso-letra';
    } else {
      const livres = estrofe === 0 ? r.semLetra : 0;
      el.textContent = `${comNota} ${comNota === 1 ? 'sílaba encaixada' : 'sílabas encaixadas'} nas notas${livres ? ` · ${livres} ${livres === 1 ? 'nota ficou' : 'notas ficaram'} sem sílaba no fim` : ''}.`;
      el.className = 'pequeno suave';
    }
  };
  const desenharAbas = () => {
    const usadas = md.letras.filter(t => t?.trim()).length;
    const n = Math.min(8, Math.max(1, usadas + 1, estrofe + 1));
    $('#ed-abas').innerHTML = Array.from({ length: n }, (_, k) => `<button type="button" role="tab" class="chip" data-estrofe="${k}" aria-pressed="${k === estrofe}">${k < usadas || k === 0 || k === estrofe ? `Estrofe ${k + 1}` : 'Nova estrofe'}</button>`).join('');
    $('#ed-letra').value = md.letras[estrofe] || '';
  };
  const atualizarCampos = () => {
    const ev = md.eventos[sel], alvo = escolhida ? ev : null;
    const alt = ev && lerAltura(ev.a);
    const sil = ev && aplicarLetras(md).eventos[sel]?.s?.[estrofe];
    $('#ed-sel-info').textContent = !ev ? (md.eventos.length ? 'Nenhuma nota selecionada: a próxima entra no começo.' : '')
      : `Nota ${sel + 1} de ${md.eventos.length} (${alt ? NOMES_NOTA[alt.passo] + (alt.alt > 0 ? '♯' : alt.alt < 0 ? '♭' : '') + alt.oitava : 'pausa'}${sil ? `, sílaba “${sil}”` : ''}). ${ev.duvida ? 'O app ficou em dúvida nesta nota: ouça, corrija ou marque “conferida”. ' : ''}${escolhida ? 'As figuras, o ponto e ♯ ♭ mudam esta nota; o piano escreve a próxima depois dela.' : 'O piano escreve a próxima nota depois dela.'}`;
    if (document.activeElement !== $('#ed-acorde')) $('#ed-acorde').value = ev?.c || '';
    $('#ed-acorde').disabled = !ev?.a;
    tela.querySelector('[data-acao="melisma"]').classList.toggle('primario', !!ev?.mel);
    tela.querySelector('[data-acao="juntar"]').classList.toggle('primario', !!ev?.jun);
    tela.querySelector('[data-acao="melisma"]').disabled = tela.querySelector('[data-acao="juntar"]').disabled = !ev?.a;
    tela.querySelector('[data-acao="conferida"]').hidden = !ev?.duvida;
    tela.querySelectorAll('[data-dur]').forEach(b => b.classList.toggle('primario', b.dataset.dur === (alvo ? alvo.d : dur)));
    tela.querySelector('[data-acao="ponto"]').classList.toggle('primario', !!(alvo ? alvo.p : ponto));
    tela.querySelector('[data-acao="ligar"]').classList.toggle('primario', !!ev?.lig);
  };
  const mudou = () => { gravarRascunho(chave, md); desenhar(); atualizarCampos(); };

  // prévia no instrumento (arranjo gerado da melodia e dos acordes: js/arranjo.js)
  const desenharPrevia = async () => {
    const el = $('#ed-previa');
    if (instrumentoPrevia === 'canto') { el.innerHTML = '<p class="pequeno suave">Escolha um instrumento para ver como a partitura fica para ele.</p>'; return; }
    try {
      const { arranjarMusicXML } = await import('./arranjo.js');
      const xml = arranjarMusicXML(modeloParaMusicXML(md).xml, instrumentoPrevia, { nivel: estado.prefs.nivel || 'medio' });
      await desenharPartitura(el, { xml });
    } catch { el.innerHTML = '<p class="pequeno suave">Não consegui montar a partitura para este instrumento.</p>'; }
  };

  // ---- ações
  const inserir = a => {
    const anterior = md.eventos[sel];
    if (anterior?.lig && anterior.a !== a) anterior.lig = false;
    md.eventos.splice(sel + 1, 0, { a, d: dur, p: ponto, s: [], h: [] });
    sel++;
    escolhida = false;
    if (a) somNota(lerAltura(a).midi);
    mudou();
  };
  const alturaPerto = passo => {   // a nota "passo" na oitava mais perto da nota anterior
    const ref = lerAltura(md.eventos[sel]?.a) || lerAltura([...md.eventos].reverse().find(e => e.a)?.a) || { midi: 12 * (oitava + 1) + 7 };
    let melhor = null;
    for (let o = 1; o <= 7; o++) {
      const a = alturaTexto(passo, alteracaoDaArmadura(md.fifths, passo), o), m = lerAltura(a).midi;
      if (!melhor || Math.abs(m - ref.midi) < Math.abs(melhor.m - ref.midi)) melhor = { a, m };
    }
    return melhor.a;
  };
  const selecionar = i => { sel = i; escolhida = true; marcar(); atualizarCampos(); };
  const mover = d => { const k = Math.min(md.eventos.length - 1, Math.max(-1, sel + d)); if (k !== sel) selecionar(k); };
  // depois de conferir uma nota duvidosa, vai para a próxima (e toca para ouvir)
  const proximaDuvida = () => {
    const k = md.eventos.findIndex((e, i) => i > sel && e.duvida);
    if (k < 0) { aviso('Todas as notas duvidosas foram conferidas'); return; }
    selecionar(k);
    const a = lerAltura(md.eventos[k].a); if (a) somNota(a.midi);
  };
  const transporSel = semi => {
    const ev = md.eventos[sel], alt = ev && lerAltura(ev.a);
    if (!alt) return;
    ev.a = grafar(alt.midi + semi, md.fifths);
    delete ev.duvida;
    somNota(alt.midi + semi);
    mudou();
  };
  const escolherDur = d => { dur = d; const ev = escolhida && md.eventos[sel]; if (ev) { ev.d = d; delete ev.duvida; mudou(); } else atualizarCampos(); };
  const alternarPonto = () => { const ev = escolhida && md.eventos[sel]; if (ev) { ev.p = ev.p ? 0 : 1; delete ev.duvida; mudou(); } else { ponto = ponto ? 0 : 1; atualizarCampos(); } };
  const alternar = campo => { const ev = md.eventos[sel]; if (!ev?.a) return; ev[campo] = !ev[campo]; if (campo === 'mel' && ev.mel) ev.jun = false; if (campo === 'jun' && ev.jun) ev.mel = false; mudou(); };
  const apagar = () => {
    if (sel < 0 || !md.eventos.length) return;
    md.eventos.splice(sel, 1);
    sel = Math.min(sel - 1, md.eventos.length - 1);
    if (sel < 0 && md.eventos.length) sel = 0;
    mudou();
  };
  const parar = () => {
    if (!tocando) return;
    tocando.osc.forEach(o => { try { o.stop(); } catch { /* já parou */ } });
    tocando.timers.forEach(clearTimeout);
    tocando = null;
    const b = $('#ed-tocar'); if (b) b.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>Tocar';
    marcar();
  };
  const tocar = () => {
    if (tocando) { parar(); return; }
    const linha = linhaDoTempo(md);
    if (!linha.length) return;
    let inicio = escolhida ? linha.findIndex(x => x.idx >= sel) : 0;
    if (inicio < 0) inicio = 0;
    const t0 = linha[inicio].inicio, osc = [], timers = [];
    for (const x of linha.slice(inicio)) {
      if (x.midi != null) osc.push(somNota(x.midi, x.inicio - t0, x.dur * 0.95));
      timers.push(setTimeout(() => marcar(x.idx), (x.inicio - t0) * 1000));
    }
    const fim = linha.at(-1);
    timers.push(setTimeout(parar, (fim.inicio + fim.dur - t0) * 1000 + 150));
    tocando = { osc, timers };
    $('#ed-tocar').innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-parar"/></svg>Parar';
  };
  const usarParagrafos = textos => {
    md.letras = [...textos];
    md.estrofes = Math.max(1, textos.length);
    estrofe = 0;
    desenharAbas();
    mudou();
  };
  const escolherMusica = mBase => {
    const pars = paragrafos(mBase.chordpro);
    if (!pars.length) { aviso('Esta música não tem letra no acervo'); return; }
    const { el, fechar } = modal(`<h2 style="margin-top:0">${esc(mBase.nome)}</h2>
      <p class="pequeno suave">Marque os trechos que a sua melodia canta, na ordem (cada um vira uma estrofe). Os acordes vêm junto.</p>
      <div class="ed-pars">${pars.map((p, i) => `<label class="ed-par"><input type="checkbox" value="${i}" ${i === 0 ? 'checked' : ''}> <span>${esc(p.replace(/\[[^\]]*\]/g, '').slice(0, 160))}${p.length > 160 ? '…' : ''}</span></label>`).join('')}</div>
      <div class="barra" style="justify-content:flex-end"><button class="btn" data-fechar>Cancelar</button> <button class="btn primario" id="usar">Usar</button></div>`);
    el.querySelector('#usar').onclick = () => {
      const marcados = [...el.querySelectorAll('input:checked')].map(c => pars[+c.value]);
      if (!marcados.length) { aviso('Marque pelo menos um trecho'); return; }
      if (!md.titulo) { md.titulo = mBase.nome; $('#ed-titulo').value = md.titulo; }
      fechar();
      usarParagrafos(marcados);
    };
  };
  const procurarMusica = () => {
    const { el, fechar } = modal(`<h2 style="margin-top:0">Pegar a letra de uma música</h2>
      <input type="search" id="bm" placeholder="Nome ou trecho da música" autocomplete="off" style="width:100%">
      <div id="bm-lista" class="ed-busca"></div>
      <div class="barra" style="justify-content:flex-end"><button class="btn" data-fechar>Fechar</button></div>`);
    const caixa = el.querySelector('#bm'), lista = el.querySelector('#bm-lista');
    const mostrar = () => {
      const r = caixa.value.trim().length < 2 ? [] : buscar({ termo: caixa.value, agrupar: true }).filter(m => m.chordpro).slice(0, 30);
      lista.innerHTML = r.map(m => `<button type="button" class="ed-busca-item" data-c="${esc(m.chave)}"><b>${esc(m.nome)}</b><span class="pequeno suave"> ${esc(m.complemento || '')}</span></button>`).join('')
        || `<p class="pequeno suave">${caixa.value.trim().length < 2 ? 'Digite pelo menos 2 letras.' : 'Nada encontrado.'}</p>`;
    };
    caixa.oninput = mostrar;
    lista.onclick = e => { const b = e.target.closest('[data-c]'); if (b) { fechar(); escolherMusica(musica(b.dataset.c)); } };
    mostrar();
    caixa.focus();
  };

  // ---- eventos
  tela.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.midi) { inserir(grafar(+t.dataset.midi, md.fifths)); return; }
    if (t.dataset.dur) { escolherDur(t.dataset.dur); return; }
    if (t.dataset.estrofe) { estrofe = +t.dataset.estrofe; desenharAbas(); infoLetra(); atualizarCampos(); $('#ed-letra').focus(); return; }
    if (t.dataset.inst) {
      instrumentoPrevia = t.dataset.inst;
      tela.querySelectorAll('[data-inst]').forEach(b => { b.classList.toggle('primario', b === t); b.setAttribute('aria-pressed', b === t); });
      desenharPrevia();
      return;
    }
    const acao = t.dataset.acao;
    if (acao === 'ponto') alternarPonto();
    else if (acao === 'pausa') inserir(null);
    else if (acao === 'ligar') alternar('lig');
    else if (acao === 'melisma') alternar('mel');
    else if (acao === 'juntar') alternar('jun');
    else if (acao === 'conferida') { const ev = md.eventos[sel]; if (ev) { delete ev.duvida; mudou(); proximaDuvida(); } }
    else if (acao === 'cima') transporSel(1);
    else if (acao === 'baixo') transporSel(-1);
    else if (acao === 'apagar') apagar();
    else if (acao === 'tocar') tocar();
    else if (acao === 'oitava-' || acao === 'oitava+') { oitava = Math.min(6, Math.max(1, oitava + (acao === 'oitava+' ? 1 : -1))); desenharPiano(); }
  });
  folha.addEventListener('click', e => {
    const g = e.target.closest('g.note, g.rest, g.mRest');
    if (!g) return;
    const i = elementos().indexOf(g);
    if (i < 0 || pecas[i] < 0) return;
    selecionar(pecas[i]);
    const a = lerAltura(md.eventos[sel]?.a);
    if (a) somNota(a.midi);
  });
  $('#ed-titulo').oninput = e => { md.titulo = e.target.value; gravarRascunho(chave, md); };
  $('#ed-tom').onchange = e => { const [f, modo] = e.target.value.split('|'); md.fifths = +f; md.modo = modo; delete md.escala; mudou(); };
  // 🧹 notas fora da escala → a nota da escala mais perto (para o lado da nota anterior, no empate); dá para desfazer
  $('#ed-escala').onclick = async () => {
    const { infoEscala, grafiaDaEscala } = await import('./escalas.js');
    if (!md.eventos.some(e => e.a)) { aviso('Escreva a melodia primeiro'); return; }
    // a escala achada na gravação (Ouvir); senão, a do tom escolhido aqui (maior ou menor)
    const PC_NOME = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11 };
    const t = TONS_EDITOR.find(x => x.fifths === md.fifths && x.modo === md.modo);
    const escala = md.escala ? infoEscala(md.escala.tonica, md.escala.tipo)
      : infoEscala(PC_NOME[(t?.nome || 'C').replace(/m$/, '')] ?? 0, md.modo === 'minor' ? 'menor' : 'maior');
    const grafia = grafiaDaEscala(escala), antes = structuredClone(md.eventos);
    let ajustadas = 0, anterior = null;
    for (const e of md.eventos) {
      const alt = lerAltura(e.a);
      if (!alt) continue;
      if (!escala.pcs.has(((alt.midi % 12) + 12) % 12)) {
        const cima = alt.midi + 1, baixo = alt.midi - 1, pc = m => ((m % 12) + 12) % 12;
        const opcoes = [cima, baixo].filter(m => escala.pcs.has(pc(m)));
        const alvo = opcoes.length === 2 ? (anterior != null && anterior < alt.midi ? baixo : cima) : opcoes[0];
        if (alvo != null) {
          const g = grafia.get(pc(alvo));
          e.a = g ? alturaTexto(g.passo, g.alt, Math.round((alvo - { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[g.passo] - g.alt) / 12) - 1) : grafar(alvo, md.fifths);
          delete e.duvida; ajustadas++;
        }
      }
      anterior = lerAltura(e.a).midi;
    }
    if (!ajustadas) { aviso(`Todas as notas já estão na escala (${escala.nome})`); return; }
    mudou();
    const { el, fechar } = modal(`<p>${ajustadas} ${ajustadas === 1 ? 'nota ajustada' : 'notas ajustadas'} à escala de <b>${esc(escala.nome)}</b>.</p>
      <div class="barra" style="justify-content:flex-end"><button class="btn" id="desfazer">Desfazer</button> <button class="btn primario" data-fechar>OK</button></div>`);
    el.querySelector('#desfazer').onclick = () => { md.eventos = antes; mudou(); fechar(); };
  };
  $('#ed-compasso').onchange = e => { md.compasso = e.target.value.split('/').map(Number); mudou(); };
  $('#ed-clave').onchange = e => { md.clave = e.target.value; oitava = md.clave === 'F' ? 2 : 4; desenharPiano(); mudou(); };
  $('#ed-andamento').onchange = e => { md.andamento = Math.min(240, Math.max(30, +e.target.value || 80)); e.target.value = md.andamento; mudou(); };
  let tempoTexto = 0;
  const redesenharLogo = () => { clearTimeout(tempoTexto); tempoTexto = setTimeout(() => { desenhar(); atualizarCampos(); }, 350); };
  $('#ed-letra').addEventListener('input', e => {
    md.letras[estrofe] = e.target.value;
    md.estrofes = Math.max(1, md.letras.filter(t => t?.trim()).length);
    gravarRascunho(chave, md);
    redesenharLogo();
  });
  $('#ed-letra').addEventListener('change', () => { const k = estrofe; desenharAbas(); estrofe = k; });
  const acorde = $('#ed-acorde');
  acorde.addEventListener('input', () => {
    const ev = md.eventos[sel];
    if (!ev?.a) return;
    const v = acorde.value.trim().replace(/^[a-g]/, c => c.toUpperCase());
    if (v) ev.c = v; else delete ev.c;
    gravarRascunho(chave, md);
    redesenharLogo();
  });
  acorde.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); mover(1); acorde.value = md.eventos[sel]?.c || ''; } });
  const teclado = e => {
    if (!document.body.contains(folha)) { document.removeEventListener('keydown', teclado); parar(); return; }
    if (e.target.closest?.('input, select, textarea, .modal-fundo') || e.altKey || e.metaKey) return;
    const k = e.key, fig = { 2: 's', 3: 'e', 4: 'q', 5: 'h', 6: 'w' }[k];
    if (/^[a-gA-G]$/.test(k) && !e.ctrlKey) { e.preventDefault(); inserir(alturaPerto(k.toUpperCase())); }
    else if (fig && !e.ctrlKey) { e.preventDefault(); escolherDur(fig); }
    else if (k === '.') { e.preventDefault(); alternarPonto(); }
    else if (k === '0') { e.preventDefault(); inserir(null); }
    else if (k === 'l' || k === 'L') { e.preventDefault(); alternar('lig'); }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); transporSel((k === 'ArrowUp' ? 1 : -1) * (e.ctrlKey ? 12 : 1)); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); mover(k === 'ArrowRight' ? 1 : -1); }
    else if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); apagar(); }
    else if (k === ' ') { e.preventDefault(); tocar(); }
  };
  document.addEventListener('keydown', teclado);
  window.addEventListener('hashchange', parar, { once: true });

  $('#ed-descartar')?.addEventListener('click', () => { apagarRascunho(chave); document.removeEventListener('keydown', teclado); telaEditorPartitura(tela, chave); });
  $('#ed-exemplo').onclick = () => {
    Object.assign(md, novoModelo(structuredClone(EXEMPLO)));
    $('#ed-gravacao').replaceChildren();   // a gravação era do rascunho anterior, não do exemplo
    if (!chave) import('./gravacoes.js').then(g => g.apagarGravacao('rascunho')).catch(() => {});
    sel = -1; escolhida = false; estrofe = 0;
    $('#ed-titulo').value = md.titulo;
    $('#ed-tom').value = `${md.fifths}|${md.modo}`; $('#ed-compasso').value = md.compasso.join('/'); $('#ed-andamento').value = md.andamento;
    desenharAbas();
    mudou();
    aviso('Exemplo aberto: toque em Tocar, mude a letra ou veja no violão, teclado e órgão');
  };
  $('#ed-da-musica').onclick = procurarMusica;
  $('#ed-salvar').onclick = async () => {
    if (!md.eventos.some(e => e.a)) { aviso('Escreva pelo menos uma nota'); return; }
    if (!md.titulo.trim()) { aviso('Dê um título à música'); $('#ed-titulo').focus(); return; }
    let chordpro = '';
    try { chordpro = musicxmlParaChordPro(modeloParaMusicXML(md).xml); } catch { /* sem letra: fica só a partitura */ }
    const destino = salvarMinha({ ...(existente || {}), chave: existente?.chave, nome: md.titulo.trim(), chordpro, partituraEditor: md, tomPartitura: tomDoModelo(md) });
    if (!destino) { aviso('Não foi possível salvar (armazenamento cheio?)'); return; }
    // a gravação do rascunho (Ouvir → Fazer partitura pela melodia) passa a ser da música salva
    // (espera terminar: a tela da música, logo em seguida, mostra a gravação)
    if (!chave) await import('./gravacoes.js').then(g => g.moverGravacao('rascunho', destino)).catch(() => {});
    apagarRascunho(chave);
    parar();
    aviso('Partitura salva nas suas músicas');
    location.hash = '#/musica/' + encodeURIComponent(destino);
  };
  $('#ed-xml').onclick = () => baixarArquivo(`${(md.titulo || 'partitura').replace(/[\\/:*?"<>|]+/g, '-')}.musicxml`, modeloParaMusicXML(md).xml, 'application/vnd.recordare.musicxml+xml');
  $('#ed-imprimir').onclick = () => {
    tela.querySelector('.so-imprimir').textContent = md.titulo;
    document.body.classList.add('imprimindo-partitura');
    window.print();
    setTimeout(() => document.body.classList.remove('imprimindo-partitura'), 500);
  };
  if (rascunho && !salvo && md.eventos.length) aviso('Rascunho recuperado');

  // gravação que gerou esta partitura (Ouvir → Fazer partitura pela melodia): ouvir enquanto corrige
  import('./gravacoes.js').then(async g => {
    const grav = await g.lerGravacao(chave || 'rascunho');
    if (!grav || !document.body.contains(folha)) return;
    const el = g.playerGravacao(grav.blob, grav.nome);
    el.classList.add('cartao');
    el.insertAdjacentHTML('beforeend', '<span class="pequeno suave">Ouça a gravação e compare com o Tocar da partitura.</span>');
    $('#ed-gravacao').replaceChildren(el);
  }).catch(() => {});

  desenharPiano();
  desenharAbas();
  atualizarCampos();
  await desenhar();
  if (base && !rascunho) escolherMusica(base);
}
