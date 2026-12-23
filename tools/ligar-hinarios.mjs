// Descobre o número de cada canto no hinário e grava app/data/hinarios.json (só id, página e número; nenhum texto).
// Uso: node tools/ligar-hinarios.mjs <pasta com toledo.pdf, rondonopolis.pdf, nordeste1.pdf>
import { readFileSync, writeFileSync } from 'node:fs';
import { separarHinario, FORMATOS } from '../app/js/hinario-separar.js';
globalThis.DOMMatrix ??= class {}; globalThis.Path2D ??= class {}; globalThis.ImageData ??= class {};
const pdfjs = await import('../app/vendor/pdf.min.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../app/vendor/pdf.worker.min.mjs', import.meta.url).href;
const pasta = process.argv[2], so = process.argv[3], // opcional: só um hinário, para rodar em paralelo
   arq = 'app/data/adicionadas.json', dados = JSON.parse(readFileSync(arq, 'utf8'));
const H = [['toledo', 'Hinário de Toledo (PR)', /Toledo/], ['rondonopolis', 'Hinário de Rondonópolis (MT)', /Rondon/], ['nordeste1', 'Hinário do Regional Nordeste 1 (CE)', /Nordeste/]];
let antigos = []; try { antigos = JSON.parse(readFileSync('app/data/hinarios.json', 'utf8')).hinarios; } catch { /* primeira vez */ }
const saida = [];
for (const [id, nome, re] of H.filter(h => !so || h[0] === so)) {
  const ms = dados.musicas.filter(m => m.fonteNome && re.test(m.fonteNome)), bytes = readFileSync(`${pasta}/${id}.pdf`);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise, cantos = [];
  for (const m of ms) {
    const pagina = +m.fonteNome.match(/página (\d+)/)[1]; let achou = null;
    for (const p of [pagina, pagina - 1]) {
      const tc = await (await doc.getPage(p)).getTextContent();
      const linhas = tc.items.map(i => i.str).join('\n');
      const nums = [...new Set([...linhas.matchAll(/(?:^|\n)\s*(\d{1,4})\s*[.\-–]/g)].map(x => +x[1]))];
      for (const numero of nums) {
        const r = await separarHinario(pdfjs, doc, id, [{ id: m.id, pagina: p, numero, nome: m.nome }]);
        const nota = r.feitos.get(m.id)?.nota || 0;
        if (nota > (achou?.nota || 0)) achou = { id: m.id, pagina: p, numero, nota };
        if (nota === 1) break;
      }
      if (achou?.nota === 1) break;
    }
    if (achou) { if (achou.nota < 1) console.log('PARECIDO, conferir', m.id, m.nome, achou); delete achou.nota; cantos.push(achou); } else console.log('SEM NÚMERO', m.id, pagina, m.nome);
  }
  saida.push({ id, nome, url: antigos.find(h => h.id === id)?.url || '', bytes: bytes.length, cantos });
  console.log(id, cantos.length, 'de', ms.length);
}
if (so) writeFileSync(`${pasta}/${so}.json`, JSON.stringify(saida[0]));
else writeFileSync('app/data/hinarios.json', JSON.stringify({ hinarios: saida }, null, 1) + '\n');
