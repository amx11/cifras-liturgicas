// Versões: só a MELODIA pode mudar. Duas cifras são versões da mesma música quando a LETRA é IDÊNTICA (regra do dono).
// "Idêntica" = as mesmas palavras, na mesma ordem, ignorando só o que não é letra: acordes, maiúsculas, acentos,
// pontuação, hífen de sílaba, rótulos de linha ("R.:", "1.", "S.:"), marcas de repetição ("/: :/", "(2x)", "bis")
// e quebras de linha. Qualquer palavra a mais, a menos ou diferente (inclusive erro de digitação) separa as músicas.
// Título, autor, tom e o texto do Missal NÃO agrupam. Gera app/data/versoes.json: { grupos: [[chave, ...], ...] }
// (1ª = principal) e, com -r, a lista das quase iguais para conferir erros de digitação.
// Roda por último no reprocessamento (e depois de importar canais). Uso: node tools/agrupar-versoes.mjs [-v] [-r caminho.csv]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseChordPro } from '../app/js/cifra.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const V = process.argv.includes('-v');
const iR = process.argv.indexOf('-r'), RELATORIO = iR > 0 ? process.argv[iR + 1] : null;
const MIN_PALAVRAS = 6;                     // letras de uma ou duas palavras não identificam música
const FONTES = [['musicas.json', 'a', 0], ['adicionadas.json', 'x', 1], ['canal.json', 'y', 2], ['salmodiai.json', 'y', 2], ['pasta.json', 'p', 3]];
const todas = [];
for (const [arq, pre, pref] of FONTES) {
  if (!existsSync(RAIZ + 'app/data/' + arq)) continue;
  for (const m of JSON.parse(readFileSync(RAIZ + 'app/data/' + arq, 'utf8')).musicas) if (m.chordpro) todas.push({ chave: pre + m.id, pref, m });
}
const txt = l => (l.segs || []).map(s => s.texto).join('');
// O que NÃO é letra e some antes de comparar: créditos ("L.: ... M.: ..."), notas de arranjo ("Melodia opcional - tom D",
// "VERSÃO SIMPLIFICADA", a legenda "† = linha recitada"), rubricas "(intro)", "(repete refrão)", rótulos de linha ("R.", "T.", "S:",
// "1.", "b)", "(S)"), acordes escritos como texto ("A B CO", "C G/B Am", "(B7)1") e marcas de repetição.
// A letra esticada na melodia ("Aaaamém") conta como "amém", e o espaço entre palavras não conta ("todo-poderoso" = "todo poderoso").
const ROTULO = /^\s*(?:r(?:\s*[.:)\-–]|\s+|$)|refr\w*\s*:?|bis\b|\d+\s*[ªa-c]?\s*[.)\-–:]|[a-z]\s*\)|[a-z]\.\s+|[a-z]{1,4}\.?\s*:)\s*/i;
const ACORDE = /^\(?[A-G][#b]?(?:m|M|maj|min|dim|aug|sus|add|o|º|°|\+|-)*\d*(?:\([^)]*\))?(?:\/[A-G][#b]?)?\)?[¹²³\d]*$|^(?:CO|DC|DS|%)$/;
const NAO_LETRA = [/^\s*(?:l\s*\.?\s*e\s*m|l\s*\/\s*m|l|m)\s*\.?\s*:/i, /arquipoa|adapt\./i, /^\s*\*?\s*(?:vers[aã]o simplificada|melodia opcional|outra op[cç][aã]o)/i,
  /linha recitada/i, /^\s*D\.?\s*[CS]\.?\s*$/, /\bDTC\b/,  /^\s*\(\s*(?:intro|interl|repete|para\b|bis\b)/i, /^\s*intro\b/i];
const palavras = linha => {
  const bruta = linha.replace(/[¹²³]/g, '').replace(/\(\s*[A-G][#b]?[A-Za-z0-9#\/]*(?:\([^()]*\))?[A-Za-z0-9#\/]*\s*\)\d*/g, ' ').replace(/\(\s*[A-Za-z]\s*\)/g, ' ').replace(/[\s.]+R\.?\s*$/, '');
  if (NAO_LETRA.some(re => re.test(bruta))) return [];
  const toks = bruta.trim().split(/\s+/).filter(Boolean);
  if (toks.length >= 2 && toks.filter(t => ACORDE.test(t)).length / toks.length >= 0.75) return [];                     // linha só de acordes
  return bruta.replace(/^\s*ano\s+[abc]\b\s*[-–:]?\s*/i, '').replace(ROTULO, '').replace(/(^|\s)[A-Z]{1,2}\s*:\s/g, ' ').replace(/['’]/g, '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\(\s*\d+\s*x\s*\)|\b\d+\s*x\b|\(\s*bis\s*\)|\bbis\b/g, ' ').replace(/-+/g, '')      // (2x), bis e o hífen de sílaba
    .replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean).map(w => w.replace(/(.)\1{2,}/g, '$1'));
};
for (const x of todas) {
  const { linhas } = parseChordPro(x.m.chordpro);
  x.w = linhas.filter(l => l.tipo === 'letra').flatMap(l => palavras(txt(l)));
  x.chaveTexto = x.w.join('');           // sem espaços: "glo ria" e "glória" são a mesma letra
}
const porTexto = new Map();
for (const x of todas) if (x.w.length >= MIN_PALAVRAS) (porTexto.get(x.chaveTexto) || porTexto.set(x.chaveTexto, []).get(x.chaveTexto)).push(x);
const saida = [...porTexto.values()].filter(g => g.length > 1)
  .map(g => g.sort((a, b) => a.pref - b.pref || a.m.id - b.m.id).map(x => x.chave))
  .sort((a, b) => b.length - a.length);
writeFileSync(RAIZ + 'app/data/versoes.json', JSON.stringify({ regra: 'letra idêntica (só a melodia muda)', grupos: saida }));
if (V) for (const g of saida.slice(0, 20)) console.log(g.length, g.map(c => todas.find(x => x.chave === c).m.nome).slice(0, 3).join(' / '));
console.log(`${saida.length} músicas com mais de uma versão (${saida.reduce((n, g) => n + g.length, 0)} cifras)`);

// Quase iguais (letra com 1 a 3 palavras de diferença, ou 97% iguais) que NÃO foram agrupadas: costumam ser erro de digitação
// ou de conversão do PDF. O dono corrige a letra e elas passam a agrupar.
if (RELATORIO) {
  const sim = (a, b) => { const B = new Map(); for (const w of b) B.set(w, (B.get(w) || 0) + 1); let c = 0; for (const w of a) { const n = B.get(w); if (n) { c++; B.set(w, n - 1); } } return c / Math.max(a.length, b.length); };
  const idx = new Map();
  todas.forEach((x, i) => { if (x.w.length >= MIN_PALAVRAS) for (const w of new Set(x.w.slice(0, 8))) (idx.get(w) || idx.set(w, []).get(w)).push(i); });
  const linhas = [['chave_a', 'nome_a', 'chave_b', 'nome_b', 'palavras_a', 'palavras_b', 'parecido']];
  const vistos = new Set();
  todas.forEach((x, i) => {
    if (x.w.length < MIN_PALAVRAS) return;
    const cand = new Set(); for (const w of new Set(x.w.slice(0, 8))) { const l = idx.get(w); if (l && l.length < 300) l.forEach(j => j > i && cand.add(j)); }
    for (const j of cand) {
      const y = todas[j]; if (y.chaveTexto === x.chaveTexto) continue;
      const s = sim(x.w, y.w); if (s < 0.97 || Math.abs(x.w.length - y.w.length) > 3) continue;
      const k = x.chave + '|' + y.chave; if (vistos.has(k)) continue; vistos.add(k);
      linhas.push([x.chave, x.m.nome, y.chave, y.m.nome, x.w.length, y.w.length, s.toFixed(3)]);
    }
  });
  writeFileSync(RELATORIO, '﻿' + linhas.map(l => l.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n'));
  console.log(`${linhas.length - 1} pares quase iguais (não agrupados) em ${RELATORIO}`);
}
