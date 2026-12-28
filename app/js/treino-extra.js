// Treinos além do violão: troca e inversões no teclado, "adivinhe pelo ouvido" e "batida no tempo".
// As notas e o painel são os de treino.js, que passa as funções em `api` ({ registrarItem, registrarSessao,
// resultado, selo, notaTempo }).
import { estado, salvarPrefs } from './dados.js';
import { esc } from './ui.js';
import { formaViolao } from './instrumentos.js';
import { tocarAcorde, contextoAudio, clique, pararSom } from './som-acorde.js';
import { criarConferidor } from './conferir-acorde.js';
import { avaliarNotas } from './conferir-notas.js';
import { microfoneParaTela } from './aprender.js';
import { notasDaForma, embaralhar, IC_PLAY } from './aprender-comum.js';
import { teclado, ligarTeclas, conferirTeclas, inversoes, fundamental, pcsDe, TODOS_TECLADO, ACORDES_TECLADO } from './licoes-teclado.js';

export const TREINOS_EXTRA = [
  { id: 'tec-troca', titulo: 'Teclado: troca de acordes',
    resumo: 'Monte o acorde que aparece, no teclado da tela ou no seu instrumento. Mede o tempo de cada troca (1 minuto).',
    criterio: 'Excelente: até uns 2 s por troca · Bom: até 4 s · Ruim: mais de 4 s.' },
  { id: 'tec-inversoes', titulo: 'Teclado: inversões',
    resumo: 'O app pede um acorde em uma inversão; a nota mais grave tem de ser a certa (1 minuto).',
    criterio: 'Excelente: até uns 2 s por inversão · Bom: até 4 s · Ruim: mais de 4 s.' },
  { id: 'ouvido', titulo: 'Adivinhe pelo ouvido',
    resumo: '10 acordes tocados pelo app: maior, menor ou com sétima?',
    criterio: 'A nota é a porcentagem de acertos.' },
  { id: 'tempo', titulo: 'Batida no tempo',
    resumo: 'Toque na tela junto com o metrônomo: 16 tempos.',
    criterio: 'Excelente: erro de até uns 45 ms · Bom: até 90 ms · Ruim: acima disso ou pulando tempos.' },
];
const NOME_OUVIDO = { maior: 'maior', menor: 'menor', setima: 'com sétima' };

export function nomeItemExtra(id) {
  const [t, v] = id.split(':');
  if (t === 'teclas') return `Teclado: troca ${v.replace('>', ' → ')}`;
  if (t === 'inv') { const [ac, k] = v.split('.'); return `Teclado: ${ac}, ${k === '0' ? 'posição fundamental' : `${k}ª inversão`}`; }
  if (t === 'ouvido') return `De ouvido: acorde ${NOME_OUVIDO[v]}`;
  if (t === 'tempo') return `Batida no tempo (${v} por minuto)`;
  return null;
}
export function acaoItemExtra(id) {
  const t = id.split(':')[0];
  const [treino, licao] = { teclas: ['tec-troca', 'tec-acordes'], inv: ['tec-inversoes', 'tec-inversoes'], ouvido: ['ouvido', 'tec-ouvido'], tempo: ['tempo', 'batidas'] }[t] || [];
  return treino ? `<a class="btn peq primario" href="#/treino/${treino}">Treinar</a> <a class="btn peq" href="#/aprender/${licao}">Rever a lição</a>` : null;
}

let relogios = [];
export function pararExtra() {
  relogios.forEach(clearInterval);
  relogios = [];
  pararSom();
}
const chips = (nome, opcoes, marcada) => `<div class="tr-chips">${opcoes.map(([v, r]) => `<button class="btn peq ${v === marcada ? 'primario' : ''}" data-${nome}="${v}" aria-pressed="${v === marcada}">${r}</button>`).join('')}</div>`;

export function telaExtra(area, t, api) {
  if (t.id === 'ouvido') return ouvido(area, api);
  if (t.id === 'tempo') return tempo(area, api);
  teclas(area, t.id === 'tec-inversoes', api);
}

// ---------- teclado: trocas e inversões ----------
function teclas(area, comInversao, api) {
  const marcados = new Set(comInversao ? ['C', 'F', 'G'] : ACORDES_TECLADO);
  let modo = 'tela';
  const escolher = () => {
    area.innerHTML = `<section class="cartao"><h2>Quais acordes?</h2>
      <div class="tr-chips">${TODOS_TECLADO.map(n => `<button class="btn peq ${marcados.has(n) ? 'primario' : ''}" data-ac="${n}" aria-pressed="${marcados.has(n)}">${n}</button>`).join('')}</div>
      <h2>Onde você vai tocar?</h2>${chips('modo', [['tela', 'No teclado da tela'], ['mic', 'No meu instrumento (microfone)']], modo)}
      <button class="btn primario" id="tr-comecar" ${marcados.size < (comInversao ? 1 : 2) ? 'disabled' : ''}>Começar</button></section>`;
    area.querySelectorAll('[data-ac]').forEach(b => b.onclick = () => { const n = b.dataset.ac; if (!marcados.delete(n)) marcados.add(n); escolher(); });
    area.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { modo = b.dataset.modo; escolher(); });
    area.querySelector('#tr-comecar').onclick = async () => {
      let mic = null;
      if (modo === 'mic') {
        area.innerHTML = '<p class="suave">Abrindo o microfone…</p>';
        try { mic = await microfoneParaTela(area); } catch { area.innerHTML = '<p>Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.</p>'; return; }
        if (!mic) return;
      }
      jogarTeclas(area, [...marcados], comInversao, mic, api);
    };
  };
  escolher();
}

function jogarTeclas(area, lista, comInversao, mic, api) {
  const DURACAO = 60, LIMITE = 15;
  const alvos = comInversao ? lista.flatMap(n => inversoes(n).map(v => `${n}.${v.k}`)) : lista;
  const sortear = ant => { const op = alvos.filter(a => a !== ant); return op[Math.floor(Math.random() * op.length)]; };
  let alvo = sortear(null), ant = null, inicio = null, tAlvo = performance.now();
  const feitas = [];   // { item, t }
  const marcadas = new Set();
  const conf = mic && criarConferidor(mic.ctx, mic.fonte, { janela: 5, julgar: (e, a) => avaliarNotas(e, a.pcs, a.baixo) });
  let armado = !mic;
  const $ = s => area.querySelector(s);
  const pedido = () => {
    if (!comInversao) return { nome: alvo, rotulo: alvo, pcs: pcsDe(alvo), baixo: null };
    const [nome, k] = alvo.split('.');
    return { nome, rotulo: `${nome} <small>${+k ? `${k}ª inversão` : 'fundamental'}</small>`, pcs: pcsDe(nome), baixo: inversoes(nome)[+k].baixo };
  };
  const desenhar = msg => {
    area.innerHTML = `<section class="cartao tr-jogo">
      <div class="tr-placar"><span id="tr-tempo">${inicio ? '' : 'O tempo começa no 1º acorde'}</span><span>${feitas.length} feitas</span></div>
      <div class="tr-alvo"><div class="tr-nome">${pedido().rotulo}</div></div>
      ${mic ? '<div class="medidor"><div id="tr-nivel"></div></div>' : teclado({ lo: 60, hi: 83, nomes: false })}
      <p class="tr-msg pequeno" id="tr-msg" aria-live="polite">${msg || ''}</p>
      <div class="barra"><button class="btn" id="tr-pular">Pular</button><button class="btn" id="tr-parar">Parar</button></div></section>`;
    if (!mic) ligarTeclas(area);
    $('#tr-pular').onclick = () => { inicio ||= performance.now(); trocar(LIMITE, 'Pulado.'); };
    $('#tr-parar').onclick = () => fim();
  };
  // registra a troca (menos a do 1º acorde, que só dá a largada) e passa para o próximo alvo
  const trocar = (t, msg) => {
    if (t != null && (comInversao || ant)) feitas.push({ item: comInversao ? `inv:${alvo}` : `teclas:${ant}>${alvo}`, t });
    ant = alvo; alvo = sortear(alvo); tAlvo = performance.now(); marcadas.clear();
    if (conf) { conf.zerar(); armado = false; }
    desenhar(msg);
  };
  const acertou = () => {
    const t = (performance.now() - tAlvo) / 1000;
    if (!inicio) { inicio = performance.now(); return trocar(null, 'Valendo!'); }
    trocar(t, `${t.toFixed(1).replace('.', ',')} s`);
  };
  const tocouTecla = e => {
    if (mic || !area.querySelector('.tk')) return;
    const m = e.detail;
    if (!marcadas.delete(m)) marcadas.add(m);
    area.querySelectorAll('[data-midi]').forEach(k => k.classList.toggle('d-md', marcadas.has(+k.getAttribute('data-midi'))));
    const p = pedido();
    if (marcadas.size < p.pcs.length) return;
    const r = conferirTeclas(p.nome, [...marcadas], p.baixo);
    if (r.ok) return acertou();
    $('#tr-msg').textContent = `${r.texto} Toque de novo.`;
    marcadas.clear();
    area.querySelectorAll('[data-midi]').forEach(k => k.classList.remove('d-md'));
  };
  area.addEventListener('tecla', tocouTecla);
  const fim = () => {
    pararExtra(); area.removeEventListener('tecla', tocouTecla);
    if (conf) try { mic.fonte.disconnect(conf.analisador); } catch { /* já desligado */ }
    if (!feitas.length) { area.innerHTML = '<p>Nenhum acorde completo desta vez. Comece com poucos acordes e vá com calma.</p><a class="btn primario" href="#/treino">Voltar ao treino</a>'; return; }
    const porItem = {};
    for (const x of feitas) (porItem[x.item] ||= []).push(x.t);
    for (const [id, ts] of Object.entries(porItem)) for (const t of ts) api.registrarItem(id, api.notaTempo(t));
    const nota = feitas.reduce((a, x) => a + api.notaTempo(x.t), 0) / feitas.length;
    const treino = comInversao ? 'tec-inversoes' : 'tec-troca';
    api.registrarSessao(treino, nota);
    const itens = Object.entries(porItem).map(([id, ts]) => ({ id, n: ts.reduce((a, t) => a + api.notaTempo(t), 0) / ts.length })).sort((a, b) => a.n - b.n);
    api.resultado(area, nota, `${feitas.length} acordes · média de ${(feitas.reduce((a, x) => a + x.t, 0) / feitas.length).toFixed(1).replace('.', ',')} s`,
      itens.map(x => `<div class="tr-item"><span>${esc(nomeItemExtra(x.id))}</span>${api.selo(x.n)}</div>`).join(''),
      itens.filter(x => x.n < 85).slice(0, 2).map(x => x.id), treino);
  };
  desenhar();
  relogios.push(setInterval(() => {
    if (!area.isConnected) return pararExtra();
    const agora = performance.now();
    if (inicio) {
      const resta = DURACAO - (agora - inicio) / 1000;
      const el = $('#tr-tempo'); if (el) el.textContent = `${Math.max(0, Math.ceil(resta))} s`;
      if (resta <= 0) return fim();
      if ((agora - tAlvo) / 1000 > LIMITE) return trocar(LIMITE, `Passou de ${LIMITE} s. Vamos para o próximo.`);
    }
    if (!conf) return;
    const p = pedido(), r = conf.ler(p);
    const nv = $('#tr-nivel'); if (nv) nv.style.width = Math.round(r.nivel * 100) + '%';
    if (r.calibrando) { $('#tr-msg').textContent = 'Silêncio por 1 segundo: medindo o ruído do ambiente…'; tAlvo = agora; return; }
    if ($('#tr-msg').textContent.startsWith('Silêncio')) $('#tr-msg').textContent = 'Pode tocar!';
    // só avalia depois de um toque NOVO: o acorde anterior ainda soando não conta
    if (!armado) { if (r.ataque || agora - tAlvo > 1500) armado = true; conf.zerar(); return; }
    if (!r.pronto) return;
    if (r.ok) return acertou();
    $('#tr-msg').textContent = `Quase: ${r.problema.texto}.`;
  }, 100));
}

// ---------- adivinhe pelo ouvido ----------
const ACORDES_OUVIDO = { maior: ['C', 'D', 'E', 'G', 'A', 'F'], menor: ['Am', 'Dm', 'Em'], setima: ['E7', 'A7', 'D7', 'G7', 'C7'] };
function ouvido(area, api) {
  let inst = estado.prefs.aprender?.curso === 'teclado' ? 'teclado' : 'violao';
  const sorte = a => a[Math.floor(Math.random() * a.length)];
  // 6 perguntas maior/menor e 4 já com a sétima entre as respostas
  const perguntas = [...embaralhar(['maior', 'maior', 'maior', 'menor', 'menor', 'menor']).map(tipo => ({ tipo, ops: ['maior', 'menor'] })),
    ...embaralhar(['setima', 'setima', sorte(['maior', 'menor']), sorte(['maior', 'menor'])]).map(tipo => ({ tipo, ops: ['maior', 'menor', 'setima'] }))];
  const res = [];
  let i = 0;
  const notasDe = nome => (inst === 'violao' ? notasDaForma(formaViolao(nome)) : fundamental(nome));
  const mostrar = () => {
    if (i >= perguntas.length) {
      const porTipo = {};
      for (const x of res) (porTipo[x.tipo] ||= []).push(x.nota);
      const tipos = Object.entries(porTipo).map(([tipo, ns]) => ({ tipo, n: ns.reduce((a, b) => a + b, 0) / ns.length })).sort((a, b) => a.n - b.n);
      for (const x of tipos) api.registrarItem('ouvido:' + x.tipo, x.n);
      const nota = res.reduce((a, x) => a + x.nota, 0) / res.length;
      api.registrarSessao('ouvido', nota);
      return api.resultado(area, nota, `${res.filter(x => x.nota).length} de ${res.length} certas`,
        tipos.map(x => `<div class="tr-item"><span>${esc(nomeItemExtra('ouvido:' + x.tipo))}</span>${api.selo(x.n)}</div>`).join(''),
        tipos.filter(x => x.n < 85).slice(0, 1).map(x => 'ouvido:' + x.tipo), 'ouvido');
    }
    const p = perguntas[i], nome = sorte(ACORDES_OUVIDO[p.tipo]);
    area.innerHTML = `<section class="cartao tr-jogo"><div class="tr-placar"><span>${i + 1} de ${perguntas.length}</span><span>${res.filter(x => x.nota).length} certas</span></div>
      ${chips('inst', [['violao', 'Som de violão'], ['teclado', 'Som de teclado']], inst)}
      <p><button class="btn primario" data-ouvir>${IC_PLAY}Ouvir</button></p>
      <div class="ap-opcoes">${p.ops.map(o => `<button class="btn" data-r="${o}">${NOME_OUVIDO[o]}</button>`).join('')}</div>
      <p class="ap-retorno" aria-live="polite"></p></section>`;
    const tocar = () => tocarAcorde(notasDe(nome), inst);
    area.querySelector('[data-ouvir]').onclick = tocar;
    area.querySelectorAll('[data-inst]').forEach(b => b.onclick = () => {
      inst = b.dataset.inst;
      area.querySelectorAll('[data-inst]').forEach(x => { x.classList.toggle('primario', x === b); x.setAttribute('aria-pressed', x === b); });
      tocar();
    });
    area.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      const ok = b.dataset.r === p.tipo;
      res.push({ tipo: p.tipo, nota: ok ? 100 : 0 });
      area.querySelectorAll('[data-r]').forEach(x => { x.disabled = true; if (x.dataset.r === p.tipo) x.classList.add('certo'); });
      if (!ok) b.classList.add('errado');
      area.querySelector('.ap-retorno').innerHTML = `${ok ? 'Certo.' : 'Não.'} Era ${esc(nome)}. <button class="btn peq primario" data-prox>${i + 1 < perguntas.length ? 'Próximo' : 'Ver a nota'}</button>`;
      area.querySelector('[data-prox]').onclick = () => { i++; mostrar(); area.querySelector('[data-ouvir]')?.click(); };
    });
  };
  mostrar();
}

// ---------- batida no tempo ----------
// batidas e toques em segundos (mesmo relógio). O atraso fixo do aparelho (som que sai depois, tela que demora) é
// descontado pela mediana dos desvios, limitado, para não virar nota boa para quem toca sempre muito atrasado.
export function notaBatidas(batidas, toques) {
  const meio = batidas.length > 1 ? (batidas[1] - batidas[0]) / 2 : 0.4;
  const usados = new Set(), desvios = batidas.map(b => {
    let melhor = null;
    toques.forEach((t, i) => { if (!usados.has(i) && Math.abs(t - b) <= meio && (melhor == null || Math.abs(t - b) < Math.abs(toques[melhor] - b))) melhor = i; });
    if (melhor == null) return null;
    usados.add(melhor);
    return toques[melhor] - b;
  });
  const certos = desvios.filter(d => d != null).sort((a, b) => a - b);
  const mediana = certos.length ? (certos[(certos.length - 1) >> 1] + certos[certos.length >> 1]) / 2 : 0;
  const atraso = Math.max(-0.05, Math.min(0.15, mediana));
  const notas = desvios.map(d => (d == null ? 0 : Math.max(0, Math.min(100, 100 - (Math.abs(d - atraso) * 1000 - 25) * 0.75))));
  const primeiro = batidas[0] - meio;
  const sobras = toques.filter((t, i) => !usados.has(i) && t >= primeiro).length;
  const media = notas.reduce((a, b) => a + b, 0) / batidas.length;
  const erroMs = certos.length ? certos.reduce((a, d) => a + Math.abs(d - atraso), 0) / certos.length * 1000 : null;
  return { nota: Math.max(0, media - sobras * 5), erroMs, perdidos: batidas.length - certos.length, sobras };
}

function tempo(area, api) {
  const CONTAGEM = 4, TEMPOS = 16;
  let bpm = 70;
  const escolher = () => {
    area.innerHTML = `<section class="cartao"><h2>Velocidade</h2>${chips('bpm', [[70, 'Lento (70)'], [90, 'Médio (90)'], [110, 'Rápido (110)']], bpm)}
      <p>São 4 cliques para contar e depois ${TEMPOS} tempos: toque no botão junto com cada clique (ou na barra de espaço).</p>
      <p class="pequeno suave">Aumente o volume. Fone sem fio atrasa o som e atrapalha a medida.</p>
      <button class="btn primario" id="tr-comecar">Começar</button></section>`;
    area.querySelectorAll('[data-bpm]').forEach(b => b.onclick = () => { bpm = +b.dataset.bpm; escolher(); });
    area.querySelector('#tr-comecar').onclick = jogar;
  };
  const jogar = () => {
    const ctx = contextoAudio(), passo = 60 / bpm, t0 = ctx.currentTime + 0.4;
    const batidas = [], toques = [];
    for (let k = 0; k < CONTAGEM + TEMPOS; k++) {
      const q = t0 + k * passo;
      clique(q, k % 4 === 0);
      if (k >= CONTAGEM) batidas.push(q);
    }
    area.innerHTML = `<section class="cartao tr-jogo"><div class="tr-placar"><span id="tr-conta">Conte…</span><span>${bpm} por minuto</span></div>
      <button class="btn primario tr-pad" id="tr-pad">Toque aqui</button><div class="barra"><button class="btn" id="tr-parar">Parar</button></div></section>`;
    const pad = area.querySelector('#tr-pad');
    const bater = () => { toques.push(ctx.currentTime); pad.classList.add('batido'); setTimeout(() => pad.classList.remove('batido'), 90); };
    pad.onpointerdown = e => { e.preventDefault(); bater(); };
    pad.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) bater(); } };
    pad.focus({ preventScroll: true });
    area.querySelector('#tr-parar').onclick = () => { pararExtra(); escolher(); };
    const relogio = setInterval(() => {
      if (!area.isConnected) return pararExtra();
      const k = Math.floor((ctx.currentTime - t0) / passo);
      const conta = area.querySelector('#tr-conta');
      if (conta && k >= 0) conta.textContent = k < CONTAGEM ? `${k + 1}…` : `${Math.min(TEMPOS, k - CONTAGEM + 1)} de ${TEMPOS}`;
      if (ctx.currentTime < batidas.at(-1) + passo * 0.6) return;
      clearInterval(relogio);
      const r = notaBatidas(batidas, toques);
      api.registrarItem('tempo:' + bpm, r.nota);
      api.registrarSessao('tempo', r.nota);
      salvarPrefs();
      api.resultado(area, r.nota, r.erroMs == null ? 'Nenhum toque perto do tempo.' : `erro médio de ${Math.round(r.erroMs)} ms`,
        `<div class="tr-item"><span>Tempos sem toque</span><b>${r.perdidos}</b></div><div class="tr-item"><span>Toques a mais</span><b>${r.sobras}</b></div>`,
        r.nota < 85 ? ['tempo:' + bpm] : [], 'tempo');
    }, 50);
    relogios.push(relogio);
  };
  escolher();
}
