// MuseScore (.mscx de 2.x/3.x/4.x) -> MusicXML 3.1 "score-partwise", para o Verovio desenhar e transpor.
// Sem DOM: roda no Node e no navegador. Reaproveita o leitor XML de mscx.js.
// Cobre: pautas (cada <Part> vira uma part; as pautas dela viram <staves>), compassos/anacruse (len), armadura,
// fórmula de compasso (também a escondida), claves, notas/acordes/pausas, pontos, quiálteras, ligaduras de valor e
// de expressão (também entre vozes), vozes, apojaturas, sílabas (estrofe, syllabic, elisão, linha de prolongamento,
// rótulo da linha: "R.", "1."), cifras (<harmony>, com baixo e parênteses), repetições, casas (voltas), barras
// (dupla, final automática, tracejada, pontilhada, no meio do compasso), quebras de sistema, andamento, textos de
// pauta (em cima ou embaixo), dinâmica, crescendo, articulações, dedilhado, fermata (também sobre pausa),
// respiração, notas pequenas, sem haste, entre parênteses, invisíveis e com a cabeça de recitação.
// O que é só reprodução (canais, velocidade) é ignorado.
//
// Dois recursos não cabem no MusicXML que o Verovio lê e ficam marcados para o app retocar o desenho
// (js/partitura-viva.js, retocarSvg):
//   nota com id="cb…" | "cs…" | "cm…": cabeça de breve / semibreve / mínima numa figura de outra duração (recitação)
//   cifra com U+200B / U+200C no texto: abre / fecha parêntese em volta da cifra (caracteres sem largura)
// Compasso de recitação (mais longo que a fórmula, numa partitura de uma pauta e uma voz) sai dividido em pedaços
// com barra invisível entre eles (<bar-style>none</bar-style>, pedaços seguintes com implicit="yes" e o mesmo
// número): o desenho é o mesmo, mas o Verovio pode mudar de linha no meio do compasso, em fim de palavra.
// Blocos longos de texto (estrofes com cifra postas embaixo da partitura) saem em <credit> de tipo "texto",
// que o app mostra abaixo do desenho.
import { lerXml, filho, filhos, txt, desc, DUR, fracao, TPC } from './mscx.js';

const ELISAO = '‿';
export const ABRE_PARENTESE = '\u200B', FECHA_PARENTESE = '\u200C';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n, t, pad = 0) => { const v = parseFloat(txt(n, t)); return Number.isFinite(v) ? v : pad; };
const invisivel = n => txt(n, 'visible') === '0';
let seq = 0;                           // numeração dos ids de retoque (zera a cada conversão)

// ---- texto rico (<text> com <b>, <i>, <sym>, <font>...) -> texto corrido; elisão vira U+203F
function textoRicoComElisao(n) {
  if (!n) return '';
  return n.filhos.map(f => {
    if (f.tag === '#t') return desc(f.texto).replace(/[\uE000-\uF8FF]/g, ELISAO);   // glifo de elisão da fonte ScoreText
    if (f.tag === 'sym') return /elision/i.test(f.texto || '') ? ELISAO : '';
    if (f.tag === 'br') return '\n';
    if (f.tag === 'font' && /ScoreText/i.test(f.attrs.face || '')) return ELISAO;
    return textoRicoComElisao(f);
  }).join('');
}
const limpaTexto = s => s.replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
const textoDe = el => limpaTexto(textoRicoComElisao(filho(el, 'text')));

// ---- altura: tpc (14 = Dó) + pitch MIDI -> passo/alteração/oitava
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function passoDeTpc(tpc) {
  const nome = TPC[+tpc + 1];
  if (!nome) return null;
  const passo = nome[0];
  const resto = nome.slice(1);
  const alt = resto.split('#').length - 1 - (resto.split('b').length - 1);
  return { passo, alt };
}
function altura(pitch, tpc) {
  const p = passoDeTpc(tpc);
  if (!p) return null;
  const oitava = Math.round((pitch - p.alt - SEMI[p.passo]) / 12) - 1;
  return { ...p, oitava };
}
const ORDEM_SUST = ['F', 'C', 'G', 'D', 'A', 'E', 'B'], ORDEM_BEMOL = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
function alteracoesDaArmadura(f) {
  const a = {};
  if (f > 0) ORDEM_SUST.slice(0, f).forEach(p => { a[p] = 1; });
  if (f < 0) ORDEM_BEMOL.slice(0, -f).forEach(p => { a[p] = -1; });
  return a;
}
const NOME_ACIDENTE = { 1: 'sharp', '-1': 'flat', 0: 'natural', 2: 'double-sharp', '-2': 'flat-flat' };
// acidente gravado na nota pelo MuseScore (<Accidental><subtype>)
const ACIDENTE_MSCX = {
  accidentalSharp: 'sharp', accidentalFlat: 'flat', accidentalNatural: 'natural', accidentalDoubleSharp: 'double-sharp',
  accidentalDoubleFlat: 'flat-flat', accidentalNaturalSharp: 'natural-sharp', accidentalNaturalFlat: 'natural-flat',
  sharp: 'sharp', flat: 'flat', natural: 'natural', sharp2: 'double-sharp', flat2: 'flat-flat',
};

// ---- cifra: nome da extensão (MuseScore) -> <kind>
function tipoDeAcorde(nome) {
  const n = String(nome || '').trim();
  const m = {
    '': 'major', m: 'minor', min: 'minor', '-': 'minor', '7': 'dominant', m7: 'minor-seventh', min7: 'minor-seventh',
    maj7: 'major-seventh', '7M': 'major-seventh', M7: 'major-seventh', '△': 'major-seventh', dim: 'diminished', o: 'diminished',
    dim7: 'diminished-seventh', 'm7(b5)': 'half-diminished', 'm7b5': 'half-diminished', sus: 'suspended-fourth', sus4: 'suspended-fourth',
    sus2: 'suspended-second', '6': 'major-sixth', m6: 'minor-sixth', '9': 'dominant-ninth', m9: 'minor-ninth', maj9: 'major-ninth',
    aug: 'augmented', '+': 'augmented',
  };
  return m[n] || 'other';
}
function harmoniaXml(h, numPauta, multiPauta) {
  if (invisivel(h)) return '';
  const hi = filho(h, 'harmonyInfo') || h;
  const root = txt(hi, 'root');
  const nome = txt(hi, 'name') ?? '';
  const abre = filho(h, 'leftParen') != null, fecha = filho(h, 'rightParen') != null;
  const r = root != null ? passoDeTpc(root) : null;
  // palavra escrita na caixa de cifra ("Fine", "Coda"...): o MuseScore toma a 1ª letra por acorde; aqui volta a ser texto
  const palavra = r && /^[a-zà-ú]/.test(nome.replace(/^(maj|min|dim|aug|sus|add|alt|omit|m|M|b|#|\d|[()\/+°ºøΔ-])+/, ''));
  if (root == null || palavra) {
    const t = palavra ? r.passo + (r.alt > 0 ? '#'.repeat(r.alt) : 'b'.repeat(-r.alt)) + nome : limpaTexto(textoRicoComElisao(filho(h, 'text')) || nome);
    return t ? dirXml((abre ? '(' : '') + t + (fecha ? ')' : ''), numPauta, multiPauta) : '';
  }
  if (!r) return '';
  let x = `<harmony><root><root-step>${r.passo}</root-step>${r.alt ? `<root-alter>${r.alt}</root-alter>` : ''}</root>`;
  // parênteses: marcas sem largura no texto do acorde (o Verovio transpõe a raiz e o baixo e mantém o resto)
  x += `<kind text="${esc(nome + (abre ? ABRE_PARENTESE : '') + (fecha ? FECHA_PARENTESE : ''))}">${tipoDeAcorde(nome)}</kind>`;
  const base = txt(hi, 'base') ?? txt(hi, 'bass');          // MuseScore 3: <base>; MuseScore 4: <bass>
  const b = base != null ? passoDeTpc(base) : null;
  if (b) x += `<bass><bass-step>${b.passo}</bass-step>${b.alt ? `<bass-alter>${b.alt}</bass-alter>` : ''}</bass>`;
  if (multiPauta) x += `<staff>${numPauta}</staff>`;
  return x + '</harmony>';
}
function dirXml(texto, numPauta, multiPauta, lugar = 'above') {
  return `<direction placement="${lugar}"><direction-type><words>${esc(texto)}</words></direction-type>${multiPauta ? `<staff>${numPauta}</staff>` : ''}</direction>`;
}
const DINAMICAS = new Set(['p', 'pp', 'ppp', 'pppp', 'f', 'ff', 'fff', 'ffff', 'mp', 'mf', 'sf', 'sfp', 'sfpp', 'fp', 'rf', 'rfz', 'sfz', 'sffz', 'fz']);
function dinamicaXml(d, numPauta, multiPauta, lugar) {
  const corpo = DINAMICAS.has(d) ? `<${d}/>` : `<other-dynamics>${esc(d)}</other-dynamics>`;
  return `<direction placement="${lugar}"><direction-type><dynamics>${corpo}</dynamics></direction-type>${multiPauta ? `<staff>${numPauta}</staff>` : ''}</direction>`;
}

// ---- clave ("G8vbp", a de sol com o 8 opcional, soa e se escreve como a de sol comum)
function claveXml(tipo, numero) {
  const t = String(tipo || 'G');
  const m = /^([GFC])(\d*)(8va|8vb|15ma|15mb)?$/.exec(t);
  let sinal = 'G', linha = 2, oit = 0;
  if (m) {
    sinal = m[1];
    const l = +m[2];
    if (sinal === 'G') linha = l && l <= 5 ? l : 2;
    else if (sinal === 'F') linha = l && l <= 5 ? l : 4;
    else linha = l && l <= 5 ? l : 3;
    oit = m[3] === '8vb' ? -1 : m[3] === '8va' ? 1 : m[3] === '15mb' ? -2 : m[3] === '15ma' ? 2 : 0;
  } else if (t === 'G8vb' || t === 'G8vbo') { oit = -1; }
  return `<clef${numero ? ` number="${numero}"` : ''}><sign>${sinal}</sign><line>${linha}</line>${oit ? `<clef-octave-change>${oit}</clef-octave-change>` : ''}</clef>`;
}

// ---- andamento: "♩ = 90", "♩. = 60" -> metronome; "Moderato", "rit.", "(Salmo 79)" -> texto
function andamentoXml(el) {
  const T = num(el, 'tempo');
  const lugar = txt(el, 'placement') === 'below' ? 'below' : 'above';
  const texto = textoRicoComElisao(filho(el, 'text'));
  const d = /^([\s\S]*?)=\s*(\d+(?:[.,]\d+)?)/.exec(texto);
  const palavras = limpaTexto((d ? d[1] : texto).split(ELISAO).join(' '));
  let x = palavras ? dirXml(palavras, 0, false, lugar) : '';
  if (!d || !T) return x;
  const bpmSemi = T * 60;
  let valor = parseFloat(d[2].replace(',', '.'));
  const semin = valor ? bpmSemi / valor : 1;               // tamanho da unidade, em semínimas
  const unidades = [[4, 'whole', 0], [2, 'half', 0], [3, 'half', 1], [1, 'quarter', 0], [1.5, 'quarter', 1], [0.5, 'eighth', 0], [0.75, 'eighth', 1], [0.25, '16th', 0]];
  let u = unidades.find(([q]) => Math.abs(q - semin) < 0.06);
  if (!u) { u = [1, 'quarter', 0]; valor = bpmSemi; }
  x += `<direction placement="above"><direction-type><metronome><beat-unit>${u[1]}</beat-unit>${u[2] ? '<beat-unit-dot/>' : ''}<per-minute>${Math.round(valor)}</per-minute></metronome></direction-type></direction>`;
  return x;
}

// ============ leitura de uma pauta/compasso para eventos ============
const FLAGS = { eighth: 1, '16th': 2, '32nd': 3, '64th': 4, '128th': 5 };
const GRACE = /^(acciaccatura|appoggiatura|grace\d+(after)?)$/;
const ARTICULACAO = [[/staccatissimo/i, 'staccatissimo'], [/tenutostaccato|tenutoaccent/i, 'detached-legato'], [/staccato/i, 'staccato'], [/tenuto/i, 'tenuto'], [/marcato/i, 'strong-accent'], [/accent|sforzato/i, 'accent']];

const letrasVisiveis = el => filhos(el, 'Lyrics').filter(l => !invisivel(l));
const estrofeDe = l => (+txt(l, 'no') || 0) + 1;
const textoLetra = l => textoDe(l).replace(/\n/g, ' ');
function lerLetras(chord, rotulos) {
  const letras = [];
  const pre = rotulos?.prefixo.get(chord) || {};
  for (const l of letrasVisiveis(chord)) {
    const no = estrofeDe(l);
    const partes = textoLetra(l).split(ELISAO).map(s => s.trim()).filter(Boolean);
    if (!partes.length) continue;
    if (pre[no] && !partes[0].startsWith(pre[no])) partes[0] = `${pre[no]} ${partes[0]}`;
    const sil = txt(l, 'syllabic') || 'single';
    // melisma (a sílaba dura mais de uma nota): linha de prolongamento, só em fim de palavra
    const longa = num(l, 'ticks') > 1 || fracao(txt(l, 'ticks_f')) > 1;      // 1 tique é resto de edição, não melisma
    letras.push({ no, sil, partes, estende: longa && (sil === 'single' || sil === 'end') });
  }
  return letras;
}
function letraXml(l) {
  const n = l.partes.length;
  let x = `<lyric number="${l.no}">`;
  l.partes.forEach((p, i) => {
    let s = l.sil;
    if (n > 1) {
      if (i === 0) s = (l.sil === 'middle' || l.sil === 'end') ? 'end' : 'single';
      else if (i === n - 1) s = (l.sil === 'begin' || l.sil === 'middle') ? 'begin' : 'single';
      else s = 'single';
    }
    if (i > 0) x += '<elision> </elision>';
    // número da estrofe no começo ("1. Senhor"): com espaço que não quebra, o Verovio o mantém na sílaba, com o espaço
    x += `<syllabic>${s}</syllabic><text>${esc(i === 0 ? p.replace(/^(\d+[.)]) +/, '$1\u00A0') : p)}</text>`;
  });
  return x + (l.estende ? '<extend/>' : '') + '</lyric>';
}

// Rótulos da linha da letra ("R.", "1.", "Solo:", "Pres.:"): no MuseScore são uma sílaba presa à pausa anterior
// ou um texto de pauta posto embaixo, à esquerda da letra. O MusicXML não tem sílaba em pausa: o rótulo passa a
// abrir a sílaba seguinte da mesma estrofe ("R. Gló-ria"). Devolve { prefixo: Map(acorde -> {estrofe: rótulo}),
// usados: Set(elementos já aproveitados) }.
function acharRotulos(staffNo) {
  const prefixo = new Map(), usados = new Set();
  const meds = filhos(staffNo, 'Measure');
  const nVozes = Math.max(0, ...meds.map(m => filhos(m, 'voice').length));
  const comLetra = c => letrasVisiveis(c).filter(l => textoLetra(l));
  const poe = (chord, no, t) => { const p = prefixo.get(chord) || {}; p[no] = p[no] ? `${p[no]} ${t}` : t; prefixo.set(chord, p); };
  for (let iv = 0; iv < nVozes; iv++) {
    const fila = [];
    meds.forEach((m, im) => { const v = filhos(m, 'voice')[iv]; if (v) for (const el of v.filhos) if (el.tag !== '#t') fila.push({ im, el }); });
    // próximo acorde com letra, a partir da posição i, até o compasso seguinte
    const alvo = (i, im) => { for (let j = i; j < fila.length && fila[j].im <= im + 1; j++) { const e = fila[j].el; if (e.tag === 'Chord' && comLetra(e).length) return e; } return null; };
    let pend = [];
    fila.forEach(({ im, el }, i) => {
      if (/^(StaffText|SystemText|RehearsalMark)$/.test(el.tag)) {
        const t = textoDe(el);
        if (!invisivel(el) && txt(el, 'placement') === 'below' && t && t.length <= 8 && !/\n/.test(t) && /[.:]$/.test(t)) pend.push({ el, t, y: +(filho(el, 'offset')?.attrs.y || 0) });
        return;
      }
      if (el.tag !== 'Chord' && el.tag !== 'Rest') return;
      const c = pend.length ? alvo(i, im) : null;
      if (c) {
        const nos = comLetra(c).map(estrofeDe).sort((a, b) => a - b);
        // um rótulo por linha de letra (de cima para baixo)
        if (pend.length === nos.length) pend.sort((a, b) => a.y - b.y).forEach((p, k) => { poe(c, nos[k], p.t); usados.add(p.el); });
      }
      pend = [];
      if (el.tag === 'Rest') {
        const c2 = alvo(i + 1, im);
        for (const l of comLetra(el)) {
          const no = estrofeDe(l);
          if (c2 && comLetra(c2).some(x => estrofeDe(x) === no)) { poe(c2, no, textoLetra(l)); usados.add(l); }
        }
      }
    });
  }
  return { prefixo, usados };
}

// Lê um <Measure> de uma pauta. Devolve { vozes: [ { iv, itens, fim } ], info }.
// Itens de voz: { k:'chord'|'rest'|'harm'|'dir'|'attr'|'fwd'|'bwd'|'barra'|'cunha'|'oitava', ... }
function lerCompasso(med, ctx) {
  const vozes = [];
  const info = { attrs: {}, barra: null, barraOculta: false, barraIni: null, volta: null, voltaFim: 0 };
  const medInvisivel = invisivel(med);                                       // compasso escondido (pauta recortada)
  const medSemHaste = filho(med, 'stemless') != null && txt(med, 'stemless') !== '0';
  filhos(med, 'voice').forEach((voz, iv) => {
    const itens = [];
    let pos = 0;                        // tempo exato em ticks (480 = semínima)
    let razao = 1;
    const pilhaTup = [];                // quiálteras abertas
    let ultimo = null;                  // último chord/rest emitido
    let fermataPend = null;
    let viuNota = false;
    for (const el of voz.filhos) {
      switch (el.tag) {
        case 'KeySig': {
          if (!viuNota && iv === 0) {
            const a = filho(el, 'accidental') ? num(el, 'accidental') : filho(el, 'concertKey') ? num(el, 'concertKey') : null;
            if (a != null) info.attrs.fifths = a;
          }
          break;
        }
        case 'TimeSig': {
          // a fórmula no fim do compasso (ou marcada como cortesia) é só o aviso da que vem depois
          if (!viuNota && iv === 0 && txt(el, 'isCourtesy') !== '1') {
            const n = num(el, 'sigN'), d = num(el, 'sigD');
            if (n && d) info.attrs.time = { n, d, st: txt(el, 'subtype'), oculta: invisivel(el) };
          }
          break;
        }
        case 'Clef': {
          const tipo = (ctx.escrito && txt(el, 'transposingClefType')) || txt(el, 'concertClefType') || txt(el, 'clefType') || txt(el, 'subtype');
          if (!viuNota && iv === 0 && !ctx.clefInicial.done) { ctx.clefInicial.tipo = tipo; }
          else itens.push({ k: 'attr', clef: tipo });
          break;
        }
        case 'Tempo': { if (invisivel(el)) break; const x = andamentoXml(el); if (x) itens.push({ k: 'dir', xml: x }); break; }
        case 'StaffText': case 'SystemText': case 'RehearsalMark': case 'Expression': case 'InstrumentChange': {
          if (invisivel(el) || ctx.rotulos.usados.has(el)) break;
          let t = textoDe(el);
          if (!t) break;
          const linhas = t.split('\n');
          if (linhas.length > 2 && linhas.every(l => l.length <= 1)) t = linhas.join('');          // palavra escrita na vertical
          else if (linhas.length >= 3 || t.length > 40) {                                           // bloco de texto: sai do desenho
            const bruto = textoRicoComElisao(filho(el, 'text')).replace(/\u00A0/g, ' ').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').replace(/^\n+|\n+$/g, '');
            if (!ctx.blocos.includes(bruto)) ctx.blocos.push(bruto);
            break;
          }
          itens.push({ k: 'dir', texto: t, rehearsal: el.tag === 'RehearsalMark', lugar: txt(el, 'placement') === 'below' ? 'below' : 'above' });
          break;
        }
        case 'Dynamic': {
          if (invisivel(el)) break;
          const d = txt(el, 'subtype') || textoDe(el);
          if (d) itens.push({ k: 'dir', dinamica: d, lugar: txt(el, 'placement') === 'above' ? 'above' : 'below' });
          break;
        }
        case 'Fermata': if (!invisivel(el)) fermataPend = txt(el, 'subtype') === 'fermataBelow' ? 'inverted' : 'upright'; break;
        case 'Breath': if (!invisivel(el) && ultimo && ultimo.k === 'chord') ultimo.respira = true; break;
        case 'location': {
          const d = Math.round(fracao(txt(el, 'fractions')));
          if (d > 0) { itens.push({ k: 'fwd', dur: d }); pos += d; }
          else if (d < 0) { itens.push({ k: 'bwd', dur: -d }); pos += d; }
          break;
        }
        case 'Spanner': {
          const tipo = el.attrs.type;
          if (tipo === 'Volta' && iv === 0) {
            const v = filho(el, 'Volta');
            const nx = filho(el, 'next');
            if (v && nx) {
              info.volta = {
                numeros: String(txt(v, 'endings') || '1').replace(/\s+/g, ''),
                texto: txt(v, 'beginText') || '',
                gancho: filho(v, 'endHookType') ? num(v, 'endHookType') !== 0 : false,
                n: Math.max(1, Math.round(num(filho(nx, 'location') || nx, 'measures', 1))),
              };
            }
          } else if (tipo === 'HairPin') {
            const hp = filho(el, 'HairPin');
            if (hp && filho(el, 'next')) {
              const st = txt(hp, 'subtype') || '0';              // 0 crescendo, 1 diminuendo (grampos); 2 e 3: "cresc." e "dim." por extenso
              if (invisivel(hp)) ctx.cunhas.push(null);
              else if (st === '2' || st === '3') { itens.push({ k: 'dir', texto: txt(hp, 'beginText') || (st === '2' ? 'cresc.' : 'dim.'), lugar: 'below' }); ctx.cunhas.push(null); }
              else { itens.push({ k: 'cunha', tipo: st === '1' ? 'diminuendo' : 'crescendo' }); ctx.cunhas.push(1); }
            } else if (filho(el, 'prev')) { if (ctx.cunhas.shift()) itens.push({ k: 'cunha', tipo: 'stop' }); }
          } else if (tipo === 'Ottava') {
            const ot = filho(el, 'Ottava');
            if (ot && filho(el, 'next')) {
              const st = txt(ot, 'subtype') || '8va';
              const rotulo = txt(ot, 'beginText');
              // linha de oitava usada só como texto ("Rallentando ----"): as notas já estão na altura escrita
              if (rotulo && !/^(8|15|22)/.test(rotulo)) { itens.push({ k: 'dir', texto: rotulo, lugar: /b$/.test(st) ? 'below' : 'above' }); ctx.oitavas.push(null); }
              else {
                const tam = /^15/.test(st) ? 15 : 8, sobe = !/b$/.test(st);
                itens.push({ k: 'oitava', tipo: sobe ? 'down' : 'up', tam });        // MusicXML: "down" = escrito abaixo do que soa (8va)
                ctx.oitavas.push({ tam, tipo: sobe ? 'down' : 'up' });
                ctx.desloca += (sobe ? 1 : -1) * (tam === 15 ? 24 : 12);
              }
            } else if (filho(el, 'prev')) {
              const o = ctx.oitavas.shift();
              if (o) { itens.push({ k: 'oitava', tipo: 'stop', tam: o.tam }); ctx.desloca -= (o.tipo === 'down' ? 1 : -1) * (o.tam === 15 ? 24 : 12); }
            }
          }
          break;
        }
        case 'BarLine': { if (iv === 0) itens.push({ k: 'barra', sub: txt(el, 'subtype') || 'normal', oculta: invisivel(el) }); break; }
        case 'Tuplet': {
          const nn = num(el, 'normalNotes', 1), an = num(el, 'actualNotes', 1);
          pilhaTup.push({ n: nn, a: an, base: txt(el, 'baseNote'), mostra: filho(el, 'Number') != null || true, iniciada: false, itens: [] });
          razao = pilhaTup.reduce((r, t) => r * t.n / t.a, 1);
          break;
        }
        case 'endTuplet': {
          const t = pilhaTup.pop();
          if (t && t.itens.length) { const u = t.itens[t.itens.length - 1]; (u.tupFim ||= []).push(t); }
          razao = pilhaTup.reduce((r, t2) => r * t2.n / t2.a, 1);
          break;
        }
        case 'Harmony': itens.push({ k: 'harm', el }); break;
        case 'Chord': case 'Rest': {
          const dt = txt(el, 'durationType');
          const filhosTag = el.filhos.map(f => f.tag);
          const graca = filhosTag.find(t => GRACE.test(t));
          const pontos = num(el, 'dots');
          let ticks;
          if (dt === 'measure') ticks = fracao(txt(el, 'duration')) || ctx.tamCompasso;
          else ticks = (DUR[dt] || 0) * (2 - 1 / 2 ** pontos);
          const item = { k: el.tag === 'Chord' ? 'chord' : 'rest', el, dt, pontos, graca: graca || null, desloca: ctx.desloca };
          if (medInvisivel || (item.k === 'rest' && invisivel(el))) item.oculta = true;
          if (medSemHaste) item.semHaste = true;
          if (el.tag === 'Rest' && dt === 'measure') item.compasso = true;
          viuNota = true;
          if (!graca) {
            const dur = ticks * razao;
            item.t0 = pos; item.durExata = dur;
            pos += dur;
            item.t1 = pos;
          } else { item.t0 = pos; item.durExata = 0; item.t1 = pos; }
          item.tup = pilhaTup.map(t => ({ n: t.n, a: t.a }));
          // início/fim de quiálteras
          if (!graca) {
            for (const t of pilhaTup) {
              if (!t.iniciada) { (item.tupIni ||= []).push(t); t.iniciada = true; }
              t.itens.push(item);
            }
          }
          if (fermataPend && !graca) { item.fermata = fermataPend; fermataPend = null; }
          item.tupDados = pilhaTup.length ? { n: pilhaTup.reduce((r, t) => r * t.n, 1), a: pilhaTup.reduce((r, t) => r * t.a, 1), base: pilhaTup[pilhaTup.length - 1].base } : null;
          itens.push(item);
          if (!graca) ultimo = item;
          break;
        }
        default: break;
      }
    }
    if (iv === 0) {
      // barra escrita antes da primeira nota: é a da esquerda; depois da última: a da direita; entre notas: fica no meio
      const comTempo = itens.map((x, i) => (x.k === 'chord' || x.k === 'rest') ? i : -1).filter(i => i >= 0);
      const prim = comTempo[0], ult = comTempo[comTempo.length - 1] ?? -1;
      itens.forEach((x, i) => {
        if (x.k !== 'barra') return;
        if (comTempo.length && i < prim) { info.barraIni = x; x.k = 'nada'; }
        else if (i > ult) { info.barra = x.sub; info.barraOculta = x.oculta; x.k = 'nada'; }
      });
    }
    vozes.push({ iv, itens, fim: pos });
  });
  for (const l of filhos(med, 'LayoutBreak')) { const s = txt(l, 'subtype') || 'line'; info.quebra = info.quebra === 'page' ? 'page' : (s === 'page' ? 'page' : 'line'); }
  info.irregular = filho(med, 'irregular') != null;
  info.len = med.attrs.len || null;
  info.startRepeat = filho(med, 'startRepeat') != null;
  info.endRepeat = filho(med, 'endRepeat') ? (num(med, 'endRepeat', 2) || 2) : 0;
  info.jumps = filhos(med, 'Jump').concat(filhos(med, 'Marker')).filter(j => !invisivel(j));
  return { vozes, info };
}

// ---- barras de ligadura entre figuras (beams) de uma voz num compasso
function atribuirBeams(itens, tamBeat) {
  // grupos
  let atual = null, grupos = [];
  let ant = null;
  for (const i of itens) {
    if (i.k === 'rest' || (i.k === 'chord' && i.graca)) { if (i.k === 'rest') { atual = null; } continue; }
    if (i.k === 'barra') { atual = null; continue; }           // barra no meio do compasso: a barra de ligadura não a atravessa
    if (i.k !== 'chord') continue;
    i.flags = FLAGS[i.dt] || 0;
    const modo = txt(i.el, 'BeamMode') || 'auto';
    i.modoBeam = modo;
    if (!i.flags || modo === 'no') { atual = null; ant = i; continue; }
    const mesmaBatida = ant && ant.flags && Math.floor((ant.t0 + 1e-6) / tamBeat) === Math.floor((i.t0 + 1e-6) / tamBeat);
    let junta;
    if (!atual) junta = false;
    else if (modo === 'begin') junta = false;
    else if (modo === 'mid' || modo === 'end') junta = true;
    else junta = mesmaBatida && ant.modoBeam !== 'end';
    if (junta) atual.push(i); else { atual = [i]; grupos.push(atual); }
    if (modo === 'end') { i.fechaGrupo = true; atual = null; }
    ant = i;
  }
  let gid = 0;
  for (const g of grupos) {
    gid++;
    if (g.length < 2) continue;
    g.forEach(i => { i.grupo = gid; i.beams = []; });
    const maxF = Math.max(...g.map(i => i.flags));
    for (let nivel = 1; nivel <= maxF; nivel++) {
      for (let k = 0; k < g.length; k++) {
        const i = g[k];
        if (i.flags < nivel) continue;
        const prev = g[k - 1], next = g[k + 1];
        const ligaPrev = prev && prev.flags >= nivel, ligaNext = next && next.flags >= nivel;
        let tipo;
        if (ligaPrev && ligaNext) tipo = 'continue';
        else if (ligaNext) tipo = 'begin';
        else if (ligaPrev) tipo = 'end';
        else tipo = k === 0 ? 'forward hook' : 'backward hook';
        i.beams.push({ nivel, tipo });
      }
    }
  }
}

// estilo de barra do MuseScore -> <bar-style> (o Verovio não desenha a "final ao contrário": fica a dupla)
const ESTILO_BARRA = { end: 'light-heavy', double: 'light-light', dashed: 'dashed', heavy: 'heavy', dotted: 'dotted', 'reverse-end': 'light-light', 'double-heavy': 'heavy-heavy' };
const CORTE = '\u0001';                 // marca, no XML de uma voz, o ponto em que uma repetição cai no meio do compasso
const ABERTA = '\u0002';                // marca o início de uma ligadura de expressão ainda sem fim
const QUEBRA = '\u0004';                // ponto em que um compasso longo de recitação pode mudar de linha
const PESO_QUEBRA = 12;                // letras (da estrofe mais comprida) entre um ponto de quebra e o seguinte
const PENDENTE = '\u0003';              // marca o fim de uma ligadura cujo início vem depois no arquivo (outra voz do mesmo compasso)

// ============ geração do XML ============
export function mscxParaMusicXML(textoMscx, { titulo } = {}) {
  seq = 0;
  const arv = lerXml(textoMscx);
  const score = (function busca(n) { if (n.tag === 'Score') return n; for (const f of n.filhos) { if (f.tag === '#t') continue; const r = busca(f); if (r) return r; } return null; })(arv);
  if (!score) throw new Error('mscx sem <Score>');
  const meta = {};
  for (const m of filhos(score, 'metaTag')) meta[m.attrs.name] = limpaTexto((m.texto || '').trim() ? desc(m.texto) : '');
  // o MuseScore grava em cada nota o acidente que ela mostra; num arquivo sem nenhum, o acidente é calculado aqui
  const acidentesGravados = /<Accidental[\s>]/.test(textoMscx);
  const tomDeConcerto = /<concertPitch>1<\/concertPitch>/.test(textoMscx);
  // textos do cabeçalho (primeiro VBox/TBox com Text)
  const cab = {};
  const pautasTodas = filhos(score, 'Staff');
  for (const st of pautasTodas) {
    for (const bx of st.filhos.filter(f => /^(VBox|TBox|HBox)$/.test(f.tag))) {
      for (const t of filhos(bx, 'Text')) {
        const estilo = (txt(t, 'style') || '').toLowerCase();
        const v = textoDe(t);
        if (v && !cab[estilo]) cab[estilo] = v;
      }
    }
    if (Object.keys(cab).length) break;
  }
  const tituloFinal = limpaTexto(titulo || meta.workTitle || cab.title || cab.titulo || meta.movementTitle || '') || 'Sem título';

  // partes e pautas
  const porId = new Map();
  for (const st of pautasTodas) if (filhos(st, 'Measure').length) porId.set(st.attrs.id, st);
  const partes = [];
  const blocos = [];                 // blocos longos de texto (vão para <credit>, fora do desenho)
  let proxId = 1;                    // MuseScore 4: <Staff> dentro de <Part> não tem id; vale a ordem (1, 2, 3...)
  for (const p of filhos(score, 'Part')) {
    const inst = filho(p, 'Instrument');
    filhos(p, 'Staff').forEach((s, i) => { s.id = s.attrs.id ?? String(proxId); proxId = +s.id + 1; s.ordem = i + 1; });
    const pautas = filhos(p, 'Staff').filter(s => porId.has(s.id)).filter(s => { const tp = filho(s, 'StaffType'); return !(tp && /tab/i.test(tp.attrs.group || '')); });
    // pauta escondida no MuseScore (invisível) ou sem nenhuma nota/cifra/letra em toda a peça: não entra no MusicXML
    const oculta = x => txt(x, 'invisible') === '1' || txt(x, 'show') === '0';
    const temConteudo = no => { let ok = false; (function v(n) { if (ok) return; if (n.tag === 'Note' || n.tag === 'Harmony' || n.tag === 'Lyrics') { ok = true; return; } n.filhos.forEach(f => f.tag !== '#t' && v(f)); })(no); return ok; };
    const visiveis = oculta(p) ? [] : pautas.filter(s => !oculta(s) && temConteudo(porId.get(s.id)));
    if (!visiveis.length) continue;
    pautas.length = 0; pautas.push(...visiveis);
    const nome = txt(p, 'trackName') || (inst && (txt(inst, 'longName') || txt(inst, 'trackName'))) || '';
    // instrumento que soa uma ou duas oitavas fora do escrito (contrabaixo, violão): o MuseScore guarda o som; aqui
    // sai a altura escrita, com a clave escrita. Os outros transpositores saem em som real.
    const transp = inst && !tomDeConcerto ? num(inst, 'transposeChromatic') : 0;
    const escrito = transp !== 0 && transp % 12 === 0;
    const claveDoInstrumento = ordem => {
      if (!inst) return null;
      const c = filhos(inst, 'clef').find(x => +(x.attrs.staff || 1) === ordem);
      if (c) return txt(c);
      return ordem === 1 ? ((escrito && txt(inst, 'transposingClef')) || txt(inst, 'concertClef')) : null;
    };
    partes.push({
      nome, escrito, desloca: escrito ? -transp : 0,
      pautas: pautas.map(s => ({ def: s, no: porId.get(s.id), clefPadrao: (escrito && txt(s, 'defaultTransposingClef')) || txt(s, 'defaultClef') || txt(s, 'defaultConcertClef') || claveDoInstrumento(s.ordem) || 'G' })),
    });
  }
  if (!partes.length) { // arquivos sem <Part>: cada Staff vira uma part
    for (const [, st] of porId) partes.push({ nome: '', escrito: false, desloca: 0, pautas: [{ def: st, no: st, clefPadrao: 'G' }] });
  }
  if (!partes.length) throw new Error('mscx sem pautas com compassos');

  const DIV = 480;
  const partesXml = [];
  const numGlobal = [];
  const nMeds = Math.max(...partes.flatMap(p => p.pautas.map(s => filhos(s.no, 'Measure').length)));

  // estado global de forma de compasso/armadura (a partir da primeira pauta da primeira parte; vale para todas)
  partes.forEach((parte, ip) => {
    const multi = parte.pautas.length > 1;
    const medsPorPauta = parte.pautas.map(s => filhos(s.no, 'Measure'));
    const nM = nMeds;                  // todas as parts com o mesmo número de compassos (as mais curtas ganham pausas)
    const ctxPauta = parte.pautas.map((s, is) => ({
      clefInicial: { tipo: null, done: false }, tamCompasso: 1920, clefPadrao: s.clefPadrao, is, blocos, escrito: parte.escrito,
      rotulos: acharRotulos(s.no), cunhas: [], oitavas: [], desloca: parte.desloca,
    }));
    let fifths = null, time = null;
    let tamNominal = 1920;
    const estadoClef = parte.pautas.map(() => null);
    let numMed = 0;
    const medsXml = [];
    let quebraPend = null;
    let repetePend = false;          // a barra do compasso anterior pede o sinal de repetição no início deste
    parte.slurs = [];                // ligaduras de expressão abertas: { k, uid, vozIni, vozAlvo, imAlvo }
    parte.pendentes = [];            // fins de ligadura à espera do início: { marca, voz, im }
    parte.resolvidos = new Map();    // marca do fim -> número da ligadura
    const voltaFim = new Map();      // índice do compasso -> { numeros, gancho }
    const voltaIni = new Map();
    // leitura compasso a compasso (todas as pautas)
    for (let im = 0; im < nM; im++) {
      // 1) lê pauta 1 primeiro para saber armadura/compasso deste compasso
      const lidosC = [];
      for (let is = 0; is < parte.pautas.length; is++) {
        const m = medsPorPauta[is][im];
        const ctx = ctxPauta[is];
        ctx.tamCompasso = tamNominal;
        if (!m) { lidosC.push(null); continue; }
        // antecipa TimeSig para tamanho nominal correto na leitura de pausas "measure"
        const ts = filhos(m, 'voice').flatMap(v => filhos(v, 'TimeSig'))[0];
        if (ts && num(ts, 'sigN') && num(ts, 'sigD') && is === 0) ctx.tamCompasso = Math.round(1920 * num(ts, 'sigN') / num(ts, 'sigD'));
        if (m.attrs.len) ctx.tamCompasso = fracao(m.attrs.len) || ctx.tamCompasso;
        lidosC.push(lerCompasso(m, ctx));
      }
      const L0 = lidosC[0];
      if (!L0) {                         // parte mais curta que as outras: compasso de pausa
        if (!numGlobal[im]) numGlobal[im] = { numero: String(++numMed), irregular: false };
        let pad = `<measure number="${numGlobal[im].numero}">`;
        parte.pautas.forEach((_, is) => { pad += `${is ? `<backup><duration>${tamNominal}</duration></backup>` : ''}<note><rest measure="yes"/><duration>${tamNominal}</duration><voice>${is * 4 + 1}</voice>${multi ? `<staff>${is + 1}</staff>` : ''}</note>`; });
        medsXml.push(pad + '</measure>');
        continue;
      }
      const at = L0.info.attrs;
      let attrXml = '';
      const primeira = im === 0;
      const novoKey = at.fifths != null && at.fifths !== fifths;
      const novoTime = at.time && (!time || at.time.n !== time.n || at.time.d !== time.d || at.time.st !== time.st);
      // sem fórmula escrita no original (recitativo livre): vale 4/4, mas não se desenha
      if (primeira && !at.time && !time) { time = { n: 4, d: 4, oculta: true }; at.time = time; }
      if (primeira && at.fifths == null && fifths == null) { fifths = 0; at.fifths = 0; }
      if (at.time) { time = at.time; tamNominal = Math.round(1920 * time.n / time.d); }
      if (at.fifths != null) fifths = at.fifths;
      if (primeira || novoKey || novoTime) {
        attrXml += '<attributes>';
        if (primeira) attrXml += `<divisions>${DIV}</divisions>`;
        if (primeira || novoKey) attrXml += `<key><fifths>${fifths ?? 0}</fifths><mode>major</mode></key>`;
        if (primeira || novoTime) {
          const t = time || { n: 4, d: 4 };
          const sim = t.st === '1' && t.n === 4 && t.d === 4 ? ' symbol="common"' : t.st === '2' && t.n === 2 && t.d === 2 ? ' symbol="cut"' : '';
          attrXml += `<time${sim}${t.oculta ? ' print-object="no"' : ''}><beats>${t.n}</beats><beat-type>${t.d}</beat-type></time>`;
        }
        if (primeira) {
          if (multi) attrXml += `<staves>${parte.pautas.length}</staves>`;
          parte.pautas.forEach((s, is) => {
            const tipo = ctxPauta[is].clefInicial.tipo || s.clefPadrao || 'G';
            estadoClef[is] = tipo;
            attrXml += claveXml(tipo, multi ? is + 1 : 0);
          });
        }
        attrXml += '</attributes>';
      }
      if (primeira) ctxPauta.forEach(c => { c.clefInicial.done = true; });
      // compasso nominal vs real
      const lenReal = L0.info.len ? fracao(L0.info.len) : tamNominal;
      const irregular = L0.info.irregular || (lenReal !== tamNominal);
      // como no MuseScore, compasso irregular (anacruse, final de repetição) não entra na contagem
      // (a numeração é a da primeira part e vale para todas, como no MuseScore)
      if (!numGlobal[im]) {
        if (!irregular) numMed++;
        numGlobal[im] = { numero: irregular && im === 0 ? '0' : String(numMed), irregular };
      }
      const { numero } = numGlobal[im];
      const tamMed = lenReal;

      // casas (voltas)
      if (L0.info.volta) {
        const v = L0.info.volta;
        voltaIni.set(im, v);
        voltaFim.set(im + v.n - 1, v);
      }
      // barra da esquerda
      let esquerda = '';
      const bi = L0.info.barraIni;
      const estiloIni = bi && !bi.oculta ? ESTILO_BARRA[bi.sub] : null;
      if (estiloIni) esquerda += `<bar-style>${estiloIni}</bar-style>`;
      if (voltaIni.has(im)) { const v = voltaIni.get(im); esquerda += `<ending number="${esc(v.numeros)}" type="start">${esc(v.texto)}</ending>`; }
      if (L0.info.startRepeat || repetePend || (bi && !bi.oculta && bi.sub === 'start-repeat')) esquerda += '<repeat direction="forward"/>';
      repetePend = false;
      // barra da direita: a escrita; no último compasso, sem nada escrito, o MuseScore põe a barra final
      let direita = '';
      const bs = L0.info.barra;
      const repeteFim = L0.info.endRepeat || bs === 'end-repeat' || bs === 'end-start-repeat';
      if (bs === 'end-start-repeat' || bs === 'start-repeat') repetePend = true;
      let estilo = bs ? ESTILO_BARRA[bs] || null : (im === nM - 1 ? 'light-heavy' : null);
      if (L0.info.barraOculta) estilo = 'none';
      if (estilo && !repeteFim) direita += `<bar-style>${estilo}</bar-style>`;
      if (voltaFim.has(im)) { const v = voltaFim.get(im); direita += `<ending number="${esc(v.numeros)}" type="${v.gancho || repeteFim ? 'stop' : 'discontinue'}"/>`; }
      if (repeteFim) direita += '<repeat direction="backward"/>';

      // 2) monta as pautas/vozes
      let corpo = '';
      let cur = 0;                       // posição (ticks) após a última voz escrita; cada voz nova recua até o início
      let vozesEscritas = 0;
      for (let is = 0; is < parte.pautas.length; is++) {
        const L = lidosC[is];
        const numPauta = is + 1;
        const vozesPauta = L ? L.vozes : [];
        let algumaVoz = false;
        const estAcid = {};
        const comNotas = vozesPauta.filter(v => v.itens.some(i => i.k === 'chord' || i.k === 'rest'));
        const partir = partes.length === 1 && !multi && comNotas.length === 1 && tamMed > tamNominal + 1 && !comNotas[0].itens.some(i => i.k === 'bwd');
        for (const v of vozesPauta) {
          if (!v.itens.some(i => ['chord', 'rest', 'harm'].includes(i.k))) continue;
          const sx = serializarVoz(v, { numPauta, is, multi, fifths: fifths ?? 0, estAcid, tamBeat: time && time.d === 8 && time.n % 3 === 0 ? 720 : 480, tamMed, slurs: parte.slurs, pendentes: parte.pendentes, resolvidos: parte.resolvidos, im, acidentesGravados, rotulos: ctxPauta[is].rotulos, partir });
          if (!sx.xml) continue;
          if (cur) corpo += `<backup><duration>${cur}</duration></backup>`;
          corpo += sx.xml;
          cur = sx.fim;
          algumaVoz = true; vozesEscritas++;
        }
        if (!algumaVoz) {
          if (cur) corpo += `<backup><duration>${cur}</duration></backup>`;
          const some = medsPorPauta[is][im] ? invisivel(medsPorPauta[is][im]) : false;
          corpo += `<note${some ? ' print-object="no"' : ''}><rest measure="yes"/><duration>${tamMed}</duration><voice>${is * 4 + 1}</voice>${multi ? `<staff>${numPauta}</staff>` : ''}</note>`;
          cur = tamMed; vozesEscritas++;
        }
      }
      // saltos e marcadores (D.C., D.S., segno, coda, Fine) na pauta 1
      let dirsMed = '';
      for (const j of L0.info.jumps) {
        const tx = textoDe(j) || (j.tag === 'Jump' ? (() => {
          const a = txt(j, 'jumpTo'), u = txt(j, 'playUntil');
          const base = a === 'start' ? 'D.C.' : a ? 'D.S.' : '';
          return base ? base + (u === 'fine' ? ' al Fine' : u && /^coda/.test(u) ? ' al Coda' : '') : '';
        })() : '');
        const lb = txt(j, 'label');
        if (j.tag === 'Marker' && lb === 'segno') dirsMed += `<direction placement="above"><direction-type><segno/></direction-type></direction>`;
        else if (j.tag === 'Marker' && /^coda/.test(lb || '') && !tx) dirsMed += `<direction placement="above"><direction-type><coda/></direction-type></direction>`;
        else if (tx) dirsMed += dirXml(tx, 1, false, 'above');
      }
      let print = '';
      if (quebraPend) print = `<print ${quebraPend === 'page' ? 'new-page="yes"' : 'new-system="yes"'}/>`;
      quebraPend = L0.info.quebra || null;
      let mx = `<measure number="${numero}"${numGlobal[im].irregular ? ' implicit="yes"' : ''}>` + print;
      if (esquerda) mx += `<barline location="left">${esquerda}</barline>`;
      // sinal de repetição no meio do compasso: o compasso é partido em dois (só dá com uma voz só)
      const cortes = corpo.split(CORTE);
      if (cortes.length > 1 && vozesEscritas === 1) {
        mx += attrXml;
        for (let k = 0; k < cortes.length; k += 2) {
          mx += cortes[k];
          const sinal = cortes[k + 1];
          if (sinal == null) break;
          if (sinal === 'backward') mx += '<barline location="right"><repeat direction="backward"/></barline>';
          mx += `</measure><measure number="${numero}" implicit="yes">`;
          if (sinal === 'forward') mx += '<barline location="left"><repeat direction="forward"/></barline>';
        }
        mx += dirsMed;
      } else {
        mx += attrXml + cortes.map((c, k) => k % 2 ? '<barline location="middle"><bar-style>light-light</bar-style></barline>' : c).join('') + dirsMed;
      }
      if (direita) mx += `<barline location="right">${direita}</barline>`;
      mx += '</measure>';
      mx = mx.split(QUEBRA).join(`<barline location="right"><bar-style>none</bar-style></barline></measure><measure number="${numero}" implicit="yes">`);
      medsXml.push(mx);
    }
    let xmlParte = medsXml.join('');
    // ligadura de expressão que nunca termina no original: sai sem ela (o Verovio não a desenharia)
    for (const s of parte.slurs) xmlParte = xmlParte.replace(new RegExp(`<slur type="start" number="\\d+"${ABERTA}${s.uid}${ABERTA}/>`), '');
    xmlParte = xmlParte.replace(new RegExp(`${ABERTA}\\d+${ABERTA}`, 'g'), '')
      .replace(new RegExp(`${PENDENTE}(\\d+)${PENDENTE}`, 'g'), (m, marca) => parte.resolvidos.has(+marca) ? `<slur type="stop" number="${parte.resolvidos.get(+marca)}"/>` : '')
      .replace(/<notations><\/notations>/g, '');
    partesXml.push({ id: `P${ip + 1}`, nome: parte.nome, xml: `<part id="P${ip + 1}">${xmlParte}</part>` });
  });

  // cabeçalho
  let x = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n';
  x += '<score-partwise version="3.1">';
  x += `<work><work-title>${esc(tituloFinal)}</work-title></work>`;
  const compositor = cab.composer || meta.composer || '';
  x += '<identification>';
  if (compositor) x += `<creator type="composer">${esc(compositor.replace(/\n/g, ' '))}</creator>`;
  x += '<encoding><software>Cifra Orante (mscx-musicxml)</software></encoding></identification>';
  const sub = cab.subtitle || '';
  x += `<credit page="1"><credit-type>title</credit-type><credit-words justify="center" valign="top">${esc(tituloFinal)}</credit-words></credit>`;
  if (sub) x += `<credit page="1"><credit-type>subtitle</credit-type><credit-words justify="center" valign="top">${esc(sub)}</credit-words></credit>`;
  if (compositor) x += `<credit page="1"><credit-type>composer</credit-type><credit-words justify="right" valign="top">${esc(compositor.replace(/\n/g, ' '))}</credit-words></credit>`;
  for (const b of blocos) x += `<credit page="1"><credit-type>texto</credit-type><credit-words xml:space="preserve">${esc(b)}</credit-words></credit>`;
  x += '<part-list>';
  for (const p of partesXml) x += `<score-part id="${p.id}"><part-name print-object="no">${esc(p.nome)}</part-name></score-part>`;
  x += '</part-list>';
  x += partesXml.map(p => p.xml).join('');
  x += '</score-partwise>\n';
  return x;
}

// cabeça de nota desenhada diferente da figura (headType do MuseScore): devolve { cheia: 'yes'|'no', marca: 'cb'|'cs'|'cm' }
function cabecaDe(headType, dt) {
  const oca = dt === 'whole' || dt === 'half' || dt === 'breve' || dt === 'long';
  switch (headType) {
    case 'breve': return dt === 'breve' ? {} : { cheia: oca ? null : 'no', marca: 'cb' };
    case 'whole': return dt === 'whole' ? {} : { cheia: oca ? null : 'no', marca: 'cs' };
    case 'half': return dt === 'half' ? {} : { cheia: oca ? null : 'no', marca: dt === 'whole' || dt === 'breve' ? 'cm' : null };
    case 'quarter': return oca ? { cheia: 'yes' } : {};
    default: return {};
  }
}

// Serializa os itens de UMA voz de UM compasso. Devolve { xml, fim (ticks), recuo }.
function serializarVoz(voz, o) {
  const { numPauta, is, multi, estAcid, tamMed } = o;
  const numVoz = is * 4 + voz.iv + 1;
  const itens = voz.itens;
  atribuirBeams(itens, o.tamBeat);
  const alteracoesArm = alteracoesDaArmadura(o.fifths);
  const estado = (passo, oit) => { const k = passo + oit; return k in estAcid ? estAcid[k] : (alteracoesArm[passo] || 0); };
  let xml = '';
  let cursor = 0;            // posição (ticks arredondados) após o último elemento
  let exato = 0;             // posição exata
  const stArr = multi ? `<staff>${numPauta}</staff>` : '';
  const comPauta = x => multi ? x.replace(/<\/direction>/g, `<staff>${numPauta}</staff></direction>`) : x;
  const avanca = (dExato) => { const novo = Math.round(exato + dExato) - Math.round(exato); exato += dExato; return novo; };
  // ligadura de expressão: o fim casa com a que foi aberta para esta voz e este compasso (pode ter vindo de outra voz);
  // se o início ainda não apareceu (voz escrita depois, no mesmo compasso), o fim fica marcado à espera dele
  const deslocaVoz = sp => { const l = filho(filho(sp, 'next') || filho(sp, 'prev') || sp, 'location'); return l ? num(l, 'voices') + 4 * num(l, 'staves') : 0; };
  const fechaLigadura = () => {
    let i = o.slurs.findIndex(s => s.vozAlvo === numVoz && s.imAlvo === o.im);
    if (i < 0) i = o.slurs.findIndex(s => s.vozAlvo === numVoz);
    if (i < 0) i = o.slurs.findIndex(s => s.vozIni === numVoz);
    if (i < 0) { const marca = ++seq; o.pendentes.push({ marca, voz: numVoz, im: o.im }); return `${PENDENTE}${marca}${PENDENTE}`; }
    const [s] = o.slurs.splice(i, 1);
    return `<slur type="stop" number="${s.k}"/>`;
  };
  const abreLigadura = sp => {
    const loc = filho(filho(sp, 'next'), 'location');
    const vozAlvo = numVoz + deslocaVoz(sp), imAlvo = o.im + (loc ? num(loc, 'measures') : 0);
    let k = 1; while (o.slurs.some(x => x.k === k)) k++;
    const j = o.pendentes.findIndex(p => p.voz === vozAlvo && p.im === imAlvo);
    if (j >= 0) { const [p] = o.pendentes.splice(j, 1); o.resolvidos.set(p.marca, k); return `<slur type="start" number="${k}"/>`; }
    const uid = ++seq;
    o.slurs.push({ k, uid, vozIni: numVoz, vozAlvo, imAlvo });
    return `<slur type="start" number="${k}"${ABERTA}${uid}${ABERTA}/>`;
  };
  // compasso longo de recitação: depois de uma nota que fecha palavra, com letra bastante desde a última quebra,
  // fica um ponto onde o desenho pode mudar de linha (nunca dentro de quiáltera nem de um grupo ligado por barra)
  let peso = 0;
  const comTempo = x => (x.k === 'chord' || x.k === 'rest') && !x.graca;
  const quebraDepois = (i, letras) => {
    if (!o.partir) return '';
    const it = itens[i];
    peso += Math.max(2, ...(letras || []).map(l => l.partes.join(' ').length + 1));
    const prox = itens.slice(i + 1).find(comTempo);
    if (peso < PESO_QUEBRA || !prox || it.tup.length || prox.tup.length || (it.grupo && it.grupo === prox.grupo)) return '';
    if (peso < 2 * PESO_QUEBRA && (letras || []).some(l => l.sil === 'begin' || l.sil === 'middle')) return '';
    peso = 0;
    return QUEBRA;
  };
  for (let ii = 0; ii < itens.length; ii++) {
    const it = itens[ii];
    switch (it.k) {
      case 'harm': xml += harmoniaXml(it.el, numPauta, multi); break;
      case 'dir': {
        if (it.xml) xml += comPauta(it.xml);
        else if (it.dinamica) xml += dinamicaXml(it.dinamica, numPauta, multi, it.lugar);
        else xml += it.rehearsal ? `<direction placement="${it.lugar || 'above'}"><direction-type><rehearsal>${esc(it.texto)}</rehearsal></direction-type>${stArr}</direction>` : dirXml(it.texto, numPauta, multi, it.lugar);
        break;
      }
      case 'cunha': xml += `<direction placement="below"><direction-type><wedge type="${it.tipo}" number="1"/></direction-type>${stArr}</direction>`; break;
      case 'oitava': xml += `<direction><direction-type><octave-shift type="${it.tipo}" size="${it.tam}" number="1"/></direction-type>${stArr}</direction>`; break;
      case 'barra': {
        if (it.oculta) break;
        if (it.sub === 'start-repeat' || it.sub === 'end-repeat') xml += `${CORTE}${it.sub === 'start-repeat' ? 'forward' : 'backward'}${CORTE}`;
        else xml += `<barline location="middle"><bar-style>${ESTILO_BARRA[it.sub] || 'regular'}</bar-style></barline>`;
        break;
      }
      case 'attr': xml += `<attributes>${claveXml(it.clef, multi ? numPauta : 0)}</attributes>`; break;
      case 'fwd': { const d = avanca(it.dur); if (d) { xml += `<forward><duration>${d}</duration><voice>${numVoz}</voice>${stArr}</forward>`; cursor += d; } break; }
      case 'bwd': { const d = -avanca(-it.dur); if (d) { xml += `<backup><duration>${d}</duration></backup>`; cursor -= d; } break; }
      case 'rest': {
        const el = it.el;
        const dur = it.compasso ? tamMed : avanca(it.durExata);
        if (it.compasso) { exato += tamMed; }
        // sílaba presa à pausa que não virou rótulo da letra seguinte: texto embaixo da pauta
        const soltas = letrasVisiveis(el).filter(l => !o.rotulos.usados.has(l)).map(textoLetra).filter(Boolean);
        if (soltas.length && !it.oculta) xml += dirXml(soltas.join('\n'), numPauta, multi, 'below');
        const pequena = txt(el, 'small') === '1';
        xml += '<note' + (it.oculta ? ' print-object="no"' : '') + '>';
        xml += it.compasso ? '<rest measure="yes"/>' : '<rest/>';
        xml += `<duration>${dur}</duration><voice>${numVoz}</voice>`;
        if (!it.compasso) {
          xml += `<type${pequena ? ' size="cue"' : ''}>${it.dt}</type>` + '<dot/>'.repeat(it.pontos);
          xml += timeMod(it);
        }
        xml += stArr;
        const nt = notacoesTup(it, true) + (it.fermata && !it.oculta ? `<fermata type="${it.fermata}"/>` : '');
        if (nt) xml += `<notations>${nt}</notations>`;
        xml += '</note>';
        cursor += dur;
        xml += quebraDepois(ii, null);
        break;
      }
      case 'chord': {
        const el = it.el;
        const notas = filhos(el, 'Note').filter(n => filho(n, 'pitch') && filho(n, 'tpc'));
        if (!notas.length) { const d = it.graca ? 0 : avanca(it.durExata); if (d) { xml += `<forward><duration>${d}</duration><voice>${numVoz}</voice>${stArr}</forward>`; cursor += d; } break; }
        const dur = it.graca ? 0 : avanca(it.durExata);
        const stemDir = txt(el, 'StemDirection');
        const hasteNo = filho(el, 'Stem');
        const semHaste = txt(el, 'noStem') === '1' || it.semHaste || (hasteNo && invisivel(hasteNo));
        const stem = semHaste ? 'none' : (stemDir === 'up' || stemDir === 'down' ? stemDir : null);
        const acordePequeno = txt(el, 'small') === '1';
        const letras = lerLetras(el, o.rotulos);
        // linha de prolongamento: só quando a sílaba passa mesmo para a nota seguinte (se esta já traz a sua sílaba, não há linha)
        const seguinte = itens.slice(ii + 1).find(x => x.k === 'chord' && !x.graca);
        if (seguinte) { const estrofes = new Set(letrasVisiveis(seguinte.el).filter(l => textoLetra(l)).map(estrofeDe)); for (const l of letras) if (estrofes.has(l.no)) l.estende = false; }
        const spanners = filhos(el, 'Spanner');
        const slurIni = spanners.filter(s => s.attrs.type === 'Slur' && filho(s, 'next'));
        const slurFim = spanners.filter(s => s.attrs.type === 'Slur' && filho(s, 'prev')).length;
        const artics = filhos(el, 'Articulation').filter(a => !invisivel(a)).map(a => txt(a, 'subtype') || '');
        // notas entre parênteses: marcadas na nota, por símbolo preso a ela ou pelo grupo de parênteses do acorde (MuseScore 4.5)
        const todas = filhos(el, 'Note');
        const emGrupo = new Set(filhos(el, 'NoteParenGroup').flatMap(g => filhos(filho(g, 'Notes') || g, 'NoteIdx').map(x => +txt(x))));
        notas.forEach((n, ni) => {
          const a = altura(num(n, 'pitch') + (it.desloca || 0), num(n, 'tpc'));
          if (!a) return;
          const sp = filhos(n, 'Spanner').filter(s => s.attrs.type === 'Tie');
          const ligIni = sp.some(s => filho(s, 'next') && !deslocaVoz(s)), ligFim = sp.some(s => filho(s, 'prev') && !deslocaVoz(s));
          // ligadura de valor para uma nota de outra voz: o MusicXML só liga notas da mesma voz; sai como ligadura de expressão
          const cruzadas = sp.filter(s => deslocaVoz(s));
          const cab = cabecaDe(txt(n, 'headType'), it.dt);
          const paren = filho(n, 'parentheses') != null || filho(n, 'Parenthesis') != null || emGrupo.has(todas.indexOf(n))
            || filhos(n, 'Symbol').some(s => /noteheadParenthesis/.test(txt(s, 'name') || ''));
          const pequena = acordePequeno || txt(n, 'small') === '1';
          let xn = '<note' + (cab.marca ? ` id="${cab.marca}${++seq}"` : '') + (it.oculta || invisivel(n) ? ' print-object="no"' : '') + '>';
          if (it.graca) xn += it.graca === 'acciaccatura' ? '<grace slash="yes"/>' : '<grace/>';
          if (ni > 0) xn += '<chord/>';
          xn += `<pitch><step>${a.passo}</step>${a.alt ? `<alter>${a.alt}</alter>` : ''}<octave>${a.oitava}</octave></pitch>`;
          if (!it.graca) xn += `<duration>${dur}</duration>`;
          if (ligFim) xn += '<tie type="stop"/>';
          if (ligIni) xn += '<tie type="start"/>';
          xn += `<voice>${numVoz}</voice><type${pequena ? ' size="cue"' : ''}>${it.dt}</type>` + '<dot/>'.repeat(it.pontos);
          // acidente: o que o MuseScore gravou na nota; em arquivo sem nenhum gravado, quando muda da armadura/compasso
          const gravado = filho(n, 'Accidental');
          if (o.acidentesGravados) {
            if (gravado && !invisivel(gravado)) xn += `<accidental>${ACIDENTE_MSCX[txt(gravado, 'subtype')] || NOME_ACIDENTE[a.alt] || 'natural'}</accidental>`;
          } else if (!ligFim && a.alt !== estado(a.passo, a.oitava)) xn += `<accidental>${NOME_ACIDENTE[a.alt] || 'natural'}</accidental>`;
          estAcid[a.passo + a.oitava] = a.alt;
          xn += timeMod(it);
          if (stem) xn += `<stem>${stem}</stem>`;
          if (cab.cheia || paren) xn += `<notehead${cab.cheia ? ` filled="${cab.cheia}"` : ''}${paren ? ' parentheses="yes"' : ''}>normal</notehead>`;
          xn += stArr;
          if (ni === 0 && it.beams) for (const b of it.beams) xn += `<beam number="${b.nivel}">${b.tipo}</beam>`;
          // notations
          let nt = '';
          if (ligFim) nt += '<tied type="stop"/>';
          if (ligIni) nt += '<tied type="start"/>';
          for (const s of cruzadas) nt += filho(s, 'prev') ? fechaLigadura() : filho(s, 'next') ? abreLigadura(s) : '';
          if (ni === 0) {
            for (let q = 0; q < slurFim; q++) nt += fechaLigadura();
            for (const s of slurIni) nt += abreLigadura(s);
            nt += notacoesTup(it, true);
            if (it.fermata) nt += `<fermata type="${it.fermata}"/>`;
            let ar = '';
            for (const s of artics) { const m = ARTICULACAO.find(([re]) => re.test(s)); if (m) ar += `<${m[1]}${/Below$/.test(s) ? ' placement="below"' : /Above$/.test(s) ? ' placement="above"' : ''}${m[1] === 'strong-accent' ? ' type="up"' : ''}/>`; }
            if (it.respira) ar += '<breath-mark/>';
            if (ar) nt += `<articulations>${ar}</articulations>`;
          }
          const dedos = filhos(n, 'Fingering').filter(f => !invisivel(f)).map(textoDe).filter(Boolean);
          if (dedos.length) nt += `<technical>${dedos.map(d => `<fingering>${esc(d)}</fingering>`).join('')}</technical>`;
          if (nt) xn += `<notations>${nt}</notations>`;
          if (ni === 0) for (const l of letras) xn += letraXml(l);
          xml += xn + '</note>';
        });
        cursor += dur;
        if (!it.graca) xml += quebraDepois(ii, letras);
        break;
      }
      default: break;
    }
  }
  return { xml, fim: cursor, recuo: cursor };
}

function timeMod(it) {
  if (!it.tupDados) return '';
  const { n, a, base } = it.tupDados;
  return `<time-modification><actual-notes>${a}</actual-notes><normal-notes>${n}</normal-notes>${base && DUR[base] ? `<normal-type>${base}</normal-type>` : ''}</time-modification>`;
}
// <tuplet type="start|stop"> nas pontas de cada quiáltera
function notacoesTup(it, dentroDeNotations) {
  let nt = '';
  // colchete só quando as figuras da quiáltera não estão ligadas por uma mesma barra
  const colchete = t => !(t.itens.length > 1 && t.itens[0].grupo && t.itens.every(i => i.grupo === t.itens[0].grupo));
  if (it.tupFim) for (const t of it.tupFim) nt += '<tuplet type="stop"/>';
  if (it.tupIni) for (const t of it.tupIni) nt += `<tuplet type="start" bracket="${colchete(t) ? 'yes' : 'no'}" show-number="actual"/>`;
  return nt && !dentroDeNotations ? `<notations>${nt}</notations>` : nt;
}
