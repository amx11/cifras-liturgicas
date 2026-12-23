// Gera o PDF de cada Oração Eucarística e confere que nenhuma palavra se perde e nada passa da margem.
// Uso: node tools/testes/pdf-oracoes.mjs <pagina.html> [pasta para guardar os PDFs]
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { separarOracoes } from '../../app/js/oracoes-texto.js';
import { gerarPDF, limpar } from '../../app/js/pdf-missa.js';
import { nomeOracao } from '../../app/js/oracoes.js';
const lib = {};
new Function('exports', 'module', readFileSync(new URL('../../app/vendor/jspdf.umd.min.js', import.meta.url), 'utf8'))(lib, { exports: lib });
const { jsPDF } = lib;
const { feitas } = separarOracoes(readFileSync(process.argv[2], 'utf8'));
const cifra = (rotulo, nome) => ({ rotulo, nome, tom: 'G', soRoteiro: true, linhas: [{ tipo: 'acordes', texto: 'G      D7' }, { tipo: 'letra', texto: `cifra-${rotulo}`, refrao: true }] });
const partes = ['dialogo', 'santo', 'epiclese', 'memorial', 'doxologia'];
const so = s => limpar(s).replace(/\s+/g, '');
let paginas = 0;
for (const [id, oracao] of Object.entries(feitas)) for (const op of [{}, { grande: true, umaPorPagina: true }]) {
  const escrito = []; let doc;
  class Espiao extends jsPDF { constructor(o) { super(o); doc = this; const t = this.text; this.text = (s, x, y, o) => {
    assert.equal(typeof s, 'string');
    const larg = this.getTextWidth(s), fim = o?.align === 'right' ? x : x + larg;
    assert.ok(fim <= 194.5 && x >= 16 && y <= 289, `${id}: passa da margem: ${s}`);
    escrito.push({ s, x, y, p: this.getNumberOfPages() }); return t.call(this, s, x, y, o); }; } }
  const dentro = Object.fromEntries(partes.map(p => [p, cifra(p, 'Canto ' + p)]));
  gerarPDF(Espiao, { titulo: 'Teste', cantos: [{ rotulo: 'Oração Eucarística', nome: nomeOracao(id), linhas: [], oracao, soRoteiro: true }, ...Object.values(dentro)].map((c, i) => (i ? c : { ...c, dentro })) }, op);
  const texto = so(escrito.filter(e => e.x === 27 && !/^(Canto |cifra-|(dialogo|santo|epiclese|memorial|doxologia): |G +D7)/.test(e.s)).map(e => e.s).join(''));
  assert.equal(texto, so(oracao.flatMap(b => b.l).join('')), `${id}: texto diferente`);
  for (const p of partes) assert.equal(escrito.filter(e => e.s === `cifra-${p}`).length, 1, `${id}: cifra de ${p}`);
  paginas += doc.getNumberOfPages();
  if (process.argv[3] && !op.grande) writeFileSync(`${process.argv[3]}/${id}.pdf`, Buffer.from(doc.output('arraybuffer')));
}
console.log(`${Object.keys(feitas).length} orações em PDF, ${paginas} páginas nas duas opções`);
