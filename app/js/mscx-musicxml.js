// MuseScore (.mscx de 2.x/3.x/4.x) -> MusicXML 3.1 "score-partwise", para o Verovio desenhar e transpor.
// Sem DOM: roda no Node e no navegador. Reaproveita o leitor XML de mscx.js.
// Cobre: pautas (cada <Part> vira uma part; as pautas dela viram <staves>), compassos/anacruse (len), armadura,
// fórmula de compasso, claves, notas/acordes/pausas, pontos, quiálteras, ligaduras de valor e de expressão,
// vozes, apojaturas, sílabas (estrofe, syllabic, elisão), cifras (<harmony>), repetições, casas (voltas),
// barra dupla/final, quebras de sistema, andamento, textos de pauta, fermata e respiração.
// O que é só reprodução (articulações de MIDI, canais, velocidade) é ignorado.
import { lerXml, filho, filhos, txt, desc, DUR, fracao, TPC } from './mscx.js';

const ELISAO = '‿';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n, t, pad = 0) => { const v = parseFloat(txt(n, t)); return Number.isFinite(v) ? v : pad; };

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
const limpaTexto = s => s.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();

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
  const hi = filho(h, 'harmonyInfo') || h;
  const root = txt(hi, 'root');
  const nome = txt(hi, 'name') ?? '';
  if (root == null) {
    const t = limpaTexto(textoRicoComElisao(filho(h, 'text')) || nome);
    return t ? dirXml(t, numPauta, multiPauta) : '';
  }
  const r = passoDeTpc(root);
  if (!r) return '';
  let x = `<harmony><root><root-step>${r.passo}</root-step>${r.alt ? `<root-alter>${r.alt}</root-alter>` : ''}</root>`;
  x += `<kind text="${esc(nome)}">${tipoDeAcorde(nome)}</kind>`;
  const base = txt(hi, 'base');
  const b = base != null ? passoDeTpc(base) : null;
  if (b) x += `<bass><bass-step>${b.passo}</bass-step>${b.alt ? `<bass-alter>${b.alt}</bass-alter>` : ''}</bass>`;
  if (multiPauta) x += `<staff>${numPauta}</staff>`;
  return x + '</harmony>';
}
function dirXml(texto, numPauta, multiPauta, lugar = 'above') {
  return `<direction placement="${lugar}"><direction-type><words>${esc(texto)}</words></direction-type>${multiPauta ? `<staff>${numPauta}</staff>` : ''}</direction>`;
}

// ---- clave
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
  } else if (t === 'G8vb') { oit = -1; }
  return `<clef${numero ? ` number="${numero}"` : ''}><sign>${sinal}</sign><line>${linha}</line>${oit ? `<clef-octave-change>${oit}</clef-octave-change>` : ''}</clef>`;
}

// ---- andamento: tempo (semínimas/segundo) + texto ("♩ = 90", "♩. = 60") -> metronome
function andamentoXml(el) {
  const T = num(el, 'tempo');
  if (!T) return '';
  const texto = textoRicoComElisao(filho(el, 'text'));
  const d = /=\s*(\d+(?:[.,]\d+)?)/.exec(texto);
  const bpmSemi = T * 60;
  let valor = d ? parseFloat(d[1].replace(',', '.')) : bpmSemi;
  let semin = d && valor ? bpmSemi / valor : 1;           // tamanho da unidade, em semínimas
  const unidades = [[4, 'whole', 0], [2, 'half', 0], [3, 'half', 1], [1, 'quarter', 0], [1.5, 'quarter', 1], [0.5, 'eighth', 0], [0.75, 'eighth', 1], [0.25, '16th', 0]];
  let u = unidades.find(([q]) => Math.abs(q - semin) < 0.06);
  if (!u) { u = [1, 'quarter', 0]; valor = bpmSemi; }
  return `<direction placement="above"><direction-type><metronome><beat-unit>${u[1]}</beat-unit>${u[2] ? '<beat-unit-dot/>' : ''}<per-minute>${Math.round(valor)}</per-minute></metronome></direction-type></direction>`;
}

// ============ leitura de uma pauta/compasso para eventos ============
const FLAGS = { eighth: 1, '16th': 2, '32nd': 3, '64th': 4, '128th': 5 };
const GRACE = /^(acciaccatura|appoggiatura|grace\d+(after)?)$/;

function lerLetras(chord) {
  const letras = [];
  for (const l of filhos(chord, 'Lyrics')) {
    const no = (+txt(l, 'no') || 0) + 1;
    const partes = limpaTexto(textoRicoComElisao(filho(l, 'text'))).replace(/\n/g, ' ').split(ELISAO).map(s => s.trim()).filter(Boolean);
    if (!partes.length) continue;
    letras.push({ no, sil: txt(l, 'syllabic') || 'single', partes });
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
    x += `<syllabic>${s}</syllabic><text>${esc(p)}</text>`;
  });
  return x + '</lyric>';
}

// Lê um <Measure> de uma pauta. Devolve { vozes: [ [item...] ], chaves, jumps, ... }.
// Itens de voz: { k:'chord'|'rest'|'harm'|'dir'|'attr'|'fwd'|'bwd'|'breath', ... }
function lerCompasso(med, ctx) {
  const vozes = [];
  const info = { attrs: {}, barra: null, volta: null, voltaFim: 0 };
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
          if (!viuNota && iv === 0) {
            const n = num(el, 'sigN'), d = num(el, 'sigD');
            if (n && d) info.attrs.time = { n, d, st: txt(el, 'subtype') };
          }
          break;
        }
        case 'Clef': {
          const tipo = txt(el, 'concertClefType') || txt(el, 'clefType') || txt(el, 'subtype');
          if (!viuNota && iv === 0 && !ctx.clefInicial.done) { ctx.clefInicial.tipo = tipo; }
          else itens.push({ k: 'attr', clef: tipo });
          break;
        }
        case 'Tempo': { const x = andamentoXml(el); if (x && filho(el, 'visible') == null) itens.push({ k: 'dir', xml: x }); break; }
        case 'StaffText': case 'SystemText': case 'RehearsalMark': case 'Expression': {
          if (txt(el, 'visible') === '0') break;
          const t = limpaTexto(textoRicoComElisao(filho(el, 'text')));
          if (t) itens.push({ k: 'dir', texto: t, rehearsal: el.tag === 'RehearsalMark' });
          break;
        }
        case 'Fermata': if (txt(el, 'visible') !== '0') fermataPend = txt(el, 'subtype') === 'fermataBelow' ? 'inverted' : 'upright'; break;
        case 'Breath': if (ultimo && ultimo.k === 'chord') ultimo.respira = true; break;
        case 'location': {
          const d = Math.round(fracao(txt(el, 'fractions')));
          if (d > 0) { itens.push({ k: 'fwd', dur: d }); pos += d; }
          else if (d < 0) { itens.push({ k: 'bwd', dur: -d }); pos += d; }
          break;
        }
        case 'Spanner': {
          if (el.attrs.type === 'Volta' && iv === 0) {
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
          }
          break;
        }
        case 'BarLine': { const s = txt(el, 'subtype'); if (s && iv === 0) info.barra = s; break; }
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
          const item = { k: el.tag === 'Chord' ? 'chord' : 'rest', el, dt, pontos, graca: graca || null };
          if (item.k === 'rest' && txt(el, 'visible') === '0') item.oculta = true;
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
    vozes.push({ iv, itens, fim: pos });
  });
  for (const l of filhos(med, 'LayoutBreak')) { const s = txt(l, 'subtype') || 'line'; info.quebra = info.quebra === 'page' ? 'page' : (s === 'page' ? 'page' : 'line'); }
  info.irregular = filho(med, 'irregular') != null;
  info.len = med.attrs.len || null;
  info.startRepeat = filho(med, 'startRepeat') != null;
  info.endRepeat = filho(med, 'endRepeat') ? (num(med, 'endRepeat', 2) || 2) : 0;
  info.jumps = filhos(med, 'Jump').concat(filhos(med, 'Marker'));
  return { vozes, info };
}

// ---- barras de ligadura entre figuras (beams) de uma voz num compasso
function atribuirBeams(itens, tamBeat) {
  const cand = itens.filter(i => i.k === 'chord' && !i.graca);
  // grupos
  let atual = null, grupos = [];
  const prevItem = new Map();
  let ant = null;
  for (const i of itens) {
    if (i.k === 'rest' || (i.k === 'chord' && i.graca)) { if (i.k === 'rest') { atual = null; } continue; }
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

// ============ geração do XML ============
export function mscxParaMusicXML(textoMscx, { titulo } = {}) {
  const arv = lerXml(textoMscx);
  const score = (function busca(n) { if (n.tag === 'Score') return n; for (const f of n.filhos) { if (f.tag === '#t') continue; const r = busca(f); if (r) return r; } return null; })(arv);
  if (!score) throw new Error('mscx sem <Score>');
  const meta = {};
  for (const m of filhos(score, 'metaTag')) meta[m.attrs.name] = limpaTexto((m.texto || '').trim() ? desc(m.texto) : '');
  // textos do cabeçalho (primeiro VBox/TBox com Text)
  const cab = {};
  const pautasTodas = filhos(score, 'Staff');
  for (const st of pautasTodas) {
    for (const bx of st.filhos.filter(f => /^(VBox|TBox|HBox)$/.test(f.tag))) {
      for (const t of filhos(bx, 'Text')) {
        const estilo = (txt(t, 'style') || '').toLowerCase();
        const v = limpaTexto(textoRicoComElisao(filho(t, 'text')));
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
  let proxId = 1;                    // MuseScore 4: <Staff> dentro de <Part> não tem id; vale a ordem (1, 2, 3...)
  for (const p of filhos(score, 'Part')) {
    filhos(p, 'Staff').forEach(s => { s.id = s.attrs.id ?? String(proxId); proxId = +s.id + 1; });
    const pautas = filhos(p, 'Staff').filter(s => porId.has(s.id)).filter(s => { const tp = filho(s, 'StaffType'); return !(tp && /tab/i.test(tp.attrs.group || '')); });
    // pauta escondida no MuseScore (invisível) ou sem nenhuma nota/cifra/letra em toda a peça: não entra no MusicXML
    const oculta = x => txt(x, 'invisible') === '1' || txt(x, 'show') === '0';
    const temConteudo = no => { let ok = false; (function v(n) { if (ok) return; if (n.tag === 'Note' || n.tag === 'Harmony' || n.tag === 'Lyrics') { ok = true; return; } n.filhos.forEach(f => f.tag !== '#t' && v(f)); })(no); return ok; };
    const visiveis = oculta(p) ? [] : pautas.filter(s => !oculta(s) && temConteudo(porId.get(s.id)));
    if (!visiveis.length) continue;
    pautas.length = 0; pautas.push(...visiveis);
    const inst = filho(p, 'Instrument');
    const nome = txt(p, 'trackName') || (inst && (txt(inst, 'longName') || txt(inst, 'trackName'))) || '';
    partes.push({ nome, pautas: pautas.map(s => ({ def: s, no: porId.get(s.id), clefPadrao: txt(s, 'defaultClef') })) });
  }
  if (!partes.length) { // arquivos sem <Part>: cada Staff vira uma part
    for (const [, st] of porId) partes.push({ nome: '', pautas: [{ def: st, no: st, clefPadrao: null }] });
  }
  if (!partes.length) throw new Error('mscx sem pautas com compassos');

  const DIV = 480;
  let divisoes = DIV;
  const partesXml = [];
  const numGlobal = [];
  const nMeds = Math.max(...partes.flatMap(p => p.pautas.map(s => filhos(s.no, 'Measure').length)));

  // estado global de forma de compasso/armadura (a partir da primeira pauta da primeira parte; vale para todas)
  partes.forEach((parte, ip) => {
    const multi = parte.pautas.length > 1;
    const medsPorPauta = parte.pautas.map(s => filhos(s.no, 'Measure'));
    const nM = nMeds;                  // todas as parts com o mesmo número de compassos (as mais curtas ganham pausas)
    const ctxPauta = parte.pautas.map((s, is) => ({ clefInicial: { tipo: null, done: false }, tamCompasso: 1920, clefPadrao: s.clefPadrao, is }));
    let fifths = null, time = null;
    let tamNominal = 1920;
    const estadoClef = parte.pautas.map(() => null);
    let numMed = 0;
    const medsXml = [];
    let quebraPend = null;
    parte.slurs = {};                // por voz: números das ligaduras de expressão abertas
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
      if (primeira && !at.time && !time) { time = { n: 4, d: 4 }; at.time = time; }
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
          attrXml += `<time${sim}><beats>${t.n}</beats><beat-type>${t.d}</beat-type></time>`;
        }
        if (primeira) {
          if (multi) attrXml += `<staves>${parte.pautas.length}</staves>`;
          parte.pautas.forEach((s, is) => {
            const tipo = ctxPauta[is].clefInicial.tipo || s.clefPadrao || (multi && is === 1 ? 'F' : 'G');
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
      let esquerda = '';
      if (voltaIni.has(im)) { const v = voltaIni.get(im); esquerda += `<ending number="${esc(v.numeros)}" type="start">${esc(v.texto)}</ending>`; }
      if (L0.info.startRepeat) esquerda += '<repeat direction="forward"/>';
      let direita = '';
      const bs = L0.info.barra;
      let estilo = null;
      if (bs === 'end') estilo = 'light-heavy'; else if (bs === 'double') estilo = 'light-light'; else if (bs === 'dashed') estilo = 'dashed';
      else if (bs === 'heavy') estilo = 'heavy'; else if (bs === 'dotted') estilo = 'dotted';
      if (estilo && !L0.info.endRepeat) direita += `<bar-style>${estilo}</bar-style>`;
      if (voltaFim.has(im)) { const v = voltaFim.get(im); direita += `<ending number="${esc(v.numeros)}" type="${v.gancho || L0.info.endRepeat ? 'stop' : 'discontinue'}"/>`; }
      if (L0.info.endRepeat) direita += '<repeat direction="backward"/>';

      // 2) monta as pautas/vozes
      let corpo = '';
      let cur = 0;                       // posição (ticks) após a última voz escrita; cada voz nova recua até o início
      for (let is = 0; is < parte.pautas.length; is++) {
        const L = lidosC[is];
        const numPauta = is + 1;
        const vozesPauta = L ? L.vozes : [];
        let algumaVoz = false;
        const estAcid = {};
        for (const v of vozesPauta) {
          if (!v.itens.some(i => ['chord', 'rest', 'harm'].includes(i.k))) continue;
          const sx = serializarVoz(v, { numPauta, is, multi, fifths: fifths ?? 0, estAcid, tamBeat: time && time.d === 8 && time.n % 3 === 0 ? 720 : 480, tamMed, slurs: parte.slurs });
          if (!sx.xml) continue;
          if (cur) corpo += `<backup><duration>${cur}</duration></backup>`;
          corpo += sx.xml;
          cur = sx.fim;
          algumaVoz = true;
        }
        if (!algumaVoz) {
          if (cur) corpo += `<backup><duration>${cur}</duration></backup>`;
          corpo += `<note><rest measure="yes"/><duration>${tamMed}</duration><voice>${is * 4 + 1}</voice>${multi ? `<staff>${numPauta}</staff>` : ''}</note>`;
          cur = tamMed;
        }
      }
      // saltos e marcadores (D.C., D.S., segno, coda, Fine) na pauta 1
      let dirsMed = '';
      for (const j of L0.info.jumps) {
        const tx = limpaTexto(textoRicoComElisao(filho(j, 'text'))) || (j.tag === 'Jump' ? (() => {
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
      const dirsInicio = '';
      let mx = `<measure number="${numero}"${numGlobal[im].irregular ? ' implicit="yes"' : ''}>`;
      mx += print;
      if (esquerda) mx += `<barline location="left">${esquerda}</barline>`;
      mx += attrXml + dirsInicio + corpo + dirsMed;
      if (direita) mx += `<barline location="right">${direita}</barline>`;
      mx += '</measure>';
      medsXml.push(mx);
    }
    partesXml.push({ id: `P${ip + 1}`, nome: parte.nome, xml: `<part id="P${ip + 1}">${medsXml.join('')}</part>` });
  });

  // cabeçalho
  let x = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n';
  x += '<score-partwise version="3.1">';
  x += `<work><work-title>${esc(tituloFinal)}</work-title></work>`;
  const compositor = cab.composer || meta.composer || '';
  x += '<identification>';
  if (compositor) x += `<creator type="composer">${esc(compositor.replace(/\n/g, ' '))}</creator>`;
  x += '<encoding><software>Cifras Liturgicas (mscx-musicxml)</software></encoding></identification>';
  const sub = cab.subtitle || '';
  x += `<credit page="1"><credit-type>title</credit-type><credit-words justify="center" valign="top">${esc(tituloFinal)}</credit-words></credit>`;
  if (sub) x += `<credit page="1"><credit-type>subtitle</credit-type><credit-words justify="center" valign="top">${esc(sub)}</credit-words></credit>`;
  if (compositor) x += `<credit page="1"><credit-type>composer</credit-type><credit-words justify="right" valign="top">${esc(compositor.replace(/\n/g, ' '))}</credit-words></credit>`;
  x += '<part-list>';
  for (const p of partesXml) x += `<score-part id="${p.id}"><part-name print-object="no">${esc(p.nome)}</part-name></score-part>`;
  x += '</part-list>';
  x += partesXml.map(p => p.xml).join('');
  x += '</score-partwise>\n';
  return x;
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
  const slurAbertas = (o.slurs[numVoz] ||= []);   // ligaduras de expressão abertas desta voz (valem entre compassos)
  const emUso = k => Object.values(o.slurs).some(l => l.includes(k));
  const avanca = (dExato) => { const novo = Math.round(exato + dExato) - Math.round(exato); exato += dExato; return novo; };
  for (const it of itens) {
    switch (it.k) {
      case 'harm': xml += harmoniaXml(it.el, numPauta, multi); break;
      case 'dir': {
        if (it.xml) xml += multi ? it.xml.replace(/<\/direction>$/, `<staff>${numPauta}</staff></direction>`) : it.xml;
        else xml += it.rehearsal ? `<direction placement="above"><direction-type><rehearsal>${esc(it.texto)}</rehearsal></direction-type>${stArr}</direction>` : dirXml(it.texto, numPauta, multi);
        break;
      }
      case 'attr': xml += `<attributes>${claveXml(it.clef, multi ? numPauta : 0)}</attributes>`; break;
      case 'fwd': { const d = avanca(it.dur); if (d) { xml += `<forward><duration>${d}</duration><voice>${numVoz}</voice>${stArr}</forward>`; cursor += d; } break; }
      case 'bwd': { const d = -avanca(-it.dur); if (d) { xml += `<backup><duration>${d}</duration></backup>`; cursor -= d; } break; }
      case 'rest': {
        const dur = it.compasso ? tamMed : avanca(it.durExata);
        if (it.compasso) { exato += tamMed; }
        xml += '<note' + (it.oculta ? ' print-object="no"' : '') + '>';
        xml += it.compasso ? '<rest measure="yes"/>' : '<rest/>';
        xml += `<duration>${dur}</duration><voice>${numVoz}</voice>`;
        if (!it.compasso) {
          xml += `<type>${it.dt}</type>` + '<dot/>'.repeat(it.pontos);
          xml += timeMod(it);
        }
        xml += stArr;
        xml += notacoesTup(it, false, null);
        xml += '</note>';
        cursor += dur;
        break;
      }
      case 'chord': {
        const el = it.el;
        const notas = filhos(el, 'Note').filter(n => filho(n, 'pitch') && filho(n, 'tpc'));
        if (!notas.length) { const d = it.graca ? 0 : avanca(it.durExata); if (d) { xml += `<forward><duration>${d}</duration><voice>${numVoz}</voice>${stArr}</forward>`; cursor += d; } break; }
        const dur = it.graca ? 0 : avanca(it.durExata);
        const stemDir = txt(el, 'StemDirection');
        const stem = filho(el, 'noStem') && txt(el, 'noStem') === '1' ? 'none' : (stemDir === 'up' || stemDir === 'down' ? stemDir : null);
        const letras = lerLetras(el);
        const spanners = filhos(el, 'Spanner');
        const slurIni = spanners.filter(s => s.attrs.type === 'Slur' && filho(s, 'next')).length;
        const slurFim = spanners.filter(s => s.attrs.type === 'Slur' && filho(s, 'prev')).length;
        notas.forEach((n, ni) => {
          const a = altura(num(n, 'pitch'), num(n, 'tpc'));
          if (!a) return;
          const sp = filhos(n, 'Spanner').filter(s => s.attrs.type === 'Tie');
          const ligIni = sp.some(s => filho(s, 'next')), ligFim = sp.some(s => filho(s, 'prev'));
          let xn = '<note>';
          if (it.graca) xn += it.graca === 'acciaccatura' ? '<grace slash="yes"/>' : '<grace/>';
          if (ni > 0) xn += '<chord/>';
          xn += `<pitch><step>${a.passo}</step>${a.alt ? `<alter>${a.alt}</alter>` : ''}<octave>${a.oitava}</octave></pitch>`;
          if (!it.graca) xn += `<duration>${dur}</duration>`;
          if (ligFim) xn += '<tie type="stop"/>';
          if (ligIni) xn += '<tie type="start"/>';
          xn += `<voice>${numVoz}</voice><type>${it.dt}</type>` + '<dot/>'.repeat(it.pontos);
          // acidente: mostra quando muda em relação à armadura/compasso (ou quando o MuseScore pede)
          const atual = estado(a.passo, a.oitava);
          const pedido = filho(n, 'Accidental') != null;
          if (!ligFim && (a.alt !== atual || pedido)) xn += `<accidental>${NOME_ACIDENTE[a.alt] || 'natural'}</accidental>`;
          estAcid[a.passo + a.oitava] = a.alt;
          xn += timeMod(it);
          if (stem) xn += `<stem>${stem}</stem>`;
          xn += stArr;
          if (ni === 0 && it.beams) for (const b of it.beams) xn += `<beam number="${b.nivel}">${b.tipo}</beam>`;
          // notations
          let nt = '';
          if (ligFim) nt += '<tied type="stop"/>';
          if (ligIni) nt += '<tied type="start"/>';
          if (ni === 0) {
            for (let q = 0; q < slurFim && slurAbertas.length; q++) nt += `<slur type="stop" number="${slurAbertas.shift()}"/>`;
            for (let q = 0; q < slurIni; q++) { let k = 1; while (emUso(k)) k++; slurAbertas.push(k); nt += `<slur type="start" number="${k}"/>`; }
            nt += notacoesTup(it, true, null);
            if (it.fermata) nt += `<fermata type="${it.fermata}"/>`;
            if (it.respira) nt += '<articulations><breath-mark/></articulations>';
          }
          if (nt) xn += `<notations>${nt}</notations>`;
          if (ni === 0) for (const l of letras) xn += letraXml(l);
          xml += xn + '</note>';
        });
        cursor += dur;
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
