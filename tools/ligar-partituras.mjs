// Liga cada partitura em MusicXML (app/data/musicxml/<id>.mxl, de tools/mscz-musicxml.mjs ou tools/pdf-musicxml.py)
// à sua música em app/data/musicas.json: grava m.musicxml (caminho) e m.tomPartitura (tom em que a partitura está
// escrita, no mesmo modo — maior/menor — do tom da cifra, para o app calcular o intervalo da troca de tom).
// Uso: node tools/ligar-partituras.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const { unzipSync, strFromU8 } = await import(pathToFileURL(RAIZ + 'app/vendor/fflate.mjs'));
const { musicxmlParaChordPro } = await import(pathToFileURL(RAIZ + 'app/js/musicxml.js'));
const { detectarTom, semitonsEntre, transporTom } = await import(pathToFileURL(RAIZ + 'app/js/cifra.js'));

const ARQ = RAIZ + 'app/data/musicas.json';
// partitura que não veio do MuseScore: lida do PDF vetorial (tools/pdf-musicxml.py) ou por OMR (Audiveris).
// Com compasso que não fecha ou nota de recitação (brevis), a duração pode estar errada: o app pede para conferir.
const lerJson = f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []);
const avisosPdf = new Map(lerJson(RAIZ + 'tools/cache/pdf-musicxml-avisos.json').map(a => [String(a.id), a]));
const omr = new Set(lerJson(RAIZ + 'tools/cache/omr/aceitas.json').map(String));
const dados = JSON.parse(readFileSync(ARQ, 'utf8'));
const MAIOR = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };

function lerMxl(caminho) {
  const zip = unzipSync(readFileSync(caminho));
  const container = zip['META-INF/container.xml'] && strFromU8(zip['META-INF/container.xml']);
  const nome = container?.match(/full-path="([^"]+)"/)?.[1] || Object.keys(zip).find(k => /\.(xml|musicxml)$/i.test(k) && !k.startsWith('META-INF'));
  return strFromU8(zip[nome]);
}
// Deslocamento (semitons) da partitura em relação à cifra: o que faz mais acordes (raízes) coincidirem.
// É mais seguro que a armadura (músicas modais, armadura de outro tom) e que o 1º acorde (começar na dominante).
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const raizes = cp => { const h = new Array(12).fill(0); for (const [, r, a] of cp.matchAll(/\[([A-G])([#b]?)/g)) h[(SEMI[r] + (a === "#" ? 1 : a === "b" ? -1 : 0) + 12) % 12]++; return h; };
function deslocamento(cifra, partitura) {
  const a = raizes(cifra), b = raizes(partitura);
  if (a.reduce((x, y) => x + y) < 3 || b.reduce((x, y) => x + y) < 3) return null;
  let melhor = null;
  for (let t = 0; t < 12; t++) {
    let n = 0; for (let i = 0; i < 12; i++) n += Math.min(a[i], b[(i + t) % 12]);
    if (!melhor || n > melhor.n) melhor = { t, n };
  }
  return melhor.t;
}
// mesmo modo do tom da cifra: G (partitura) com cifra em Em → Em; Em (partitura) com cifra em G → G
function noModoDe(tom, modelo) {
  if (!tom || !modelo) return tom;
  const menor = t => t.endsWith('m');
  if (menor(tom) === menor(modelo)) return tom;
  return menor(modelo) ? transporTom(tom, -3) + 'm' : transporTom(tom.slice(0, -1), 3);
}

let ligadas = 0, semTom = 0, removidas = 0;
const diferentes = [];
for (const m of dados.musicas) {
  const caminho = `${RAIZ}app/data/musicxml/${m.id}.mxl`;
  if (!existsSync(caminho)) { if (m.musicxml) { delete m.musicxml; delete m.tomPartitura; removidas++; } continue; }
  let tom = null;
  try {
    const xml = lerMxl(caminho);
    const t = m.tom && m.chordpro ? deslocamento(m.chordpro, musicxmlParaChordPro(xml) || '') : null;
    if (t != null) tom = t ? transporTom(m.tom, t) : m.tom;   // a partitura está t semitons acima da cifra
    else tom = detectarTom(musicxmlParaChordPro(xml) || '') || null;
    if (!tom) {   // sem acordes: pela armadura
      const f = xml.match(/<fifths>(-?\d+)<\/fifths>/)?.[1], modo = xml.match(/<mode>(\w+)<\/mode>/)?.[1];
      if (f != null) tom = modo === 'minor' ? transporTom(MAIOR[f], -3) + 'm' : MAIOR[f];
    }
  } catch (e) { console.log(m.id, 'não li o MusicXML:', e.message); continue; }
  tom = noModoDe(tom, m.tom);
  m.musicxml = `data/musicxml/${m.id}.mxl`;
  delete m.partituraDe; delete m.partituraConferir;
  if (!existsSync(`${RAIZ}tools/cache/mscz/${m.id}.mscz`)) {
    const av = avisosPdf.get(String(m.id));
    m.partituraDe = omr.has(String(m.id)) ? 'omr' : 'pdf';
    if (m.partituraDe === 'omr' || !av || av.compassos_que_nao_fecham > 2 || av.cabecas_brevis > 0) m.partituraConferir = true;
  }
  if (tom) m.tomPartitura = tom; else { delete m.tomPartitura; semTom++; }
  if (tom && m.tom && semitonsEntre(tom, m.tom) % 12 !== 0) diferentes.push(`${m.id} (partitura ${tom}, cifra ${m.tom})`);
  ligadas++;
}
writeFileSync(ARQ, JSON.stringify(dados));
console.log(`${ligadas} partituras ligadas · ${semTom} sem tom identificado · ${removidas} removidas (arquivo sumiu)`);
console.log(`${diferentes.length} com a partitura em outro tom que a cifra (o app mostra a partitura no tom da cifra):`, diferentes.slice(0, 30).join(', '));
