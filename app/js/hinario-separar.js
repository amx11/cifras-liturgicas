// Separa um hinário em PDF (escolhido pela pessoa, no aparelho dela) canto por canto, já no formato padrão do app:
// estrofes "1.", refrão "R.", repetição "/: :/", uma frase por linha e cada acorde no início da sílaba em que cai.
// Funciona no navegador e no Node (testes em tools/testes/hinarios.mjs).
import { ehAcorde, ehLinhaDeAcordes, silabasPalavra, normalizar } from './cifra.js';

// Como cada hinário é diagramado. titulo: tamanho mínimo da letra e formato; corpo: tamanhos da letra do canto
export const FORMATOS = {
  toledo: { colunas: 2, topo: 0, base: 572, tituloTam: 13, titulo: /^(\d{1,4})\s*[.\-–]/, corpo: [10, 12], semItalico: true },
  rondonopolis: { colunas: 2, topo: 0, base: 634, tituloTam: 15, titulo: /^(\d{1,4})\s*[.\-–]/, corpo: [10, 12], semItalico: false },
  nordeste1: { colunas: 1, topo: 0, base: 800, tituloTam: 0, titulo: /^(\d{1,4})\.\s*\p{Lu}/u, corpo: [11, 13], semItalico: false, secaoMaiuscula: true, versoBarra: true },
};

// Larguras da Arial (milésimos do corpo): a linha de acordes é posicionada com espaços, e a média por letra erraria a sílaba
const ARIAL = {}, ARIAL_N = {};
const larg = (t, v, alvo) => { for (const c of t) alvo[c] = v; };
larg(' ,./\\:;!|ftIÍ[]', 278, ARIAL); larg('ijlí\'’', 222, ARIAL); larg('r()-ªº°"“”', 333, ARIAL);
larg('abdeghnopquáàâãéêóôõúü0123456789L_+?…', 556, ARIAL); larg('cksvxyzçJ', 500, ARIAL);
larg('ABEKPSVXYÁÀÂÃÉÊ', 667, ARIAL); larg('CDHNRUÇÚw', 722, ARIAL); larg('GOQÓÔÕ', 778, ARIAL); larg('FTZ', 611, ARIAL); larg('mM', 833, ARIAL); ARIAL.W = 944; ARIAL['#'] = 556;
Object.assign(ARIAL_N, ARIAL); larg('ijlíI', 278, ARIAL_N); larg('bdghnopquóôõúüFLTZ', 611, ARIAL_N); larg('ft!:;()-', 333, ARIAL_N);
larg('ABCDHNRUÁÀÂÃÇÚ', 722, ARIAL_N); larg('r', 389, ARIAL_N); larg('mM', 889, ARIAL_N); larg('w', 778, ARIAL_N); larg('cksvxyzçJ', 556, ARIAL_N);

// x de cada caractere do item: letras pela tabela; o que sobra (texto justificado) vai para os espaços
function posicoes(it) {
  const tab = it.negrito ? ARIAL_N : ARIAL, ws = [...it.str].map(c => (tab[c] ?? 556) * it.h / 1000);
  const soma = ws.reduce((a, b) => a + b, 0), esp = [...it.str].filter(c => c === ' ').length, sobra = it.w - soma;
  const xs = []; let x = it.x;
  [...it.str].forEach((c, k) => { xs.push(x); x += esp ? ws[k] + (c === ' ' ? sobra / esp : 0) : ws[k] * (soma ? it.w / soma : 1); });
  xs.push(x);
  return xs;
}

export async function itensDaPagina(doc, p) {
  const pg = await doc.getPage(p), { height } = pg.getViewport({ scale: 1 });
  await pg.getOperatorList();                                    // carrega as fontes (o nome diz se é negrito)
  const nomes = {}, fonte = f => (nomes[f] ??= (() => { try { return pg.commonObjs.get(f)?.name || ''; } catch { return ''; } })());
  const tc = await pg.getTextContent();
  const itens = tc.items.filter(i => i.str && i.transform && Math.abs(i.transform[1]) < 0.1).map(i => ({
    str: i.str.replace(/[\t\u00a0]/g, ' '), x: i.transform[4], y: height - i.transform[5], w: i.width, h: Math.hypot(i.transform[2], i.transform[3]) || i.height,
    negrito: /bold|black/i.test(fonte(i.fontName)), italico: /italic|oblique/i.test(fonte(i.fontName)) }));
  pg.cleanup?.();
  return itens;
}

// Onde fica o vão entre as duas colunas: muda de página para página (margens espelhadas), então é medido em cada uma
function vao(itens) {
  const xs = itens.filter(i => i.str.trim()), min = Math.min(...xs.map(i => i.x)), max = Math.max(...xs.map(i => i.x + i.w));
  let melhor = [Infinity, 0, (min + max) / 2];
  for (let x = min + (max - min) * 0.3; x <= min + (max - min) * 0.7; x += 1) {
    const cruzam = xs.filter(i => i.x < x - 1 && i.x + i.w > x + 1 && i.w > 3).length;
    const d = Math.abs(x - (min + max) / 2);
    if (cruzam < melhor[0] || (cruzam === melhor[0] && d < melhor[1])) melhor = [cruzam, d, x];
  }
  // dentro do vão, encosta no começo da coluna da direita
  const direita = xs.filter(i => i.x >= melhor[2] - 1).map(i => i.x);
  return direita.length ? Math.min(...direita) - 2 : melhor[2];
}

// Linhas da página na ordem de leitura (coluna por coluna), com o x de cada caractere
export function linhasDaPagina(itens, f, pagina) {
  const saida = [], uteis = itens.filter(i => i.y > f.topo && i.y < f.base);
  const lim = f.colunas === 2 && uteis.length ? [-Infinity, vao(uteis), Infinity] : [-Infinity, Infinity];
  for (let c = 0; c + 1 < lim.length; c++) {
    const col = itens.filter(i => i.x >= lim[c] && i.x < lim[c + 1] && i.y > f.topo && i.y < f.base && i.str).sort((a, b) => a.y - b.y || a.x - b.x);
    const ls = [];
    for (const it of col) { const u = ls[ls.length - 1]; if (u && Math.abs(u.y - it.y) < 3.5) u.itens.push(it); else ls.push({ y: it.y, itens: [it] }); }
    for (const l of ls) {
      if (!l.itens.some(i => i.str.trim())) continue;
      l.itens.sort((a, b) => a.x - b.x);
      let t = '', xs = [], fim = null;
      for (const it of l.itens) {
        const px = posicoes(it);
        if (fim !== null && it.x - fim > it.h * 0.16 && !t.endsWith(' ') && !it.str.startsWith(' ')) { t += ' '; xs.push(fim); }
        [...it.str].forEach((ch, k) => {
          if (ch === '(' && /(^|[\s(])[A-G][#b]?m?\d*$/.test(t)) { t += ' '; xs.push(px[k]); }   // "F(Dm)" são dois acordes
          t += ch; xs.push(px[k]);
        });
        fim = it.x + it.w;
      }
      // acordes encostados ("DmBb"): separa quando a linha inteira passa a ser de acordes
      if (!ehLinhaDeAcordes(t)) {
        let t2 = '', x2 = [];
        [...t].forEach((ch, k) => { if (/[A-G]/.test(ch) && /(^|\s)[A-G][#b]?m?7?$/.test(t2)) { t2 += ' '; x2.push(xs[k]); } t2 += ch; x2.push(xs[k]); });
        if (t2 !== t && ehLinhaDeAcordes(t2)) { t = t2; xs = x2; }
      }
      const cheio = l.itens.filter(i => /[\p{L}\d]/u.test(i.str)), n = cheio.reduce((s, i) => s + i.str.trim().length, 0) || 1;
      const peso = k => cheio.reduce((s, i) => s + (i[k] ? i.str.trim().length : 0), 0) / n > 0.6;
      saida.push({ pagina, coluna: c, y: l.y, texto: t, xs, h: Math.max(...l.itens.filter(i => i.str.trim()).map(i => i.h)), negrito: peso('negrito'), comecaNegrito: l.itens.find(i => i.str.trim()).negrito, italico: peso('italico') });
    }
  }
  return saida;
}

// Coloca os acordes na linha de letra, no início da sílaba embaixo de cada um
function cifrarLinha(ac, letra) {
  const t = letra.texto, dono = new Array(t.length).fill(null);
  for (const m of t.matchAll(/\p{L}+(?:['’]\p{L}+)*/gu)) {
    const sl = silabasPalavra(m[0]); let ini = m.index;
    for (let k = 0; k < m[0].length; k++) { if (k && sl[k] !== sl[k - 1]) ini = m.index + k; dono[m.index + k] = ini; }
  }
  const pos = [];
  for (const m of ac.texto.matchAll(/\S+/g)) {
    const x = ac.xs[m.index] + ac.h * 0.33;                      // centro da nota do acorde
    let k = letra.xs.findIndex((v, i) => dono[i] !== null && (letra.xs[i + 1] ?? Infinity) > x);
    const ult = dono.reduce((a, d, i) => (d !== null ? i : a), -1);
    const fimLetra = ult >= 0 ? (letra.xs[ult + 1] ?? letra.xs[ult] + ac.h * 0.5) : 0;
    if (k === -1 || x > fimLetra + ac.h * 0.6) k = t.trimEnd().length; else k = dono[k];
    pos.push([k, m[0]]);
  }
  let out = '', de = 0;
  const base = t.trimEnd();
  for (const [k, a] of pos) { const i = Math.max(de, Math.min(k, base.length)); out += base.slice(de, i) + (i === base.length && !/[ \]]$/.test(out + base.slice(de, i)) ? ' ' : '') + `[${a}]`; de = i; }
  return out + base.slice(de);
}

const semAcorde = t => t.replace(/\[[^\]]*\]/g, '');
const limpar = t => t.replace(/(\p{L})-{2,}((?:\[[^\]]*\])*)(?=\p{L})/gu, '$1$2').replace(/([ﬁﬂ]) ?/g, (_, c) => (c === 'ﬁ' ? 'fi' : 'fl')).replace(/\s+/g, ' ').trim();

// Divide um trecho em linhas de canto: escolhe o conjunto de quebras de menor custo para o trecho inteiro
// (linha perto de 36 letras, quebra depois de pontuação, nunca depois de "e", "de", "que"...)
const LIGACAO = /(^|\s)(e|ou|o|a|os|as|um|uma|de|do|da|dos|das|no|na|nos|nas|em|que|com|por|para|pra|onde|se|ao|à|seu|sua|meu|minha|teu|tua|tão|mais|não)$/i;
function quebrar(t) {
  if (semAcorde(t).length <= 48) return t ? [t] : [];
  const pal = t.split(' '), n = pal.length, tam = pal.map(p => semAcorde(p).length), melhor = new Array(n + 1).fill(Infinity), de = new Array(n + 1).fill(0);
  const fim = pal.map(p => semAcorde(p)), forte = i => /([.!?;:][”"’)]*|\(bis\))$/.test(fim[i]) && !/^\d+\.$/.test(fim[i]);
  melhor[0] = 0;
  for (let j = 1; j <= n; j++) {
    let c = -1, meio = 0;
    for (let i = j - 1; i >= 0; i--) {
      c += tam[i] + 1;
      if (i < j - 1 && forte(i)) meio++;
      if (c > 58 && i < j - 1) break;
      const u = fim[j - 1], quebra = j === n ? 0 : forte(j - 1) ? -8 : /,[”"’)]*$/.test(u) ? 0 : LIGACAO.test(u) ? 40 : 16;
      const custo = melhor[i] + (c < 36 ? (36 - c) * 0.7 : (c - 36) * 0.9) + (c < 14 ? 15 : 0) + meio * 14 + quebra;
      if (custo < melhor[j]) { melhor[j] = custo; de[j] = i; }
    }
  }
  const r = [];
  for (let j = n; j > 0; j = de[j]) r.unshift(pal.slice(de[j], j).join(' '));
  return r;
}

// Junta as linhas quebradas pela coluna e quebra de novo por frase, do tamanho das linhas do nosso acervo
function emFrases(linhas, vocab, versoBarra) {
  let tudo = '';
  for (const l of linhas.map(limpar)) {
    const fim = tudo.match(/([\p{L}-]*\p{L})-$/u), ini = semAcorde(l).match(/^\p{L}+/u);
    if (fim && ini) {
      const junta = (fim[1] + ini[0]).toLowerCase(), hifen = `${fim[1]}-${ini[0]}`.toLowerCase();
      const pronome = /^(me|te|se|lhe|lhes|nos|vos|lo|la|los|las|o|a|os|as)$/i.test(ini[0]);
      tudo = (fim[1].includes('-') || vocab?.has(hifen) || (pronome && vocab && !vocab.has(junta)) ? tudo : tudo.slice(0, -1)) + l;
    } else tudo += (tudo ? ' ' : '') + l;
  }
  tudo = tudo.replace(/-{2,}/g, '').replace(/\s+\(\s*bis\s*\)/gi, '\u00a0(bis)');   // "(bis)" não se separa da frase
  if (versoBarra) tudo = tudo.replace(/\s+\/\s+/g, '\n');
  const saida = [];
  for (const trecho of tudo.split('\n')) {
    saida.push(...quebrar(trecho.trim()));
  }
  return saida;
}

// Monta o ChordPro padrão a partir das linhas de um canto
export function montarCanto(linhas, f, vocab) {
  const blocos = []; let b = null, ant = null;
  const novo = refrao => { b = { refrao, linhas: [] }; blocos.push(b); };
  for (let i = 0; i < linhas.length; i++) {
    let l = linhas[i], corpo = l;
    const acordes = ehLinhaDeAcordes(l.texto);
    if (acordes) {
      const prox = linhas[i + 1];
      if (prox && !ehLinhaDeAcordes(prox.texto) && prox.pagina === l.pagina && prox.coluna === l.coluna && prox.y - l.y < l.h * 2) { corpo = prox; i++; }
      else { if (!b) novo(false); b.linhas.push(l.texto.match(/\S+/g).map(a => (ehAcorde(a) ? `[${a}]` : a)).join(' ')); ant = l; continue; }
    }
    const t = corpo.texto.trim(), numero = /^\d+\s*[.)\-–]\s*\S/.test(t);
    // linha que começa em minúscula continua a frase de cima, mesmo com espaço no meio (linha de acordes vazia)
    const salto = !/^\p{Ll}/u.test(t) && ant && ant.pagina === l.pagina && ant.coluna === l.coluna && l.y - ant.y > ant.h * 1.45;
    const refrao = !numero && (corpo.negrito || /^(R\s*[.:]|Refr[ãa]o)/i.test(t));
    if (!b || numero || (salto && !(b.refrao && refrao && !f.versoBarra && l.y - ant.y < ant.h * 1.5)) || (refrao !== b.refrao && (refrao || !b.numerado || salto))) { novo(refrao); b.numerado = numero; }
    b.linhas.push(acordes ? cifrarLinha(l, corpo) : corpo.texto);
    ant = corpo;
  }
  const temEstrofe = blocos.some(x => !x.refrao);
  // estrofes sem número no hinário (depois do refrão) ganham número, como no resto do acervo
  const soltas = blocos.filter(x => !x.refrao);
  if (f.versoBarra && blocos.some(x => x.refrao) && soltas.length > 1 && !soltas.some(x => x.numerado)) soltas.forEach((x, i) => { x.linhas[0] = `${i + 1}. ${x.linhas[0].trim()}`; });
  const partes = blocos.map(x => {
    const fr = emFrases(x.linhas, vocab, f.versoBarra);
    if (x.refrao && temEstrofe && fr.length && !/^(R\s*[.:]|Refr)/i.test(semAcorde(fr[0]).trim())) fr[0] = 'R. ' + fr[0];
    return fr.join('\n').replace(/\u00a0/g, ' ').replace(/(\(bis\))\s+(?=\d+\.\s)/g, '$1\n\n').replace(/^(\d+)\s*[)\-–.]\s*/, '$1. ');
  }).filter(Boolean);
  // refrão repetido por extenso depois de cada estrofe continua; blocos iguais seguidos (sobra da diagramação) não
  return partes.filter((p, i) => p !== partes[i - 1]).join('\n\n');
}

const SOLFEJO = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };
// "335- (Zé Vicente) Rem" → "Dm"
export function tomDoTitulo(t) {
  const m = normalizar(t.replace(/\([^)]*\)/g, ' ')).match(/\b(do|re|mi|fa|sol|la|si)\s?(m)?\s*$/);
  return m ? SOLFEJO[m[1]] + (m[2] ? 'm' : '') : '';
}

// O nome do canto é o começo da letra (ou o título): 1 = a frase aparece igual; menos = fração das palavras presentes
function semelhanca(nome, texto) {
  const junto = t => normalizar(semAcorde(t)).replace(/[^a-z0-9]/g, '');
  if (junto(texto).includes(junto(nome))) return 1;
  const pal = t => normalizar(semAcorde(t)).match(/[a-z]{3,}/g) || [], tem = new Set(pal(texto)), n = pal(nome);
  return n.length ? 0.99 * n.filter(w => tem.has(w)).length / n.length : 0;
}

// dados: bytes do PDF ou o documento já aberto
// cantos: [{ id, pagina, numero, nome }] → Map(id → { chordpro, tom, titulo }); quem não confere fica de fora
export async function separarHinario(pdfjs, dados, formato, cantos, { vocab, aoProgresso } = {}) {
  const f = FORMATOS[formato];
  const aberto = !!dados.numPages, doc = aberto ? dados : await pdfjs.getDocument({ data: dados, isEvalSupported: false }).promise;
  const cache = new Map(), feitos = new Map(), faltam = [];
  const pagina = async p => {
    if (p < 1 || p > doc.numPages) return [];
    if (!cache.has(p)) cache.set(p, linhasDaPagina(await itensDaPagina(doc, p), f, p));
    return cache.get(p);
  };
  const ehTitulo = l => l.h >= f.tituloTam && l.comecaNegrito && f.titulo.test(l.texto.trim());
  const ehSecao = l => (f.secaoMaiuscula ? l.negrito && !f.titulo.test(l.texto.trim()) && /\p{Lu}{4}/u.test(l.texto) && !/\p{Ll}/u.test(l.texto) : l.h >= Math.max(13, f.tituloTam) && !ehTitulo(l));
  try {
    let n = 0;
    for (const c of [...cantos].sort((a, b) => a.pagina - b.pagina)) {
      aoProgresso?.(++n, cantos.length);
      const linhas = [...await pagina(c.pagina), ...await pagina(c.pagina + 1), ...await pagina(c.pagina + 2)];
      const ini = linhas.findIndex(l => ehTitulo(l) && +l.texto.trim().match(f.titulo)[1] === c.numero);
      if (ini < 0) { faltam.push(c.id); continue; }
      let fim = ini + 1, titulo = linhas[ini].texto.trim();
      while (linhas[fim] && linhas[fim].h >= Math.max(13, f.tituloTam) && !ehTitulo(linhas[fim]) && linhas[fim].y - linhas[fim - 1].y < 24 && f.tituloTam) titulo += ' ' + linhas[fim++].texto.trim();
      // título que continua na linha de baixo: negrito, todo em maiúsculas, sem ser acorde
      while (f.tituloTam && linhas[fim]?.negrito && /\p{Lu}{2}/u.test(linhas[fim].texto) && !/\p{Ll}/u.test(linhas[fim].texto) && !ehLinhaDeAcordes(linhas[fim].texto) && !ehTitulo(linhas[fim])) titulo += ' ' + linhas[fim++].texto.trim();
      const de = fim;
      while (linhas[fim] && !ehTitulo(linhas[fim]) && !ehSecao(linhas[fim])) fim++;
      const corpo = linhas.slice(de, fim).filter(l => l.h >= f.corpo[0] && l.h <= f.corpo[1] && !(f.semItalico && l.italico));
      const chordpro = montarCanto(corpo, f, vocab);
      // é mesmo este canto? o nome dele tem de aparecer no texto separado
      const nota = semelhanca(c.nome, titulo + '\n' + chordpro);
      if (!chordpro || nota < 0.7) { faltam.push(c.id); continue; }
      feitos.set(c.id, { chordpro, tom: tomDoTitulo(titulo), titulo, nota });
    }
  } finally { if (!aberto) await doc.destroy(); }
  return { feitos, faltam };
}
