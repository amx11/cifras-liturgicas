// Inclui no acervo cantos da Arquidiocese que só têm partitura (os que o repertório cita e ainda não temos),
// sem mexer nos outros: baixa o PDF e o MuseScore, gera o MusicXML e a cifra a partir do MuseScore.
// Uso: node tools/incluir-partitura.mjs <id> [<id>...]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync } from '../app/vendor/fflate.mjs';
import { mscxDoMscz, mscxParaEventos } from '../app/js/mscx.js';
import { mscxParaMusicXML } from '../app/js/mscx-musicxml.js';
import { eventosParaChordPro } from '../app/js/musicxml.js';
import { detectarTom } from '../app/js/cifra.js';
import { paraMxl } from './mscz-musicxml.mjs';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const ARQ = RAIZ + 'app/data/musicas.json';
const BASE = 'https://www.arquipoa.com/';
const H = { 'User-Agent': 'Mozilla/5.0 (cifras-liturgicas)', 'X-Requested-With': 'XMLHttpRequest' };
const PARTE_DO_TEXTO = [[/cordeiro/i, 15], [/aleluia|aclama/i, 3], [/comunh/i, 16], [/entrada/i, 4], [/oferend|ofert/i, 10], [/\bsanto\b/i, 2], [/gl[óo]ria/i, 1], [/salmo/i, 6]];
const post = async c => (await fetch(BASE + c, { method: 'POST', headers: H })).text();

async function baixar(url) {
  for (const forma of ['NFC', 'NFD']) {
    const r = await fetch(encodeURI(decodeURI(url.replace(/&amp;/g, '&')).normalize(forma)).replace(/#/g, '%23'), { headers: { 'User-Agent': H['User-Agent'] } });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
  }
  return null;
}

// acha os títulos na lista de músicas do site
async function titulos(ids) {
  const achados = new Map();
  for (let pagina = 0; pagina < 500 && achados.size < ids.length; pagina++) {
    const r = await fetch(BASE + 'musica/pagina/', { method: 'POST', headers: H, body: new URLSearchParams({ pagina: String(pagina), term: '' }) });
    const blocos = (await r.text()).split('lista-de-musicas-item').slice(1);
    if (!blocos.length) break;
    for (const b of blocos) {
      const id = +(b.match(/\w+\((\d+)\); return false/) || [])[1];
      if (ids.includes(id)) achados.set(id, (b.match(/<p>\s*([\s\S]*?)\s*<\/p>/) || [])[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());
    }
  }
  return achados;
}

const dados = JSON.parse(readFileSync(ARQ, 'utf8'));
const ids = process.argv.slice(2).map(Number).filter(id => id && !dados.musicas.some(m => m.id === id));
if (!ids.length) { console.log('Nada a incluir.'); process.exit(0); }
const nomes = await titulos(ids);
for (const d of ['app/data/partitura', 'app/data/musicxml', 'tools/cache/mscz']) mkdirSync(RAIZ + d, { recursive: true });

for (const id of ids) {
  const titulo = nomes.get(id);
  if (!titulo) { console.log(id, 'não está na lista do site'); continue; }
  const num = titulo.match(/^(\d+)\s*[.)-]\s*(.*)$/);
  const [nome, ...comp] = (num ? num[2] : titulo).split(/\s+[-–]\s+/);
  const parte = PARTE_DO_TEXTO.find(([re]) => re.test(titulo))?.[1];
  const ano = titulo.match(/\bano ([ABC])\b/i)?.[1].toUpperCase();
  const m = { id, titulo, tempos: /\d\s*DTC/i.test(titulo) ? [5] : [], partes: parte ? [parte] : [], categorias: [], anos: ano ? ['ABC'.indexOf(ano) + 1] : [],
    numero: num ? +num[1] : null, nome: nome.trim(), complemento: comp.join(' - ').trim() };

  const link = async (tipo, ext) => ((await post(`musica/${tipo}/${id}`)).match(new RegExp(`href="(https://www\\.arquipoa\\.com/uploads/[^"]+\\.${ext})"`, 'i')) || [])[1];
  const pdf = await link('modalPartitura', 'pdf');
  if (pdf) {
    const b = await baixar(pdf);
    if (b?.subarray(0, 4).toString() === '%PDF') {
      if (existsSync(`${RAIZ}app/data/partitura/${id}.pdf`)) throw new Error(`já existe app/data/partitura/${id}.pdf`);
      writeFileSync(`${RAIZ}app/data/partitura/${id}.pdf`, b);
      m.partitura = pdf; m.partituraLocal = m.originalPdf = `data/partitura/${id}.pdf`;
    }
  }
  const yt = (await post(`musica/modalYoutube/${id}`)).match(/youtube\.com\/embed\/([\w-]{6,})/);
  if (yt) m.youtube = yt[1];

  const muse = await link('modalMuse', 'mscz');
  const z = muse && await baixar(muse);
  if (z?.[0] === 0x50) {
    writeFileSync(`${RAIZ}tools/cache/mscz/${id}.mscz`, z);
    const mscx = mscxDoMscz(unzipSync, new Uint8Array(z));
    writeFileSync(`${RAIZ}app/data/musicxml/${id}.mxl`, paraMxl(mscxParaMusicXML(mscx)));
    m.musicxml = `data/musicxml/${id}.mxl`;
    const cifra = eventosParaChordPro(mscxParaEventos(mscx));
    if (cifra) {
      m.chordpro = cifra; m.temCifra = cifra.includes('['); m.tom = m.tomPartitura = detectarTom(cifra);
      m.daPartitura = { formato: 'musescore', revisar: true, duvidas: [] };
    }
  }
  if (!m.partitura && !m.chordpro) { console.log(id, 'sem partitura nem MuseScore: não incluído'); continue; }
  const i = dados.musicas.findIndex(x => x.nome.localeCompare(m.nome, 'pt-BR') > 0);    // sem reordenar os outros
  dados.musicas.splice(i < 0 ? dados.musicas.length : i, 0, m);
  console.log(`${id} incluído: ${m.nome} | parte ${parte ?? '—'} | tom ${m.tom ?? '—'}\n${m.chordpro || '(só partitura)'}\n`);
}
writeFileSync(ARQ, JSON.stringify(dados));
