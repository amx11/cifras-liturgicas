// Modelo da partitura escrita no editor (js/editor-partitura.js) e conversão para MusicXML (desenhado pelo Verovio).
// Sem DOM: roda no navegador e no Node.
//
// modelo = { v: 1, titulo, fifths (-7..7: armadura), modo: 'major'|'minor', compasso: [4, 4], clave: 'G'|'F',
//   andamento (semínimas por minuto), estrofes (nº de linhas de letra), eventos: [evento] }
// evento = { a: 'F#4' | null (pausa), d: 'w'|'h'|'q'|'e'|'s', p: 0|1 (ponto), lig: liga com a próxima nota,
//   c: 'G7' (acorde que entra nesta nota), s: ['Glo', 'ri'] (sílaba de cada estrofe), h: [true] (a palavra continua),
//   mel: a nota continua a sílaba anterior (melisma), jun: a nota leva duas sílabas (elisão "que‿eu") }
// modelo.letras = ['texto da estrofe 1', ...]: a letra inteira, com acordes como na cifra ("[G]Louvai o Se[C]nhor").
//   Quando existe, as sílabas e os acordes de cada nota saem dela (aplicarLetras): a pessoa escreve a melodia e
//   cola a letra; o app separa as sílabas e põe uma em cada nota.
import { silabasPalavra } from './cifra.js';

export const DURACOES = { w: 32, h: 16, q: 8, e: 4, s: 2 };          // em divisões (8 por semínima)
const TIPO = { 32: 'whole', 16: 'half', 8: 'quarter', 4: 'eighth', 2: '16th' };
const DIVISOES = 8;
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ORDEM_SUST = 'FCGDAEB';

export const novoModelo = (o = {}) => ({ v: 1, titulo: '', fifths: 0, modo: 'major', compasso: [4, 4], clave: 'G', andamento: 80, estrofes: 1, eventos: [], ...o });
export const duracaoEvento = e => DURACOES[e.d] * (e.p ? 1.5 : 1);
export const capacidadeCompasso = ([n, d]) => n * (32 / d);

export function lerAltura(a) {
  const m = /^([A-G])(#{1,2}|b{1,2})?(-?\d)$/.exec(a || '');
  if (!m) return null;
  const alt = !m[2] ? 0 : m[2][0] === '#' ? m[2].length : -m[2].length;
  return { passo: m[1], alt, oitava: +m[3], midi: 12 * (+m[3] + 1) + SEMI[m[1]] + alt };
}
export const alturaTexto = (passo, alt, oitava) => passo + (alt > 0 ? '#'.repeat(alt) : 'b'.repeat(-alt)) + oitava;

// alteração que a armadura dá a cada nota (ex.: fifths 2 → F e C sustenidos)
export function alteracaoDaArmadura(fifths, passo) {
  if (fifths > 0) return ORDEM_SUST.slice(0, fifths).includes(passo) ? 1 : 0;
  if (fifths < 0) return ORDEM_SUST.split('').reverse().join('').slice(0, -fifths).includes(passo) ? -1 : 0;
  return 0;
}

// Tom (nome) da armadura: fifths + modo → 'D', 'Bm'...
const MAIORES = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };
const MENORES = { '-7': 'Ab', '-6': 'Eb', '-5': 'Bb', '-4': 'F', '-3': 'C', '-2': 'G', '-1': 'D', 0: 'A', 1: 'E', 2: 'B', 3: 'F#', 4: 'C#', 5: 'G#', 6: 'D#', 7: 'A#' };
// com a escala conhecida (partitura ouvida: js/escalas.js), a tônica é a dela — Ré dórico tem a armadura de Dó, mas
// o tom é Ré menor (Dm), não Lá menor
const CIFRA_PC = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const tomDoModelo = m => m.escala && Number.isInteger(m.escala.tonica)
  ? CIFRA_PC[m.escala.tonica] + (m.modo === 'minor' ? 'm' : '')
  : m.modo === 'minor' ? MENORES[m.fifths] + 'm' : MAIORES[m.fifths];
export const TONS_EDITOR = [...Object.entries(MAIORES).map(([f, t]) => ({ fifths: +f, modo: 'major', nome: t })),
  ...Object.entries(MENORES).map(([f, t]) => ({ fifths: +f, modo: 'minor', nome: t + 'm' }))]
  .filter(t => Math.abs(t.fifths) <= 6).sort((a, b) => a.fifths - b.fifths);

// ---------- Letra → sílabas ----------
const UMA_SILABA = new Set(['ao', 'aos', 'Ao', 'Aos', 'AO', 'AOS']);
const NUCLEO = /^([^\p{L}]*)([\p{L}'’-]*?)([^\p{L}]*)$/u;
function silabasDe(palavra) {   // "Senhor," → ["Se", "nhor,"]; hífen escrito pela pessoa manda
  const [, antes = '', meio = '', depois = ''] = NUCLEO.exec(palavra) || [];
  if (!meio) return [palavra];
  let partes;
  if (meio.includes('-')) partes = meio.split('-').filter(Boolean);
  else if (UMA_SILABA.has(meio)) partes = [meio];
  else { const idx = silabasPalavra(meio); partes = []; [...meio].forEach((ch, i) => { partes[idx[i]] = (partes[idx[i]] || '') + ch; }); partes = partes.filter(Boolean); }
  partes[0] = antes + partes[0]; partes[partes.length - 1] += depois;
  return partes;
}
// Texto da estrofe (com acordes "[G]" como na cifra) → [{ s: 'Lou', h: true (a palavra continua), c: 'G' }]
// "que_eu" (sublinhado) = elisão: as duas sílabas vão juntas na mesma nota ("que‿eu").
export function silabasDoTexto(texto) {
  const acordes = [];   // [posição no texto limpo, acorde]
  let limpo = '';
  for (const m of String(texto || '').matchAll(/\[([^\]]*)\]|([^[]+|\[)/g)) {
    if (m[1] != null) { if (m[1].trim()) acordes.push([limpo.length, m[1].trim()]); } else limpo += m[2];
  }
  const out = [];
  for (const m of limpo.matchAll(/\S+/g)) {
    let pos = m.index;
    const pedacos = m[0].split('_');
    const sil = [];
    pedacos.forEach((p, k) => {
      const ss = silabasDe(p).map(t => { const r = { s: t, ini: pos, fim: pos + t.length }; pos += t.length; return r; });
      pos += 1;   // o "_"
      if (k > 0 && sil.length && ss.length) { const a = sil.pop(), b = ss.shift(); sil.push({ s: a.s + '‿' + b.s, ini: a.ini, fim: b.fim }); }
      sil.push(...ss);
    });
    sil.forEach((x, k) => out.push({ s: x.s, h: k < sil.length - 1, ini: x.ini, fim: x.fim }));
  }
  // acorde vai para a sílaba onde ele está (ou a seguinte, se estiver num espaço)
  for (const [p, c] of acordes) {
    const alvo = out.find(x => p < x.fim) || out.at(-1);
    if (alvo && !alvo.c) alvo.c = c;
  }
  return out.map(({ s, h, c }) => (c ? { s, h, c } : { s, h }));
}
// nota que só continua o som da anterior (ligadura de valor): não recebe sílaba
const continuacao = (evs, i) => !!(evs[i - 1]?.lig && evs[i - 1].a && evs[i - 1].a === evs[i]?.a);
// Põe as sílabas de modelo.letras nas notas. Devolve { eventos (cópias com s/h/c), sobras: [nº de sílabas que
// sobraram por estrofe], semLetra: nº de notas da 1ª estrofe sem sílaba }
export function aplicarLetras(modelo) {
  const letras = (modelo.letras || []).map(t => (t || '').trim());
  if (!letras.some(Boolean)) return { eventos: modelo.eventos, sobras: [], semLetra: 0, usaLetras: false };
  const eventos = modelo.eventos.map(e => ({ ...e, s: [...(e.s || [])], h: [...(e.h || [])] }));
  const sobras = [];
  let semLetra = 0;
  letras.forEach((texto, k) => {
    const sil = silabasDoTexto(texto);
    let j = 0;
    eventos.forEach((ev, i) => {
      ev.s[k] = ''; ev.h[k] = false;
      if (!ev.a || ev.mel || continuacao(eventos, i)) return;
      if (j >= sil.length) { if (k === 0) semLetra++; return; }
      let x = sil[j++];
      if (ev.jun && j < sil.length) { const y = sil[j++]; x = { s: x.s + '‿' + y.s, h: y.h, c: x.c || y.c }; }
      ev.s[k] = x.s; ev.h[k] = x.h;
      if (x.c && (k === 0 || !ev.c)) ev.c = x.c;   // acordes: os da 1ª estrofe valem para todas
    });
    sobras[k] = Math.max(0, sil.length - j);
  });
  return { eventos, sobras, semLetra, usaLetras: true };
}

// cifra "G7/B" → <harmony>
const KIND = [[/^(maj7|7M|7\+)$/, 'major-seventh'], [/^m7\(?b5\)?$|^ø/, 'half-diminished'], [/^(m7)$/, 'minor-seventh'], [/^(dim7|º7|°7)$/, 'diminished-seventh'],
  [/^(m6)$/, 'minor-sixth'], [/^(m|min|-)/, 'minor'], [/^(dim|º|°)/, 'diminished'], [/^(aug|\+|5\+)/, 'augmented'], [/^sus4|^4$/, 'suspended-fourth'],
  [/^sus2/, 'suspended-second'], [/^6/, 'major-sixth'], [/^9/, 'dominant-ninth'], [/^7/, 'dominant'], [/^$/, 'major']];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function harmony(cifra) {
  const m = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/.exec((cifra || '').trim());
  if (!m) return '';
  const alt = s => (s === '#' ? '<root-alter>1</root-alter>' : s === 'b' ? '<root-alter>-1</root-alter>' : '');
  const kind = (KIND.find(([re]) => re.test(m[3])) || [0, 'major'])[1];
  const baixo = m[4] ? `<bass><bass-step>${m[4]}</bass-step>${m[5] ? `<bass-alter>${m[5] === '#' ? 1 : -1}</bass-alter>` : ''}</bass>` : '';
  return `<harmony><root><root-step>${m[1]}</root-step>${alt(m[2])}</root><kind text="${esc(m[3])}">${kind}</kind>${baixo}</harmony>`;
}

// duração em pedaços que existem na escrita (com ponto ou não), do maior para o menor
const PEDACOS = [48, 32, 24, 16, 12, 8, 6, 4, 3, 2];
function quebrar(dur) { const r = []; for (const p of PEDACOS) while (dur >= p) { r.push(p); dur -= p; } return r; }
const tipoDe = p => (TIPO[p] ? { tipo: TIPO[p], ponto: false } : { tipo: TIPO[p / 1.5], ponto: true });

// Divide os eventos em compassos (nota que passa da barra é dividida e ligada) e gera o MusicXML.
// Devolve { xml, pecas }: pecas[i] = índice do evento que gerou a i-ésima nota/pausa desenhada (para clicar e selecionar).
export function modeloParaMusicXML(modelo) {
  const md0 = { ...novoModelo(), ...modelo };
  const md = { ...md0, eventos: aplicarLetras(md0).eventos, estrofes: Math.max(md0.estrofes || 1, (md0.letras || []).filter(Boolean).length) };
  const cap = capacidadeCompasso(md.compasso);
  const compassos = [[]];
  let usado = 0;
  md.eventos.forEach((ev, idx) => {
    let resto = duracaoEvento(ev), primeiro = true;
    while (resto > 0) {
      if (usado >= cap) { compassos.push([]); usado = 0; }
      const cabe = Math.min(resto, cap - usado), ultimoBloco = cabe === resto;
      const partes = quebrar(cabe);
      partes.forEach((p, k) => {
        compassos.at(-1).push({ ev, idx, dur: p, inicio: primeiro && k === 0, fim: ultimoBloco && k === partes.length - 1 });
        resto -= p; usado += p;
      });
      primeiro = false;
    }
  });
  if (!md.eventos.length) compassos[0].push({ ev: { a: null, d: 'w' }, idx: -1, dur: cap, inicio: true, fim: true, vazio: true });
  const pecas = [];
  const estrofes = Math.max(1, md.estrofes || 1);
  const dentroPalavra = Array(estrofes).fill(false);
  let ligadoAntes = false;
  const xmlCompassos = compassos.map((itens, n) => {
    const alteradas = new Map();   // acidentes que valem até o fim do compasso: "F4" → alteração
    let corpo = '';
    if (n === 0) {
      corpo += `<attributes><divisions>${DIVISOES}</divisions><key><fifths>${md.fifths}</fifths><mode>${md.modo}</mode></key>` +
        `<time><beats>${md.compasso[0]}</beats><beat-type>${md.compasso[1]}</beat-type></time>` +
        (md.clave === 'F' ? '<clef><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>') + '</attributes>' +
        `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${md.andamento}</per-minute></metronome></direction-type><sound tempo="${md.andamento}"/></direction>`;
    }
    for (const it of itens) {
      const { ev } = it;
      if (it.inicio && ev.c) corpo += harmony(ev.c);
      const { tipo, ponto } = it.vazio ? { tipo: 'whole', ponto: false } : tipoDe(it.dur);
      pecas.push(it.idx);
      const alt = lerAltura(ev.a);
      let nota = '<note>';
      if (!alt) nota += it.vazio ? '<rest measure="yes"/>' : '<rest/>';
      else {
        nota += `<pitch><step>${alt.passo}</step>${alt.alt ? `<alter>${alt.alt}</alter>` : ''}<octave>${alt.oitava}</octave></pitch>`;
      }
      nota += `<duration>${it.dur}</duration>`;
      const ligaDepois = alt && (!it.fim || (ev.lig && it.fim));
      const ligaAntes = alt && (!it.inicio || ligadoAntes);
      if (ligaAntes) nota += '<tie type="stop"/>';
      if (ligaDepois) nota += '<tie type="start"/>';
      nota += `<type>${tipo}</type>${ponto ? '<dot/>' : ''}`;
      if (alt) {
        const chave = alt.passo + alt.oitava;
        const vigente = alteradas.has(chave) ? alteradas.get(chave) : alteracaoDaArmadura(md.fifths, alt.passo);
        if (vigente !== alt.alt && !ligaAntes) {
          nota += `<accidental>${{ 2: 'double-sharp', 1: 'sharp', 0: 'natural', '-1': 'flat', '-2': 'flat-flat' }[alt.alt]}</accidental>`;
        }
        alteradas.set(chave, alt.alt);
      }
      if ((ligaAntes || ligaDepois) && alt) nota += `<notations>${ligaAntes ? '<tied type="stop"/>' : ''}${ligaDepois ? '<tied type="start"/>' : ''}</notations>`;
      if (it.inicio && alt) {
        for (let k = 0; k < estrofes; k++) {
          const s = (ev.s?.[k] || '').trim();
          if (!s) continue;
          const continua = !!ev.h?.[k];
          const silabico = continua ? (dentroPalavra[k] ? 'middle' : 'begin') : (dentroPalavra[k] ? 'end' : 'single');
          dentroPalavra[k] = continua;
          nota += `<lyric number="${k + 1}"><syllabic>${silabico}</syllabic><text>${esc(s)}</text></lyric>`;
        }
      }
      nota += '</note>';
      corpo += nota;
      if (it.fim) ligadoAntes = !!(alt && ev.lig);
    }
    const ultimo = n === compassos.length - 1;
    return `<measure number="${n + 1}">${corpo}${ultimo ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : ''}</measure>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><work><work-title>${esc(md.titulo || '')}</work-title></work>
<part-list><score-part id="P1"><part-name print-object="no">Voz</part-name></score-part></part-list>
<part id="P1">${xmlCompassos.join('\n')}</part></score-partwise>`;
  return { xml, pecas };
}

// Para o Tocar: notas com início e duração em segundos
export function linhaDoTempo(modelo) {
  const md = { ...novoModelo(), ...modelo };
  const seg = 60 / (md.andamento || 80) / DIVISOES;
  const r = [];
  let t = 0;
  md.eventos.forEach((ev, idx) => {
    const d = duracaoEvento(ev) * seg;
    const alt = lerAltura(ev.a);
    const anterior = r.at(-1);
    if (alt && anterior && md.eventos[idx - 1]?.lig && anterior.midi === alt.midi) anterior.dur += d;   // ligadura: soa uma vez só
    else r.push({ idx, inicio: t, dur: d, midi: alt?.midi ?? null });
    t += d;
  });
  return r;
}
