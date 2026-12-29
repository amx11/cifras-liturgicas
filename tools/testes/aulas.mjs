// Contas das aulas: notas que o microfone aceita (teclado), batida no tempo, inversões e campo harmônico.
import assert from 'node:assert';
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = { addEventListener() {} };
globalThis.addEventListener = () => {};
globalThis.location = { protocol: 'http:', port: '', origin: '', hash: '' };
const { avaliarNotas, notasSoando } = await import('../../app/js/conferir-notas.js');
const { notaBatidas } = await import('../../app/js/treino-extra.js');
const { inversoes, pcsDe, conferirTeclas, TODOS_TECLADO } = await import('../../app/js/licoes-teclado.js');
const { campoHarmonico, dedosParados } = await import('../../app/js/licoes-violao.js');

// espectro por semitom de notas com os harmônicos de um piano (a medida é a raiz da amplitude)
const HARM = [[0, 1], [12, .55], [19, .32], [24, .18], [28, .12], [31, .07]];
const espectro = notas => {
  const amp = new Float32Array(65);
  for (const n of notas) for (const [d, a] of HARM) { const i = n + d - 36; if (i >= 0 && i < 65) amp[i] += a; }
  return amp.map(Math.sqrt);
};
assert.deepStrictEqual(notasSoando(espectro([60])).map(n => n.midi), [60], 'um Dó sozinho é só Dó');
assert.ok(!avaliarNotas(espectro([60]), [0, 4, 7]).ok, 'um Dó sozinho não é Dó maior');
let casos = 0;
for (const nome of TODOS_TECLADO) {
  for (const v of inversoes(nome)) {
    assert.ok(v.notas[0] >= 60 && v.notas.at(-1) <= 83, `${nome} inversão ${v.k} fora do teclado`);
    assert.ok(conferirTeclas(nome, v.notas, v.baixo).ok, `${nome} inversão ${v.k} na tela`);
    for (const notas of [v.notas, [36 + 12 + pcsDe(nome)[0], ...v.notas]]) {
      const baixo = notas.length === v.notas.length ? v.baixo : null;
      const r = avaliarNotas(espectro(notas), pcsDe(nome), baixo);
      assert.ok(r.ok, `${nome} inversão ${v.k}: ${r.problema?.texto}`);
      casos++;
    }
    const outro = (v.baixo + 1) % 12;
    assert.ok(!avaliarNotas(espectro(v.notas), pcsDe(nome), outro).ok, 'baixo errado é recusado');
  }
}
assert.ok(!avaliarNotas(espectro([60, 63, 67]), [0, 4, 7]).ok, 'Cm não passa por C');
assert.ok(!avaliarNotas(espectro([60, 64, 67, 70]), [0, 4, 7]).ok, 'C7 não passa por C');

const batidas = Array.from({ length: 16 }, (_, k) => 2 + k * (60 / 90));
assert.strictEqual(Math.round(notaBatidas(batidas, batidas.map(b => b + 0.01)).nota), 100);
assert.strictEqual(Math.round(notaBatidas(batidas, batidas.map(b => b + 0.12)).nota), 100, 'atraso fixo do aparelho é descontado');
assert.ok(notaBatidas(batidas, batidas.map((b, i) => b + (i % 2 ? 0.1 : -0.1))).nota < 50);
assert.ok(notaBatidas(batidas, []).nota === 0);
assert.ok(notaBatidas(batidas, batidas.slice(0, 8)).nota < 55);

assert.deepStrictEqual(campoHarmonico('C'), ['C', 'Dm', 'Em', 'F', 'G7', 'Am']);
assert.deepStrictEqual(campoHarmonico('F'), ['F', 'Gm', 'Am', 'Bb', 'C7', 'Dm']);
assert.deepStrictEqual(campoHarmonico('D'), ['D', 'Em', 'F#m', 'G', 'A7', 'Bm']);
assert.deepStrictEqual(campoHarmonico('E'), ['E', 'F#m', 'G#m', 'A', 'B7', 'C#m']);
assert.deepStrictEqual(dedosParados('Am', 'C').map(x => x.dedo).sort(), [1, 2]);
console.log(`ok: aulas (${casos} acordes pelo espectro)`);

// níveis intermediário e avançado: o que está desenhado tem de soar o que o nome diz
const { analisarAcorde, formaViolao } = await import('../../app/js/instrumentos.js');
const { formaMovel, ESCALAS, CORES, BAIXOS, INTRODUCOES } = await import('../../app/js/licoes-violao-avancado.js');
const { ESCALAS_TECLADO, comMelodia, comBaixo, CORES_TECLADO } = await import('../../app/js/licoes-teclado-avancado.js');
const { midiDaTab } = await import('../../app/js/teoria.js');
const ABERTAS = [40, 45, 50, 55, 59, 64];
const pcsDaForma = f => new Set(f.trastes.flatMap((t, c) => (t < 0 ? [] : [(ABERTAS[c] + t) % 12])));
for (const forma of ['E', 'Em', 'A', 'Am']) for (const raiz of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
  const f = formaMovel(forma, raiz);
  assert.deepStrictEqual([...pcsDaForma(f)].sort(), [...analisarAcorde(f.nome).pcs].sort(), `${forma} em ${raiz}`);
}
for (const [nome] of [...CORES, ...BAIXOS]) {
  const f = formaViolao(nome), a = analisarAcorde(nome), soa = pcsDaForma(f);
  for (const p of soa) assert.ok(a.pcs.includes(p) || p === a.baixo, `${nome}: nota estranha ${p}`);
  if (a.baixo != null) assert.strictEqual((ABERTAS[f.trastes.findIndex(t => t >= 0)] + f.trastes.find(t => t >= 0)) % 12, a.baixo, `${nome}: baixo`);
}
const escala = t => [0, 2, 4, 5, 7, 9, 11].map(i => (t + i) % 12);
for (const [id, e] of Object.entries(ESCALAS)) {
  const notas = id === 'pentaAm' ? [9, 0, 2, 4, 7] : escala(e.tonica);
  for (const p of e.pos) assert.ok(notas.includes((ABERTAS[6 - p.corda] + p.casa) % 12), `${id}: ${p.corda}ª/${p.casa}`);
  const midis = [...new Set(e.pos.map(p => ABERTAS[6 - p.corda] + p.casa))].sort((a, b) => a - b);
  for (let i = 1; i < midis.length; i++) assert.ok(midis[i] - midis[i - 1] <= 3, `${id}: buraco na escala`);
}
for (const e of ESCALAS_TECLADO) assert.ok(e.md.length === 8 && e.me.length === 8);
for (const nome of CORES_TECLADO) { assert.ok(pcsDe(nome).length >= 3, nome); for (const v of inversoes(nome)) assert.ok(conferirTeclas(nome, v.notas).ok, nome); }
assert.deepStrictEqual(comMelodia('C', 76), [67, 72, 76]);
assert.deepStrictEqual(comBaixo('G/B'), { me: 59, md: [62, 67, 71] });
for (const t of INTRODUCOES) for (const n of t.notas) assert.ok(midiDaTab(n).every(Number.isFinite));
for (const [nome] of CORES) {
  const soa = pcsDaForma(formaViolao(nome));
  for (const p of analisarAcorde(nome).pcs) assert.ok(soa.has(p), `${nome}: falta a nota ${p}`);
}
console.log('ok: intermediário e avançado');

// aprendendo uma música: acordes lidos da cifra e tom mais fácil
const { acordesDaMusica, melhorTom } = await import('../../app/js/licoes-musica.js');
assert.deepStrictEqual(acordesDaMusica('[C]Can[G7]tai [G7]ao [(Am)]Se[F G]nhor [refrão] [/B]a'), ['C', 'G7', 'Am', 'F', 'G']);
assert.strictEqual(melhorTom(['C', 'G', 'Am'], 'violao'), 0);
assert.strictEqual(melhorTom(['Eb', 'Bb', 'Ab', 'Cm'], 'violao') !== 0, true);
console.log('ok: aprendendo uma música');

// ler partitura: posição na pauta e desenho sem coordenada quebrada
const { desenhar, posicaoNaPauta, AULAS_PARTITURA } = await import('../../app/js/licoes-partitura.js');
assert.strictEqual(posicaoNaPauta(64) + 2, posicaoNaPauta(67));
assert.strictEqual(posicaoNaPauta(66, '#'), posicaoNaPauta(65));
assert.strictEqual(posicaoNaPauta(70, 'b'), posicaoNaPauta(71));
for (const clave of ['sol', 'fa']) {
  const svg = desenhar([{ m: 60, d: 4 }, { m: 66, ac: '#', d: 0.5 }, { barra: true }, { pausa: true, d: 1 }], { clave, armadura: ['b', 2], compasso: 3 });
  assert.ok(!/NaN|undefined/.test(svg));
}
assert.strictEqual(AULAS_PARTITURA('violao').length, 8);
console.log('ok: ler partitura');

// ouvir nota a nota: firma em 3 leituras, não repete sem silêncio ou novo toque
const { seguidorDeNota } = await import('../../app/js/estudo.js');
const seguir = seguidorDeNota(), nota = (f, rms = 0.05) => seguir({ tipo: 'nota', f, rms });
const saidas = [nota(440), nota(440), nota(440), nota(440), nota(440)];
assert.deepStrictEqual(saidas.filter(x => x != null), [69]);
assert.deepStrictEqual([nota(440, 0.2), nota(440, 0.2), nota(440, 0.2)].filter(x => x != null), [69]);
seguir({ tipo: 'silencio', rms: 0 });
assert.deepStrictEqual([nota(261.6), nota(261.6), nota(261.6)].filter(x => x != null), [60]);
console.log('ok: ouvir notas');

// tocar junto: trechos e acordes na ordem, inclusive acorde repetido e dois num colchete
const { montarTrechos } = await import('../../app/js/tocar-junto.js');
const tj = montarTrechos('[C]Santo [G G7]santo\n\n[C]Hosana');
assert.deepStrictEqual(tj.eventos.map(e => e.acorde), ['C', 'G', 'G7', 'C']);
assert.deepStrictEqual(tj.trechos.map(t => [t.de, t.ate]), [[0, 3], [3, 4]]);
console.log('ok: tocar junto');

// praticar hoje: próxima lição, treino parado há mais tempo, canto em andamento; o feito hoje aparece marcado
const { planoDeHoje } = await import('../../app/js/estudo.js');
const base = { curso: 'violao', licoes: [{ id: 'a', titulo: 'A' }, { id: 'b', titulo: 'B' }], treinos: [{ id: 't1', titulo: 'T1' }, { id: 't2', titulo: 'T2' }], nomeDoCanto: k => k };
const agora = new Date('2026-12-28T15:00:00').getTime();
let plano = planoDeHoje({ aprender: { feitas: { a: true }, musicas: { x: { feitos: { 1: true } } } }, treino: { sessoes: { t1: [{ d: agora - 9e7, n: 50 }] } } }, base, agora);
assert.deepStrictEqual(plano.map(p => p.resumo), ['Dois minutos antes de tocar.', 'B', 'T2', 'x']);
plano = planoDeHoje({ aprender: { ultimaLicao: { violao: agora } }, treino: { sessoes: { t2: [{ d: agora, n: 50 }] } } }, base, agora);
assert.deepStrictEqual(plano.map(p => !!p.feito), [false, true, true, false]);
assert.strictEqual(plano[2].resumo, 'T2');
assert.strictEqual(planoDeHoje({}, { ...base, curso: 'teclado' }, agora).length, 3);
console.log('ok: praticar hoje');

// flauta e violino: digitação, faixa e nota repetida
const { lugarNoViolino, ajustarFaixa, LICOES_MELODICAS, MELODICOS } = await import('../../app/js/melodicos.js');
assert.deepStrictEqual([55, 69, 76, 83, 73].map(m => [lugarNoViolino(m).corda, lugarNoViolino(m).casa]), [[0, 0], [2, 0], [3, 0], [3, 7], [2, 4]]);
assert.strictEqual(lugarNoViolino(90), null);
for (const [inst, licoes] of Object.entries(LICOES_MELODICAS)) {
  const [lo, hi] = MELODICOS[inst].extensao;
  for (const l of licoes) for (const m of [...(l.notas || []), ...(l.frase || [])]) assert.ok(m >= lo && m <= hi, `${inst} ${l.id}: ${m} fora`);
}
assert.deepStrictEqual(ajustarFaixa([60, 64, 67, 72], [72, 86]), { midis: [72, 76, 79, 84], tom: 0 });
assert.deepStrictEqual(ajustarFaixa([57, 69], [72, 86]), { midis: [72, 84], tom: 3 });
const s2 = seguidorDeNota(), n2 = rms => s2({ tipo: 'nota', f: 440, rms });
assert.deepStrictEqual([0.1, 0.1, 0.1, 0.1, 0.04, 0.1, 0.1, 0.1].map(n2).filter(x => x != null), [69, 69]);
console.log('ok: flauta e violino');

// o detector precisa ler cada nota da faixa de cada instrumento, com o limite de agudo que o app usa
const { detectarFrequencia } = await import('../../app/js/afinador-nucleo.js');
for (const [inst, { extensao: [lo, hi], fMax }] of Object.entries(MELODICOS)) {
  for (const harm of [[1], [1, .5, .3]]) for (let m = lo; m <= hi; m++) {
    const f = 440 * 2 ** ((m - 69) / 12);
    for (const sr of [44100, 48000]) {
      const x = Float32Array.from({ length: 4096 }, (_, i) => harm.reduce((s, a, k) => s + 0.2 * a * Math.sin(2 * Math.PI * f * (k + 1) * i / sr), 0));
      const r = detectarFrequencia(x, sr, { fMin: 60, fMax });
      assert.strictEqual(r && Math.round(69 + 12 * Math.log2(r.freq / 440)), m, `${inst}: nota ${m} a ${sr} Hz`);
    }
  }
}
console.log('ok: alturas da flauta e do violino');

// germânica muda só o Fá e o Fá♯; toda nota da transversal tem desenho
const { svgFlauta, svgTransversal } = await import('../../app/js/instrumentos.js');
assert.deepStrictEqual(Array.from({ length: 15 }, (_, i) => 72 + i).filter(m => svgFlauta(m) !== svgFlauta(m, true)), [77, 78]);
for (const l of LICOES_MELODICAS.transversal) for (const m of [...(l.notas || []), ...(l.frase || [])]) assert.ok(svgTransversal(m), `transversal sem desenho: ${m}`);
console.log('ok: germânica e transversal');

// duração tirada da partitura, mesmo em outro tom; tempo de entrada; notas do treino
const { temposDaPartitura, avaliarTempo } = await import('../../app/js/tocar-junto.js');
const { acordesDaPartitura } = await import('../../app/js/melodia-tocar.js');
const h = (r, k) => `<harmony><root><root-step>${r}</root-step></root><kind>${k}</kind></harmony>`;
const nt = d => `<note><pitch><step>C</step><octave>4</octave></pitch><duration>${d}</duration><voice>1</voice></note>`;
const xml = `<part id="P1"><measure><attributes><divisions>2</divisions></attributes>${h('C', 'major')}${nt(8)}</measure><measure>${h('A', 'minor')}${nt(4)}${h('G', 'major')}${nt(4)}</measure></part>`;
assert.deepStrictEqual(acordesDaPartitura(xml).map(a => [a.raiz, a.menor, a.tempos]), [[0, false, 4], [9, true, 2], [7, false, 2]]);
assert.deepStrictEqual(temposDaPartitura(['D', 'Bm', 'A7'], acordesDaPartitura(xml)), [4, 2, 2]);
assert.deepStrictEqual(temposDaPartitura(['Em', 'F#m', 'Bm'], acordesDaPartitura(xml)).filter(Boolean), []);
assert.deepStrictEqual(avaliarTempo([10, 12, 14, 16], [10.05, 11.6, 14.4]), { noTempo: 1, cedo: 1, tarde: 1, perdidos: 1, nota: 25 });
const { detectorDeAtaque } = await import('../../app/js/estudo.js');
const at = detectorDeAtaque();
assert.deepStrictEqual([0, 0, .2, .18, .15, .1, .08, .25, .2].map((v, i) => at(v, i * 0.05) ? i : null).filter(x => x != null), [2, 7]);
const { notasDoTreino } = await import('../../app/js/melodicos.js');
assert.deepStrictEqual(notasDoTreino('flauta'), [83, 81, 79]);
console.log('ok: pendências');

// metas: conta uma vez, cumpre a meta, sequência de dias e conquistas
const { novasMetas, anotar, sequencia, nivel } = await import('../../app/js/metas.js');
const mm = novasMetas(), dia = n => new Date(2026, 11, n, 15).getTime();
assert.strictEqual(anotar(mm, 'licao:a', 20, { umaVez: true }, dia(1)).cumpriu, false);
assert.strictEqual(anotar(mm, 'licao:a', 20, { umaVez: true }, dia(2)).contou, false);
assert.strictEqual(anotar(mm, 'treino:t', 15, { excelente: true }, dia(1)).cumpriu, true);
assert.strictEqual(anotar(mm, 'treino:t', 15, {}, dia(1)).contou, false);
assert.deepStrictEqual([sequencia(mm, dia(1)), sequencia(mm, dia(2)), sequencia(mm, dia(3))], [1, 1, 0]);
for (const d of [2, 3]) { anotar(mm, 'treino:t', 10, {}, dia(d)); anotar(mm, 'canto:x', 15, {}, dia(d)); }
assert.strictEqual(sequencia(mm, dia(3)), 3);
assert.deepStrictEqual(Object.keys(mm.conquistas).sort(), ['canto1', 'excelente', 'primeiro', 'seq3']);
assert.strictEqual(mm.pontos, 85);
assert.deepStrictEqual([nivel(85).nome, nivel(100).nome, nivel(2000).proximo], ['Iniciante', 'Aprendiz', null]);
console.log('ok: metas');

// arpejos do teclado: só notas do acorde, dentro do teclado desenhado
const { ARPEJOS, notasArpejo, subirEDescer } = await import('../../app/js/licoes-teclado-avancado.js');
for (const [nome, base] of ARPEJOS) {
  const v = subirEDescer(notasArpejo(nome, base));
  assert.strictEqual(v.length, 7);
  assert.deepStrictEqual([...new Set(v.map(n => n % 12))].sort(), [...analisarAcorde(nome).pcs].sort(), nome);
  assert.ok(v.every(n => n >= 60 && n <= 83), nome);
}
console.log('ok: arpejos');

const { inversaoArpejo, INVERTIDOS, SETIMAS_ARPEJO, notasSetima, DOZE_TONS, tomDoArpejo, ABERTO_ME } = await import('../../app/js/licoes-teclado-avancado.js');
const pcsDe2 = v => [...new Set(v.map(n => n % 12))].sort((a, b) => a - b);
const pcsDo = nome => [...new Set(analisarAcorde(nome).pcs)].sort((a, b) => a - b);
const sobe = v => v.every((n, i) => !i || n > v[i - 1]);
for (const [n, base, k] of INVERTIDOS) { const v = inversaoArpejo(n, base, k); assert.ok(sobe(v) && v.length === 4, n); assert.deepStrictEqual(pcsDe2(v), pcsDo(n), n); assert.strictEqual(v.at(-1) - v[0], 12); }
for (const [n, base] of SETIMAS_ARPEJO) { const v = notasSetima(n, base); assert.ok(sobe(v) && v.length === 5 && v.at(-1) <= 83, n); assert.deepStrictEqual(pcsDe2(v), pcsDo(n), n); }
assert.strictEqual(new Set(DOZE_TONS.map(n => pcsDo(n).join())).size, 24);
for (const n of DOZE_TONS) { const v = tomDoArpejo(n); assert.ok(sobe(v) && v[0] >= 60 && v.at(-1) <= 83, n); assert.deepStrictEqual(pcsDe2(v), pcsDo(n), n); }
for (const [n, v] of ABERTO_ME) { assert.deepStrictEqual(pcsDe2(v), pcsDo(n), n); assert.ok(sobe(v), n); }
console.log('ok: arpejos avançado e profissional');

// todos os instrumentos chegam ao nível profissional; toda nota de lição tem desenho e posição certa
const { LICOES_AVANCADAS } = await import('../../app/js/licoes-melodicas-avancadas.js');
for (const [inst, licoes] of Object.entries(LICOES_AVANCADAS)) {
  assert.deepStrictEqual([...new Set(licoes.map(l => l.nivel))], ['Intermediário', 'Avançado', 'Profissional'], inst);
  assert.strictEqual(new Set(LICOES_MELODICAS[inst].map(l => l.id)).size, LICOES_MELODICAS[inst].length, `${inst}: id repetido`);
  for (const l of licoes) for (const m of [...(l.notas || []), ...l.frase]) {
    if (inst === 'flauta') assert.ok(svgFlauta(m) && svgFlauta(m, true), `flauta ${m}`);
    else if (inst === 'transversal') assert.ok(svgTransversal(m), `transversal ${l.id}: ${m}`);
    else { const p = lugarNoViolino(m, l.mapa); assert.ok(p && p.casa >= 0 && [55, 62, 69, 76][p.corda] + p.casa === m, `violino ${l.id}: ${m}`); }
  }
}
const { LICOES_VIOLAO_AV, triadeAguda, DEDILHADOS } = await import('../../app/js/licoes-violao-avancado.js');
const { LICOES_TECLADO_AV, doisCincoUm } = await import('../../app/js/licoes-teclado-avancado.js');
const { campoMaior, TONS_12, perguntasTransposicao } = await import('../../app/js/teoria.js');
for (const l of [LICOES_VIOLAO_AV, LICOES_TECLADO_AV]) assert.ok(l.some(x => x.nivel === 'Profissional'));
for (const n of ['C', 'F', 'G', 'Am']) for (const k of [0, 1, 2]) {
  const t = triadeAguda(n, k), casas = t.map(p => p.casa);
  assert.ok(Math.max(...casas) - Math.min(...casas) <= 4, `${n} ${k}: abertura`);
  assert.deepStrictEqual(pcsDe2(t.map(p => [40, 45, 50, 55, 59, 64][6 - p.corda] + p.casa)), pcsDo(n), `${n} ${k}`);
}
assert.deepStrictEqual(campoMaior('Bb'), ['Bb', 'Cm', 'Dm', 'Eb', 'F7', 'Gm', 'Am7(b5)']);
assert.deepStrictEqual(doisCincoUm('C').map(x => x.nome), ['Dm7', 'G7', 'C7M']);
for (const t of TONS_12) for (const c of doisCincoUm(t)) assert.ok(c.md.every(m => (m - c.me) % 12 !== 0), `${t}: tônica na direita`);
for (let i = 0; i < 20; i++) for (const q of perguntasTransposicao()) assert.ok(q.texto && q.porque);
assert.ok(DEDILHADOS.every(d => d.notas.length));
console.log('ok: todos até o profissional');

// progresso dos estudos: juntar dois aparelhos e restaurar backup sem perder nada
const { extrairEstudo, assinatura, juntarEstudo, aplicarEstudo } = await import('../../app/js/progresso.js');
const celular = { aprender: { curso: 'violao', ultimo: 'flauta', feitas: { a: true, b: false }, musicas: { k: { feitos: { 1: true }, trocas: { 'C>G': 8 } } } },
  treino: { itens: { x: { hist: [40], melhor: 90, data: 10 } }, sessoes: { troca: [{ d: 1, n: 50 }] } },
  metas: { meta: 1, pontos: 40, melhor: 2, tipos: { licao: 2 }, dias: { '2026-12-28': { feitas: { 'licao:a': 1 }, cumprido: true } }, premiados: { 'licao:a': 1 }, conquistas: { primeiro: '2026-12-28' } } };
const tablet = { aprender: { curso: 'teclado', feitas: { b: true, c: true }, musicas: { k: { feitos: { 2: true }, trocas: { 'C>G': 5 } } } },
  treino: { itens: { x: { hist: [70], melhor: 70, data: 20 } }, sessoes: { troca: [{ d: 2, n: 60 }] } },
  metas: { meta: 3, pontos: 100, melhor: 1, tipos: { licao: 1, treino: 4 }, dias: { '2026-12-28': { feitas: { 'treino:troca': 1 } } }, premiados: {}, conquistas: { primeiro: '2026-12-20' } } };
const junto = juntarEstudo(extrairEstudo(celular), extrairEstudo(tablet), false);
assert.deepStrictEqual(junto.aprender.feitas, { a: true, b: false, c: true }, 'o mais novo (celular) desmarcou b');
assert.strictEqual(junto.aprender.curso, 'violao');
assert.ok(!('ultimo' in junto.aprender));
assert.deepStrictEqual(junto.aprender.musicas.k, { feitos: { 1: true, 2: true }, trocas: { 'C>G': 8 } });
assert.deepStrictEqual(junto.treino.itens.x, { hist: [70], melhor: 90, data: 20 });
assert.deepStrictEqual(junto.treino.sessoes.troca, [{ d: 1, n: 50 }, { d: 2, n: 60 }]);
assert.deepStrictEqual([junto.metas.meta, junto.metas.pontos, junto.metas.melhor, junto.metas.tipos], [1, 100, 2, { licao: 2, treino: 4 }]);
assert.deepStrictEqual(junto.metas.dias['2026-12-28'], { feitas: { 'licao:a': 1, 'treino:troca': 1 }, cumprido: true });
assert.strictEqual(junto.metas.conquistas.primeiro, '2026-12-20');
assert.strictEqual(assinatura(juntarEstudo(junto, junto, true)), assinatura(junto), 'juntar de novo não muda nada');
assert.strictEqual(assinatura({ b: 1, a: 2 }), assinatura({ a: 2, b: 1 }));
assert.deepStrictEqual(juntarEstudo({}, {}, true), {});
const prefs = structuredClone(celular), abertas = prefs.aprender.feitas;
aplicarEstudo(prefs, junto);
assert.ok(prefs.aprender.feitas === abertas && abertas.c === true && prefs.aprender.ultimo === 'flauta', 'muda no lugar e guarda a tela do aparelho');

const dados = await import('../../app/js/dados.js');
Object.assign(dados.estado.prefs, structuredClone(celular), { estudoEm: 5 });
assert.ok(dados.receberEstudo(extrairEstudo(tablet), 4), 'backup antigo acrescenta o que falta');
assert.strictEqual(dados.estado.prefs.aprender.feitas.c, true);
assert.strictEqual(dados.estado.prefs.aprender.curso, 'violao');
assert.strictEqual(dados.estado.prefs.estudoEm, 5);
dados.salvarPrefs();
assert.strictEqual(dados.estado.prefs.estudoEm, 5, 'salvar outra coisa não conta como mudança no estudo');
dados.estado.prefs.aprender.feitas.a = false; dados.salvarPrefs();
assert.ok(dados.estado.prefs.estudoEm > 5);
dados.apagarEstudoDoAparelho();
assert.ok(!dados.estado.prefs.aprender && !dados.estado.prefs.metas && !dados.estado.prefs.estudoEm);
console.log('ok: progresso na conta e no backup');
