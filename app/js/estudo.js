// Ferramentas de estudo: progresso geral, metrônomo, cantos de uma missa e "ouvir uma nota" pelo microfone
import { estado, salvarPrefs, musica } from './dados.js';
import { esc } from './ui.js';
import { clique, contextoAudio } from './som-acorde.js';
import { criarLeitor } from './afinador-nucleo.js';

// ---------- ouvir nota a nota ----------
// Recebe cada leitura do afinador e diz quando uma nota nova firmou (3 leituras iguais). A mesma nota só conta de
// novo depois de um silêncio ou de um novo toque (o volume salta)
export function seguidorDeNota() {
  let ultima = null, iguais = 0, entregue = null, rmsAnt = 0, pico = 0, vale = Infinity;
  return r => {
    // novo toque: o volume salta, ou cai bem e volta a subir (língua na flauta, troca de arco)
    const rearticulou = vale < pico * 0.6 && r.rms > vale * 1.5;
    const salto = (r.rms > rmsAnt * 2 || rearticulou) && r.rms > 0.01;
    rmsAnt = r.rms;
    if (salto) { pico = r.rms; vale = Infinity; }
    else { pico = Math.max(pico, r.rms); if (r.rms < pico * 0.6) vale = Math.min(vale, r.rms); }
    if (salto) { entregue = null; iguais = 0; }
    if (r.tipo === 'silencio' || !r.f) { ultima = null; iguais = 0; if (r.tipo === 'silencio') entregue = null; return null; }
    const midi = Math.round(69 + 12 * Math.log2(r.f / 440));
    iguais = midi === ultima ? iguais + 1 : 1;
    ultima = midi;
    if (iguais < 3 || midi === entregue) return null;
    entregue = midi;
    return midi;
  };
}

let escuta = null;
// mic = o microfone aberto pelo aprender.js ({ ctx, fonte }); devolve a função que para de ouvir
export function ouvirNotas(mic, aoOuvir, vivo = () => true, opcoes = {}) {
  pararEscuta();
  const an = mic.ctx.createAnalyser();
  an.fftSize = 16384; an.smoothingTimeConstant = 0;
  mic.fonte.connect(an);
  const buf = new Float32Array(an.fftSize), leitor = criarLeitor(opcoes), seguir = seguidorDeNota();
  const timer = setInterval(() => {
    if (!vivo()) return pararEscuta();
    an.getFloatTimeDomainData(buf);
    const midi = seguir(leitor.processar(buf, mic.ctx.sampleRate, performance.now()));
    if (midi != null) aoOuvir(midi);
  }, 40);
  escuta = { timer, an, mic };
  return pararEscuta;
}
function pararEscuta() {
  if (!escuta) return;
  clearInterval(escuta.timer);
  try { escuta.mic.fonte.disconnect(escuta.an); } catch { /* microfone já fechado */ }
  escuta = null;
}

// avisa a hora (segundos de performance.now) de cada batida nova ouvida; 0,1 s é o atraso típico do microfone
export function ouvirAtaques(mic, aoAtaque, vivo = () => true) {
  pararEscuta();
  const an = mic.ctx.createAnalyser();
  an.fftSize = 1024; an.smoothingTimeConstant = 0;
  mic.fonte.connect(an);
  const buf = new Float32Array(an.fftSize), ataque = detectorDeAtaque();
  const timer = setInterval(() => {
    if (!vivo()) return pararEscuta();
    an.getFloatTimeDomainData(buf);
    let soma = 0; for (const v of buf) soma += v * v;
    const agora = performance.now() / 1000;
    if (ataque(Math.sqrt(soma / buf.length), agora)) aoAtaque(agora - 0.1);
  }, 15);
  escuta = { timer, an, mic };
  return pararEscuta;
}
export function detectorDeAtaque() {
  let antes = [], ultimo = -1;
  return (rms, agora) => {
    const base = antes.length ? Math.min(...antes) : 0;
    const anterior = antes.at(-1) ?? 0;
    antes.push(rms); if (antes.length > 5) antes.shift();
    if (rms < 0.012 || rms < base * 1.8 + 0.004 || rms < anterior * 1.25 || agora - ultimo < 0.18) return false;
    ultimo = agora;
    return true;
  };
}

// ---------- metrônomo ----------
let metro = null;
function pararMetronomo() {
  if (!metro) return;
  clearInterval(metro.timer);
  metro.atrasos.forEach(clearTimeout);
  metro = null;
}
export function pararEstudo() { pararMetronomo(); pararEscuta(); }

export function telaMetronomo(tela, api) {
  pararMetronomo();
  const cfg = (estado.prefs.metronomo ||= { bpm: 72, tempos: 4 });
  tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="#/aprender">← Lições</a></p>
    <h1>Metrônomo</h1>
    <section class="cartao me-caixa">
      <div class="me-bpm"><button type="button" class="btn" data-passo="-4" aria-label="Mais devagar">−</button><b id="me-num">${cfg.bpm}</b><button type="button" class="btn" data-passo="4" aria-label="Mais rápido">+</button></div>
      <input type="range" id="me-vel" min="40" max="208" step="1" value="${cfg.bpm}" aria-label="Batidas por minuto">
      <div class="ap-cursos" role="group" aria-label="Tempos por compasso">${[2, 3, 4, 6].map(n => `<button type="button" class="btn ${n === cfg.tempos ? 'primario' : ''}" data-tempos="${n}" aria-pressed="${n === cfg.tempos}">${n}</button>`).join('')}</div>
      <div class="me-luzes" id="me-luzes"></div>
      <button type="button" class="btn primario" id="me-tocar">Começar</button>
    </section>
    <p class="pequeno suave">Referência: canto lento e de adoração 60–72; a maioria dos cantos 72–96; marcha e procissão 96–112.</p>`;
  const $ = s => tela.querySelector(s);
  const luzes = () => { $('#me-luzes').innerHTML = Array.from({ length: cfg.tempos }, (_, i) => `<span class="${i ? '' : 'forte'}"></span>`).join(''); };
  const mudar = bpm => { cfg.bpm = Math.max(40, Math.min(208, bpm)); $('#me-num').textContent = cfg.bpm; $('#me-vel').value = cfg.bpm; salvarPrefs(); };
  luzes();
  $('#me-vel').oninput = e => mudar(+e.target.value);
  tela.querySelectorAll('[data-passo]').forEach(b => b.onclick = () => mudar(cfg.bpm + +b.dataset.passo));
  tela.querySelectorAll('[data-tempos]').forEach(b => b.onclick = () => {
    cfg.tempos = +b.dataset.tempos; salvarPrefs(); luzes();
    tela.querySelectorAll('[data-tempos]').forEach(x => { x.classList.toggle('primario', x === b); x.setAttribute('aria-pressed', x === b); });
  });
  const botao = $('#me-tocar');
  botao.onclick = () => {
    if (metro) { pararMetronomo(); botao.textContent = 'Começar'; return; }
    const ctx = contextoAudio();
    let n = 0, quando = ctx.currentTime + 0.1;
    metro = { atrasos: new Set() };
    const eu = metro;
    const adiante = () => {
      if (!botao.isConnected) return pararMetronomo();
      if (quando < ctx.currentTime) quando = ctx.currentTime + 0.05;
      while (quando < ctx.currentTime + 0.25) {
        const i = n % cfg.tempos;
        clique(quando, i === 0);
        const id = setTimeout(() => { eu.atrasos.delete(id); tela.querySelectorAll('#me-luzes span').forEach((s, k) => s.classList.toggle('agora', k === i)); }, Math.max(0, (quando - ctx.currentTime) * 1000));
        eu.atrasos.add(id);
        quando += 60 / cfg.bpm; n++;
      }
    };
    botao.textContent = 'Parar';
    eu.timer = setInterval(adiante, 60);
    adiante();
  };
}

// ---------- estudar os cantos de uma missa ----------
const PASSOS = 5;   // os de licoes-musica.js
const passosFeitos = chave => Object.values(estado.prefs.aprender?.musicas?.[chave]?.feitos || {}).filter(Boolean).length;
export const cantosDaMissa = x => (x?.itens || []).filter(it => it.chave && it.modo !== 'rezada' && musica(it.chave)?.chordpro);

export function telaEstudarMissa(tela, id, api) {
  const x = estado.missas.find(m => m.id === id);
  const cantos = cantosDaMissa(x), prontos = cantos.filter(it => passosFeitos(it.chave) === PASSOS).length;
  tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="${x ? `#/missa/${encodeURIComponent(x.id)}` : '#/missas'}">← ${x ? 'Voltar à missa' : 'Missas'}</a></p>
    <h1>Estudar: ${esc(x?.titulo || 'Missa')}</h1>
    ${cantos.length ? `<p>Aprenda um canto de cada vez. <span class="suave">${prontos} de ${cantos.length} prontos.</span></p>
    <div class="ap-lista">${cantos.map(it => {
      const m = musica(it.chave), n = passosFeitos(it.chave);
      return `<a class="cartao ap-item ${n === PASSOS ? 'feita' : ''}" href="#/aprender/musica:${encodeURIComponent(it.chave)}"><span class="ap-n">${n === PASSOS ? '✓' : n}</span><span><span class="pequeno suave">${esc(it.rotulo || 'Canto')}</span><br><b>${esc(m.nome)}</b><br><span class="pequeno suave">${n} de ${PASSOS} passos</span></span></a>`;
    }).join('')}</div>`
    : '<p class="vazio">Esta missa ainda não tem cantos com cifra para estudar.</p>'}`;
}

// ---------- praticar hoje ----------
const mesmoDia = (a, b) => !!a && new Date(a).toDateString() === new Date(b).toDateString();
// os passos do dia: afinar (violão), a próxima lição, o treino parado há mais tempo e um canto
export function planoDeHoje(prefs, { curso, licoes, treinos, nomeDoCanto, cantoFixo }, agora = Date.now()) {
  const passos = [];
  if (curso === 'violao' || curso === 'violino') passos.push({ titulo: curso === 'violao' ? 'Afinar o violão' : 'Afinar o violino', resumo: 'Dois minutos antes de tocar.', href: '#/afinador' });
  const ap = prefs.aprender || {}, licao = licoes.find(l => !ap.feitas?.[l.id]);
  const licaoHoje = mesmoDia(ap.ultimaLicao?.[curso], agora);
  if (licao || licaoHoje) passos.push({ titulo: 'Lição', resumo: licao ? licao.titulo : 'Todas feitas.', href: licao ? `#/aprender/${licao.id}` : `#/aprender/${curso}`, feito: licaoHoje });
  const ultima = t => prefs.treino?.sessoes?.[t.id]?.at(-1)?.d || 0;
  const treino = [...treinos].sort((a, b) => ultima(b) - ultima(a));
  const feitoHoje = treino.length && mesmoDia(ultima(treino[0]), agora);
  const t = feitoHoje ? treino[0] : [...treinos].sort((a, b) => ultima(a) - ultima(b))[0];
  if (t) passos.push({ titulo: 'Treino', resumo: t.titulo, href: t.href || `#/treino/${t.id}`, feito: !!feitoHoje });
  const canto = Object.entries(ap.musicas || {}).find(([k, r]) => { const n = Object.values(r.feitos || {}).filter(Boolean).length; return n > 0 && n < PASSOS && nomeDoCanto(k); });
  if (cantoFixo) passos.push(cantoFixo);
  else passos.push(canto ? { titulo: 'Canto', resumo: nomeDoCanto(canto[0]), href: `#/aprender/musica:${encodeURIComponent(canto[0])}` }
    : { titulo: 'Canto', resumo: 'Escolher um canto para aprender.', href: '#/aprender/musica' });
  return passos;
}
export const cartaoDeHoje = passos => `<section class="cartao hj"><h2>Praticar hoje</h2><ol>${passos.map((p, i) =>
  `<li class="${p.feito ? 'feito' : ''}"><a href="${p.href}"><span class="ap-n">${p.feito ? '✓' : i + 1}</span><span><b>${esc(p.titulo)}</b><br><span class="pequeno suave">${esc(p.resumo)}</span></span></a></li>`).join('')}</ol></section>`;

// ---------- progresso geral ----------
const barra = (feito, total) => `<div class="pr-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${feito}"><div style="width:${total ? Math.round(100 * feito / total) : 0}%"></div></div><span class="pequeno suave">${feito} de ${total}</span>`;
const media = v => Math.round(v.reduce((a, b) => a + b, 0) / v.length);

// api = { abas(), cursos: { violao: [licoes], teclado: [licoes] }, partitura(curso) → aulas, treinos: [{ id, titulo }],
//         outros: [{ nome, href, feitas, total }] }
export function telaProgresso(tela, api) {
  const feitas = estado.prefs.aprender?.feitas || {};
  const instrumento = (curso, nome) => {
    const licoes = api.cursos[curso], aulas = api.partitura(curso), pre = curso === 'violao' ? 'pv-' : 'pt-';
    const nl = licoes.filter(l => feitas[l.id]).length, np = aulas.filter(a => feitas[pre + a.id]).length;
    const prox = licoes.find(l => !feitas[l.id]);
    return `<section class="cartao"><h2>${nome}</h2><p>Lições</p>${barra(nl, licoes.length)}<p>Ler partitura</p>${barra(np, aulas.length)}
      ${prox ? `<p><a class="btn peq primario" href="#/aprender/${prox.id}">Continuar: ${esc(prox.titulo)}</a></p>` : '<p><b>Todas as lições feitas.</b></p>'}</section>`;
  };
  const cantos = Object.keys(estado.prefs.aprender?.musicas || {}).filter(k => musica(k) && passosFeitos(k));
  const sessoes = estado.prefs.treino?.sessoes || {};
  const treinos = api.treinos.filter(t => sessoes[t.id]?.length);
  tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="#/aprender">← Lições</a></p><h1>Meu progresso</h1>
    ${instrumento('violao', 'Violão')}${instrumento('teclado', 'Teclado')}
    ${(api.outros || []).map(o => `<section class="cartao"><h2><a href="${o.href}">${o.nome}</a></h2><p>Lições</p>${barra(o.feitas, o.total)}</section>`).join('')}
    <section class="cartao"><h2>Músicas</h2>${cantos.length ? `<ul>${cantos.map(k => `<li><a href="#/aprender/musica:${encodeURIComponent(k)}">${esc(musica(k).nome)}</a> <span class="suave">· ${passosFeitos(k)} de ${PASSOS} passos</span></li>`).join('')}</ul>` : '<p class="suave">Nenhum canto começado. <a href="#/aprender/musica">Escolher um canto</a></p>'}</section>
    <section class="cartao"><h2>Treinos</h2>${treinos.length ? `<ul>${treinos.map(t => { const v = sessoes[t.id].map(s => s.n); return `<li><b>${esc(t.titulo)}</b> <span class="suave">· última ${v.at(-1)}, média das 3 últimas ${media(v.slice(-3))}, ${v.length} ${v.length === 1 ? 'vez' : 'vezes'}</span></li>`; }).join('')}</ul>` : '<p class="suave">Nenhum treino com nota ainda. <a href="#/treino">Ir para o Treino</a></p>'}</section>`;
}
