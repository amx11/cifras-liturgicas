// Treino de violão e de teclado (aba Afinar → Treino): cada treino avalia e dá nota 0–100 → 🔴 Ruim (< 50), 🟡 Bom (50–84),
// 🟢 Excelente (≥ 85), por treino e por ITEM (cada troca de acorde, cada acorde, cada tipo de pergunta), para mostrar
// onde a pessoa precisa voltar. Guardado em estado.prefs.treino = { itens: { id: { hist: [notas], melhor, data, dica } },
// sessoes: { treino: [{ d, n }] } }. O microfone é o mesmo das lições (aprender.js); a conferência do acorde é a de
// conferir-acorde.js (corda por corda contra a forma do desenho).
import { estado, salvarPrefs } from './dados.js';
import { esc } from './ui.js';
import { svgViolao, formaViolao } from './instrumentos.js';
import { registrar } from './metas.js';
import { subAbas, seletorTreino, microfoneParaTela, pararAprender, perguntasLerDesenho, PRIMEIROS } from './aprender.js';
import { criarConferidor } from './conferir-acorde.js';
import { TREINOS_EXTRA, telaExtra, pararExtra, nomeItemExtra, acaoItemExtra } from './treino-extra.js';

export const TREINOS = [
  { id: 'troca', icone: '', titulo: 'Troca de acordes', mic: true,
    resumo: 'Toque o acorde que aparece: o app confere e já mostra o próximo. Mede o tempo de cada troca (1 minuto).',
    criterio: 'Excelente: até uns 2 s por troca · Bom: até 4 s · Ruim: mais de 4 s ou errando.' },
  { id: 'limpo', icone: '', titulo: 'Acorde limpo', mic: true,
    resumo: 'Cada acorde com todas as cordas soando certo de primeira.',
    criterio: 'De primeira = 100 · na 2ª tentativa = 60 · na 3ª = 30 · não saiu = 0.' },
  { id: 'desenho', icone: '', titulo: 'Ler o desenho', mic: false,
    resumo: '10 perguntas sobre desenhos de acordes: dedos, cordas soltas, × e quantas cordas tocam.',
    criterio: 'Certa em até 10 s = 100 · certa mais devagar = 75 · errada = 0.' },
];
const todosTreinos = () => [...TREINOS, ...TREINOS_EXTRA];
// o que cada instrumento mostra ('ouvido' e 'tempo' servem aos dois); o escolhido é o mesmo das lições
export const DO_CURSO = { violao: ['troca', 'limpo', 'desenho', 'ouvido', 'tempo'], teclado: ['tec-troca', 'tec-inversoes', 'ouvido', 'tempo'] };
const SO_DO_CURSO = { violao: /^(troca|limpo|desenho):/, teclado: /^(teclas|inv):/ };
const cursoAtual = () => (estado.prefs.aprender?.curso === 'teclado' ? 'teclado' : 'violao');
function escolherCurso(curso) {
  const p = (estado.prefs.aprender ||= { feitas: {}, acordes: {} });
  if (p.curso !== curso) { p.curso = curso; salvarPrefs(); }
}
const EXTRAS = ['Dm', 'E7', 'A7', 'D7', 'B7', 'G7', 'C7', 'F', 'Bm'];
const NOME_TIPO = { corda: 'Ler o desenho: o que cada corda faz', dedo: 'Ler o desenho: qual dedo', quantas: 'Ler o desenho: quantas cordas tocam' };

export const classe = n => (n >= 85 ? 'excelente' : n >= 50 ? 'bom' : 'ruim');
const ROTULO = { ruim: 'Ruim', bom: 'Bom', excelente: 'Excelente' };
const selo = n => (n == null ? '<span class="nota-selo vazio">—</span>' : `<span class="nota-selo nota-${classe(n)}">${ROTULO[classe(n)]} · ${Math.round(n)}</span>`);
// nota de troca pelo tempo: 1,5 s ou menos = 100; 2,25 s = 85; 4 s = 50; 6,5 s ou mais = 0
export const notaTempo = t => Math.max(0, Math.min(100, 100 - (t - 1.5) * 20));
const fmtS = t => t.toFixed(1).replace('.', ',') + ' s';

const dados = () => { const t = (estado.prefs.treino ||= { itens: {}, sessoes: {} }); t.itens ||= {}; t.sessoes ||= {}; return t; };
// nota atual de um item: média das 3 últimas (uma tentativa ruim isolada não derruba tudo)
const atual = it => (it?.hist?.length ? it.hist.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, it.hist.length) : null);
function registrarItem(id, nota, { dica } = {}) {
  const it = (dados().itens[id] ||= { hist: [] });
  it.hist.push(Math.round(nota)); if (it.hist.length > 8) it.hist.shift();
  it.melhor = Math.max(it.melhor ?? 0, Math.round(nota));
  it.data = Date.now();
  if (dica !== undefined) it.dica = dica;
}
function registrarSessao(treino, nota) {
  const s = (dados().sessoes[treino] ||= []);
  s.push({ d: Date.now(), n: Math.round(nota) }); if (s.length > 20) s.shift();
  salvarPrefs();
  registrar(`treino:${treino}`, nota >= 85 ? 15 : 10, { excelente: nota >= 85 });
}
const nomeItem = id => {
  const extra = nomeItemExtra(id);
  if (extra) return extra;
  const [t, v] = id.split(':');
  if (t === 'troca') return `Troca ${v.replace('>', ' → ')}`;
  if (t === 'limpo') return `Acorde ${v} limpo`;
  return NOME_TIPO[v] || id;
};
// o que fazer com um item fraco
const acoesItem = id => {
  const extra = acaoItemExtra(id);
  if (extra) return extra;
  const [t, v] = id.split(':');
  if (t === 'troca') return `<a class="btn peq primario" href="#/treino/troca?${encodeURIComponent(v.replace('>', ','))}">Treinar essa troca</a>`;
  if (t === 'limpo') return `<a class="btn peq primario" href="#/treino/limpo?${encodeURIComponent(v)}">Treinar o ${esc(v)}</a> <a class="btn peq" href="#/aprender/primeiros-acordes">Rever a lição</a>`;
  return `<a class="btn peq primario" href="#/treino/desenho">Treinar</a> <a class="btn peq" href="#/aprender/ler-desenho">Rever a lição</a>`;
};

let sessao = null;   // { timer, conf, mic }
export function pararTreino() {
  if (sessao) { clearInterval(sessao.timer); try { if (sessao.conf) sessao.mic?.fonte.disconnect(sessao.conf.analisador); } catch { /* já desligado */ } }
  sessao = null;
  pararExtra();
  pararAprender();
}

export function telaTreino(tela, id = null, consulta = '') {
  pararTreino();
  const ultimo = estado.prefs.aprender?.ultimo;
  if (!id && ultimo) return location.replace(`#/aprender/${ultimo}:treino`);   // quem estuda flauta ou violino
  if (DO_CURSO[id]) { delete estado.prefs.aprender?.ultimo; escolherCurso(id); salvarPrefs(); return painel(tela); }
  const t = todosTreinos().find(x => x.id === id);
  if (!t) return painel(tela);
  if (!DO_CURSO[cursoAtual()].includes(t.id)) escolherCurso(cursoAtual() === 'violao' ? 'teclado' : 'violao');
  const pedido = decodeURIComponent(consulta || '').split(',').map(s => s.trim()).filter(s => s && formaViolao(s));
  tela.innerHTML = `${subAbas('treino')}
    <p class="pequeno"><a href="#/treino">← Seu desempenho</a></p>
    <h1>${esc(t.titulo)}</h1>
    <p>${esc(t.resumo)}</p><p class="pequeno suave">${esc(t.criterio)}</p>
    <div id="tr-area"></div>`;
  const area = tela.querySelector('#tr-area');
  if (TREINOS_EXTRA.includes(t)) return telaExtra(area, t, { registrarItem, registrarSessao, resultado, selo, notaTempo });
  if (t.id === 'desenho') return treinoDesenho(area);
  escolherAcordes(area, t, pedido);
}

// ---------- painel: notas por treino, itens mais fracos, evolução ----------
function painel(tela) {
  const d = dados(), curso = cursoAtual(), outro = SO_DO_CURSO[curso === 'violao' ? 'teclado' : 'violao'];
  const treinos = todosTreinos().filter(t => DO_CURSO[curso].includes(t.id));
  const itens = Object.entries(d.itens).filter(([id]) => !outro.test(id)).map(([id, it]) => ({ id, it, n: atual(it) })).filter(x => x.n != null);
  const fracos = itens.filter(x => x.n < 85).sort((a, b) => a.n - b.n).slice(0, 3);
  const algum = treinos.some(t => d.sessoes[t.id]?.length);
  tela.innerHTML = `${subAbas('treino')}
    ${seletorTreino(curso)}
    <h1>Treino de ${curso === 'violao' ? 'violão' : 'teclado'}</h1>
    <p>Cada treino dá uma nota: <span class="nota-selo nota-ruim">Ruim</span> <span class="nota-selo nota-bom">Bom</span> <span class="nota-selo nota-excelente">Excelente</span>.
    A nota vale para o treino e para cada parte dele, e o app mostra onde você precisa voltar.</p>
    ${fracos.length ? `<section class="cartao tr-agora"><h2>Treine agora</h2><p class="pequeno suave">O que está mais fraco:</p>
      ${fracos.map(x => `<div class="tr-item"><div><b>${esc(nomeItem(x.id))}</b> ${selo(x.n)}${x.it.dica ? `<br><span class="pequeno suave">${esc(x.it.dica)}</span>` : ''}</div><div class="barra">${acoesItem(x.id)}</div></div>`).join('')}</section>`
      : algum ? '<section class="cartao tr-agora"><h2>Tudo excelente!</h2><p>Inclua acordes novos nos treinos (D7, F, Bm…).</p></section>'
      : `<section class="cartao tr-agora"><h2>Comece por aqui</h2><p>Ainda sem notas. ${curso === 'violao' ? 'Comece pelo <a href="#/treino/desenho">Ler o desenho</a> (sem microfone) e depois o <a href="#/treino/limpo">Acorde limpo</a>.' : 'Comece pela <a href="#/treino/tec-troca">troca de acordes</a>, no teclado da tela.'}</p></section>`}
    <h2>Seu desempenho</h2>
    <div class="tr-lista">${treinos.map(t => {
      const s = d.sessoes[t.id] || [], ult = s.at(-1)?.n, melhor = s.length ? Math.max(...s.map(x => x.n)) : null;
      const subiu = s.length >= 2 ? s.at(-1).n - s[0].n : 0;
      return `<section class="cartao tr-cartao">
        <div class="tr-topo"><h3>${esc(t.titulo)}</h3>${selo(ult)}</div>
        <p class="pequeno suave">${esc(t.resumo)}</p>
        ${s.length ? `<p class="pequeno">Últimas notas: ${s.slice(-5).map(x => x.n).join(' → ')} · melhor ${melhor}${s.length >= 2 ? ` · ${subiu >= 0 ? `subiu ${subiu}` : `caiu ${-subiu}`} desde o 1º treino` : ''}</p>` : '<p class="pequeno suave">Ainda não treinou.</p>'}
        <a class="btn ${s.length ? '' : 'primario'}" href="#/treino/${t.id}">${s.length ? 'Treinar de novo' : 'Começar'}</a>
      </section>`;
    }).join('')}</div>
    ${itens.length ? `<details class="cartao"><summary><b>Todas as notas por parte</b></summary>
      <div class="tr-todas">${itens.sort((a, b) => a.n - b.n).map(x => `<div class="tr-item"><span>${esc(nomeItem(x.id))}</span>${selo(x.n)}</div>`).join('')}</div></details>` : ''}
    <p class="pequeno suave">A nota de cada parte é a média das 3 últimas vezes. As notas ficam salvas neste aparelho (e na sua conta, se você entrou nela).</p>`;
}

// ---------- escolher os acordes do treino (a pessoa muda o treino) ----------
function escolherAcordes(area, t, pedido) {
  const aprendidos = PRIMEIROS.map(a => a.nome).filter(n => estado.prefs.aprender?.acordes?.[n]);
  const ultimos = dados().ultimosAcordes?.[t.id];
  const marcados = new Set(pedido.length ? pedido : ultimos?.length ? ultimos : aprendidos.length >= 2 ? aprendidos : t.id === 'troca' ? ['Em', 'Am', 'D', 'G', 'C'] : PRIMEIROS.map(a => a.nome));
  const todos = [...new Set([...PRIMEIROS.map(a => a.nome), ...EXTRAS, ...marcados])];
  const minimo = t.id === 'troca' ? 2 : 1;
  const desenhar = () => {
    area.innerHTML = `<section class="cartao"><h2>Quais acordes?</h2>
      <div class="tr-chips">${todos.map(n => `<button class="btn peq ${marcados.has(n) ? 'primario' : ''}" data-ac="${esc(n)}" aria-pressed="${marcados.has(n)}">${esc(n)}</button>`).join('')}</div>
      <p class="pequeno suave">${t.id === 'troca' ? 'Escolha 2 ou mais. Para treinar uma troca difícil, deixe só os dois acordes dela.' : 'Escolha 1 ou mais.'}</p>
      <button class="btn primario" id="tr-comecar" ${marcados.size < minimo ? 'disabled' : ''}><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Começar</button>
      <p class="pequeno suave">Deixe o celular perto do violão, num lugar quieto. O microfone só é usado durante o treino.</p></section>`;
    area.querySelectorAll('[data-ac]').forEach(b => b.onclick = () => { const n = b.dataset.ac; if (marcados.has(n)) marcados.delete(n); else marcados.add(n); desenhar(); });
    area.querySelector('#tr-comecar').onclick = async () => {
      const lista = [...marcados];
      const d = dados(); d.ultimosAcordes ||= {}; d.ultimosAcordes[t.id] = lista; salvarPrefs();
      area.innerHTML = '<p class="suave">Abrindo o microfone…</p>';
      let mic;
      try { mic = await microfoneParaTela(area); } catch { area.innerHTML = '<p>Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.</p>'; return; }
      if (!mic) return;
      if (t.id === 'troca') treinoTroca(area, lista, mic); else treinoLimpo(area, lista, mic);
    };
  };
  desenhar();
}

// só "abafada" (o ponto fraco do microfone) não reprova: vira aviso
const soAbafada = r => !!r.problemas?.length && r.problemas.every(p => p.tipo === 'abafada');
const cartaoAlvo = nome => `<div class="tr-alvo"><div class="tr-nome">${esc(nome)}</div>${svgViolao(nome, formaViolao(nome))}</div>`;

// ---------- ⏱ troca de acordes ----------
function treinoTroca(area, lista, mic) {
  const DURACAO = 60, LIMITE = 10;
  const conf = criarConferidor(mic.ctx, mic.fonte, { janela: 6 });
  const sorteia = ant => { const op = lista.filter(n => n !== ant); return op[Math.floor(Math.random() * op.length)]; };
  let alvo = sorteia(null), proximo = sorteia(alvo), ant = null, tAlvo = performance.now(), inicio = null;
  const trocas = [];   // { de, para, t }
  const $ = s => area.querySelector(s);
  const desenhar = msg => {
    area.innerHTML = `<section class="cartao tr-jogo">
      <div class="tr-placar"><span id="tr-tempo">${inicio ? '' : 'O tempo começa no 1º acorde'}</span><span>${trocas.length} trocas</span></div>
      <div class="medidor tr-relogio"><div id="tr-barra" style="width:100%"></div></div>
      <div class="tr-palco">${cartaoAlvo(alvo)}<div class="tr-prox"><span class="pequeno suave">Depois:</span><b>${esc(proximo)}</b></div></div>
      <div class="medidor"><div id="tr-nivel"></div></div>
      <p class="tr-msg pequeno" id="tr-msg" aria-live="polite">${msg || ''}</p>
      <button class="btn" id="tr-parar">Parar</button></section>`;
    $('#tr-parar').onclick = () => fim();
  };
  const avancar = msg => { ant = alvo; alvo = proximo; proximo = sorteia(alvo); tAlvo = performance.now(); conf.zerar(); desenhar(msg); };
  const fim = () => {
    clearInterval(sessao.timer);
    try { mic.fonte.disconnect(conf.analisador); } catch { /* já */ }
    if (!trocas.length) { area.innerHTML = '<p>Nenhuma troca completa. O tempo só começa quando o 1º acorde sai certo; tente de novo com calma.</p><a class="btn primario" href="#/treino/troca">Tentar de novo</a>'; return; }
    const porPar = {};
    for (const x of trocas) (porPar[`${x.de}>${x.para}`] ||= []).push(x.t);
    for (const [par, ts] of Object.entries(porPar)) for (const tt of ts) registrarItem('troca:' + par, notaTempo(tt));
    const media = trocas.reduce((a, x) => a + x.t, 0) / trocas.length;
    const nota = trocas.reduce((a, x) => a + notaTempo(x.t), 0) / trocas.length;
    registrarSessao('troca', nota);
    const pares = Object.entries(porPar).map(([par, ts]) => ({ par, t: ts.reduce((a, b) => a + b, 0) / ts.length, n: ts.reduce((a, b) => a + notaTempo(b), 0) / ts.length })).sort((a, b) => a.n - b.n);
    resultado(area, nota, `${trocas.length} trocas · média de ${fmtS(media)} por troca`,
      pares.map(p => `<div class="tr-item"><span>${esc(p.par.replace('>', ' → '))} <span class="suave">(${fmtS(p.t)})</span></span>${selo(p.n)}</div>`).join(''),
      pares.filter(p => p.n < 85).slice(0, 2).map(p => 'troca:' + p.par), 'troca');
  };
  desenhar();
  sessao = { mic, conf, timer: setInterval(() => {
    const agora = performance.now(), r = conf.ler(formaViolao(alvo).trastes);
    const nv = $('#tr-nivel'); if (nv) nv.style.width = Math.round(r.nivel * 100) + '%';
    if (r.calibrando) { $('#tr-msg').textContent = 'Silêncio por 1 segundo: medindo o ruído do ambiente…'; tAlvo = agora; return; }
    if ($('#tr-msg').textContent === 'Silêncio por 1 segundo: medindo o ruído do ambiente…') $('#tr-msg').textContent = 'Pode tocar!';
    if (inicio) {
      const resta = DURACAO - (agora - inicio) / 1000;
      $('#tr-tempo').textContent = `${Math.max(0, Math.ceil(resta))} s`;
      $('#tr-barra').style.width = Math.max(0, resta / DURACAO * 100) + '%';
      if (resta <= 0) return fim();
      if ((agora - tAlvo) / 1000 > LIMITE) {
        trocas.push({ de: ant, para: alvo, t: LIMITE });
        return avancar(`Passou de ${LIMITE} s: fica anotada como troca difícil. Vamos para o próximo.`);
      }
    }
    if (!r.pronto) return;
    if (r.ok || soAbafada(r)) {
      const t = (agora - tAlvo) / 1000;
      if (!inicio) inicio = agora; else trocas.push({ de: ant, para: alvo, t });
      avancar(soAbafada(r) ? `Valendo (talvez a ${r.problemas[0].corda}ª corda esteja abafada)` : trocas.length ? `${fmtS(trocas.at(-1).t)}` : 'Valendo!');
    } else $('#tr-msg').textContent = r.inseguro ? `${r.problema.texto}` : `Quase: ${r.problema.texto}`;
  }, 100) };
}

// ---------- 🎸 acorde limpo ----------
function treinoLimpo(area, lista, mic) {
  const fila = [...lista].sort(() => Math.random() - 0.5);
  const conf = mic.conferidor;
  const res = [];   // { nome, nota, dica }
  let i = 0, tentativa = 1, ignorarAte = 0, ultimoProblema = null;
  const desenhar = msg => {
    const nome = fila[i];
    area.innerHTML = `<section class="cartao tr-jogo">
      <div class="tr-placar"><span>Acorde ${i + 1} de ${fila.length}</span><span>Tentativa ${tentativa} de 3</span></div>
      <div class="tr-palco">${cartaoAlvo(nome)}</div>
      <p>Monte o <b>${esc(nome)}</b> e faça <b>uma batida</b>; deixe soar.</p>
      <div class="medidor"><div id="tr-nivel"></div></div>
      <p class="tr-msg" id="tr-msg" aria-live="polite">${msg || ''}</p>
      <div class="barra"><button class="btn" id="tr-pular">Pular este</button><button class="btn" id="tr-parar">Parar</button></div></section>`;
    area.querySelector('#tr-pular').onclick = () => fechar(0, ultimoProblema || 'pulado');
    area.querySelector('#tr-parar').onclick = () => fim();
  };
  const fechar = (nota, dica) => {
    res.push({ nome: fila[i], nota, dica });
    registrarItem('limpo:' + fila[i], nota, { dica: nota >= 85 ? null : dica });
    i++; tentativa = 1; ultimoProblema = null;
    if (i >= fila.length) return fim();
    ignorarAte = performance.now() + 1500;   // o acorde anterior ainda soa: espera a mão trocar
    conf.zerar();
    desenhar(`${esc(res.at(-1).nome)}: ${ROTULO[classe(nota)]}. Prepare o próximo…`);
  };
  const fim = () => {
    clearInterval(sessao.timer);
    if (!res.length) { area.innerHTML = '<a class="btn primario" href="#/treino/limpo">Começar de novo</a>'; return; }
    const nota = res.reduce((a, x) => a + x.nota, 0) / res.length;
    registrarSessao('limpo', nota);
    const ord = [...res].sort((a, b) => a.nota - b.nota);
    resultado(area, nota, `${res.filter(x => x.nota === 100).length} de ${res.length} de primeira`,
      ord.map(x => `<div class="tr-item"><span>${esc(x.nome)}${x.dica && x.nota < 85 ? `<br><span class="pequeno suave">${esc(x.dica)}</span>` : ''}</span>${selo(x.nota)}</div>`).join(''),
      ord.filter(x => x.nota < 85).slice(0, 2).map(x => 'limpo:' + x.nome), 'limpo');
  };
  conf.zerar();
  desenhar();
  // só avalia depois de uma BATIDA NOVA (o nível sobe de repente): o acorde anterior ainda soando não conta
  let armado = false;
  sessao = { mic, conf: null, timer: setInterval(() => {
    const agora = performance.now();
    const r = conf.ler(formaViolao(fila[i]).trastes);
    const barra = area.querySelector('#tr-nivel'); if (barra) barra.style.width = Math.round(r.nivel * 100) + '%';
    const msg = area.querySelector('#tr-msg');
    if (r.calibrando) { if (msg) msg.textContent = 'Silêncio por 1 segundo: medindo o ruído do ambiente…'; return; }
    if (msg && msg.textContent === 'Silêncio por 1 segundo: medindo o ruído do ambiente…') msg.textContent = 'Pode tocar!';
    if (!armado) {
      if (agora >= ignorarAte && r.ataque) armado = true;
      conf.zerar();
      return;
    }
    if (!r.pronto) return;
    armado = false;
    if (r.inseguro) { const m = area.querySelector('#tr-msg'); if (m) m.textContent = `${r.problema.texto}`; conf.zerar(); return; }   // não conta a tentativa
    if (r.ok) return fechar([100, 60, 30][tentativa - 1], null);
    if (soAbafada(r)) return fechar(tentativa === 1 ? 80 : [60, 30][tentativa - 2], `talvez: ${r.problemas[0].texto}`);
    ultimoProblema = r.problema.texto;
    if (tentativa >= 3) return fechar(0, ultimoProblema);
    tentativa++;
    conf.zerar(); ignorarAte = agora + 800;
    desenhar(`Quase: ${esc(r.problema.texto)}. Corrija e toque de novo.`);
  }, 100) };
}

// ---------- 📖 ler o desenho ----------
function treinoDesenho(area) {
  const ps = perguntasLerDesenho(10);
  const res = [];   // { tipo, nota }
  let i = 0, t0 = performance.now();
  const mostrar = () => {
    if (i >= ps.length) {
      const nota = res.reduce((a, x) => a + x.nota, 0) / res.length;
      const porTipo = {};
      for (const x of res) (porTipo[x.tipo] ||= []).push(x.nota);
      const tipos = Object.entries(porTipo).map(([tipo, ns]) => ({ tipo, n: ns.reduce((a, b) => a + b, 0) / ns.length })).sort((a, b) => a.n - b.n);
      for (const x of tipos) registrarItem('desenho:' + x.tipo, x.n);
      registrarSessao('desenho', nota);
      return resultado(area, nota, `${res.filter(x => x.nota > 0).length} de ${res.length} certas`,
        tipos.map(x => `<div class="tr-item"><span>${esc(NOME_TIPO[x.tipo])}</span>${selo(x.n)}</div>`).join(''),
        tipos.filter(x => x.n < 85).slice(0, 1).map(x => 'desenho:' + x.tipo), 'desenho');
    }
    const p = ps[i];
    t0 = performance.now();
    area.innerHTML = `<section class="cartao tr-jogo"><div class="tr-placar"><span>Pergunta ${i + 1} de ${ps.length}</span><span>${res.filter(x => x.nota > 0).length} certas</span></div>
      <div class="ap-ex-desenho">${p.svg}</div><p><b>${p.texto}</b></p>
      <div class="ap-opcoes">${p.opcoes.map((o, k) => `<button class="btn" data-op="${k}">${o}</button>`).join('')}</div>
      <p class="ap-retorno" aria-live="polite"></p></section>`;
    area.querySelectorAll('[data-op]').forEach(b => b.onclick = () => {
      const seg = (performance.now() - t0) / 1000, certo = +b.dataset.op === p.certa;
      res.push({ tipo: p.tipo, nota: certo ? (seg <= 10 ? 100 : 75) : 0 });
      area.querySelectorAll('[data-op]').forEach(x => { x.disabled = true; if (+x.dataset.op === p.certa) x.classList.add('certo'); });
      if (!certo) b.classList.add('errado');
      area.querySelector('.ap-retorno').innerHTML = `${certo ? `Certo (${fmtS(seg)}).` : 'Não.'} ${p.porque || ''} <button class="btn peq primario" data-prox>${i + 1 < ps.length ? 'Próxima' : 'Ver a nota'}</button>`;
      area.querySelector('[data-prox]').onclick = () => { i++; mostrar(); };
    });
  };
  mostrar();
}

// ---------- resultado de um treino ----------
function resultado(area, nota, resumo, detalhes, fracos, treino) {
  const c = classe(nota);
  const conselho = c === 'excelente' ? 'Excelente! Quando ficar fácil, inclua acordes novos no treino.'
    : c === 'bom' ? 'Bom! Para chegar no excelente, treine mais:' : 'Precisa treinar mais. Volte nestes, com calma:';
  area.innerHTML = `<section class="cartao tr-resultado nota-${c}">
    <div class="tr-nota">${Math.round(nota)}</div><div class="tr-classe">${ROTULO[c]}</div>
    <p>${esc(resumo)}</p></section>
    <section class="cartao"><h2>${esc(conselho)}</h2>
      ${fracos.map(id => `<div class="tr-item"><b>${esc(nomeItem(id))}</b><div class="barra">${acoesItem(id)}</div></div>`).join('')}
      <h3>Nota de cada parte</h3>${detalhes}</section>
    <div class="barra"><a class="btn primario" href="#/treino/${treino}">Treinar de novo</a><a class="btn" href="#/treino">Seu desempenho</a></div>`;
  // link para o endereço em que já estamos (Treinar de novo, Treinar essa troca): recarrega a tela
  area.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/treino"]');
    if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); }
  });
}
