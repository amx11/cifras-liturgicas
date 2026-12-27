// Confere a leitura da melodia da partitura (app/js/melodia-tocar.js). Uso: node tools/testes/melodia.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync, strFromU8 } from '../../app/vendor/fflate.mjs';
import { notasDaMelodia } from '../../app/js/melodia-tocar.js';

const n = (step, extra = '') => `<note>${extra}<pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note>`;
const c = (miolo, antes = '', depois = '') => `<measure>${antes}${miolo}${depois}</measure>`;
const xml = (...comp) => `<score-partwise><part id="P1">${c('', '<attributes><divisions>1</divisions></attributes><sound tempo="60"/>')}${comp.join('')}</part></score-partwise>`;
const nomes = x => notasDaMelodia(x).map(v => ({ 60: 'C', 62: 'D', 64: 'E', 65: 'F', 67: 'G' })[v.midi]).join('');
const fr = '<barline location="left"><repeat direction="forward"/></barline>';
const tr = '<barline location="right"><repeat direction="backward"/></barline>';
const fim = (num, extra = '') => [`<barline location="left"><ending number="${num}" type="start"/></barline>`, `<barline location="right"><ending number="${num}" type="stop"/>${extra}</barline>`];

assert.equal(nomes(xml(c(n('C')), c(n('D')))), 'CD');
assert.equal(nomes(xml(c(n('C')), c(n('D'), fr, tr), c(n('E')))), 'CDDE', 'ritornelo');
assert.equal(nomes(xml(c(n('C')), c(n('D'), '', tr), c(n('E')))), 'CDCDE', 'volta ao começo');
assert.equal(nomes(xml(c(n('C')), c(n('D'), fim(1)[0], fim(1, '<repeat direction="backward"/>')[1]), c(n('E'), ...fim(2)), c(n('F')))), 'CDCEF', 'casas 1 e 2');
assert.equal(nomes(xml(c(n('C') + n('G', '<chord/>') + `<note><pitch><step>D</step><octave>4</octave></pitch><duration>1</duration><voice>2</voice></note>`))), 'G', 'só a voz de cima');
const lig = notasDaMelodia(xml(c(n('C', '<tie type="start"/>')), c(n('C', '<tie type="stop"/>')), c('<note><rest/><duration>1</duration><voice>1</voice></note>' + n('D'))));
assert.deepEqual(lig.map(v => [v.inicio, v.dur]), [[0, 2], [3, 1]], 'ligadura e pausa');

// todas as partituras do acervo rendem notas em ordem
const pasta = fileURLToPath(new URL('../../app/data/musicxml/', import.meta.url));
const ruins = [];
for (const f of readdirSync(pasta).filter(f => f.endsWith('.mxl'))) {
  const z = unzipSync(readFileSync(pasta + f));
  const v = notasDaMelodia(strFromU8(z[Object.keys(z).find(k => /xml$/i.test(k) && !k.startsWith('META'))]));
  if (v.length < 4 || v.some((x, i) => !(x.dur > 0 && x.midi > 20 && x.midi < 110) || (i && x.inicio < v[i - 1].inicio))) ruins.push(f);
}
console.log('partituras sem melodia legível:', ruins.length, ruins.slice(0, 20).join(' '));
assert.ok(ruins.length < 15);
console.log('ok');
