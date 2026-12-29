// Aprender violão e teclado: lições curtas (desenho, som e exercício), na aba Aprender. Progresso em estado.prefs.aprender
// (salvo no aparelho e na conta). O som vem de som-acorde.js; o "toque e o app escuta" usa conferir-acorde.js, que
// compara o som corda por corda com a forma do desenho (roda no aparelho).
import { musica, estado, salvarPrefs } from './dados.js';
import { esc } from './ui.js';
import { svgViolao, formaViolao, dedosDaForma, analisarAcorde } from './instrumentos.js';
import { tocarAcorde } from './som-acorde.js';
import { criarConferidor } from './conferir-acorde.js';
import { avaliarNotas } from './conferir-notas.js';
import { LICOES_VIOLAO_AV, CONTEUDO_VIOLAO_AV, GERADORES_VIOLAO_AV, levadasViolaoAv, ligarViolaoAv, pararSequencia } from './licoes-violao-avancado.js';
import { LICOES_TECLADO_AV, CONTEUDO_TECLADO_AV, GERADORES_TECLADO_AV, levadasTecladoAv, ligarTecladoAv, pararSequenciaTeclado } from './licoes-teclado-avancado.js';
import { pararSom } from './som-acorde.js';
import { telaAprenderMusica, pararMusica } from './licoes-musica.js';
import { telaPartitura, pararPartitura, AULAS_PARTITURA } from './licoes-partitura.js';
import { telaTocarJunto, pararTocarJunto } from './tocar-junto.js';
import { telaMelodico, pararMelodicos, MELODICOS, LICOES_MELODICAS, TREINOS_MELODICOS } from './melodicos.js';
import { registrar, cartaoDeMetas, telaMetas } from './metas.js';
import { telaProgresso, telaMetronomo, telaEstudarMissa, pararEstudo, planoDeHoje, cartaoDeHoje } from './estudo.js';
import { TREINOS, DO_CURSO } from './treino.js';
import { TREINOS_EXTRA } from './treino-extra.js';
import { ligarLevadas, pararLevada } from './levada.js';
import { CORDAS, botaoSom, notasDaForma, passoAPasso, embaralhar, opcoesCom, cantosPossiveis, exemplosDeCantos, linkCanto, NOME_DEDO } from './aprender-comum.js';
import { LICOES_VIOLAO_2, CONTEUDO_VIOLAO_2, GERADORES_VIOLAO_2, levadasViolao } from './licoes-violao.js';
import { LICOES_TECLADO, CONTEUDO_TECLADO, GERADORES_TECLADO, ligarTeclado, levadasTeclado, pcsDe } from './licoes-teclado.js';

export const LICOES = [
  { id: 'conhecer', tipo: 'teoria', titulo: 'Conhecendo o violão', resumo: 'As partes do violão, as 6 cordas, as casas e os dedos de cada mão.' },
  { id: 'afinar', tipo: 'pratica', titulo: 'Afinando', resumo: 'Afinar as 6 cordas com o afinador do app (ou de ouvido).' },
  { id: 'ler-desenho', tipo: 'teoria', titulo: 'Como ler o desenho do acorde', resumo: 'Cordas, casas, bolinhas, números dos dedos, ○, × e pestana.' },
  { id: 'primeiros-acordes', tipo: 'pratica', titulo: 'Primeiros acordes', resumo: 'Em, Am, E, A, D, G e C — e o app escuta se saiu certo.' },
  ...LICOES_VIOLAO_2,
  ...LICOES_VIOLAO_AV,
];
const CURSOS = {
  violao: { nome: 'Violão', titulo: 'Aprender violão', licoes: LICOES },
  teclado: { nome: 'Teclado', titulo: 'Aprender teclado', licoes: [...LICOES_TECLADO, ...LICOES_TECLADO_AV] },
};
export const ETIQUETA = { teoria: 'Teoria', pratica: 'Prática' };
export const PRIMEIROS = [
  { nome: 'Em', pt: 'Mi menor', dica: 'O mais fácil: só dois dedos, e as 6 cordas tocam.' },
  { nome: 'Am', pt: 'Lá menor', dica: 'É a mesma forma do Mi maior (E), uma corda mais para baixo. Não toque a 6ª corda.' },
  { nome: 'E', pt: 'Mi maior', dica: 'É o Em com mais um dedo: o 1 na 3ª corda, 1ª casa.' },
  { nome: 'A', pt: 'Lá maior', dica: 'Três dedos lado a lado na 2ª casa. Se não couberem, um fica um pouco mais longe do traste — tudo bem. Não toque a 6ª.' },
  { nome: 'D', pt: 'Ré maior', dica: 'Só as 4 cordas mais finas: comece a batida na 4ª corda (Ré). Os dedos formam um triângulo.' },
  { nome: 'G', pt: 'Sol maior', dica: 'Todas as cordas tocam. O dedo 3 vai lá na 1ª corda, 3ª casa; o 2 na 6ª corda.' },
  { nome: 'C', pt: 'Dó maior', dica: 'Não toque a 6ª. O dedo 3, na 5ª corda, faz o baixo do acorde: comece a batida nele.' },
];
let microfone = null;   // { stream, ctx, conferidor, timer }
export function pararAprender() {
  pararLevada();
  pararSequencia();
  pararSequenciaTeclado();
  pararMusica();
  pararPartitura();
  pararEstudo();
  pararTocarJunto();
  pararMelodicos();
  pararSom();
  if (!microfone) return;
  clearInterval(microfone.timer);
  microfone.trava?.release().catch(() => {});
  microfone.stream.getTracks().forEach(t => t.stop());
  microfone.ctx.close();
  microfone = null;
}

const progresso = () => (estado.prefs.aprender ||= { feitas: {}, acordes: {} });
const feita = id => !!progresso().feitas?.[id];
function marcar(id, sim = true) {
  const p = progresso(); p.feitas ||= {}; p.feitas[id] = sim;
  const curso = Object.keys(CURSOS).find(c => CURSOS[c].licoes.some(l => l.id === id));
  if (sim && curso) (p.ultimaLicao ||= {})[curso] = Date.now();
  if (sim) registrar(`licao:${id}`, 20, { umaVez: true });
  salvarPrefs();
}

const seletor = atual => `<div class="ap-cursos" role="group" aria-label="Instrumento">${[...Object.entries(CURSOS), ...Object.entries(MELODICOS)].map(([c, x]) => `<a class="btn ${c === atual ? 'primario' : ''}" href="#/aprender/${c}" ${c === atual ? 'aria-current="page"' : ''}>${x.nome}</a>`).join('')}</div>`;

export const seletorTreino = atual => `<div class="ap-cursos" role="group" aria-label="Instrumento">${[...Object.entries(CURSOS).map(([c, x]) => [c, x.nome, `#/treino/${c}`]), ...Object.entries(MELODICOS).map(([c, x]) => [c, x.nome, `#/aprender/${c}:treino`])].map(([c, nome, href]) => `<a class="btn ${c === atual ? 'primario' : ''}" href="${href}" ${c === atual ? 'aria-current="page"' : ''}>${nome}</a>`).join('')}</div>`;

export function subAbas(ativa) {
  return `<nav class="sub-abas nao-imprimir" aria-label="Lições, treino e afinador">
    <a href="#/aprender" class="${ativa === 'aprender' ? 'ativa' : ''}">Lições</a>
    <a href="#/treino" class="${ativa === 'treino' ? 'ativa' : ''}">Treino</a>
    <a href="#/afinador" class="${ativa === 'afinador' ? 'ativa' : ''}">Afinador</a></nav>`;
}

// ---------- desenhos ----------
function svgCorpoViolao() {
  const trastes = []; let x = 52;
  for (let k = 0; k < 9; k++) { x += 17 - k * 1.1; trastes.push(x); }
  const cordas = [0, 1, 2, 3, 4, 5].map(i => 62 + i * 3.4);
  const rotulo = (x1, y1, x2, y2, texto, ancora = 'middle') =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="ap-guia"/><text x="${x2}" y="${y2 + (y2 < y1 ? -3 : 11)}" text-anchor="${ancora}" class="ap-rot">${texto}</text>`;
  return `<svg viewBox="0 0 380 162" class="ap-desenho" role="img" aria-label="Partes do violão: cabeça com tarraxas, pestana, braço com casas e trastes, boca, cavalete e cordas">
    <rect x="6" y="54" width="46" height="34" rx="6" class="ap-madeira-esc"/>
    ${[14, 27, 40].map(cx => `<circle cx="${cx}" cy="50" r="4" class="ap-tarraxa"/><circle cx="${cx}" cy="92" r="4" class="ap-tarraxa"/>`).join('')}
    <ellipse cx="248" cy="71" rx="46" ry="52" class="ap-corpo"/><ellipse cx="318" cy="71" rx="56" ry="64" class="ap-corpo"/>
    <rect x="246" y="22" width="74" height="98" class="ap-corpo-meio"/>
    <rect x="52" y="59" width="166" height="24" class="ap-braco"/>
    <circle cx="252" cy="71" r="17" class="ap-boca"/>
    <rect x="322" y="58" width="9" height="26" rx="2" class="ap-madeira-esc"/>
    <line x1="52" y1="58" x2="52" y2="84" class="ap-pestana"/>
    ${trastes.map(t => `<line x1="${t}" y1="59" x2="${t}" y2="83" class="ap-traste"/>`).join('')}
    ${cordas.map((y, i) => `<line x1="20" y1="${y}" x2="326" y2="${y}" class="ap-corda" stroke-width="${(1.6 - i * 0.18).toFixed(2)}"/>`).join('')}
    ${rotulo(14, 46, 6, 18, 'Cabeça e tarraxas', 'start')}
    ${rotulo(52, 86, 40, 140, 'Pestana')}
    ${rotulo((trastes[1] + trastes[2]) / 2, 84, 120, 140, 'Casas e trastes')}
    ${rotulo(150, 58, 130, 18, 'Braço')}
    ${rotulo(252, 89, 230, 144, 'Boca')}
    ${rotulo(327, 86, 376, 146, 'Cavalete', 'end')}
    ${rotulo(196, 64, 214, 18, 'Cordas')}
  </svg>`;
}
// mão esquerda vista pelas costas, dedos para cima: o polegar fica à direita
function svgMao() {
  const dedos = [{ n: 4, x: 30, h: 46 }, { n: 3, x: 54, h: 62 }, { n: 2, x: 78, h: 68 }, { n: 1, x: 102, h: 60 }];
  return `<svg viewBox="0 0 170 170" class="ap-mao" role="img" aria-label="Mão esquerda: 1 indicador, 2 médio, 3 anelar, 4 mínimo; o polegar fica atrás do braço">
    ${dedos.map(d => `<rect x="${d.x}" y="${92 - d.h}" width="21" height="${d.h + 20}" rx="10.5" class="ap-pele"/>`).join('')}
    <rect x="118" y="96" width="21" height="52" rx="10.5" class="ap-pele" transform="rotate(-38 128 122)"/>
    <rect x="28" y="88" width="98" height="72" rx="22" class="ap-pele"/>
    ${dedos.map(d => `<circle cx="${d.x + 10.5}" cy="${92 - d.h + 14}" r="9" class="ap-num"/><text x="${d.x + 10.5}" y="${92 - d.h + 18}" text-anchor="middle" class="ap-num-txt">${d.n}</text>`).join('')}
    <text x="152" y="90" text-anchor="middle" class="ap-rot">polegar</text>
    <text x="77" y="132" text-anchor="middle" class="ap-rot">mão esquerda</text>
  </svg>`;
}

// ---------- exercício (perguntas de múltipla escolha) ----------
function montarExercicio(box, gerar, aoTerminar) {
  let perguntas = gerar(), i = 0, acertos = 0;
  const mostrar = () => {
    if (i >= perguntas.length) {
      const tudo = acertos === perguntas.length;
      box.innerHTML = `<p><b>${tudo ? 'Acertou tudo!' : `Você acertou ${acertos} de ${perguntas.length}.`}</b> ${tudo ? '' : 'Releia a parte que errou e tente de novo.'}</p>
        <button class="btn" data-de-novo>Fazer de novo</button>`;
      box.querySelector('[data-de-novo]').onclick = () => { perguntas = gerar(); i = 0; acertos = 0; mostrar(); };
      if (tudo) aoTerminar?.();
      return;
    }
    const p = perguntas[i];
    box.innerHTML = `<div class="pequeno suave">Pergunta ${i + 1} de ${perguntas.length}</div>
      ${p.svg ? `<div class="ap-ex-desenho">${p.svg}</div>` : ''}
      <p><b>${p.texto}</b></p>
      <div class="ap-opcoes">${p.opcoes.map((o, k) => `<button class="btn" data-op="${k}">${o}</button>`).join('')}</div>
      <p class="ap-retorno" aria-live="polite"></p>`;
    box.querySelectorAll('[data-op]').forEach(b => b.onclick = () => {
      const certo = +b.dataset.op === p.certa;
      if (certo) acertos++;
      box.querySelectorAll('[data-op]').forEach(x => { x.disabled = true; if (+x.dataset.op === p.certa) x.classList.add('certo'); });
      if (!certo) b.classList.add('errado');
      box.querySelector('.ap-retorno').innerHTML = `${certo ? 'Certo.' : 'Não.'} ${p.porque || ''} <button class="btn peq primario" data-prox>${i + 1 < perguntas.length ? 'Próxima' : 'Ver resultado'}</button>`;
      box.querySelector('[data-prox]').onclick = () => { i++; mostrar(); };
    });
  };
  mostrar();
}
const rotCorda = c => `${CORDAS[c].n}ª (${CORDAS[c].nome})`;

function perguntasConhecer() {
  const ps = [];
  for (const c of embaralhar([0, 1, 2, 3, 4, 5]).slice(0, 3)) {
    ps.push({ svg: svgViolao('', { trastes: [0, 0, 0, 0, 0, 0] }, { destaqueCorda: c, semDedos: true }), texto: 'Que corda é a pintada mais grossa?',
      ...opcoesCom(rotCorda(c), [0, 1, 2, 3, 4, 5].map(rotCorda)), porque: `É a ${rotCorda(c)}: no desenho, as cordas vão da 6ª (esquerda, grave) até a 1ª (direita, aguda).` });
  }
  const casa = 1 + Math.floor(Math.random() * 4), corda = Math.floor(Math.random() * 6);
  const tr = [-1, -1, -1, -1, -1, -1]; tr[corda] = casa;
  ps.push({ svg: svgViolao('', { trastes: tr }, { semDedos: true }), texto: 'Em que casa está a bolinha?', ...opcoesCom(`${casa}ª casa`, ['1ª casa', '2ª casa', '3ª casa', '4ª casa']),
    porque: 'O número da casa está à esquerda do desenho. A 1ª casa é a mais perto da cabeça do violão.' });
  ps.push({ texto: 'Qual dedo da mão esquerda é o 3?', ...opcoesCom('Anelar', ['Indicador', 'Médio', 'Anelar', 'Mínimo']), porque: '1 indicador, 2 médio, 3 anelar, 4 mínimo. O polegar fica atrás do braço.' });
  ps.push({ texto: 'Apertar a corda numa casa mais perto do corpo do violão deixa o som…', ...opcoesCom('Mais agudo', ['Mais agudo', 'Mais grave', 'Igual']), porque: 'Cada casa em direção ao corpo sobe meio tom.' });
  return ps;
}
function perguntasAfinar() {
  return [
    { texto: 'O afinador mostra −20 (ponteiro à esquerda). O som está…', ...opcoesCom('Baixo: aperte a corda', ['Baixo: aperte a corda', 'Alto: afrouxe a corda', 'Afinado']), porque: 'Negativo = abaixo da nota. Gire a tarraxa para apertar, devagar, até o centro.' },
    { texto: 'O afinador mostra +15 (à direita). O que fazer?', ...opcoesCom('Afrouxar um pouco e subir de novo até a nota', ['Afrouxar um pouco e subir de novo até a nota', 'Apertar mais', 'Deixar assim']), porque: 'A corda segura melhor a afinação quando você chega na nota subindo.' },
    { texto: 'Depois de afinar as 6 cordas…', ...opcoesCom('Confira todas de novo', ['Confira todas de novo', 'Pronto, não precisa conferir']), porque: 'Quando uma corda estica, o braço cede um pouco e as outras mudam. Na segunda volta quase não precisa mexer.' },
  ];
}
const PARA_EXERCICIO = ['C', 'D', 'Em', 'Am', 'G', 'E', 'A', 'Dm', 'E7', 'A7', 'D7', 'F', 'Bm'];
// tipo de cada pergunta (o Treino dá nota por tipo): 'corda' (o que a corda faz), 'dedo', 'quantas'
export function perguntasLerDesenho(n = 5) {
  const ps = [];
  const fila = embaralhar([...PARA_EXERCICIO, ...PARA_EXERCICIO]);
  for (const nome of fila) {
    if (ps.length >= n) break;
    const f = formaViolao(nome), d = dedosDaForma(f), svg = svgViolao(nome, f);
    const tipo = Math.floor(Math.random() * 3);
    if (tipo === 0) {
      const c = Math.floor(Math.random() * 6), t = f.trastes[c];
      const coberta = f.pestana && t === f.pestana.casa && c >= f.pestana.de;
      const certa = t < 0 ? 'Não toca (×)' : t === 0 ? 'Toca solta (○)' : coberta ? 'Apertada pela pestana (dedo 1)' : `Dedo ${d[c]} na ${t}ª casa`;
      const casaErrada = t > 0 ? t : 2;
      const todas = ['Não toca (×)', 'Toca solta (○)', ...[1, 2, 3, 4].map(k => `Dedo ${k} na ${casaErrada}ª casa`), `Dedo ${d[c] || 1} na ${casaErrada + 1}ª casa`];
      ps.push({ tipo: 'corda', svg, texto: `${nome}: o que a ${rotCorda(c)} faz?`, ...opcoesCom(certa, todas),
        porque: coberta ? 'A barra é a pestana: o dedo 1 deitado aperta todas essas cordas.' : passoAPasso(f).find(s => s.includes(`${6 - c}ª corda</b>`)) || '' });
    } else if (tipo === 1) {
      const presas = f.trastes.map((t, c) => ({ t, c })).filter(x => x.t > 0 && d[x.c] && !(f.pestana && x.t === f.pestana.casa && x.c >= f.pestana.de));
      if (!presas.length) continue;
      const x = presas[Math.floor(Math.random() * presas.length)];
      ps.push({ tipo: 'dedo', svg, texto: `${nome}: qual dedo aperta a ${rotCorda(x.c)}?`, ...opcoesCom(`${d[x.c]} (${NOME_DEDO[d[x.c]]})`, [1, 2, 3, 4].map(k => `${k} (${NOME_DEDO[k]})`)), porque: 'O número dentro da bolinha é o dedo.' });
    } else {
      const tocam = f.trastes.filter(t => t >= 0).length;
      ps.push({ tipo: 'quantas', svg, texto: `${nome}: quantas cordas tocam?`, ...opcoesCom(`${tocam}`, ['3', '4', '5', '6']), porque: `As cordas com × não tocam; as outras (soltas ○ ou apertadas) tocam: ${tocam}.` });
    }
  }
  return ps;
}

// ---------- microfone: "toque o acorde e o app escuta" ----------
// compartilhado com o Treino (treino.js); fecha em pararAprender (ao sair da tela)
// Dois toques seguidos enquanto o celular pede permissão recebem o mesmo pedido (não abrem dois microfones).
// Quem chama confere, depois do await, se a tela ainda está aberta (veja microfoneParaTela).
let abrindo = null;
export const microfoneAberto = () => !!microfone;
export function abrirMicrofone() {
  if (microfone) return Promise.resolve(microfone);
  abrindo ||= (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    // passa-alta em 70 Hz: corta o ronco de ventilador/ar-condicionado sem tocar na 6ª corda (Mi, 82 Hz)
    const fonte = ctx.createBiquadFilter();
    fonte.type = "highpass"; fonte.frequency.value = 70; fonte.Q.value = 0.7;
    ctx.createMediaStreamSource(stream).connect(fonte);
    microfone = { stream, ctx, fonte, conferidor: criarConferidor(ctx, fonte), timer: null };
    // tela acesa enquanto escuta (o treino dura 60 s sem tocar na tela; apagando, o microfone seria desligado)
    const m = microfone;
    navigator.wakeLock?.request('screen').then(t => { if (microfone === m) m.trava = t; else t.release(); }).catch(() => {});
    return microfone;
  })().finally(() => { abrindo = null; });
  return abrindo;
}
// Abre o microfone para um elemento da tela; se a pessoa saiu da tela enquanto o celular pedia permissão, fecha e devolve null
export async function microfoneParaTela(el) {
  const mic = await abrirMicrofone();
  if (!el.isConnected) { pararAprender(); return null; }
  if (mic.ctx.state === 'suspended') await mic.ctx.resume();
  return mic;
}
// Escuta até 20 s: a cada batida avalia corda por corda contra a forma do desenho; se algo estiver errado, diz qual
// corda e continua ouvindo (a pessoa corrige e toca de novo)
async function testarAcorde(alvo, saida, aoAcertar) {
  saida.innerHTML = '<span class="suave">Abrindo o microfone…</span>';
  let mic;
  try { mic = await microfoneParaTela(saida); } catch { saida.innerHTML = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
  if (!mic) return;
  clearInterval(mic.timer);
  mic.conferidor.zerar();
  const trastes = formaViolao(alvo).trastes;
  let inicio = Date.now(), silencio = 0, ultimo = null;
  saida.innerHTML = `<div>Toque o <b>${esc(alvo)}</b> agora: uma batida em todas as cordas que tocam, e deixe soar.</div><div class="medidor"><div></div></div><div class="ap-ouvi pequeno"></div>`;
  const barra = saida.querySelector('.medidor div'), ouvi = saida.querySelector('.ap-ouvi');
  mic.timer = setInterval(() => {
    const r = mic.conferidor.ler(trastes);
    barra.style.width = Math.round(r.nivel * 100) + '%';
    if (r.calibrando) { ouvi.textContent = 'Silêncio por 1 segundo: medindo o ruído do ambiente…'; inicio = Date.now(); return; }
    if (ouvi.textContent === 'Silêncio por 1 segundo: medindo o ruído do ambiente…') ouvi.textContent = 'Pode tocar!';
    silencio = r.nivel < 0.3 ? silencio + 1 : 0;
    if (r.pronto) {
      if (r.ok) {
        clearInterval(mic.timer);
        saida.innerHTML = `<b class="ap-ok">Isso! O ${esc(alvo)} saiu certo.</b>`;
        aoAcertar?.();
        return;
      }
      if (!r.inseguro) ultimo = r.problemas;
      ouvi.innerHTML = r.inseguro ? `${esc(r.problema.texto)}.` : `Quase: ${esc(r.problema.texto)}. <b>Corrija e toque de novo.</b>`;
      mic.conferidor.zerar();
      inicio = Date.now();
    }
    if (silencio === 15 && !ultimo) ouvi.textContent = 'Não estou ouvindo o violão: toque mais forte ou mais perto do celular.';
    if (Date.now() - inicio > 20000) {
      clearInterval(mic.timer);
      saida.innerHTML = `<div>${ultimo ? `Ainda não: ${esc(ultimo[0].texto)}.` : 'Não consegui ouvir o acorde.'}</div>
        <ul class="pequeno"><li>Aperte com a <b>ponta</b> dos dedos, logo atrás do traste, com o dedo em pé para não encostar na corda vizinha.</li>
        <li>Toque <b>corda por corda</b>: a que sair abafada (“tuc”) é a que está mal apertada. Compare com o botão <b>Nota por nota</b>.</li>
        <li>Confira se o violão está afinado (lição 2).</li></ul>
        <button class="btn peq" data-testar-de-novo><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Tentar de novo</button>`;
      saida.querySelector('[data-testar-de-novo]').onclick = () => testarAcorde(alvo, saida, aoAcertar);
    }
  }, 100);
}

// ---------- microfone para instrumento de teclas: escuta até acertar (ou 20 s) ----------
export async function testarTeclas(alvo, baixo, saida, aoAcertar) {
  saida.innerHTML = '<span class="suave">Abrindo o microfone…</span>';
  let mic;
  try { mic = await microfoneParaTela(saida); } catch { saida.innerHTML = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
  if (!mic) return;
  clearInterval(mic.timer);
  mic.teclas ||= criarConferidor(mic.ctx, mic.fonte, { julgar: (e, a) => avaliarNotas(e, a.pcs, a.baixo) });
  mic.teclas.zerar();
  const pedido = { pcs: pcsDe(alvo), baixo };
  let inicio = Date.now(), ultimo = null;
  saida.innerHTML = `<div>Toque o <b>${esc(alvo)}</b> no seu instrumento, as notas juntas, e segure.</div><div class="medidor"><div></div></div><div class="ap-ouvi pequeno"></div>`;
  const barra = saida.querySelector('.medidor div'), ouvi = saida.querySelector('.ap-ouvi');
  mic.timer = setInterval(() => {
    if (!saida.isConnected) return pararAprender();
    const r = mic.teclas.ler(pedido);
    barra.style.width = Math.round(r.nivel * 100) + '%';
    if (r.calibrando) { ouvi.textContent = 'Silêncio por 1 segundo: medindo o ruído do ambiente…'; inicio = Date.now(); return; }
    if (ouvi.textContent.startsWith('Silêncio')) ouvi.textContent = 'Pode tocar!';
    if (r.pronto) {
      if (r.ok) { clearInterval(mic.timer); saida.innerHTML = `<b class="ap-ok">Isso! O ${esc(alvo)} saiu certo.</b>`; aoAcertar?.(); return; }
      ultimo = r.problema.texto;
      ouvi.innerHTML = `Quase: ${esc(ultimo)}. <b>Solte e toque de novo.</b>`;
      mic.teclas.zerar();
      inicio = Date.now();
    }
    if (Date.now() - inicio > 20000) {
      clearInterval(mic.timer);
      saida.innerHTML = `<div>${ultimo ? `Ainda não: ${esc(ultimo)}.` : 'Não consegui ouvir o acorde.'} Chegue o celular perto do alto-falante e toque o botão de novo.</div>`;
    }
  }, 100);
}

// ---------- telas ----------
export function telaAprender(tela, id = null) {
  pararAprender();
  const p = progresso();
  // flauta e violino têm telas próprias: '#/aprender/flauta', '…/violino:corda-la'; sem rota, volta ao último usado
  const [inst, ...resto] = (id || p.ultimo || '').split(':');
  if (MELODICOS[inst]) return telaMelodico(tela, inst, resto.join(':') || null, {
    abas: ativa => subAbas(ativa || 'aprender'), seletor, seletorTreino, microfone: el => microfoneParaTela(el).catch(() => null),
  });
  if (CURSOS[id] && p.ultimo) { delete p.ultimo; salvarPrefs(); }
  if (id === 'musica' || id?.startsWith('musica:')) return telaAprenderMusica(tela, id === 'musica' ? null : decodeURIComponent(id.slice(7)), {
    curso: () => (CURSOS[progresso().curso] ? progresso().curso : 'violao'),
    trocarCurso: c => { progresso().curso = c; salvarPrefs(); },
    abas: () => subAbas('aprender'),
    testarViolao: (nome, saida, ok) => { pararLevada(); testarAcorde(nome, saida, ok); },
    testarTeclas: (nome, baixo, saida, ok) => { pararLevada(); testarTeclas(nome, baixo, saida, ok); },
    pararTudo: pararAprender,
  });
  if (id === 'partitura' || id?.startsWith('partitura:')) return telaPartitura(tela, id.slice(10), {
    curso: () => (CURSOS[progresso().curso] ? progresso().curso : 'violao'),
    trocarCurso: c => { progresso().curso = c; salvarPrefs(); },
    abas: () => subAbas('aprender'),
    exercicio: montarExercicio,
    microfone: el => microfoneParaTela(el).catch(() => null),
    pararTudo: pararAprender,
  });
  if (id?.startsWith('tocar:')) return telaTocarJunto(tela, decodeURIComponent(id.slice(6)), {
    curso: () => (CURSOS[progresso().curso] ? progresso().curso : 'violao'),
    abas: () => subAbas('aprender'),
    microfone: el => microfoneParaTela(el).catch(() => null),
  });
  if (id === 'progresso') return telaProgresso(tela, {
    abas: () => subAbas('aprender'), cursos: { violao: CURSOS.violao.licoes, teclado: CURSOS.teclado.licoes },
    partitura: AULAS_PARTITURA, treinos: [...TREINOS, ...TREINOS_EXTRA, ...TREINOS_MELODICOS],
    outros: Object.entries(MELODICOS).map(([inst, c]) => ({ nome: c.nome, href: `#/aprender/${inst}`, total: LICOES_MELODICAS[inst].length,
      feitas: LICOES_MELODICAS[inst].filter(l => feita(c.pre + l.id)).length })),
  });
  if (id === 'metas') return telaMetas(tela, { abas: () => subAbas('aprender') });
  if (id === 'metronomo') return telaMetronomo(tela, { abas: () => subAbas('aprender') });
  if (id?.startsWith('missa:')) return telaEstudarMissa(tela, decodeURIComponent(id.slice(6)), { abas: () => subAbas('aprender') });
  if (CURSOS[id]) { if (p.curso !== id) { p.curso = id; salvarPrefs(); } return telaLista(tela, id); }
  const curso = Object.keys(CURSOS).find(c => CURSOS[c].licoes.some(l => l.id === id));
  if (!curso) return telaLista(tela, CURSOS[p.curso] ? p.curso : 'violao');
  if (p.curso !== curso) { p.curso = curso; salvarPrefs(); }
  const licoes = CURSOS[curso].licoes;
  const licao = licoes.find(l => l.id === id), n = licoes.indexOf(licao), prox = licoes[n + 1];
  tela.innerHTML = `${subAbas('aprender')}
    <p class="pequeno"><a href="#/aprender/${curso}">← Lições de ${CURSOS[curso].nome.toLowerCase()}</a></p>
    <span class="ap-etiqueta ${licao.tipo}">${ETIQUETA[licao.tipo]}</span>
    <h1>${n + 1}. ${esc(licao.titulo)}</h1>
    <div class="aprender">${CONTEUDO[licao.id]()}</div>
    <div class="barra ap-fim">
      <button class="btn ${feita(licao.id) ? '' : 'primario'}" id="ap-feita">${feita(licao.id) ? 'Lição feita' : 'Marcar como feita'}</button>
      ${prox ? `<a class="btn" href="#/aprender/${prox.id}">Próxima: ${esc(prox.titulo)}</a>` : '<a class="btn primario" href="#/treino">Ir para o Treino →</a>'}
    </div>`;
  const marcarBotao = () => { const b = tela.querySelector('#ap-feita'); b.textContent = feita(licao.id) ? 'Lição feita' : 'Marcar como feita'; b.classList.toggle('primario', !feita(licao.id)); };
  const marcarFeita = () => { marcar(licao.id); marcarBotao(); };
  tela.querySelector('#ap-feita').onclick = () => { marcar(licao.id, !feita(licao.id)); marcarBotao(); };
  tela.querySelectorAll('[data-som]').forEach(b => b.onclick = () => { pararLevada(); tocarAcorde(b.dataset.som.split(',').map(Number), b.dataset.inst, b.dataset.modo || 'junto'); });
  const ex = tela.querySelector('[data-exercicio]');
  if (ex) montarExercicio(ex, GERADORES[licao.id], marcarFeita);
  if (licao.id === 'primeiros-acordes') ligarPrimeiros(tela, marcarBotao);
  if (licao.id !== 'primeiros-acordes') ligarTestes(tela);
  if (curso === 'violao') { ligarLevadas(tela, { ...levadasViolao(), ...levadasViolaoAv() }); ligarViolaoAv(tela, licao.id, marcarFeita); }
  else {
    ligarLevadas(tela, { ...levadasTeclado(), ...levadasTecladoAv() });
    ligarTeclado(tela, licao.id, marcarFeita, testarTeclas);
    ligarTecladoAv(tela, licao.id, marcarFeita, notas => tocarAcorde(notas, 'teclado'), microfoneParaTela);
  }
}

function telaLista(tela, curso) {
  const { titulo, licoes } = CURSOS[curso];
  const feitas = licoes.filter(l => feita(l.id)).length;
  tela.innerHTML = `${subAbas('aprender')}
    ${seletor(curso)}
    <h1>${titulo}</h1>
    <p>Do zero ao avançado. Cada lição tem desenho, som e exercício. <span class="suave">${feitas} de ${licoes.length} feitas.</span></p>
    ${curso === 'teclado' ? '<p class="pequeno suave">Serve para teclado, piano e órgão. O teclado da tela toca e confere; vale a pena repetir no seu instrumento.</p>' : ''}
    ${cartaoDeMetas()}
    ${cartaoDeHoje(planoDeHoje(estado.prefs, {
      curso, licoes, treinos: [...TREINOS, ...TREINOS_EXTRA].filter(t => DO_CURSO[curso].includes(t.id)),
      nomeDoCanto: k => musica(k)?.nome,
    }))}
    <a class="cartao ap-item ap-ir-musica" href="#/aprender/musica"><span class="ap-n"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg></span><span><b>Aprendendo uma música</b><br><span class="pequeno suave">Escolha um canto e aprenda em 5 passos: os acordes, as trocas, o ritmo e o canto inteiro.</span></span></a>
    <a class="cartao ap-item ap-ir-musica" href="#/aprender/partitura"><span class="ap-n"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg></span><span><b>Ler partitura</b><br><span class="pequeno suave">Curso do zero: notas, figuras, compasso, ritmo e tocar lendo no ${curso === 'violao' ? 'violão' : 'teclado'}.</span></span></a>
    <p class="barra ap-ferramentas"><a class="btn" href="#/aprender/progresso">Meu progresso</a><a class="btn" href="#/aprender/metronomo">Metrônomo</a></p>
    <div class="ap-lista">${licoes.map((l, i) => `${i === 0 || l.nivel !== licoes[i - 1].nivel ? `<h2 class="ap-nivel">${l.nivel || 'Básico'}</h2>` : ''}<a class="cartao ap-item ${feita(l.id) ? 'feita' : ''}" href="#/aprender/${l.id}">
      <span class="ap-n">${feita(l.id) ? '✓' : i + 1}</span><span><span class="ap-etiqueta ${l.tipo}">${ETIQUETA[l.tipo]}</span><br><b>${esc(l.titulo)}</b><br><span class="pequeno suave">${esc(l.resumo)}</span></span></a>`).join('')}</div>
    <a class="cartao ap-item ap-ir-treino" href="#/treino"><span class="ap-n"><svg class="ic" aria-hidden="true"><use href="#i-relogio"/></svg></span><span><b>Treino</b><br><span class="pequeno suave">Depois das lições: treinos com nota (ruim, bom, excelente) que mostram onde você precisa treinar mais.</span></span></a>
    <p class="pequeno suave">O progresso fica salvo neste aparelho (e na sua conta, se você entrou nela em Ajustes).</p>`;
}

const CONTEUDO = {
  ...CONTEUDO_VIOLAO_AV,
  ...CONTEUDO_TECLADO_AV,
  ...CONTEUDO_VIOLAO_2,
  ...CONTEUDO_TECLADO,
  conhecer: () => `
    <section class="cartao"><h2>As partes</h2>${svgCorpoViolao()}
      <p>As <b>tarraxas</b>, na cabeça, esticam ou afrouxam as cordas: é com elas que se afina. A <b>pestana</b> é a peça onde as cordas
      saem da cabeça e começa o braço. No <b>braço</b>, as barrinhas de metal atravessadas são os <b>trastes</b>; o espaço entre dois trastes é a <b>casa</b>.
      A <b>boca</b> é o buraco do corpo, e o <b>cavalete</b> é onde as cordas se prendem embaixo.</p></section>
    <section class="cartao"><h2>As 6 cordas</h2>
      <p>Com o violão no colo, a <b>1ª corda</b> é a mais fina, embaixo, e a <b>6ª</b> é a mais grossa, em cima. Toque para ouvir cada uma solta:</p>
      <div class="ap-cordas">${CORDAS.map(c => `<div class="ap-corda-item">${botaoSom([c.midi], `<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>${c.n}ª`)}<div><b>${c.nome}</b> <span class="suave">(${c.letra})</span>${c.obs ? `<br><span class="pequeno suave">${c.obs}</span>` : ''}</div></div>`).join('')}</div>
      <p class="pequeno suave">Da 6ª à 1ª: Mi, Lá, Ré, Sol, Si, Mi — na cifra, E A D G B E.</p></section>
    <section class="cartao"><h2>As casas</h2>
      <p>Apertar uma corda numa casa encurta o pedaço que vibra, e o som fica mais agudo: <b>cada casa sobe meio tom</b>.
      A 1ª casa é a mais perto da cabeça.</p>
      ${botaoSom([40, 41, 42, 43, 44, 45], '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>6ª corda: solta, 1ª, 2ª, 3ª, 4ª e 5ª casa', 'nota')}
      <p class="pequeno suave">Na 5ª casa, a 6ª corda dá a mesma nota da 5ª corda solta (Lá).</p></section>
    <section class="cartao ap-maos"><h2>Os dedos</h2>
      <div class="ap-leitura">${svgMao()}
      <div><p><b>Mão esquerda</b> (aperta as cordas): <b>1</b> indicador, <b>2</b> médio, <b>3</b> anelar, <b>4</b> mínimo.
      O <b>polegar</b> não tem número: fica atrás do braço, mais ou menos no meio, como apoio.</p>
      <p><b>Mão direita</b> (toca as cordas): na batida, os dedos juntos (ou uma palheta) descem e sobem pelas cordas.
      No dedilhado: <b>p</b> polegar nos bordões (6ª, 5ª e 4ª), <b>i</b> indicador na 3ª, <b>m</b> médio na 2ª e <b>a</b> anelar na 1ª.</p>
      <p class="pequeno suave">Canhoto com violão de canhoto: é tudo espelhado — a mão direita aperta e a esquerda toca; os números dos dedos são os mesmos.</p></div></div></section>
    <section class="cartao"><h2>Como apertar a corda</h2><ul>
      <li>Com a <b>ponta</b> do dedo (unhas da mão esquerda curtas).</li>
      <li><b>Logo atrás do traste</b>, não no meio da casa: precisa de menos força e a corda não “trasteja”.</li>
      <li>Dedo <b>em pé</b>, arqueado, para não encostar na corda vizinha e abafar.</li>
      <li>Força só o bastante para soar limpo. A ponta dos dedos doer nas primeiras semanas é normal: toque um pouco todo dia.</li></ul></section>
    <section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>`,

  afinar: () => `
    <section class="cartao"><h2>Por que afinar</h2>
      <p>Com o violão desafinado, até o acorde certo soa errado — e na missa ele briga com o órgão e com o canto.
      Afine sempre antes de tocar e confira antes da missa começar: a temperatura da igreja muda a afinação.</p></section>
    <section class="cartao"><h2>Com o afinador do app</h2><ol>
      <li>Abra o <a href="#/afinador"><b>Afinador</b></a> e toque em <b>Ligar microfone</b>. Deixe o instrumento em “Violão” e as cordas em “Automático”.</li>
      <li>Toque a <b>6ª corda solta</b> perto do celular e deixe soar. O afinador mostra a nota: deve ser <b>Mi</b>.</li>
      <li>Ponteiro à <b>esquerda</b> (número negativo): o som está <b>baixo</b> → gire a tarraxa para <b>apertar</b>, devagar.
      À <b>direita</b> (positivo): está <b>alto</b> → afrouxe um pouco abaixo da nota e suba de novo até ela.</li>
      <li>No centro, está afinada. Faça o mesmo na 5ª (Lá), 4ª (Ré), 3ª (Sol), 2ª (Si) e 1ª (Mi).</li>
      <li>Dê uma <b>segunda volta</b> nas 6: quando uma corda estica, as outras mudam um pouquinho.</li></ol>
      <p class="pequeno suave">Para que lado girar depende do violão: gire um pouco e veja se o número sobe ou desce. Se o afinador mostrar outra nota
      (Ré em vez de Mi, por exemplo), a corda está muito frouxa: aperte até chegar no Mi. Corda nova desafina muito nos primeiros dias; é normal.</p>
      <a class="btn primario" href="#/afinador">Abrir o afinador</a></section>
    <section class="cartao"><h2>De ouvido</h2>
      <p>Sem afinador, toque o som de referência e gire a tarraxa até a corda soar igual, sem “ondulação”:</p>
      <div class="ap-cordas">${CORDAS.map(c => `<div class="ap-corda-item">${botaoSom([c.midi], `<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>${c.n}ª ${c.nome}`)}</div>`).join('')}</div></section>
    <section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>`,

  'ler-desenho': () => {
    const A = formaViolao('A'), F = formaViolao('F'), Cm = formaViolao('C#m');
    return `
    <section class="cartao"><h2>O desenho é o braço do violão em pé</h2>
      <p>Imagine o violão em pé, de frente para você, com a cabeça para cima. O desenho mostra o começo do braço:</p>
      <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao('A', A)}</div>
      <ul class="ap-simbolos">
        <li>As <b>linhas em pé</b> são as <b>cordas</b>: a da esquerda é a <b>6ª</b> (Mi grave) e a da direita é a <b>1ª</b> (Mi agudo). O nome e o número estão embaixo.</li>
        <li>As <b>linhas deitadas</b> são os <b>trastes</b>; o espaço entre elas é a <b>casa</b>. O número à esquerda é o da casa.</li>
        <li>A <b>linha grossa</b> em cima é o começo do braço (a pestana do violão).</li>
        <li>A <b>bolinha</b> diz onde apertar; o <b>número dentro</b> é o dedo: 1 indicador, 2 médio, 3 anelar, 4 mínimo.</li>
        <li><b>○</b> em cima da corda: ela toca <b>solta</b>, sem apertar.</li>
        <li><b>×</b> em cima da corda: <b>não toque</b> essa corda.</li>
      </ul></div></section>
    <section class="cartao"><h2>Lendo o Lá maior (A), corda por corda</h2>
      <ul>${passoAPasso(A).map(s => `<li>${s}</li>`).join('')}</ul>
      <div class="barra">${botaoSom(notasDaForma(A), '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>Ouvir o A')}${botaoSom(notasDaForma(A), 'Nota por nota', 'nota')}</div></section>
    <section class="cartao"><h2>Pestana: o dedo deitado</h2>
      <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao('F', F)}</div>
      <div><p>A <b>barra comprida</b> é a <b>pestana</b>: o dedo 1 deitado apertando várias cordas na mesma casa. No Fá (F) ele aperta as 6 cordas na 1ª casa,
      e os outros dedos ficam por cima.</p><ul>${passoAPasso(F).map(s => `<li>${s}</li>`).join('')}</ul>
      <p class="pequeno suave">A pestana pede força e treino. Enquanto isso, nas músicas, escolha o nível <b>Simplificado</b> nos acordes do violão: ele usa formas sem pestana.</p></div></div></section>
    <section class="cartao"><h2>Quando o desenho começa mais para cima</h2>
      <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao('C#m', Cm)}</div>
      <div><p>Se <b>não há linha grossa</b> em cima e o primeiro número à esquerda está em <b>negrito</b> (aqui, <b>${Cm.pestana?.casa || 4}</b>), o desenho começa nessa casa:
      a primeira fileira é a ${Cm.pestana?.casa || 4}ª casa do violão, não a 1ª.</p></div></div></section>
    <section class="cartao"><h2>Exercício</h2><div data-exercicio></div></section>`;
  },

  'primeiros-acordes': () => {
    const p = progresso();
    return `
    <section class="cartao"><p>Comece por estes sete, nesta ordem. Para cada um: monte o acorde olhando o desenho, toque <b>Nota por nota</b> no app e compare
    corda por corda com o seu violão; depois toque em <b>Testar</b> e faça a batida — o app escuta e diz se saiu certo.</p>
    <p class="pequeno suave">Dica: monte o acorde, solte a mão, monte de novo, dez vezes. A mão decora o “desenho” e a troca fica rápida.</p>
    <div id="ap-cantos">${resumoCantos(PRIMEIROS.filter(a => p.acordes?.[a.nome]).map(a => a.nome))}</div></section>
    ${PRIMEIROS.map(a => {
      const f = formaViolao(a.nome), notas = notasDaForma(f), ok = p.acordes?.[a.nome];
      return `<section class="cartao ap-acorde ${ok ? 'feito' : ''}">
        <h2>${a.nome} <span class="suave">· ${a.pt}</span> <span class="ap-selo">${ok ? '✓' : ''}</span></h2>
        <div class="ap-leitura"><div class="ap-diag-grande">${svgViolao(a.nome, f)}</div>
        <div><p>${a.dica}</p><ul class="pequeno">${passoAPasso(f).map(s => `<li>${s}</li>`).join('')}</ul>
        <div class="barra">${botaoSom(notas, '<svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>Ouvir')}${botaoSom(notas, 'Nota por nota', 'nota')}<button class="btn primario" data-testar="${a.nome}"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Testar</button></div>
        <div class="ap-teste" aria-live="polite"></div></div></div></section>`;
    }).join('')}`;
  },
};
function resumoCantos(aprendidos) {
  const todos = cantosPossiveis(PRIMEIROS.map(a => a.nome));
  const ja = aprendidos.length >= 2 ? cantosPossiveis(aprendidos) : [];
  const lista = exemplosDeCantos(ja.length ? ja : todos);
  return `<p>Com estes 7 acordes dá para tocar <b>${todos.length} cantos do acervo</b> (mudando o tom pelo app quando precisar, e com 7ª, 9ª… na forma simples)${aprendidos.length >= 2 ? `; com os ${aprendidos.length} que você já tocou, <b>${ja.length}</b>` : ''}.</p>
    ${lista.length ? `<p class="pequeno">${ja.length ? 'Você já consegue' : 'Por exemplo'}: ${lista.map(linkCanto).join(' · ')}</p>` : ''}`;
}
function ligarPrimeiros(tela, marcarBotao) {
  tela.querySelectorAll('[data-testar]').forEach(b => b.onclick = () => {
    const nome = b.dataset.testar, sec = b.closest('.ap-acorde');
    testarAcorde(nome, sec.querySelector('.ap-teste'), () => {
      const p = progresso(); p.acordes ||= {}; p.acordes[nome] = true;
      if (PRIMEIROS.every(a => p.acordes[a.nome])) { p.feitas ||= {}; p.feitas['primeiros-acordes'] = true; registrar('licao:primeiros-acordes', 20, { umaVez: true }); marcarBotao(); }
      salvarPrefs();
      sec.classList.add('feito'); sec.querySelector('.ap-selo').textContent = '✓';
      tela.querySelector('#ap-cantos').innerHTML = resumoCantos(PRIMEIROS.filter(a => p.acordes[a.nome]).map(a => a.nome));
    });
  });
}
// pestana: os mesmos testes pelo microfone dos primeiros acordes
function ligarTestes(tela) {
  tela.querySelectorAll('[data-testar]').forEach(b => b.onclick = () => {
    const nome = b.dataset.testar, sec = b.closest('.ap-acorde');
    pararLevada();
    testarAcorde(nome, sec.querySelector('.ap-teste'), () => {
      const p = progresso(); p.acordes ||= {}; p.acordes[nome] = true; salvarPrefs();
      sec.classList.add('feito'); sec.querySelector('.ap-selo').textContent = '✓';
    });
  });
}
const GERADORES = { ...GERADORES_VIOLAO_AV, ...GERADORES_TECLADO_AV, conhecer: perguntasConhecer, afinar: perguntasAfinar, 'ler-desenho': perguntasLerDesenho, ...GERADORES_VIOLAO_2, ...GERADORES_TECLADO };
