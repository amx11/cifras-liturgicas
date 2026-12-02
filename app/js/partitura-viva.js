// Partitura desenhada no app (Verovio, em vendor/verovio): lê o MusicXML (.mxl ou texto) e desenha em SVG no tom
// escolhido. A troca de tom muda notas, armadura e acordes da partitura (o Verovio transpõe também a cifra <harm>).
// O Verovio (LGPL-3.0) só é carregado quando a pessoa abre uma partitura.
import { semitonsEntre } from './cifra.js';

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
  const zoom = escala || (largura < 520 ? 34 : 42);
  const iv = tomPartitura && tomAlvo ? intervalo(tomPartitura, tomAlvo) : '';
  tk.setOptions({
    scale: zoom, pageWidth: Math.round(largura * 100 / zoom), adjustPageHeight: true, breaks: 'auto',
    pageMarginLeft: 30, pageMarginRight: 30, pageMarginTop: 30, pageMarginBottom: 30, header: 'none', footer: 'none',
    svgViewBox: true, svgRemoveXlink: true, transpose: iv,
  });
  let ok;
  if (instrumento && instrumento !== 'canto') {
    const texto = xml ?? await textoMusicXML(url);
    const { arranjarMusicXML } = await import('./arranjo.js');
    // o Verovio transpõe notas e cifras, mas não as casas da tablatura: o arranjo já sai com elas no tom final
    ok = tk.loadData(arranjarMusicXML(texto, instrumento, { nivel, transpor: iv }));
  } else if (xml != null) ok = tk.loadData(xml);
  else {
    const dados = await carregar(url);
    ok = /\.mxl(\?|$)/i.test(url) ? tk.loadZipDataBuffer(dados) : tk.loadData(new TextDecoder().decode(dados));
  }
  const paginas = ok ? tk.getPageCount() : 0;
  if (!paginas) { el.innerHTML = '<p class="pequeno suave">Não consegui desenhar esta partitura.</p>'; return 0; }
  el.innerHTML = Array.from({ length: paginas }, (_, i) => `<div class="pagina-partitura">${tk.renderToSVG(i + 1)}</div>`).join('');
  return paginas;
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
