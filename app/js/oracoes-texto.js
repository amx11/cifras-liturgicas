// Texto das Orações Eucarísticas dentro do app, no nosso formato. O texto é do Missal (direitos da CNBB) e não vai no app
// publicado: a pessoa traz uma vez (arquivo da página salva ou texto colado, em Ajustes → Orações Eucarísticas); o app
// separa as 14 orações, reconhece cada uma pelo próprio texto e guarda só neste aparelho.
import { ORACOES, oracaoDoTexto } from './oracoes.js';

const CHAVE = 'cl.oracoes';
let guardadas = null;
const ler = () => { if (!guardadas) { try { guardadas = JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { guardadas = {}; } } return guardadas; };
export const textoDaOracao = id => ler()[id] || null;
export const oracoesTrazidas = () => ORACOES.filter(([k]) => ler()[k]).length;
export function guardarOracoes(novas) {
  const todas = { ...ler(), ...novas };
  try { localStorage.setItem(CHAVE, JSON.stringify(todas)); } catch { throw new Error('Não há espaço livre neste aparelho para guardar as orações.'); }
  guardadas = todas;
}
export function removerOracoes() { localStorage.removeItem(CHAVE); guardadas = {}; }

// ---------- Leitura do arquivo ou do texto colado ----------
// Página salva pelo Chrome do celular (.mhtml): pega a parte HTML e desfaz o quoted-printable
function htmlDoMhtml(t) {
  const limite = t.match(/boundary="?([^"\r\n;]+)/i)?.[1];
  for (const parte of limite ? t.split('--' + limite) : [t]) {
    const fim = parte.search(/\r?\n\r?\n/), cab = parte.slice(0, fim);
    if (fim < 0 || !/content-type:\s*text\/html/i.test(cab)) continue;
    const corpo = parte.slice(fim);
    if (/quoted-printable/i.test(cab)) {
      const s = corpo.replace(/=\r?\n/g, ''), bytes = [], enc = new TextEncoder();
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) { bytes.push(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
        else bytes.push(...(s.charCodeAt(i) < 128 ? [s.charCodeAt(i)] : enc.encode(s[i])));
      }
      return new TextDecoder().decode(new Uint8Array(bytes));
    }
    if (/base64/i.test(cab)) return new TextDecoder().decode(Uint8Array.from(atob(corpo.replace(/\s+/g, '')), c => c.charCodeAt(0)));
    return corpo;
  }
  return '';
}
const ENTIDADES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', ccedil: 'ç', atilde: 'ã', otilde: 'õ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', acirc: 'â', ecirc: 'ê', ocirc: 'ô', agrave: 'à' };
const limpar = h => h.replace(/<[^>]+>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
  .replace(/&([a-z]+);/gi, (t, n) => { const c = ENTIDADES[n.toLowerCase()]; return !c ? t : /^[A-Z]/.test(n) ? c.toUpperCase() : c; })
  .normalize('NFC').replace(/\s+/g, ' ').trim();

// linhas: { t: texto, povo: negrito (null = não dá para saber, texto colado), nota: itálico ou sublinhado }
function linhasDe(bruto) {
  let t = bruto;
  if (/^(from:|mime-version:|content-type:\s*multipart)/im.test(t.slice(0, 2000)) && /boundary=/i.test(t.slice(0, 4000))) t = htmlDoMhtml(t);
  if (!/<p[\s>]/i.test(t)) return t.split(/\r?\n/).map(l => ({ t: l.normalize('NFC').replace(/\s+/g, ' ').trim(), povo: null, nota: false }));
  return [...t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(([, h]) => {
    const texto = limpar(h), forte = limpar([...h.matchAll(/<(b|strong)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => m[2]).join(' '));
    return { t: texto, povo: !!texto && forte.length >= 0.8 * texto.length, nota: /<[iu]\b[^>]*>/i.test(h) };
  });
}

// ---------- Nosso formato ----------
// blocos: { k: tipo, q: quem reza (CP, CC, 1C...), l: [linhas], c: parte cantada }. Tipos: 'p' presidente, 'r' povo,
// 'v'/'a' diálogo (V. e R.), 'n' orientação do Missal, 't' subtítulo, 'o' "Ou", 'h' divisória
const TITULO = /^ora[cç][aã]o\s+eucar[ií]stica\b/i;
const QUEM = /^(CP ou CC|CP|CC|[1-4]C)\s+/;
const NOTA = /^(Na Missa|Nas Missas|No Tempo Pascal|Da Vig[ií]lia|aqui se mencionam|Conv[eé]m usar|O uso desta)/;
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function blocosDe(linhas) {
  const bs = []; let at = null, comecou = false;
  const abrir = (k, l, q) => { at = { k, l: [l] }; if (q) at.q = q; bs.push(at); };
  let i = 0;
  while (i < linhas.length && (!linhas[i].t || TITULO.test(linhas[i].t) || /^((PARA )?(MISSAS COM CRIAN|DIVERSAS CIRC)|SOBRE A RECONC)/.test(linhas[i].t))) i++;
  for (; i < linhas.length; i++) {
    const { povo, nota } = linhas[i]; let { t } = linhas[i], m;
    if (!t) { at = null; continue; }
    if (/^_{4,}$/.test(t)) { at = null; if (bs.length && bs.at(-1).k !== 'h') bs.push({ k: 'h', l: [] }); continue; }
    if (/^ou:?$/i.test(t)) { at = null; bs.push({ k: 'o', l: ['Ou'] }); continue; }
    if ((m = t.match(/^R:\s*/))) { comecou = true; abrir('r', t.slice(m[0].length)); continue; }
    if ((m = t.match(/^([VR])\.\s*/))) { comecou = true; abrir(m[1] === 'V' ? 'v' : 'a', t.slice(m[0].length)); at = null; continue; }
    if ((m = t.match(QUEM))) { comecou = true; abrir('p', t.slice(m[0].length), m[1]); continue; }
    if (nota || NOTA.test(t)) { abrir('n', t); at = null; continue; }
    if (!comecou && t === t.toUpperCase()) { if (at?.k === 't') at.l.push(t); else abrir('t', t); continue; }
    const santo = /^Santo, Santo, Santo/.test(t);
    if (santo || (povo && at?.k !== 'r')) { abrir('r', t); if (santo) at.c = 'santo'; continue; }
    if (at && at.k !== 't' && (povo !== false || at.k !== 'r')) at.l.push(t);
    else abrir('p', t);
  }
  while (bs.at(-1)?.k === 'h') bs.pop();
  // onde a missa pode ter canto: a cifra escolhida na missa abre nesse ponto
  const primeiro = bs.find(b => b.k === 'v'); if (primeiro) primeiro.c = 'dialogo';
  const epi = bs.find(b => b.k === 'r' && /^(enviai|mandai) (o )?vosso espirito/.test(semAcento(b.l[0]))); if (epi) epi.c = 'epiclese';
  const mist = bs.findIndex(b => b.k === 'p' && /misterio da fe/.test(semAcento(b.l.join(' '))));
  const mem = mist >= 0 && bs.slice(mist).find(b => b.k === 'r'); if (mem) mem.c = 'memorial';
  // termina na doxologia e no Amém do povo (a página esquece o Amém em uma das orações)
  const dox = bs.findLastIndex(ehDoxologia);
  if (dox >= 0 && /(s[eé]culos\.?|\.{3}|…)$/.test(bs[dox].l.at(-1))) {
    const am = bs.slice(dox + 1).find(b => b.k === 'r' && /^amem/.test(semAcento(b.l[0]))) || { k: 'r', l: ['Amém.'] };
    am.c = 'doxologia'; bs.splice(dox + 1, Infinity, am);
  }
  return bs;
}
const ehDoxologia = b => b.k === 'p' && /^por cristo,/.test(semAcento(b.l[0]));
const completa = bs => bs.some(ehDoxologia) && bs.at(-1)?.c === 'doxologia';

// Devolve { id: blocos } das orações completas que o texto traz
export function separarOracoes(bruto) {
  const linhas = linhasDe(bruto), partes = [[]];
  for (const l of linhas) { if (TITULO.test(l.t) && partes.at(-1).some(x => x.t)) partes.push([]); partes.at(-1).push(l); }
  const feitas = {}, incompletas = [];
  for (const p of partes) {
    if (p.filter(x => x.t).length < 40) continue;
    const id = oracaoDoTexto(p.map(x => x.t).join('\n')); if (!id) continue;
    // sobra depois do "Amém" final (rodapé da página, no texto colado)
    let fim = p.length; const dox = p.findLastIndex(x => /por cristo,/i.test(x.t));
    if (dox >= 0) { const a = p.findIndex((x, i) => i > dox && /^R:\s*Am[eé]m/i.test(x.t)); if (a >= 0) fim = a + 1; }
    const bs = blocosDe(p.slice(0, fim));
    if (completa(bs)) feitas[id] = bs; else incompletas.push(id);
  }
  // onde a página abrevia ("Santo, Santo, Santo...", "Por Cristo, com Cristo, e em Cristo ..."), vale o texto inteiro de outra oração
  const todos = [...Object.values(feitas), ...Object.values(ler_())].flat();
  const inteiro = f => todos.filter(b => f(b) && !/(\.{3}|…)$/.test(b.l.at(-1))).sort((a, b) => b.l.length - a.l.length)[0];
  const santo = inteiro(b => b.c === 'santo'), dox = inteiro(ehDoxologia);
  for (const bs of Object.values(feitas)) for (const b of bs) if (/(\.{3}|…)$/.test(b.l.at(-1))) {
    if (b.c === 'santo' && santo) b.l = [...santo.l]; else if (ehDoxologia(b) && dox) b.l = [...dox.l];
  }
  return { feitas, incompletas };
}
const ler_ = () => (typeof localStorage === 'undefined' ? {} : ler());

// ---------- Tela ----------
const QUEM_NOME = { CP: 'Presidente', CC: 'Todos os concelebrantes', '1C': '1º concelebrante', '2C': '2º concelebrante', '3C': '3º concelebrante', '4C': '4º concelebrante', 'CP ou CC': 'Presidente ou concelebrantes' };
// Partes cantadas dentro da oração (número da parte no roteiro da missa). As que vêm antes do texto (orações sem prefácio na
// página de origem) abrem no começo
export const PARTE_DA_ORACAO = { dialogo: 30, santo: 2, epiclese: 31, memorial: 23, doxologia: 24 };
export const cantosNoInicio = blocos => ['dialogo', 'santo'].filter(c => !blocos.some(b => b.c === c));
// canto(parte) devolve o HTML do canto daquela parte na missa (ou '')
export function htmlOracao(blocos, esc, canto = () => '') {
  const linhas = b => b.l.map(l => `<div>${esc(l)}</div>`).join('');
  return `<div class="oracao">${cantosNoInicio(blocos).map(canto).join('')}${blocos.map(b => {
    if (b.k === 'h') return '<hr>';
    const marca = b.k === 'v' ? 'V.' : b.k === 'a' || b.k === 'r' ? 'R.' : b.q || '';
    const nome = b.k === 'v' ? 'Presidente' : marca === 'R.' ? 'Povo' : QUEM_NOME[b.q] || '';
    const cifra = b.c ? canto(b.c) : '';
    return `${b.c === 'dialogo' ? cifra : ''}<div class="o-${b.k}">${marca ? `<abbr title="${esc(nome)}">${esc(marca)}</abbr>` : ''}${linhas(b)}</div>${b.c === 'dialogo' ? '' : cifra}`;
  }).join('')}</div>`;
}
