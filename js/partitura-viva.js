// Partitura desenhada no app (Verovio, em vendor/verovio): lê o MusicXML (.mxl ou texto) e desenha em SVG no tom
// escolhido. A troca de tom muda notas, armadura e acordes da partitura (o Verovio transpõe também a cifra <harm>).
// O Verovio (LGPL-3.0) só é carregado quando a pessoa abre uma partitura.
import { semitonsEntre, preferirBemol, transporAcorde, ehAcorde, ehLinhaDeAcordes } from './cifra.js';

let prontoTk = null;
export function toolkit() {
  prontoTk ??= (async () => {
    const [{ default: criarModulo }, { VerovioToolkit }] = await Promise.all([
      import('../vendor/verovio/verovio-module.mjs'), import('../vendor/verovio/verovio.mjs')]);
    return new VerovioToolkit(await criarModulo());
  })();
  prontoTk.catch(() => { prontoTk = null; });   // falhou (sem internet antes de guardar o acervo): tenta de novo depois
  return prontoTk;
}

const LETRAS = 'CDEFGAB', SEMI_LETRA = [0, 2, 4, 5, 7, 9, 11];
const raiz = t => (t || '').match(/^[A-G][#b]?/)?.[0];
// Intervalo (no formato do Verovio: "M2", "-m3", "P1"...) que leva o tom "de" ao tom "para", com a grafia de "para"
// (D→Bb é "-M3", não "+A5"). Sobe ou desce o que for mais perto.
export function intervalo(de, para) {
  const a = raiz(de), b = raiz(para);
  if (!a || !b) return '';
  const passos = (LETRAS.indexOf(b[0]) - LETRAS.indexOf(a[0]) + 7) % 7;
  const semi = ((semitonsEntre(a, b) % 12) + 12) % 12;
  const nome = (p, s, sinal) => {
    const dif = s - SEMI_LETRA[p], justo = [0, 3, 4].includes(p);
    const q = justo ? { 0: 'P', 1: 'A', '-1': 'd' }[dif] : { 0: 'M', '-1': 'm', 1: 'A', '-2': 'd' }[dif];
    return q && { txt: q === 'P' && p === 0 ? '' : sinal + q + (p + 1), s };
  };
  // subindo ou descendo: o que andar menos semitons (Ab→G# é "-d2"; D→Bb é "-M3")
  const opcoes = [nome(passos, semi, ''), nome((7 - passos) % 7, (12 - semi) % 12, '-')].filter(Boolean).sort((x, y) => x.s - y.s);
  return opcoes[0]?.txt ?? '';
}

const cacheArquivos = new Map();
async function carregar(url) {
  if (!cacheArquivos.has(url)) cacheArquivos.set(url, fetch(url).then(r => { if (!r.ok) throw new Error('Partitura não encontrada'); return r.arrayBuffer(); }));
  try { return await cacheArquivos.get(url); } catch (e) { cacheArquivos.delete(url); throw e; }
}

// Desenha a partitura em "el". fonte: { url } (.mxl/.musicxml) ou { xml } (texto). tomPartitura: tom em que o
// MusicXML está escrito; tomAlvo: tom desejado. instrumento: 'canto' (como está) ou 'violao' | 'teclado' | 'orgao' |
// 'flauta' — partitura montada para o instrumento a partir da melodia e das cifras (js/arranjo.js), no nivel
// 'simples' | 'medio' | 'avancado'. Devolve o número de páginas.
export async function desenharPartitura(el, { url, xml, tomPartitura, tomAlvo, escala, instrumento = 'canto', nivel = 'medio' } = {}) {
  el.classList.add('partitura-viva');
  el.innerHTML = '<p class="pequeno suave">Desenhando a partitura...</p>';
  const tk = await toolkit();
  const largura = Math.max(320, el.clientWidth || el.parentElement?.clientWidth || 600);
  let zoom = escala || (largura < 520 ? 34 : 42);
  const zoomMinimo = escala ? Math.round(escala * 0.75) : (largura < 520 ? 26 : 32);
  let larguraPagina = Math.round(largura * 100 / zoom);
  const iv = tomPartitura && tomAlvo ? intervalo(tomPartitura, tomAlvo) : '';
  tk.setOptions({
    scale: zoom, pageWidth: larguraPagina, adjustPageHeight: true, breaks: 'auto',
    pageMarginLeft: 30, pageMarginRight: 30, pageMarginTop: 30, pageMarginBottom: 30, header: 'none', footer: 'none',
    svgViewBox: true, svgRemoveXlink: true, transpose: iv, lyricWordSpace: 2.4,     // palavras vizinhas não encostam uma na outra
  });
  const texto = xml ?? await textoMusicXML(url);
  let ok;
  if (instrumento && instrumento !== 'canto') {
    const { arranjarMusicXML } = await import('./arranjo.js');
    // o Verovio transpõe notas e cifras, mas não as casas da tablatura: o arranjo já sai com elas no tom final
    ok = tk.loadData(arranjarMusicXML(texto, instrumento, { nivel, transpor: iv }));
  } else ok = tk.loadData(texto);
  let paginas = ok ? tk.getPageCount() : 0;
  if (!paginas) { el.innerHTML = '<p class="pequeno suave">Não consegui desenhar esta partitura.</p>'; return 0; }
  let svgs = Array.from({ length: paginas }, (_, i) => tk.renderToSVG(i + 1));
  // Compasso mais largo que a linha: o Verovio o espreme e a letra amontoa. Só acontece em linha de um compasso só;
  // aí mede-se a largura natural e a partitura inteira diminui o bastante para ele caber (até um tamanho ainda
  // legível; abaixo disso a folha fica mais larga que a tela e rola para o lado).
  let larguraFixa = 0;
  if (svgs.some(temLinhaDeUmCompasso)) {
    tk.setOptions({ breaks: 'none' }); tk.redoLayout();
    const precisa = larguraNatural(tk.renderToSVG(1)) / 10 + 70;                 // em unidades da página, com as margens
    if (precisa > larguraPagina) {
      const zoomJusto = Math.floor(largura * 100 / precisa);
      if (zoomJusto >= zoomMinimo) zoom = zoomJusto; else { zoom = zoomMinimo; larguraFixa = Math.ceil(precisa * zoom / 100); }
      larguraPagina = larguraFixa ? Math.ceil(precisa) : Math.round(largura * 100 / zoom);
    }
    tk.setOptions({ breaks: 'auto', scale: zoom, pageWidth: larguraPagina }); tk.redoLayout();
    paginas = tk.getPageCount();
    svgs = Array.from({ length: paginas }, (_, i) => tk.renderToSVG(i + 1));
  }
  const semitons = tomPartitura && tomAlvo ? semitonsEntre(tomPartitura, tomAlvo) : 0;
  const folha = larguraFixa ? ` style="overflow-x:auto"` : '';
  if (larguraFixa) svgs = svgs.map(x => x.replace('<svg ', `<svg style="width:${larguraFixa}px;max-width:none" `));
  el.innerHTML = svgs.map(x => `<div class="pagina-partitura"${folha}>${retocarSvg(x)}</div>`).join('')
    + blocosDeTexto(texto).map(b => `<div class="pagina-partitura"><pre class="texto-partitura">${escHtml(blocoNoTom(b, semitons, preferirBemol(tomAlvo || '')))}</pre></div>`).join('');
  afastarCifras(el);
  return paginas;
}

// linha (sistema) com um compasso só: a única que o Verovio pode ter espremido
function temLinhaDeUmCompasso(svg) {
  const linhas = svg.split('class="system"').slice(1);
  return linhas.some(l => l.split('class="measure"').length === 2);
}
// maior largura de compasso no desenho sem quebra de linha (unidades do desenho), somada ao começo da linha (clave e armadura)
function larguraNatural(svg) {
  let maior = 0, cabecalho = 0, primeiro = true;
  for (const trecho of svg.split('class="measure"').slice(1)) {
    const m = /class="staff">\s*<path d="M(-?\d+) -?\d+ L(-?\d+) /.exec(trecho);
    if (!m) continue;
    if (primeiro) {                       // do início da pauta até a primeira nota ou pausa: clave, armadura e fórmula
      const n = /class="(?:notehead|rest)[^"]*">\s*<use [^>]*translate\((-?\d+)/.exec(trecho);
      cabecalho = n ? Math.max(0, Math.min(+n[1] - +m[1], 1800)) : 900;
      primeiro = false;
      maior = Math.max(maior, +m[2] - +m[1] - cabecalho);
    } else maior = Math.max(maior, +m[2] - +m[1]);
  }
  return maior + cabecalho;
}
// Duas cifras em notas vizinhas e curtas: o Verovio as desenha uma em cima da outra. A de trás vai para a direita.
function afastarCifras(el) {
  for (const svg of el.querySelectorAll('.pagina-partitura > svg')) {
    const linhas = new Map();
    for (const g of svg.querySelectorAll('g.harm')) {
      let c; try { c = g.getBBox(); } catch { continue; }
      if (!c.width) continue;
      const linha = g.closest('g.system') || svg;
      (linhas.get(linha) || linhas.set(linha, []).get(linha)).push({ g, x: c.x, w: c.width, y: c.y + c.height / 2, h: c.height });
    }
    for (const lista of linhas.values()) {
      lista.sort((a, b) => a.x - b.x);
      for (let i = 1; i < lista.length; i++) {
        const b = lista[i];
        // a cifra anterior na mesma altura (as de outra pauta da mesma linha ficam em outra altura)
        const a = lista.slice(0, i).reverse().find(o => Math.abs(o.y - b.y) < b.h * 0.6);
        if (!a) continue;
        const falta = a.x + a.w + b.h * 0.25 - b.x;
        if (falta > 0) { b.g.setAttribute('transform', `translate(${Math.round(falta)}, 0)`); b.x += falta; }
      }
    }
  }
}

// ---- retoques no desenho: o que o MusicXML lido pelo Verovio não sabe dizer (as marcas vêm de js/mscx-musicxml.js)
// Cabeça de recitação: nota com id "cb…" (breve), "cs…" (semibreve) ou "cm…" (mínima) numa figura de outra duração.
// Glifos da fonte do Verovio (Leipzig): [desenho, largura].
const CABECA = {
  b: ['M0 165c0 5 6 5 12 5s13 0 13 -5v-40h298v40c0 5 7 5 13 5s12 0 12 -5v-330c0 -5 -6 -5 -12 -5s-13 0 -13 5v40h-298v-40c0 -5 -7 -5 -13 -5s-12 0 -12 5v330zM25 0c0 -29 1 -55 25 -55h248c24 0 25 26 25 55s-1 55 -25 55h-248c-24 0 -25 -26 -25 -55z', 348],
  s: ['M198 133c102 0 207 -45 207 -133c0 -92 -118 -133 -227 -133c-101 0 -178 46 -178 133c0 88 93 133 198 133zM293 -21c0 14 -3 29 -8 44c-7 20 -18 38 -33 54c-20 21 -43 31 -68 31l-20 -2c-15 -5 -27 -14 -36 -28c-4 -9 -6 -17 -8 -24s-3 -16 -3 -27c0 -15 3 -34 9 -57 s18 -41 34 -55c15 -15 36 -23 62 -23c4 0 10 1 18 2c19 5 32 15 40 30s13 34 13 55z', 405],
  m: ['M278 64c0 22 -17 39 -43 39c-12 0 -26 -3 -41 -10c-85 -43 -165 -94 -165 -156c5 -25 15 -32 49 -32c67 11 200 95 200 159zM0 -36c0 68 73 174 200 174c66 0 114 -39 114 -97c0 -84 -106 -173 -218 -173c-64 0 -96 32 -96 96z', 314],
};
const LARGURA_GLIFO = { E0A1: 348, E0A2: 405, E0A3: 314, E0A4: 314 };
// Cifra entre parênteses: U+200B (abre) e U+200C (fecha) no texto da cifra, caracteres sem largura que o Verovio
// carrega junto ao transpor.
export function retocarSvg(svg) {
  const usadas = new Set();
  svg = svg.replace(/(<g id="c([bsm])\d+" class="note[^"]*">\s*<g class="notehead">\s*<use href=")#(E0A[1-4])-[^"]+(" transform="translate\()(-?[\d.]+)(, -?[\d.]+\) scale\()([\d.]+)/g,
    (tudo, ini, tipo, glifo, meio, x, fim, escala) => {
      usadas.add(tipo);
      return `${ini}#co-cabeca-${tipo}${meio}${Math.round(+x + (LARGURA_GLIFO[glifo] - CABECA[tipo][1]) * escala / 2)}${fim}${escala}`;
    });
  if (usadas.size) svg = svg.replace('</defs>', [...usadas].map(t => `<g id="co-cabeca-${t}"><path transform="scale(1,-1)" d="${CABECA[t][0]}"/></g>`).join('') + '</defs>');
  if (/[​‌]/.test(svg)) {
    svg = svg.replace(/<g [^>]*class="harm"[^>]*>[\s\S]*?<\/g>/g, g => {
      const abre = g.includes('​'), fecha = g.includes('‌');
      if (!abre && !fecha) return g;
      g = g.replace(/[​‌]/g, '');
      const tam = /<tspan font-size="([^"]+)">/.exec(g)?.[1];
      if (!tam) return g;
      if (abre) g = g.replace(/(<tspan font-size="[^"]+">)/, '$1(');
      if (fecha) g = g.replace(/(\s*<\/tspan>\s*<\/text>)/, `<tspan font-size="${tam}">)</tspan>$1`);
      return g;
    });
  }
  return svg;
}

// Blocos de texto que no original ficam embaixo da partitura (estrofes com a cifra por cima): vêm no MusicXML em
// <credit> de tipo "texto" e são mostrados abaixo do desenho, com as linhas de cifra no tom escolhido.
const desescapar = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const escHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function blocosDeTexto(xml) {
  if (!xml.includes('<credit-type>texto</credit-type>')) return [];
  return [...xml.matchAll(/<credit\b[^>]*>\s*<credit-type>texto<\/credit-type>\s*<credit-words[^>]*>([\s\S]*?)<\/credit-words>/g)].map(m => desescapar(m[1]));
}
function blocoNoTom(texto, semitons, bemol) {
  if (!semitons) return texto;
  return texto.split('\n').map(l => {
    if (!ehLinhaDeAcordes(l)) return l;
    let out = '';                                   // cada acorde fica na coluna em que estava (ou logo depois do anterior)
    for (const m of l.matchAll(/\S+/g)) out = out.padEnd(Math.max(m.index, out.length ? out.length + 1 : 0)) + (ehAcorde(m[0]) ? transporAcorde(m[0], semitons, bemol) : m[0]);
    return out;
  }).join('\n');
}

// Texto MusicXML de um .mxl (zip com META-INF/container.xml) ou de um .musicxml
export async function textoMusicXML(url) {
  const dados = await carregar(url);
  if (!/\.mxl(\?|$)/i.test(url)) return new TextDecoder().decode(dados);
  const { unzipSync, strFromU8 } = await import('../vendor/fflate.mjs');
  const zip = unzipSync(new Uint8Array(dados));
  const cont = zip['META-INF/container.xml'] && strFromU8(zip['META-INF/container.xml']);
  const nome = cont?.match(/full-path="([^"]+)"/)?.[1] || Object.keys(zip).find(k => !k.startsWith('META-INF') && /\.(xml|musicxml)$/i.test(k));
  return strFromU8(zip[nome]);
}

// MIDI da partitura no tom atual (para tocar a melodia): base64
export async function midiAtual() { return (await toolkit()).renderToMIDI(); }
