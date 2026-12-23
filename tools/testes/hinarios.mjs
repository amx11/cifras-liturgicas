// Confere a separação dos hinários com os PDFs reais (não ficam no repositório).
// Uso: node tools/testes/hinarios.mjs <pasta com toledo.pdf, rondonopolis.pdf, nordeste1.pdf>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { separarHinario } from '../../app/js/hinario-separar.js';
import { ehAcorde, transporChordPro } from '../../app/js/cifra.js';
globalThis.DOMMatrix ??= class {}; globalThis.Path2D ??= class {}; globalThis.ImageData ??= class {};
const pdfjs = await import('../../app/vendor/pdf.min.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../app/vendor/pdf.worker.min.mjs', import.meta.url).href;
const ler = f => JSON.parse(readFileSync(new URL(`../../app/data/${f}`, import.meta.url), 'utf8'));
const musicas = new Map(ler('adicionadas.json').musicas.map(m => [m.id, m]));
for (const m of musicas.values()) if (m.hinario) assert.ok(!m.chordpro && !m.fonte, `${m.id}: o acervo publicado não leva texto nem link`);
for (const h of ler('hinarios.json').hinarios) {
  const cantos = h.cantos.map(c => ({ ...c, nome: musicas.get(c.id).nome }));
  const { feitos, faltam } = await separarHinario(pdfjs, new Uint8Array(readFileSync(`${process.argv[2]}/${h.id}.pdf`)), h.id, cantos);
  assert.deepEqual(faltam, [], h.id);
  let acordes = 0;
  // o texto é mesmo o daquele canto: a frase do nome aparece igual (conferidos à mão: "nós somos/fomos", "Tua Palavra", "toda a parte")
  const redacaoDiferente = new Set([950007, 950057, 950083]);
  for (const [id, { nota }] of feitos) assert.ok(nota === 1 || (redacaoDiferente.has(id) && nota >= 0.8), `${id}: letra de outro canto?`);
  for (const [id, { chordpro }] of feitos) {
    const ac = [...chordpro.matchAll(/\[([^\]]*)\]/g)].map(x => x[1]); acordes += ac.length;
    assert.ok(ac.every(ehAcorde), `${id}: acorde que não transpõe: ${ac.filter(a => !ehAcorde(a))}`);
    if (h.id === 'toledo') { assert.ok(ac.length >= 3, `${id}: sem cifra`); assert.notEqual(transporChordPro(chordpro, 2, false), chordpro); }
    for (const l of chordpro.split('\n')) assert.ok(l.replace(/\[[^\]]*\]/g, '').length <= 75, `${id}: linha longa: ${l}`);
  }
  console.log(`${h.id}: ${feitos.size} cantos, ${acordes} acordes`);
}
