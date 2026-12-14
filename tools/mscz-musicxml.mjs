// Converte os .mscz da arquidiocese (tools/cache/mscz/<id>.mscz) em MusicXML comprimido (.mxl)
// em app/data/musicxml/<id>.mxl, para o Verovio desenhar e transpor a partitura no navegador.
// Uso: node tools/mscz-musicxml.mjs [-v] [--xml] [ids...]
//   --xml  grava também o <id>.musicxml sem compressão (para depurar)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { unzipSync, zipSync, strToU8 } from '../app/vendor/fflate.mjs';
import { mscxDoMscz } from '../app/js/mscx.js';
import { mscxParaMusicXML } from '../app/js/mscx-musicxml.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const ORIGEM = join(RAIZ, 'tools', 'cache', 'mscz');
const DESTINO = join(RAIZ, 'app', 'data', 'musicxml');
const args = process.argv.slice(2), V = args.includes('-v'), XML = args.includes('--xml');
const so = new Set(args.filter(a => /^\d+$/.test(a)));
// originais que a arquidiocese publicou na música errada (o .mscz é de outra música): ficam só com o PDF
const TROCADOS = new Set(['841']);      // 841 "Recebe, ó Pai, esta nossa oblação": o .mscz é o de "Ressuscitou de verdade" (842)

export function paraMxl(xml) {
  const container = '<?xml version="1.0" encoding="UTF-8"?>\n<container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n';
  return zipSync({ 'META-INF/container.xml': strToU8(container), 'score.xml': strToU8(xml) }, { level: 9 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(DESTINO, { recursive: true });
  const ids = existsSync(ORIGEM) ? readdirSync(ORIGEM).filter(f => /^\d+\.mscz$/.test(f)).map(f => f.slice(0, -5)).filter(i => !TROCADOS.has(i)).filter(i => !so.size || so.has(i)).sort((a, b) => a - b) : [];
  const falhas = [], versoes = {};
  let ok = 0, bytes = 0;
  for (const id of ids) {
    try {
      const mscx = mscxDoMscz(unzipSync, new Uint8Array(readFileSync(join(ORIGEM, id + '.mscz'))));
      if (!mscx) throw new Error('sem .mscx dentro do .mscz');
      const v = /<museScore version="([^"]+)"/.exec(mscx);
      versoes[v ? v[1] : '?'] = (versoes[v ? v[1] : '?'] || 0) + 1;
      const xml = mscxParaMusicXML(mscx);
      const mxl = paraMxl(xml);
      writeFileSync(join(DESTINO, id + '.mxl'), mxl);
      if (XML) writeFileSync(join(DESTINO, id + '.musicxml'), xml);
      bytes += mxl.length; ok++;
      if (V) console.log('ok', id, mxl.length);
    } catch (e) { falhas.push([id, e.message]); }
  }
  console.log(`Convertidos: ${ok} de ${ids.length} (${(bytes / 1024).toFixed(0)} KB em ${DESTINO})`);
  console.log('Versões do MuseScore:', JSON.stringify(versoes));
  if (falhas.length) { console.log(`Falhas: ${falhas.length}`); for (const [i, m] of falhas) console.log(' ', i, m); }
}
