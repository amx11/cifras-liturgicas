// Arranjo da partitura por instrumento: recebe o MusicXML da música (acervo ou editor) e devolve outro MusicXML,
// pronto para o Verovio desenhar, com a escrita própria de cada instrumento. Sem DOM: roda no navegador e no Node.
//
//   arranjarMusicXML(xml, instrumento, { nivel, transpor }) -> string
//
//  - canto: o próprio xml.
//  - flauta / transversal: só a melodia (com a letra e as cifras).
//  - violão: melodia em clave de sol com 8 embaixo (lê-se na mesma posição da clave de sol e soa uma oitava abaixo)
//    + tablatura de 6 linhas (E A D G B E) com a corda/casa que deixa a mão numa região só.
//  - teclado: pauta do canto + piano em 2 pautas (M.D. = acorde com condução de vozes; M.E. = baixo, 5ª, 8ª).
//  - órgão: pauta do canto + manual (acorde sustentado) + pedal (baixo sustentado, "Ped.").
//  As notas do acompanhamento vêm de vozesTeclado() (instrumentos.js): são as mesmas dos cartões de acorde do app.
//
// transpor: quando o app transpõe pelo Verovio (opção `transpose`), passe aqui o MESMO intervalo (texto do Verovio,
// "M2", "-m3"... ou número de semitons). As notas e cifras o Verovio muda sozinho; os números de casa da tablatura
// ele NÃO recalcula, então eles são calculados aqui já para o tom escolhido.
import { analisarAcorde, vozesTeclado, INSTRUMENTOS } from './instrumentos.js';

// ---------------------------------------------------------------- XML mínimo (sem DOM)
// nó = { n: nome, a: atributos (texto como veio, com espaço na frente), c: filhos, x: texto }
function lerXML(xml) {
  const raiz = { n: '#', a: '', c: [], x: '' };
  const pilha = [raiz];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*(?:\[[\s\S]*?\])?>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[1]) { if (pilha.length > 1) pilha.pop(); }
    else if (m[2]) {
      const no = { n: m[2], a: m[3], c: [], x: '' };
      pilha[pilha.length - 1].c.push(no);
      if (!m[4]) pilha.push(no);
    } else if (m[5] != null && !m[0].startsWith('<')) pilha[pilha.length - 1].x += m[5];
  }
  return raiz;
}
const escX = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function esc(n) {
  if (!n.c.length) return n.x.trim() === '' ? `<${n.n}${n.a}/>` : `<${n.n}${n.a}>${n.x}</${n.n}>`;
  return `<${n.n}${n.a}>${n.c.map(esc).join('')}</${n.n}>`;
}
const no = (n, a = '', c = [], x = '') => ({ n, a, c, x });
const filho = (n, nome) => n.c.find(k => k.n === nome);
const filhos = (n, nome) => n.c.filter(k => k.n === nome);
const texto = (n, nome) => { const k = filho(n, nome); return k ? k.x.trim() : null; };
const atributo = (n, nome) => { const r = new RegExp(`\\b${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(n.a); return r ? (r[1] ?? r[2]) : null; };
const copiar = n => ({ n: n.n, a: n.a, x: n.x, c: n.c.map(copiar) });

// ---------------------------------------------------------------- análise da melodia
const SUST = 'FCGDAEB', BEMOL = 'BEADGCF';
const alteracaoArmadura = (fifths, passo) => (fifths > 0 && SUST.slice(0, fifths).includes(passo) ? 1 : fifths < 0 && BEMOL.slice(0, -fifths).includes(passo) ? -1 : 0);
const LETRAS = 'CDEFGAB', PC_LETRA = [0, 2, 4, 5, 7, 9, 11];
const midiDe = (passo, alter, oitava) => 12 * (oitava + 1) + PC_LETRA[LETRAS.indexOf(passo)] + alter;
const SUFIXO_KIND = { major: '', minor: 'm', dominant: '7', 'major-seventh': '7M', 'minor-seventh': 'm7', diminished: 'dim', 'diminished-seventh': 'dim7',
  augmented: 'aug', 'half-diminished': 'm7(b5)', 'suspended-fourth': 'sus4', 'suspended-second': 'sus2', 'major-sixth': '6', 'minor-sixth': 'm6',
  'dominant-ninth': '9', 'minor-ninth': 'm9', 'major-ninth': '7M9', 'dominant-11th': '11', 'dominant-13th': '13', power: '5' };
const nomeAlter = a => (a > 0 ? '#' : a < 0 ? 'b' : '');

function lerHarmony(h) {
  const raiz = filho(h, 'root');
  if (!raiz) return null;
  const passo = texto(raiz, 'root-step');
  if (!passo || !LETRAS.includes(passo)) return null;
  const alter = Math.round(+(texto(raiz, 'root-alter') || 0));
  const baixoN = filho(h, 'bass');
  const baixo = baixoN && LETRAS.includes(texto(baixoN, 'bass-step') || '') ? { passo: texto(baixoN, 'bass-step'), alter: Math.round(+(texto(baixoN, 'bass-alter') || 0)) } : null;
  const kind = filho(h, 'kind');
  const kindTxt = kind ? kind.x.trim() : '';
  const t = kind ? atributo(kind, 'text')?.replace(/[\u200B\u200C]/g, '') ?? null : null;
  const sufixo = t != null && t !== '' ? t : (SUFIXO_KIND[kindTxt] ?? '');
  const base = passo + nomeAlter(alter);
  const nome = base + sufixo + (baixo ? '/' + baixo.passo + nomeAlter(baixo.alter) : '');
  const reserva = base + (SUFIXO_KIND[kindTxt] ?? '') + (baixo ? '/' + baixo.passo + nomeAlter(baixo.alter) : '');
  return { raiz: { passo, alter }, baixo, nome: analisarAcorde(nome) ? nome : reserva };
}

// do <attributes> da melodia só interessam armadura, compasso e clave da pauta 1 (o resto é da escrita original)
function limparAtributos(at, pauta = '1') {
  const out = [];
  for (const k of at.c) {
    if (k.n === 'key' || k.n === 'time') out.push(copiar(k));
    else if (k.n === 'clef' && (atributo(k, 'number') ?? '1') === pauta) { const c = copiar(k); c.a = c.a.replace(/\s*number\s*=\s*"[^"]*"/, ''); out.push(c); }
  }
  return out;
}

// Linha cantada: a (part, pauta, voz) com mais sílabas. Sem letra nenhuma, a 1ª voz da 1ª pauta da 1ª part.
function linhaCantada(partes) {
  const conta = new Map();
  partes.forEach((p, ip) => {
    for (const me of filhos(p, 'measure')) for (const k of me.c) {
      if (k.n !== 'note' || filho(k, 'rest')) continue;
      const n = filhos(k, 'lyric').length;
      if (!n) continue;
      const ch = `${ip}|${texto(k, 'staff') ?? '1'}|${texto(k, 'voice') ?? '1'}`;
      conta.set(ch, (conta.get(ch) || 0) + n);
    }
  });
  let melhor = null;
  for (const [ch, n] of conta) if (!melhor || n > melhor[1]) melhor = [ch, n];
  const [ip, pauta, voz] = melhor ? melhor[0].split('|') : ['0', '1', '1'];
  return { ip: +ip, pauta, voz };
}

function analisar(xml) {
  const doc = lerXML(xml);
  const score = doc.c.find(n => n.n === 'score-partwise');
  if (!score) throw new Error('arranjo: não é MusicXML partwise');
  const cabeca = score.c.filter(n => n.n !== 'part-list' && n.n !== 'part');
  const partes = filhos(score, 'part');
  if (!partes.length) throw new Error('arranjo: MusicXML sem part');
  const linha = linhaCantada(partes);
  const parte = partes[linha.ip];
  let D0 = null, div = null, fifths = 0, beats = 4, tipo = 4;
  let ini = 0;
  const medidas = [], harmonias = [];
  for (const me of filhos(parte, 'measure')) {
    const m = { numero: atributo(me, 'number') ?? String(medidas.length + 1), implicit: atributo(me, 'implicit'), ini, len: 0, itens: [], grupos: [],
      barEsq: [], barDir: [], print: null, fifths, beats, tipo };
    let t = 0, ultimo = 0, maximo = 0;
    const fac = () => (D0 && div ? D0 / div : 1);
    for (const k of me.c) {
      if (k.n === 'attributes') {
        if (texto(k, 'divisions')) { div = +texto(k, 'divisions'); D0 ??= div; }
        const key = filho(k, 'key'); if (key) { fifths = Math.round(+(texto(key, 'fifths') || 0)); }
        const tm = filho(k, 'time'); if (tm) { beats = +(texto(tm, 'beats') || beats); tipo = +(texto(tm, 'beat-type') || tipo); }
        if (t === 0) { m.fifths = fifths; m.beats = beats; m.tipo = tipo; }
        m.itens.push({ t, tipo: 'attr', no: limparAtributos(k, linha.pauta) });
      } else if (k.n === 'note') {
        const grace = !!filho(k, 'grace'), acorde = !!filho(k, 'chord');
        const dur = grace ? 0 : Math.round(+(texto(k, 'duration') || 0) * fac());
        const voz = texto(k, 'voice') ?? '1', pauta = texto(k, 'staff') ?? '1';
        const inicio = acorde ? ultimo : t;
        if (!acorde && !grace) { ultimo = t; t += dur; maximo = Math.max(maximo, t); }
        if (voz === linha.voz && pauta === linha.pauta) {
          const g = m.grupos.at(-1);
          if (acorde && g && !g.grace) g.notas.push(k);
          else m.grupos.push({ inicio, dur, grace, notas: [k] });
        }
      } else if (k.n === 'backup') t -= Math.round(+(texto(k, 'duration') || 0) * fac());
      else if (k.n === 'forward') { t += Math.round(+(texto(k, 'duration') || 0) * fac()); maximo = Math.max(maximo, t); }
      else if (k.n === 'harmony') {
        const off = Math.round(+(texto(k, 'offset') || 0) * fac());
        const h = lerHarmony(k);
        const limpo = copiar(k); limpo.c = limpo.c.filter(x => x.n !== 'offset' && x.n !== 'staff');
        m.itens.push({ t: t + off, tipo: 'harmony', no: limpo });
        if (h) harmonias.push({ ...h, abs: ini + t + off });
      } else if (k.n === 'direction') {
        const pauta = texto(k, 'staff');
        if (pauta != null && pauta !== linha.pauta) continue;
        const off = Math.round(+(texto(k, 'offset') || 0) * fac());
        const limpo = copiar(k); limpo.c = limpo.c.filter(x => x.n !== 'offset' && x.n !== 'staff');
        m.itens.push({ t: t + off, tipo: 'direction', no: limpo });
      } else if (k.n === 'barline') {
        const lugar = atributo(k, 'location');
        if (lugar === 'middle') m.itens.push({ t, tipo: 'barline', no: copiar(k) });      // barra no meio do compasso: fica na posição dela
        else (lugar === 'left' ? m.barEsq : m.barDir).push(copiar(k));
      }
      else if (k.n === 'print') m.print = { novoSistema: atributo(k, 'new-system'), novaPagina: atributo(k, 'new-page') };
    }
    const nominal = D0 ? Math.round(D0 * 4 * beats / tipo) : 0;
    m.len = Math.max(maximo, ...m.grupos.map(g => g.inicio + g.dur));
    if (m.len <= 0) m.len = nominal;
    m.D = div;
    medidas.push(m);
    ini += m.len;
  }
  if (!D0) throw new Error('arranjo: MusicXML sem <divisions>');
  // ligadura de expressão que começa ou termina numa nota de outra voz: na linha cantada sozinha ela fica sem par; sai
  {
    const abertas = new Map();        // número -> { notations, slur } do início
    const tira = (nt, sl) => { nt.c = nt.c.filter(x => x !== sl); };
    for (const m of medidas) for (const g of m.grupos) for (const nota of g.notas) for (const nt of filhos(nota, 'notations')) for (const sl of filhos(nt, 'slur')) {
      const num = atributo(sl, 'number') ?? '1', tipo = atributo(sl, 'type');
      if (tipo === 'start') { if (abertas.has(num)) tira(abertas.get(num).nt, abertas.get(num).sl); abertas.set(num, { nt, sl }); }
      else if (tipo === 'stop') { if (abertas.has(num)) abertas.delete(num); else tira(nt, sl); }
    }
    for (const { nt, sl } of abertas.values()) tira(nt, sl);
    for (const m of medidas) for (const g of m.grupos) for (const nota of g.notas) nota.c = nota.c.filter(x => x.n !== 'notations' || x.c.length);
  }
  // cifras escritas nas outras parts (acompanhamento, coro): entram na linha cantada, no mesmo compasso e tempo
  partes.forEach((p, ip) => {
    if (ip === linha.ip) return;
    let d2 = null;
    filhos(p, 'measure').forEach((me, i) => {
      const m = medidas[i];
      let t = 0;
      for (const k of me.c) {
        if (k.n === 'attributes') { if (texto(k, 'divisions')) d2 = +texto(k, 'divisions'); continue; }
        const f2 = d2 ? D0 / d2 : 1;
        if (k.n === 'note') { if (!filho(k, 'chord') && !filho(k, 'grace')) t += Math.round(+(texto(k, 'duration') || 0) * f2); }
        else if (k.n === 'backup') t -= Math.round(+(texto(k, 'duration') || 0) * f2);
        else if (k.n === 'forward') t += Math.round(+(texto(k, 'duration') || 0) * f2);
        else if (k.n === 'harmony' && m) {
          const tt = Math.min(Math.max(0, t + Math.round(+(texto(k, 'offset') || 0) * f2)), Math.max(0, m.len - 1));
          const h = lerHarmony(k);
          if (h && harmonias.some(x => x.abs === m.ini + tt && x.nome === h.nome)) continue;
          const limpo = copiar(k); limpo.c = limpo.c.filter(x => x.n !== 'offset' && x.n !== 'staff');
          m.itens.push({ t: tt, tipo: 'harmony', no: limpo });
          if (h) harmonias.push({ ...h, abs: m.ini + tt });
        }
      }
    });
  });
  return { cabeca, D0, medidas, harmonias, total: ini };
}

// ---------------------------------------------------------------- tempo e figuras
function figuras(Dg) {
  const base = [[4, 'whole'], [2, 'half'], [1, 'quarter'], [0.5, 'eighth'], [0.25, '16th'], [0.125, '32nd']];
  const out = [];
  for (const [q, tipo] of base) {
    out.push({ d: q * Dg, base: q * Dg, tipo, ponto: false });
    out.push({ d: q * 1.5 * Dg, base: q * Dg, tipo, ponto: true });
  }
  return out.filter(f => Number.isInteger(f.d)).sort((a, b) => b.d - a.d);
}
// parte [a, b) de um compasso em figuras que existem; a cada figura só em tempo onde ela "cabe" (sem atravessar o tempo/meio)
function partirFiguras(a, b, FIG, batida, composto) {
  const out = [];
  while (a < b) {
    let esc = null;
    for (const f of FIG) {
      if (f.d > b - a) continue;
      let ok;
      if (composto && f.d > batida) ok = f.d % batida === 0 && a % batida === 0;
      else if (f.d <= batida) ok = a % f.d === 0 && (a % batida) + f.d <= batida;
      // maior que o tempo (compasso simples): mínima só no 1º/3º tempo; pontuada só no início de um grupo do dobro da
      // figura simples (semínima pontuada no 1º/3º tempo, nunca no 2º: aí vira semínima ligada a mínima)
      else ok = a % (f.ponto ? f.base * 2 : f.d) === 0;
      if (ok) { esc = f; break; }
    }
    esc ??= FIG.find(f => f.d <= b - a);
    if (!esc) break;
    out.push({ off: a, ...esc });
    a += esc.d;
  }
  return out;
}

// ---------------------------------------------------------------- escrita de notas geradas
const GRAU = (i, ac) => {
  switch (i) {
    case 0: return 0;
    case 1: case 2: return 1;
    case 3: case 4: return 2;
    case 5: return 3;
    case 6: return ac.notas.includes(6) ? 4 : 3;
    case 7: return 4;
    case 8: return ac.notas.includes(8) && !ac.notas.includes(7) ? 4 : 5;
    case 9: return ac.notas.includes(3) && ac.notas.includes(6) ? 6 : 5;
    default: return 6;
  }
};
// grafia de uma nota MIDI dentro de um acorde: a letra vem do grau (3ª de Dm = F, de D = F#), a alteração do que falta
function grafar(midi, h, ac) {
  const pc = midi % 12;
  const raizPc = (PC_LETRA[LETRAS.indexOf(h.raiz.passo)] + h.raiz.alter + 120) % 12;
  const letra = LETRAS[(LETRAS.indexOf(h.raiz.passo) + GRAU((pc - raizPc + 12) % 12, ac)) % 7];
  let alter = ((pc - PC_LETRA[LETRAS.indexOf(letra)] + 18) % 12) - 6;
  if (Math.abs(alter) > 2) { alter = pc === PC_LETRA[LETRAS.indexOf(letra)] ? 0 : 1; }
  return { passo: letra, alter, oitava: Math.floor((midi - alter) / 12) - 1, midi };
}
function grafarBaixo(midi, h, ac) {
  if (h.baixo) {
    const pc = (PC_LETRA[LETRAS.indexOf(h.baixo.passo)] + h.baixo.alter + 120) % 12;
    if (pc === midi % 12) return { passo: h.baixo.passo, alter: h.baixo.alter, oitava: Math.floor((midi - h.baixo.alter) / 12) - 1, midi };
  }
  return grafar(midi, h, ac);
}

function xmlNotaGerada({ sp, dur, fig, voz, pauta, acorde, tieIni, tieFim, acc, extra = '' }) {
  if (!sp) return `<note><rest/><duration>${dur}</duration><voice>${voz}</voice><type>${fig.tipo}</type>${fig.ponto ? '<dot/>' : ''}${pauta ? `<staff>${pauta}</staff>` : ''}</note>`;
  const accTxt = acc ? `<accidental>${{ 2: 'double-sharp', 1: 'sharp', 0: 'natural', '-1': 'flat', '-2': 'flat-flat' }[acc.alter]}</accidental>` : '';
  const not = (tieFim ? '<tied type="stop"/>' : '') + (tieIni ? '<tied type="start"/>' : '') + extra;
  return `<note>${acorde ? '<chord/>' : ''}<pitch><step>${sp.passo}</step>${sp.alter ? `<alter>${sp.alter}</alter>` : ''}<octave>${sp.oitava}</octave></pitch>` +
    `<duration>${dur}</duration>${tieFim ? '<tie type="stop"/>' : ''}${tieIni ? '<tie type="start"/>' : ''}<voice>${voz}</voice><type>${fig.tipo}</type>${fig.ponto ? '<dot/>' : ''}${accTxt}` +
    `${pauta ? `<staff>${pauta}</staff>` : ''}${not ? `<notations>${not}</notations>` : ''}</note>`;
}

// ---------------------------------------------------------------- cabeçalhos de compasso (cópia da melodia)
function abrirMedida(m, extraAttr = '') {
  return `<measure number="${m.numero}"${m.implicit ? ` implicit="${m.implicit}"` : ''}>` +
    (m.print && (m.print.novoSistema || m.print.novaPagina) ? `<print${m.print.novoSistema ? ` new-system="${m.print.novoSistema}"` : ''}${m.print.novaPagina ? ` new-page="${m.print.novaPagina}"` : ''}/>` : '') +
    m.barEsq.map(esc).join('') + extraAttr;
}
const fecharMedida = m => m.barDir.map(esc).join('') + '</measure>';

// ---------------------------------------------------------------- melodia limpa (1ª part, pauta 1, voz 1)
// opcoes: { pauta: nº da pauta (quando a part tem 2), deslocar(midi) -> oitavas a somar }
// Cifras/direções vão antes da nota onde começam (com <offset> quando caem no meio dela); vazios viram <forward>.
function xmlMedidaMelodia(m, info, o = {}) {
  const fac = m.D && info.D0 ? info.D0 / m.D : 1;
  const itens = m.itens.filter(it => it.tipo !== 'attr').sort((x, y) => x.t - y.t);
  const fwd = n => `<forward><duration>${Math.round(n / fac)}</duration><voice>1</voice>${o.pauta ? `<staff>${o.pauta}</staff>` : ''}</forward>`;
  let corpo = '', cursor = 0, ix = 0;
  const item = (it, ref) => {
    const n = copiar(it.no);
    const delta = it.t - ref;
    if (delta !== 0 && it.tipo !== 'barline') n.c.push(no('offset', '', [], String(Math.round(delta / fac))));
    corpo += esc(n);
  };
  for (const g of m.grupos) {
    if (g.inicio > cursor) { corpo += fwd(g.inicio - cursor); cursor = g.inicio; }
    const fim = g.grace ? g.inicio : g.inicio + g.dur;
    while (ix < itens.length && (g.grace ? itens[ix].t <= g.inicio : itens[ix].t < fim)) item(itens[ix++], g.inicio);
    for (const nota of g.notas) corpo += esc(prepararNota(nota, o, fac));
    if (!g.grace) cursor = g.inicio + g.dur;
  }
  if (cursor < m.len) { corpo += fwd(m.len - cursor); cursor = m.len; }
  while (ix < itens.length) item(itens[ix++], cursor);
  return corpo;
}
function prepararNota(nota, o, fac) {
  const n = copiar(nota);
  if (fac !== 1) { const d = filho(n, 'duration'); if (d) d.x = String(Math.round(+d.x * fac)); }
  const v = filho(n, 'voice'); if (v) v.x = '1';
  n.c = n.c.filter(x => x.n !== 'staff');
  if (o.deslocar) {
    const p = filho(n, 'pitch');
    if (p) {
      const oit = filho(p, 'octave'), alt = filho(p, 'alter');
      const passo = texto(p, 'step'), alter = alt ? Math.round(+alt.x) : 0;
      const desl = o.deslocar(midiDe(passo, alter, +oit.x));
      oit.x = String(+oit.x + desl);
    }
  }
  if (o.pauta) {
    const pos = n.c.findIndex(x => ['beam', 'notations', 'lyric', 'play', 'listen'].includes(x.n));
    const st = no('staff', '', [], String(o.pauta));
    if (pos < 0) n.c.push(st); else n.c.splice(pos, 0, st);
  }
  return n;
}

// fórmula de compasso; na tablatura (pauta 2 do violão) ela não é desenhada
function tempoXML(time, m, ocultarPauta2) {
  const t = time ? copiar(time) : no('time', '', [no('beats', '', [], String(m.beats)), no('beat-type', '', [], String(m.tipo))]);
  if (!ocultarPauta2) return esc(t);
  const um = copiar(t), dois = copiar(t);
  const base = t.a.replace(/\s*number\s*=\s*"[^"]*"/, '');
  um.a = base + ' number="1"'; dois.a = base.replace(/\s*print-object\s*=\s*"[^"]*"/, '') + ' number="2" print-object="no"';
  return esc(um) + esc(dois);
}

// atributos do compasso: divisions/key/time/clave(s). primeira: tudo; depois: só as mudanças
function atributosMedida(m, i, info, { Dp, claves, pautas, detalhes = '', semMudancaClave = false, ocultarTempoPauta2 = false }) {
  const doOriginal = m.itens.filter(it => it.tipo === 'attr').flatMap(it => it.no);
  const key = doOriginal.find(n => n.n === 'key'), time = doOriginal.find(n => n.n === 'time');
  let s = '';
  if (i === 0) {
    s += `<divisions>${Dp}</divisions>`;
    s += key ? esc(key) : '<key><fifths>0</fifths></key>';
    s += tempoXML(time, m, ocultarTempoPauta2);
    if (pautas > 1) s += `<staves>${pautas}</staves>`;
    s += claves + detalhes;
  } else {
    if (key) s += esc(key);
    if (time) s += tempoXML(time, m, ocultarTempoPauta2);
    if (!semMudancaClave) for (const c of doOriginal.filter(n => n.n === 'clef')) s += esc(c);
  }
  return s ? `<attributes>${s}</attributes>` : '';
}

// ---------------------------------------------------------------- acompanhamento gerado (teclado e órgão)
function nomeParte(id, nome, extra = '') { return `<score-part id="${id}"><part-name print-object="no">${escX(nome)}</part-name>${extra}</score-part>`; }
const CLAVE_SOL = '<clef number="1"><sign>G</sign><line>2</line></clef>';
const CLAVE_FA = '<clef number="2"><sign>F</sign><line>4</line></clef>';

// segmentos de acorde de cada compasso: [{a, b, h, novo}] (a, b relativos ao compasso, em ticks de D0)
function segmentos(info) {
  const { medidas, harmonias } = info;
  const ordenadas = [...harmonias].map((h, idx) => ({ ...h, idx })).sort((x, y) => x.abs - y.abs || x.idx - y.idx);
  const out = [];
  for (const m of medidas) {
    const dentro = ordenadas.filter(h => h.abs >= m.ini && h.abs < m.ini + m.len);
    const cortes = [...new Set([0, ...dentro.map(h => h.abs - m.ini), m.len])].sort((x, y) => x - y);
    const segs = [];
    for (let j = 0; j < cortes.length - 1; j++) {
      const a = cortes[j], b = cortes[j + 1];
      let h = null;
      for (const c of ordenadas) { if (c.abs <= m.ini + a) h = c; else break; }
      segs.push({ a, b, h, novo: dentro.some(c => c.abs - m.ini === a) });
    }
    out.push(segs);
  }
  return out;
}

function montarAcompanhamento(info, instrumento, nivel, semitons) {
  const org = instrumento === 'orgao';
  const k = 8 / mdc(info.D0, 8);
  const Dg = info.D0 * k;
  const FIG = figuras(Dg);
  const segs = segmentos(info);
  // vozes: sequência de nomes na ordem em que as cifras aparecem
  const hs = [...info.harmonias].sort((x, y) => x.abs - y.abs);
  const vozes = vozesTeclado(hs.map(h => h.nome), instrumento, nivel);
  const grafiaDe = new Map();
  const grafia = h => {
    const v = vozes.get(h.nome);
    if (!v) return null;
    if (!grafiaDe.has(h.nome)) {
      grafiaDe.set(h.nome, {
        acorde: v.acorde.map(n => grafar(n, h, v.ac)),
        md: v.md ? v.md.map(n => grafar(n, h, v.ac)) : null,
        me: (org ? [v.baixo] : v.me || [v.baixo]).map((n, idx) => (idx === 0 ? grafarBaixo(n, h, v.ac) : grafar(n, h, v.ac))),
        baixo: grafarBaixo(v.baixo, h, v.ac),
      });
    }
    return grafiaDe.get(h.nome);
  };
  // linhas: cada uma é uma pauta/voz que reproduz os segmentos
  const linhas = org
    ? [...(nivel === 'avancado' ? [{ pauta: 1, voz: 1, notas: g => g.md }, { pauta: 1, voz: 2, notas: g => g.acorde }] : [{ pauta: 1, voz: 1, notas: g => g.acorde }]),
      { pauta: 2, voz: 5, notas: g => [g.baixo], pedal: true }]
    : [{ pauta: 1, voz: 1, notas: g => g.acorde }, { pauta: 2, voz: 5, notas: g => g.me }];
  const medidasXml = [];
  const continuaDoAnterior = info.medidas.map((m, i) => {
    if (i === 0) return false;
    const seg = segs[i][0], ant = segs[i - 1].at(-1);
    if (!seg || seg.novo || !seg.h || !ant || ant.h !== seg.h) return false;
    const quebra = n => /<repeat|<ending|<bar-style>(?:light-light|light-heavy|heavy-light|heavy-heavy)/.test(n.map(esc).join(''));
    return !(quebra(info.medidas[i - 1].barDir) || quebra(m.barEsq));
  });
  info.medidas.forEach((m, i) => {
    // compasso irregular (anacruse, compasso com mais/menos tempo do que a fórmula diz): figuras na grade de semínima
    const regular = m.len === Math.round((info.D0 * 4 * m.beats) / m.tipo);
    const composto = regular && m.tipo === 8 && m.beats >= 6 && m.beats % 3 === 0;
    const batida = composto ? 1.5 * Dg : regular ? (Dg * 4) / m.tipo : Dg;
    const len = m.len * k;
    const claves = CLAVE_SOL + CLAVE_FA;
    let corpo = abrirMedida(m, atributosMedida(m, i, info, { Dp: Dg, claves, pautas: 2, semMudancaClave: true }));
    const estado = { 1: new Map(), 2: new Map() };
    // cortes de cifra presos à grade de colcheia (cifra no meio de quiáltera não tem figura); o último vai até o fim do compasso
    const grade = Dg / 2;
    const sgs = [];
    for (const sg of segs[i]) {
      const a = sg.a === 0 ? 0 : Math.round((sg.a * k) / grade) * grade;
      const b = sg.b === m.len ? len : Math.round((sg.b * k) / grade) * grade;
      if (b > a) sgs.push({ ...sg, a, b });
    }
    sgs.forEach((sg, j) => { if (j === 0) sg.a = 0; sg.b = j + 1 < sgs.length ? sgs[j + 1].a : len; });
    linhas.forEach((ln, li) => {
      if (li > 0) corpo += `<backup><duration>${len}</duration></backup>`;
      if (ln.pedal && i === 0) corpo += '<direction placement="below"><direction-type><words font-style="italic">Ped.</words></direction-type><staff>2</staff></direction>';
      for (const sg of sgs) {
        const g = sg.h ? grafia(sg.h) : null;
        const notas = g ? ln.notas(g) : null;
        const completa = sg.a === 0 && sg.b === len;
        if (!notas || !notas.length) {
          if (completa) { corpo += `<note><rest measure="yes"/><duration>${len}</duration><voice>${ln.voz}</voice><staff>${ln.pauta}</staff></note>`; continue; }
          for (const f of partirFiguras(sg.a, sg.b, FIG, batida, composto)) corpo += xmlNotaGerada({ sp: null, dur: f.d, fig: f, voz: ln.voz, pauta: ln.pauta });
          continue;
        }
        const figs = partirFiguras(sg.a, sg.b, FIG, batida, composto);
        const ultimaSeg = sg === sgs.at(-1);
        figs.forEach((f, fi) => {
          const primeira = fi === 0, ultima = fi === figs.length - 1;
          const tieFim = !primeira || (sg.a === 0 && continuaDoAnterior[i] && sg === sgs[0]);
          const tieIni = !ultima || (ultimaSeg && i + 1 < info.medidas.length && continuaDoAnterior[i + 1]);
          notas.forEach((sp, ni) => {
            let acc = null;
            const st = estado[ln.pauta], chave = sp.passo + sp.oitava;
            const vig = st.has(chave) ? st.get(chave) : alteracaoArmadura(m.fifths, sp.passo);
            const pulaAcc = tieFim && primeira;
            if (vig !== sp.alter && !pulaAcc) acc = { alter: sp.alter };
            if (!pulaAcc) st.set(chave, sp.alter);
            corpo += xmlNotaGerada({ sp, dur: f.d, fig: f, voz: ln.voz, pauta: ln.pauta, acorde: ni > 0, tieIni, tieFim, acc });
          });
        });
      }
    });
    medidasXml.push(corpo + fecharMedida(m) );
  });
  return medidasXml;
}
function mdc(a, b) { return b ? mdc(b, a % b) : a; }

// ---------------------------------------------------------------- violão: tablatura
const AFINACAO = [64, 59, 55, 50, 45, 40];   // corda 1 (Mi agudo) ... corda 6 (Mi grave)
const MAX_CASA = 19;
function opcoesCorda(midi) {
  const o = [];
  AFINACAO.forEach((a, c) => { const f = midi - a; if (f >= 0 && f <= MAX_CASA) o.push({ corda: c + 1, casa: f }); });
  return o;
}
function custoCasa(c, ant) {
  let v = (c.casa > 5 ? 1.6 * (c.casa - 5) : 0) + (c.casa > 9 ? 3 : 0) + (c.corda - 1) * 0.3 - (c.casa === 0 ? 0.7 : 0);
  if (ant) {
    if (c.casa > 0 && ant.casa > 0) v += Math.abs(c.casa - ant.casa) * 0.8;
    else v += 0.5 + (c.casa > 0 ? c.casa : ant.casa) * 0.15;
    v += Math.abs(c.corda - ant.corda) * 0.25;
  }
  return v;
}
// escolhe corda/casa de cada nota (Viterbi sobre a nota mais aguda de cada grupo; as outras notas do acorde nas cordas livres)
function atribuirTab(grupos) {
  const seq = grupos.filter(g => g.alturas.length);
  const cand = seq.map(g => opcoesCorda(Math.max(...g.alturas)));
  const n = seq.length;
  const custo = [], vem = [];
  for (let i = 0; i < n; i++) {
    custo[i] = []; vem[i] = [];
    cand[i].forEach((c, j) => {
      if (i === 0) { custo[i][j] = custoCasa(c, null); vem[i][j] = -1; return; }
      let melhor = Infinity, bj = -1;
      cand[i - 1].forEach((p, pj) => { const v = custo[i - 1][pj] + custoCasa(c, p); if (v < melhor) { melhor = v; bj = pj; } });
      custo[i][j] = melhor; vem[i][j] = bj;
    });
  }
  const escolha = new Array(n);
  if (n) {
    let j = custo[n - 1].reduce((b, v, x) => (v < custo[n - 1][b] ? x : b), 0);
    for (let i = n - 1; i >= 0; i--) { escolha[i] = cand[i][j]; j = vem[i][j]; }
  }
  seq.forEach((g, i) => {
    const topo = escolha[i];
    const usadas = new Set(topo ? [topo.corda] : []);
    g.tab = g.alturas.map(a => {
      if (a === Math.max(...g.alturas) && topo) return topo;
      const op = opcoesCorda(a).filter(c => !usadas.has(c.corda)).sort((x, y) => Math.abs(x.casa - (topo?.casa ?? 0)) - Math.abs(y.casa - (topo?.casa ?? 0)))[0];
      if (op) usadas.add(op.corda);
      return op || null;
    });
  });
}

const DETALHES_TAB = '<staff-details number="2"><staff-lines>6</staff-lines>' +
  [['E', 2], ['A', 2], ['D', 3], ['G', 3], ['B', 3], ['E', 4]].map(([p, o], i) => `<staff-tuning line="${i + 1}"><tuning-step>${p}</tuning-step><tuning-octave>${o}</tuning-octave></staff-tuning>`).join('') + '</staff-details>';

function pitchDe(nota) {
  const p = filho(nota, 'pitch');
  if (!p) return null;
  const alt = filho(p, 'alter');
  return midiDe(texto(p, 'step'), alt ? Math.round(+alt.x) : 0, +texto(p, 'octave'));
}

function montarViolao(info, semitons) {
  // o violão soa uma oitava abaixo do escrito para a voz; presa ao alcance do braço (já no tom escolhido).
  // devolve quantas oitavas somar ao <octave> da nota da melodia (-1 = a clave de sol com 8 embaixo)
  const grave = AFINACAO.at(-1), agudo = AFINACAO[0] + MAX_CASA;
  const todasAlturas = info.medidas.flatMap(m => m.grupos.flatMap(g => g.notas.map(pitchDe).filter(a => a != null)));
  const cabe = o => todasAlturas.every(a => a + 12 * o + semitons >= grave && a + 12 * o + semitons <= agudo);
  // monta a tablatura com a música toda deslocada de "o" oitavas; devolve quantas notas ficaram sem corda/casa
  const tentar = o => {
    const todos = [];
    info.medidas.forEach(m => m.grupos.forEach(g => {
      const alturas = g.notas.map(pitchDe).filter(a => a != null).map(a => {
        let ef = a + 12 * o + semitons;                     // nota fora do braço mesmo assim: só ela muda de oitava
        while (ef < grave) ef += 12;
        while (ef > agudo) ef -= 12;
        return ef;
      });
      const tieFim = g.notas.some(nn => filhos(nn, 'tie').some(t => atributo(t, 'type') === 'stop'));
      g.ent = { alturas, tab: [], tieFim };
      todos.push(g.ent);
    }));
    // 2ª nota de uma ligadura repete a corda/casa da anterior e fica fora da escolha
    atribuirTab(todos.filter(e => e.alturas.length && !e.tieFim));
    const ultima = new Map();
    let faltam = 0;
    for (const e of todos) {
      if (!e.alturas.length) continue;
      if (e.tieFim) e.tab = e.alturas.map(a => ultima.get(a) || opcoesCorda(a)[0] || null);
      e.alturas.forEach((a, j) => ultima.set(a, e.tab[j]));
      faltam += e.tab.filter(x => !x).length;
    }
    return faltam;
  };
  // preferência: uma oitava abaixo do escrito para a voz (a escrita normal do violão); depois as outras que cabem no braço
  const ordem = [-1, 0, -2, 1].filter(cabe);
  if (!ordem.length) ordem.push(-1);
  let oitava = ordem[0], menos = Infinity;
  for (const o of ordem) { const f = tentar(o); if (f < menos) { menos = f; oitava = o; } if (!f) break; }
  tentar(oitava);
  const oitavas = midi => { let o = oitava, ef = midi + 12 * o + semitons; while (ef < grave) { ef += 12; o++; } while (ef > agudo) { ef -= 12; o--; } return o; };
  const claves = '<clef number="1"><sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change></clef><clef number="2"><sign>TAB</sign><line>5</line></clef>';
  return info.medidas.map((m, i) => {
    const fac = m.D && info.D0 ? info.D0 / m.D : 1;
    let corpo = abrirMedida(m, atributosMedida(m, i, info, { Dp: info.D0, claves, pautas: 2, detalhes: DETALHES_TAB, semMudancaClave: true, ocultarTempoPauta2: true }));
    corpo += xmlMedidaMelodia(m, info, { pauta: 1, deslocar: oitavas });
    corpo += `<backup><duration>${Math.round(m.len / fac)}</duration></backup>`;
    let cursor = 0;
    const fwd = n => `<forward><duration>${Math.round(n / fac)}</duration><voice>5</voice><staff>2</staff></forward>`;
    for (const g of m.grupos) {
      if (g.inicio > cursor) { corpo += fwd(g.inicio - cursor); cursor = g.inicio; }
      if (!g.grace) cursor = g.inicio + g.dur;
      g.notas.forEach((nota, ni) => { corpo += esc(notaTab(nota, g.ent, ni, fac)); });
    }
    if (cursor < m.len) corpo += fwd(m.len - cursor);
    return corpo + fecharMedida(m);
  });
}
// nota da tablatura: cópia da nota da melodia (ritmo, ligaduras, quiálteras), sem letra/hastes/acidentes, com <string>/<fret>
function notaTab(nota, ent, ni, fac) {
  const n = copiar(nota);
  n.a = n.a.replace(/\s*\bid\s*=\s*"[^"]*"/, '');
  // pausa pontuada: o Verovio desenha o ponto dela fora do lugar na tablatura; vira espaço (o ritmo está na pauta de cima)
  if (filho(n, 'rest') && filho(n, 'dot')) {
    const d = Math.round(+texto(n, 'duration') * fac);
    return no('forward', '', [no('duration', '', [], String(d)), no('voice', '', [], '5'), no('staff', '', [], '2')]);
  }
  n.c = n.c.filter(x => !['lyric', 'beam', 'accidental', 'stem', 'notehead', 'staff', 'voice', 'notations'].includes(x.n));
  if (fac !== 1) { const d = filho(n, 'duration'); if (d) d.x = String(Math.round(+d.x * fac)); }
  const pos = n.c.findIndex(x => x.n === 'type');
  n.c.splice(pos < 0 ? n.c.length : pos, 0, no('voice', '', [], '5'));
  n.c.push(no('stem', '', [], 'none'));
  n.c.push(no('staff', '', [], '2'));
  const p = filho(n, 'pitch');
  const orig = filho(nota, 'notations');
  const nots = [];
  if (orig) for (const x of orig.c) if (x.n === 'tied' || x.n === 'tuplet') nots.push(copiar(x));
  if (p && ent && ent.tab[ni]) {
    nots.push(no('technical', '', [no('string', '', [], String(ent.tab[ni].corda)), no('fret', '', [], String(ent.tab[ni].casa))]));
  }
  if (nots.length) n.c.push(no('notations', '', nots));
  return n;
}

// ---------------------------------------------------------------- principal
const para = (s) => { const r = /^(-?)([PMmAd]+)(\d+)$/.exec(String(s).trim()); if (!r) return 0;
  const nrm = +r[3], simples = ((nrm - 1) % 7), oit = Math.floor((nrm - 1) / 7);
  const maiores = [0, 2, 4, 5, 7, 9, 11], justo = [0, 3, 4].includes(simples);
  let semi = maiores[simples] + 12 * oit;
  const q = r[2];
  if (justo) semi += q.startsWith('A') ? q.length : q.startsWith('d') ? -q.length : 0;
  else semi += q === 'M' ? 0 : q === 'm' ? -1 : q.startsWith('A') ? q.length : q.startsWith('d') ? -(q.length + 1) : 0;
  return r[1] ? -semi : semi; };
export function semitonsDoIntervalo(t) {
  if (typeof t === 'number') return Math.round(t);
  const s = String(t ?? '').trim();
  if (!s) return 0;
  if (/^[+-]?\d+$/.test(s)) return parseInt(s, 10);
  return para(s);
}

const ROTULO = Object.fromEntries(INSTRUMENTOS);

export function arranjarMusicXML(xml, instrumento, { nivel = 'medio', transpor = 0 } = {}) {
  if (!instrumento || instrumento === 'canto') return xml;
  if (!['violao', 'teclado', 'orgao', 'flauta', 'transversal'].includes(instrumento)) return xml;
  if (!['simples', 'medio', 'avancado'].includes(nivel)) nivel = 'medio';
  const semitons = semitonsDoIntervalo(transpor);
  const info = analisar(xml);
  const cab = info.cabeca.map(esc).join('');
  const medidaMelodia = (extra) => info.medidas.map((m, i) => {
    const doOrig = m.itens.filter(it => it.tipo === 'attr').flatMap(it => it.no);
    const clavePrimeira = doOrig.find(n => n.n === 'clef');
    let corpo = abrirMedida(m, atributosMedida(m, i, info, { Dp: info.D0, claves: clavePrimeira ? esc(clavePrimeira) : '<clef><sign>G</sign><line>2</line></clef>', pautas: 1 }));
    corpo += xmlMedidaMelodia(m, info, extra);
    return corpo + fecharMedida(m);
  });
  const montar = (lista, partes) => `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="3.1">${cab}<part-list>${lista}</part-list>${partes}</score-partwise>`;
  const parteXml = (id, medidas) => `<part id="${id}">${medidas.join('\n')}</part>`;

  if (instrumento === 'flauta' || instrumento === 'transversal') {
    // escrita da flauta (a doce soprano soa uma oitava acima): do dó central para cima
    const [grave, agudo] = instrumento === 'flauta' ? [60, 86] : [60, 96];
    const alturas = info.medidas.flatMap(m => m.grupos.flatMap(g => g.notas.map(pitchDe).filter(a => a != null))).map(a => a + semitons);
    const cabe = o => alturas.every(a => a + 12 * o >= grave && a + 12 * o <= agudo);
    const oitava = [0, 1, -1, 2].find(cabe) ?? (alturas.some(a => a < grave) ? 1 : 0);
    const deslocar = midi => { let o = oitava, ef = midi + semitons + 12 * o; while (ef < grave) { ef += 12; o++; } while (ef > agudo) { ef -= 12; o--; } return o; };
    return montar(nomeParte('P1', ROTULO[instrumento] || 'Flauta'), parteXml('P1', medidaMelodia({ deslocar })));
  }
  if (instrumento === 'violao') {
    const med = montarViolao(info, semitons);
    const grupo = '<part-group type="start" number="1"><group-symbol>brace</group-symbol><group-barline>yes</group-barline></part-group>';
    return montar(grupo + nomeParte('P1', 'Violão') + '<part-group type="stop" number="1"/>', parteXml('P1', med));
  }
  // teclado / órgão: pauta do canto + acompanhamento em 2 pautas (partitura sem nenhuma cifra: só a melodia, sem pautas vazias)
  if (!info.harmonias.length) return montar(nomeParte('P1', instrumento === 'orgao' ? 'Órgão' : 'Piano'), parteXml('P1', medidaMelodia({})));
  const mel = medidaMelodia({});
  const acomp = montarAcompanhamento(info, instrumento, nivel, semitons);
  const grupo = '<part-group type="start" number="1"><group-symbol>brace</group-symbol><group-barline>yes</group-barline></part-group>';
  const lista = nomeParte('P1', 'Canto') + grupo + nomeParte('P2', instrumento === 'orgao' ? 'Órgão' : 'Piano') + '<part-group type="stop" number="1"/>';
  return montar(lista, parteXml('P1', mel) + parteXml('P2', acomp));
}
