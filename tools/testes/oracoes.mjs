// Confere a separação das Orações Eucarísticas com a página salva (não fica no repositório).
// Uso: node tools/testes/oracoes.mjs <pagina.html>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { separarOracoes } from '../../app/js/oracoes-texto.js';
import { ORACOES } from '../../app/js/oracoes.js';
const html = readFileSync(process.argv[2], 'utf8');
const so = s => s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').normalize('NFC');
const letras = s => (s.match(/[\p{L}\p{N}]+/gu) || []);
const confere = (feitas, ids, forma) => {
  assert.deepEqual(Object.keys(feitas).sort(), [...ids].sort(), forma);
  for (const [id, bs] of Object.entries(feitas)) {
    const c = bs.map(b => b.c).filter(Boolean);
    for (const x of ['epiclese', 'memorial', 'doxologia']) assert.ok(c.includes(x), `${forma} ${id}: sem ${x}`);
    if (!['I', 'III'].includes(id)) assert.ok(c.includes('dialogo') && c.includes('santo'), `${forma} ${id}: prefácio`);
    assert.ok(!bs.some(b => b.l.some(l => /[<>]|&\w+;|_{3}|^R[:.]|\.\.\.$/.test(l))), `${forma} ${id}: sobra de formatação`);
    assert.ok(!bs.some(b => b.k === 'p' && b.l.some(l => /^Santo, Santo/.test(l))), `${forma} ${id}: Santo fora do povo`);
  }
};
const ids = ORACOES.map(([k]) => k), a = separarOracoes(html).feitas;
confere(a, ids, 'html');
// nenhuma palavra perdida nem trocada, oração por oração (fora as três abreviações completadas e as marcas V., R., CP...)
for (const id of ids) {
  const i = html.search(new RegExp(`id="${id}" data-role="page"`)), corpo = html.slice(html.indexOf('jqm-content', i));
  const ps = [...corpo.slice(0, corpo.indexOf('data-role="panel"')).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => so(m[1]).replace(/\s+/g, ' ').trim());
  while (ps.length && (!ps[0] || /^(ORAÇÃO|PARA MISSAS|MISSAS COM|DIVERSAS|SOBRE A REC)/.test(ps[0]))) ps.shift();
  const fonte = letras(ps.map(t => t.replace(/^(CP ou CC|CP|CC|[1-4]C|[VR][.:])\s*/, '')).filter(t => !/\.\.\.$/.test(t)).join(' '));
  const abreviada = ps.some(t => /\.\.\.$/.test(t));
  if (id === 'DC-I') fonte.push('Amém');   // a página não traz o Amém final desta
  const nosso = letras(a[id].map(b => b.l.join(' ')).join(' '));
  if (!abreviada) assert.deepEqual(nosso, fonte, id);
  else { let k = 0; for (const w of nosso) if (w === fonte[k]) k++; assert.equal(k, fonte.length, `${id}: palavra perdida`); }
}
// texto colado (sem negrito) dá os mesmos blocos; .mhtml do celular também
const colado = [...html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => so(m[1]).replace(/\s+/g, ' ').trim()).join('\n');
const b = separarOracoes(colado).feitas; confere(b, ids, 'colado');
const forma = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k].map(x => [x.k, x.q, x.l.join('|')])]));
for (const id of ids) { const x = forma({ [id]: a[id] }), y = forma({ [id]: b[id] }); if (x !== y) console.log(`colado difere em ${id}`); }
const qp = [...Buffer.from(html, 'utf8')].map(c => (c === 61 || c > 126 ? '=' + c.toString(16).toUpperCase().padStart(2, '0') : String.fromCharCode(c))).join('').replace(/([^\n]{70})(?=[^\n=])(?<!=.?)/g, '$1=\r\n');
const mh = `From: <Saved by Blink>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related;\r\n\ttype="text/html";\r\n\tboundary="--Fim--x"\r\n\r\n----Fim--x\r\nContent-Type: text/html\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n${qp}\r\n----Fim--x--`;
assert.equal(forma(separarOracoes(mh).feitas), forma(a), 'mhtml');
// texto cortado ou outro assunto é recusado
assert.deepEqual(separarOracoes(colado.slice(0, 5000)).feitas, {}); assert.deepEqual(separarOracoes('Pai nosso\n'.repeat(80)).feitas, {});
console.log(`${ids.length} orações, ${Object.values(a).flat().length} blocos, ${(JSON.stringify(a).length / 1024).toFixed(0)} KB`);
if (process.argv[3]) for (const x of a[process.argv[3]]) console.log(x.k, x.q || '', x.c ? `<${x.c}>` : '', x.l.join(' / '));
