// Gera app/data/melodias.json: a melodia (1ª pauta, voz 1) de cada partitura do acervo (app/data/musicxml/<id>.mxl),
// como sequência de alturas MIDI sem as repetições seguidas. O app (js/reconhecer-melodia.js) compara com ela a
// melodia ouvida numa gravação para dizer que música é e em que tom foi tocada.
// Uso: node tools/gerar-melodias.mjs   (depois de tools/ligar-partituras.mjs)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const { unzipSync, strFromU8 } = await import(pathToFileURL(RAIZ + 'app/vendor/fflate.mjs'));
const PASSO = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function lerMxl(caminho) {
  const zip = unzipSync(readFileSync(caminho));
  const cont = zip['META-INF/container.xml'] && strFromU8(zip['META-INF/container.xml']);
  const nome = cont?.match(/full-path="([^"]+)"/)?.[1] || Object.keys(zip).find(k => !k.startsWith('META-INF') && /\.(xml|musicxml)$/i.test(k));
  return strFromU8(zip[nome]);
}
const tag = (x, t) => x.match(new RegExp(`<${t}[^>]*>([^<]*)</${t}>`))?.[1];
function melodia(xml) {
  const parte = xml.match(/<part [^>]*>([\s\S]*?)<\/part>/)?.[1] || '';
  const r = [];
  for (const [, nota] of parte.matchAll(/<note[^>]*>([\s\S]*?)<\/note>/g)) {
    if (/<chord\/>|<grace/.test(nota)) continue;
    if ((tag(nota, 'staff') || '1') !== '1' || (tag(nota, 'voice') || '1') !== '1') continue;
    const passo = tag(nota, 'step');
    if (!passo) continue;
    const midi = 12 * (+tag(nota, 'octave') + 1) + PASSO[passo] + (+(tag(nota, 'alter') || 0));
    if (r.at(-1) !== midi) r.push(midi);   // repetição seguida não conta (nota picotada ou unida não muda a melodia)
  }
  return r;
}

const dados = JSON.parse(readFileSync(RAIZ + 'app/data/musicas.json', 'utf8'));
const porId = new Map(dados.musicas.map(m => [String(m.id), m]));
const musicas = [];
for (const arq of readdirSync(RAIZ + 'app/data/musicxml').filter(f => f.endsWith('.mxl')).sort((a, b) => parseInt(a) - parseInt(b))) {
  const id = arq.replace('.mxl', ''), m = porId.get(id);
  if (!m?.musicxml) continue;
  const n = melodia(lerMxl(`${RAIZ}app/data/musicxml/${arq}`));
  if (n.length >= 8) musicas.push({ c: 'a' + id, n });
}
writeFileSync(RAIZ + 'app/data/melodias.json', JSON.stringify({ gerado: new Date().toISOString(), musicas }));
console.log(`${musicas.length} melodias → app/data/melodias.json (${(JSON.stringify(musicas).length / 1024).toFixed(0)} KB)`);
