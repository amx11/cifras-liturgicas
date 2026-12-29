// Flauta doce e violino: instrumentos de melodia (uma nota de cada vez). Lições do zero, digitação de cada nota,
// prática no microfone e a melodia dos cantos. Progresso em estado.prefs.aprender.feitas['fl-…' | 'vi-…']
import { estado, salvarPrefs, musica } from './dados.js';
import { esc } from './ui.js';
import { svgFlauta, svgTransversal } from './instrumentos.js';
import { transporTom, normalizar } from './cifra.js';
import { agendar, contextoAudio, pararSom } from './som-acorde.js';
import { desenhar } from './licoes-partitura.js';
import { ouvirNotas, pararEstudo, planoDeHoje, cartaoDeHoje } from './estudo.js';
import { notasDaMelodia } from './melodia-tocar.js';
import { registrar, cartaoDeMetas } from './metas.js';
import { IC_PLAY } from './aprender-comum.js';
import { LICOES_AVANCADAS } from './licoes-melodicas-avancadas.js';

// midi sempre é o SOM; a flauta doce soprano é escrita uma oitava abaixo do que soa
export const MELODICOS = {
  flauta: { nome: 'Flauta doce', titulo: 'Aprender flauta doce', pre: 'fl-', faixa: [72, 86], extensao: [72, 93], escrita: -12, fMax: 2500 },
  transversal: { nome: 'Flauta transversal', titulo: 'Aprender flauta transversal', pre: 'tv-', faixa: [60, 85], extensao: [60, 93], escrita: 0, fMax: 2500, som: 'flauta' },
  violino: { nome: 'Violino', titulo: 'Aprender violino', pre: 'vi-', faixa: [55, 83], extensao: [55, 89], escrita: 0, fMax: 2000 },
};
const NOMES = ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Si♭', 'Si'];
export const nomeDaNota = m => NOMES[m % 12];

// ---------- violino: primeira posição ----------
const CORDAS_V = [[55, 'Sol', 'G'], [62, 'Ré', 'D'], [69, 'Lá', 'A'], [76, 'Mi', 'E']];
const DEDOS_V = ['corda solta', '1º dedo recuado', '1º dedo', '2º dedo junto do 1º', '2º dedo afastado', '3º dedo', '3º dedo avançado', '4º dedo'];
// `mapa`: posição alta pedida pela lição; fora da 1ª posição, usa a da lição que ensina a nota
export function lugarNoViolino(m, mapa) {
  if (mapa?.[m]) return mapa[m];
  if (m < 55 || m > 83) return LICOES_AVANCADAS.violino.find(l => l.mapa?.[m])?.mapa[m] || null;
  const c = m >= 76 ? 3 : m >= 69 ? 2 : m >= 62 ? 1 : 0, casa = m - CORDAS_V[c][0];
  return { corda: c, casa, nome: CORDAS_V[c][1], dedo: DEDOS_V[casa] };
}
export function svgViolino(m, mapa) {
  const l = lugarNoViolino(m, mapa);
  if (!l) return '';
  const passo = Math.min(12, 84 / Math.max(l.casa, 1)), x = c => 14 + c * 16, y = casa => 26 + (casa - 0.5) * passo;
  const cordas = CORDAS_V.map((c, i) => `<line x1="${x(i)}" y1="24" x2="${x(i)}" y2="112" class="pt-linha"/><text x="${x(i)}" y="11" text-anchor="middle" class="vl-rot">${c[2]}</text>`).join('');
  const marca = l.casa ? `<circle cx="${x(l.corda)}" cy="${y(l.casa)}" r="6" class="pt-nota"/>` : `<circle cx="${x(l.corda)}" cy="18" r="4.5" class="vl-solta"/>`;
  return `<svg viewBox="0 0 76 116" class="diag violino" role="img" aria-label="Violino: corda ${l.nome}, ${l.dedo}">${cordas}<rect x="10" y="23" width="56" height="3" class="pt-nota"/>${marca}</svg>`;
}
const germanica = () => !!estado.prefs.aprender?.germanica;
const digitacao = (inst, m, mapa) => (inst === 'flauta' ? svgFlauta(m, germanica()) : inst === 'transversal' ? svgTransversal(m) : svgViolino(m, mapa));
const somDe = inst => MELODICOS[inst].som || inst;
const onde = (inst, m, mapa) => { if (inst !== 'violino') return ''; const l = lugarNoViolino(m, mapa); return l ? `corda ${l.nome}, ${l.dedo}` : ''; };

// ---------- lições ----------
// notas = as que a lição ensina (mostradas com o desenho); frase = o que praticar
export const LICOES_MELODICAS = {
  flauta: [
    { id: 'conhecer', titulo: 'Conhecendo a flauta', resumo: 'As partes, como segurar e a posição das mãos.',
      texto: `<p>A flauta doce soprano tem três partes: a <b>cabeça</b>, com o bocal; o <b>corpo</b>, com os furos; e o <b>pé</b>, com os dois furinhos de baixo.</p>
      <p>A <b>mão esquerda fica em cima</b>: polegar no furo de trás e três dedos nos primeiros furos. A <b>mão direita fica embaixo</b>: o polegar apoia atrás, sem tapar nada, e quatro dedos vão nos outros furos.</p>
      <p>Tape com a <b>polpa</b> do dedo, não com a ponta, sem apertar demais. No desenho, bolinha cheia é furo tapado; a de fora, à esquerda, é o polegar.</p>
      <p class="pequeno suave">Há duas digitações. Veja a letra atrás, perto do furo do polegar: <b>B</b> é barroca, <b>G</b> é germânica. Escolha a sua nos botões no começo do curso.</p>` },
    { id: 'soprar', titulo: 'Soprar e articular', resumo: 'O sopro suave e a língua dizendo “tu”. Primeira nota: Si.',
      texto: `<p>Apoie o bico no lábio de baixo, <b>sem morder</b>. Sopre <b>suave e contínuo</b>. Forte demais, a nota apita.</p>
      <p>Comece cada nota com a língua atrás dos dentes, dizendo <b>“tu”</b>. É a língua que separa uma nota da outra, não o sopro parando.</p>
      <p>Seu primeiro Si: polegar atrás e só o primeiro dedo.</p>`, notas: [83], frase: [83, 83, 83, 83] },
    { id: 'si-la-sol', titulo: 'Mão esquerda: Si, Lá e Sol', resumo: 'As três primeiras notas.',
      texto: '<p>A cada nota, mais um dedo desce. Levante e abaixe os dedos pouco, sem afastá-los muito dos furos.</p>', notas: [83, 81, 79], frase: [83, 81, 79, 81, 83, 83, 83, 81, 81, 81, 83, 81, 79] },
    { id: 'do-re', titulo: 'Dó e Ré agudos', resumo: 'Só o dedo do meio e o polegar.',
      texto: '<p>No Dó, o polegar fica e o <b>segundo</b> dedo tapa. No Ré, o polegar sai. Segure a flauta firme com o polegar direito para ela não balançar.</p>', notas: [84, 86], frase: [79, 81, 83, 84, 86, 84, 83, 81, 79] },
    { id: 'mi-re', titulo: 'Mão direita: Fá, Mi e Ré', resumo: 'Sopre mais de leve nas notas graves.',
      texto: '<p>Quanto mais furos tapados, <b>mais leve</b> o sopro. Se a nota falhar, quase sempre é um furo mal tapado. No Fá, a barroca levanta o quinto dedo e usa o sexto e o sétimo; a germânica tapa só até o quarto furo.</p>', notas: [77, 76, 74], frase: [79, 77, 76, 74, 76, 77, 79] },
    { id: 'do-grave', titulo: 'O Dó grave', resumo: 'Todos os furos tapados.',
      texto: '<p>É a nota mais difícil do começo: os oito furos bem vedados e um sopro muito leve, dizendo “du” em vez de “tu”.</p>', notas: [72], frase: [72, 74, 76, 77, 79, 77, 76, 74, 72] },
    { id: 'sustenidos', titulo: 'Fá♯ e Si♭', resumo: 'As duas alterações mais usadas nos cantos.',
      texto: '<p>Com essas duas notas já dá para tocar em Sol maior e em Fá maior.</p>', notas: [78, 82], frase: [79, 81, 83, 84, 86, 79, 78, 79, 81, 82, 81, 79] },
  ],
  transversal: [
    { id: 'conhecer', titulo: 'Conhecendo a flauta transversal', resumo: 'As três partes, como segurar e como ler o desenho.',
      texto: `<p>Três partes: a <b>cabeça</b>, com o porta-lábio; o <b>corpo</b>, com as chaves; e o <b>pé</b>. Monte girando de leve, sem apertar as chaves.</p>
      <p>A flauta fica de lado, para a <b>direita</b>. A <b>mão esquerda</b> fica perto da cabeça e a <b>mão direita</b>, mais longe. Ela se apoia na base do indicador esquerdo, no polegar direito e no queixo.</p>
      <p>No desenho, de cima para baixo: a bolinha de fora é o polegar esquerdo; depois três dedos da esquerda; o quadradinho é o mindinho esquerdo (Sol♯); três dedos da direita; o quadradinho do mindinho direito (Mi♭) e as chaves do pé. Cheio é apertado.</p>` },
    { id: 'soprar', titulo: 'A embocadura', resumo: 'Tirar o som, primeiro só com a cabeça. Primeira nota: Si.',
      texto: `<p>Comece <b>só com a cabeça</b> da flauta. Apoie o porta-lábio abaixo do lábio de baixo e sopre <b>por cima do furo</b>, como numa garrafa, dizendo <b>“tu”</b>. O ar não entra todo: metade bate na borda.</p>
      <p>Gire a flauta um pouco para dentro e para fora até o som ficar limpo. Tontura no começo é normal: pare e respire.</p>`, notas: [71], frase: [71, 71, 71, 71] },
    { id: 'si-la-sol', titulo: 'Mão esquerda: Si, Lá e Sol', resumo: 'As três primeiras notas.',
      texto: '<p>Deixe o mindinho direito na chave de Mi♭: ele ajuda a segurar e entra em quase todas as notas.</p>', notas: [71, 69, 67], frase: [71, 69, 67, 69, 71, 71, 71, 69, 69, 69, 71, 69, 67] },
    { id: 'mao-direita', titulo: 'Mão direita: Fá, Mi e Ré', resumo: 'Os graves, com ar quente e calmo.',
      texto: '<p>Aperte as chaves de leve e todas juntas. No <b>Ré</b>, o mindinho direito sai do Mi♭.</p>', notas: [65, 64, 62], frase: [67, 65, 64, 62, 64, 65, 67] },
    { id: 'do-sib', titulo: 'Dó central, Si♭ e Fá♯', resumo: 'O pé da flauta e duas alterações.',
      texto: '<p>O <b>Dó grave</b> usa a chave do pé e pede os lábios relaxados e o ar lento.</p>', notas: [60, 70, 66], frase: [60, 62, 64, 65, 67, 69, 70, 69, 67, 66, 67] },
    { id: 'segunda-oitava', titulo: 'A segunda oitava', resumo: 'Dó, Ré e as notas que repetem a posição de baixo.',
      texto: '<p>No <b>Ré</b> de cima o indicador esquerdo levanta. Do Mi para cima a posição é a mesma do grave: o que muda é o ar, <b>mais rápido</b>, com os lábios mais fechados. Não sopre com força.</p>', notas: [72, 74, 76, 79], frase: [67, 69, 71, 72, 74, 76, 77, 79, 77, 76, 74, 72, 71] },
  ],
  violino: [
    { id: 'conhecer', titulo: 'Conhecendo o violino', resumo: 'As partes, como segurar o violino e o arco.',
      texto: `<p>Do alto para baixo: <b>voluta</b>, <b>cravelhas</b> (afinam), <b>braço</b> com o espelho, <b>corpo</b>, <b>cavalete</b> e <b>queixeira</b>. As 4 cordas, da grave para a aguda: <b>Sol, Ré, Lá, Mi</b>.</p>
      <p>O violino apoia no <b>ombro esquerdo</b>, preso de leve pelo queixo: ele fica em pé sem a mão segurar. A mão esquerda fica livre, com o polegar solto ao lado do braço.</p>
      <p><b>Arco:</b> polegar curvado junto ao talão, os outros dedos apoiados por cima, mindinho na ponta, redondo. Nada de mão dura.</p>` },
    { id: 'arco', titulo: 'O arco e as cordas soltas', resumo: 'Puxar o som: peso, velocidade e lugar.',
      texto: `<p>Passe o arco <b>no meio, entre o cavalete e o espelho</b>, sempre em linha reta, paralelo ao cavalete. Há o arco para baixo (do talão à ponta) e o arco para cima.</p>
      <p>O som vem do <b>peso do braço</b>, não de força. Arranhou: menos peso ou mais velocidade. Chiou: um pouco mais de peso.</p>
      <p>Antes de tocar, <a href="#/afinador">afine no afinador</a>, escolhendo <b>Violino</b>.</p>`, notas: [55, 62, 69, 76], frase: [69, 69, 62, 62, 76, 76, 55, 55] },
    { id: 'corda-la', titulo: 'Corda Lá: 1º, 2º e 3º dedos', resumo: 'Lá, Si, Dó♯ e Ré.',
      texto: '<p>Aperte com a ponta do dedo, curvado. Deixe os dedos anteriores apoiados quando colocar o próximo.</p>', notas: [69, 71, 73, 74], frase: [69, 71, 73, 74, 73, 71, 69] },
    { id: 'corda-re', titulo: 'Corda Ré', resumo: 'Ré, Mi, Fá♯ e Sol, com o mesmo desenho da corda Lá.',
      texto: '<p>Os dedos ficam nos mesmos lugares; só muda a corda. Incline o arco para alcançar a corda Ré sem encostar na vizinha.</p>', notas: [62, 64, 66, 67], frase: [62, 64, 66, 67, 69, 71, 73, 74, 73, 71, 69, 67, 66, 64, 62] },
    { id: 'corda-mi', titulo: 'Corda Mi e o 4º dedo', resumo: 'Mi, Fá♯, Sol♯, Lá e o Si com o mindinho.',
      texto: '<p>A corda Mi é fina e pede arco leve. O 4º dedo alcança o Si; leve o cotovelo esquerdo um pouco para dentro.</p>', notas: [76, 78, 80, 81, 83], frase: [76, 78, 80, 81, 83, 81, 80, 78, 76] },
    { id: 'corda-sol', titulo: 'Corda Sol', resumo: 'Sol, Lá, Si e Dó♯, os graves.',
      texto: '<p>A corda mais grossa pede um pouco mais de peso e arco mais devagar. O cotovelo esquerdo vem mais para dentro.</p>', notas: [55, 57, 59, 61], frase: [55, 57, 59, 61, 62, 61, 59, 57, 55] },
    { id: '2o-dedo', titulo: 'O 2º dedo junto: Dó, Fá e Sol naturais', resumo: 'O mesmo dedo em dois lugares.',
      texto: '<p>Encostado no 1º, o 2º dedo dá a nota meio tom abaixo. É o que permite tocar em Dó e em Sol maior.</p>', notas: [72, 65, 79], frase: [62, 64, 65, 67, 69, 71, 72, 74, 72, 71, 69, 67, 65, 64, 62] },
    { id: 'escalas', titulo: 'Escalas de Ré e de Sol', resumo: 'Juntando as cordas. Atenção à afinação.',
      texto: '<p>O violino não tem trastes: a afinação é o ouvido e a posição da mão. Toque devagar, e confira cada nota no microfone.</p>', frase: [62, 64, 66, 67, 69, 71, 73, 74, 55, 57, 59, 60, 62, 64, 66, 67] },
  ],
};

for (const [inst, licoes] of Object.entries(LICOES_AVANCADAS)) LICOES_MELODICAS[inst].push(...licoes);

// ---------- encaixar a melodia na faixa do instrumento ----------
// prefere só mudar de oitava (o tom continua o mesmo); se não couber, o menor deslocamento que caiba
export function ajustarFaixa(midis, [lo, hi]) {
  const fora = s => midis.filter(m => m + s < lo || m + s > hi).length;
  const resto = s => ((s % 12) + 12) % 12;
  const distTom = s => Math.min(resto(s), 12 - resto(s));
  const s = Array.from({ length: 49 }, (_, i) => i - 24).sort((a, b) => fora(a) - fora(b) || distTom(a) - distTom(b) || Math.abs(a) - Math.abs(b))[0];
  const dobrar = m => { while (m > hi) m -= 12; while (m < lo) m += 12; return m; };
  const tom = resto(s) > 6 ? resto(s) - 12 : resto(s);
  return { midis: midis.map(m => dobrar(m + s)), tom };
}

// ---------- treino e plano do dia ----------
export const TREINOS_MELODICOS = Object.entries(MELODICOS).flatMap(([inst, c]) => [
  { id: `${c.pre}ler`, inst, modo: 'ler', titulo: `Ler e tocar (${c.nome.toLowerCase()})`, resumo: 'A nota aparece na pauta: toque sem ver o nome.' },
  { id: `${c.pre}ouvido`, inst, modo: 'ouvido', titulo: `Tocar de ouvido (${c.nome.toLowerCase()})`, resumo: 'O app toca uma nota: ache no instrumento.' },
].map(t => ({ ...t, href: `#/aprender/${inst}:treino` })));

// as notas já ensinadas: as das lições até a primeira ainda não feita
export function notasDoTreino(inst, feitas = {}) {
  const set = new Set();
  for (const l of LICOES_MELODICAS[inst]) {
    (l.notas || []).forEach(m => set.add(m));
    if (!feitas[MELODICOS[inst].pre + l.id] && set.size >= 3) break;
  }
  return [...set];
}
const sessoesDe = id => { const t = (estado.prefs.treino ||= { itens: {}, sessoes: {} }); return ((t.sessoes ||= {})[id] ||= []); };

function hoje(inst) {
  const cfg = MELODICOS[inst], p = estado.prefs.aprender;
  const licoes = LICOES_MELODICAS[inst].map(l => ({ id: `${inst}:${l.id}`, titulo: l.titulo }));
  const feitas = Object.fromEntries(LICOES_MELODICAS[inst].filter(l => p.feitas?.[cfg.pre + l.id]).map(l => [`${inst}:${l.id}`, true]));
  return cartaoDeHoje(planoDeHoje({ aprender: { feitas, ultimaLicao: p.ultimaLicao }, treino: estado.prefs.treino }, {
    curso: inst, licoes, treinos: TREINOS_MELODICOS.filter(t => t.inst === inst), nomeDoCanto: () => null,
    cantoFixo: { titulo: 'Canto', resumo: 'Tocar a melodia de um canto.', href: `#/aprender/${inst}:musica` },
  }));
}

function treinar(box, inst, modo, api) {
  const cfg = MELODICOS[inst], id = cfg.pre + modo, TOTAL = 10;
  const pool = notasDoTreino(inst, estado.prefs.aprender.feitas);
  const fila = [];
  while (fila.length < TOTAL) { const m = pool[Math.floor(Math.random() * pool.length)]; if (m !== fila.at(-1)) fila.push(m); }
  let i = 0, acertos = 0, errou = false, ouvindo = null;
  box.innerHTML = `<div data-pede></div><div class="ml-agora" data-dica></div>
    <p class="barra"><button type="button" class="btn primario" data-comecar><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Começar</button>
      <button type="button" class="btn" data-repetir hidden>Ouvir de novo</button><button type="button" class="btn" data-ver hidden>Ver a posição</button><button type="button" class="btn" data-pular hidden>Pular</button></p>
    <p class="ap-retorno" data-saida aria-live="polite">São ${TOTAL} notas. Vale ponto quem acerta de primeira.</p>`;
  const $ = s => box.querySelector(s);
  const tocar = () => { pararSom(); agendar([fila[i]], somDe(inst), contextoAudio().currentTime + 0.05, { dur: 0.8 }); };
  const botoes = sim => { ['[data-ver]', '[data-pular]'].forEach(s => { $(s).hidden = !sim; }); $('[data-repetir]').hidden = !sim || modo !== 'ouvido'; $('[data-comecar]').hidden = sim; };
  // no treino de ouvido o microfone só volta a contar depois que a nota do app para de soar
  let surdoAte = 0;
  const mostrar = () => {
    errou = false;
    $('[data-dica]').innerHTML = '';
    $('[data-pede]').innerHTML = `${modo === 'ler' ? desenhar([naPauta(inst, fila[i])]) : ''}<p class="pequeno">${i + 1} de ${TOTAL}</p>`;
    if (modo === 'ouvido') { surdoAte = Date.now() + 1300; tocar(); }
  };
  const proxima = certo => {
    if (certo && !errou) acertos++;
    if (++i < TOTAL) return mostrar();
    ouvindo?.(); ouvindo = null;
    const nota = Math.round(100 * acertos / TOTAL), s = sessoesDe(id);
    s.push({ d: Date.now(), n: nota }); if (s.length > 20) s.shift();
    salvarPrefs();
    registrar(`treino:${id}`, nota >= 85 ? 15 : 10, { excelente: nota >= 85 });
    botoes(false); i = 0; acertos = 0;
    fila.sort(() => Math.random() - 0.5);
    $('[data-pede]').innerHTML = ''; $('[data-dica]').innerHTML = '';
    $('[data-comecar]').lastChild.textContent = 'Treinar de novo';
    $('[data-saida]').textContent = `Nota ${nota}. ${nota >= 85 ? 'Excelente!' : nota >= 50 ? 'Bom, continue.' : 'Vale repetir a lição e tentar de novo.'}`;
  };
  $('[data-comecar]').onclick = async () => {
    pararMelodicos();
    const mic = await api.microfone(box);
    if (!mic) { $('[data-saida]').textContent = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
    botoes(true);
    $('[data-saida]').textContent = 'Ouvindo…';
    mostrar();
    ouvindo = ouvirNotas(mic, m => {
      if (Date.now() < surdoAte) return;
      if (m === fila[i]) { $('[data-saida]').textContent = 'Certo!'; return proxima(true); }
      errou = true;
      $('[data-saida]').textContent = `Saiu ${nomeDaNota(m)}. Tente de novo.`;
    }, () => box.isConnected, { fMax: cfg.fMax });
  };
  $('[data-repetir]').onclick = () => { surdoAte = Date.now() + 1300; tocar(); };
  $('[data-ver]').onclick = () => { errou = true; $('[data-dica]').innerHTML = `${digitacao(inst, fila[i])}<b class="ml-nome">${nomeDaNota(fila[i])}</b>`; };
  $('[data-pular]').onclick = () => proxima(false);
}

// ---------- praticar uma sequência de notas ----------
let tocando = [];
export function pararMelodicos() { tocando.forEach(clearTimeout); tocando = []; pararEstudo(); pararSom(); }

const alteracao = e => ([1, 3, 6, 8, 10].includes(e % 12) ? { ac: e % 12 === 3 || e % 12 === 10 ? 'b' : '#' } : {});
const naPauta = (inst, m) => { const e = m + MELODICOS[inst].escrita; return { m: e, d: 1, ...alteracao(e) }; };

function praticar(box, inst, notas, api, aoTerminar, mapa) {
  const cfg = MELODICOS[inst];
  let i = 0, ouvindo = null, erros = 0, pulou = false;
  box.innerHTML = `<div data-pauta></div><div class="ml-agora" data-agora></div>
    <p class="barra"><button type="button" class="btn" data-ouvir>${IC_PLAY}Ouvir</button>
      <button type="button" class="btn primario" data-mic><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg><span>Tocar e conferir</span></button>
      <button type="button" class="btn" data-pular>Próxima nota</button><button type="button" class="btn" data-inicio>Do começo</button></p>
    <p class="ap-retorno" data-saida aria-live="polite"></p>`;
  const $ = s => box.querySelector(s);
  const mostrar = () => {
    const ini = Math.floor(i / 8) * 8;
    $('[data-pauta]').innerHTML = desenhar(notas.slice(ini, ini + 8).map(m => naPauta(inst, m)));
    const m = notas[i];
    $('[data-agora]').innerHTML = `${digitacao(inst, m, mapa)}<div><b class="ml-nome">${nomeDaNota(m)}</b><br><span class="pequeno suave">${onde(inst, m, mapa)}</span><br><span class="pequeno">Nota ${i + 1} de ${notas.length}</span></div>`;
  };
  const calar = () => { ouvindo?.(); ouvindo = null; $('[data-mic] span').textContent = 'Tocar e conferir'; };
  const avancar = () => {
    if (++i < notas.length) return mostrar();
    const bom = !pulou;
    $('[data-saida]').textContent = erros ? `Fim, com ${erros} ${erros === 1 ? 'nota errada' : 'notas erradas'} no caminho.` : 'Fim!';
    calar(); i = 0; erros = 0; pulou = false; mostrar();
    if (bom) aoTerminar?.();
  };
  $('[data-ouvir]').onclick = () => {
    pararMelodicos(); calar();
    const ctx = contextoAudio(), passo = 0.55, de = i;
    notas.slice(de).forEach((m, k) => {
      agendar([m], somDe(inst), ctx.currentTime + 0.1 + k * passo, { dur: passo * 0.8 });
      tocando.push(setTimeout(() => { if (box.isConnected) { i = de + k; mostrar(); } }, 100 + k * passo * 1000));
    });
    tocando.push(setTimeout(() => { if (box.isConnected) { i = de; mostrar(); } }, 600 + (notas.length - de) * passo * 1000));
  };
  $('[data-mic]').onclick = async () => {
    if (ouvindo) { calar(); $('[data-saida]').textContent = ''; return; }
    pararMelodicos();
    const mic = await api.microfone(box);
    if (!mic) { $('[data-saida]').textContent = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
    $('[data-mic] span').textContent = 'Parar de ouvir';
    $('[data-saida]').textContent = 'Ouvindo: toque uma nota de cada vez, separando bem as repetidas.';
    ouvindo = ouvirNotas(mic, m => {
      if (m === notas[i]) { $('[data-saida]').textContent = 'Certo!'; return avancar(); }
      erros++;
      $('[data-saida]').textContent = m % 12 === notas[i] % 12 ? 'A nota é essa, mas em outra altura.' : `Saiu ${nomeDaNota(m)}. Toque ${nomeDaNota(notas[i])}.`;
    }, () => box.isConnected, { fMax: cfg.fMax });
  };
  $('[data-pular]').onclick = () => { pulou = true; avancar(); };
  $('[data-inicio]').onclick = () => { i = 0; erros = 0; pulou = false; $('[data-saida]').textContent = ''; mostrar(); };
  mostrar();
}

// ---------- telas ----------
const temMelodia = m => !!(m.musicxml || m.partituraEditor);
async function xmlDoCanto(m) {
  return m.partituraEditor ? (await import('./partitura-modelo.js')).modeloParaMusicXML(m.partituraEditor).xml
    : (await import('./partitura-viva.js')).textoMusicXML(m.musicxml);
}
const cartoesDeNota = (inst, notas, mapa) => `<div class="ml-notas">${notas.map(m => `<button type="button" class="ap-mini" data-nota="${m}" aria-label="Ouvir ${nomeDaNota(m)}">${desenhar([naPauta(inst, m)])}${digitacao(inst, m, mapa)}<b>${nomeDaNota(m)}</b><br><span class="pequeno suave">${onde(inst, m, mapa)}</span></button>`).join('')}</div>`;

const botoesDigitacao = () => `<div class="ap-cursos ml-digitacao" role="group" aria-label="Digitação da flauta doce">${[[false, 'Barroca (B)'], [true, 'Germânica (G)']].map(([g, n]) => `<button type="button" class="btn peq ${g === germanica() ? 'primario' : ''}" data-germanica="${g ? 1 : ''}" aria-pressed="${g === germanica()}">${n}</button>`).join('')}</div>`;
const ligarDigitacao = (tela, redesenhar) => tela.querySelectorAll('[data-germanica]').forEach(b => b.onclick = () => { estado.prefs.aprender.germanica = !!b.dataset.germanica; salvarPrefs(); redesenhar(); });

// api = { abas(ativa), seletor(inst), seletorTreino(inst), microfone(el) }
export function telaMelodico(tela, inst, resto, api) {
  pararMelodicos();
  const cfg = MELODICOS[inst], licoes = LICOES_MELODICAS[inst], base = `#/aprender/${inst}`;
  const p = (estado.prefs.aprender ||= { feitas: {}, acordes: {} });
  if (p.ultimo !== inst) { p.ultimo = inst; salvarPrefs(); }
  const feita = id => !!p.feitas?.[cfg.pre + id];
  const voltar = `<p class="pequeno"><a href="${base}">← ${cfg.titulo}</a></p>`;
  const escolha = inst === 'flauta' ? botoesDigitacao() : '';
  const redesenhar = () => telaMelodico(tela, inst, resto, api);

  if (resto === 'treino') {
    const ts = TREINOS_MELODICOS.filter(t => t.inst === inst);
    tela.innerHTML = `${api.abas('treino')}${api.seletorTreino(inst)}<h1>Treino de ${cfg.nome.toLowerCase()}</h1>${escolha}
      ${ts.map(t => { const s = sessoesDe(t.id); return `<section class="cartao tr-cartao"><h2>${t.titulo.replace(/ \(.*/, '')}</h2><p class="pequeno suave">${t.resumo}</p>
        <p class="pequeno">${s.length ? `Últimas notas: ${s.slice(-5).map(x => x.n).join(' → ')}` : 'Ainda não treinou.'}</p><div data-treino="${t.modo}"></div></section>`; }).join('')}`;
    ligarDigitacao(tela, redesenhar);
    tela.querySelectorAll('[data-treino]').forEach(box => treinar(box, inst, box.dataset.treino, api));
    return;
  }

  if (resto === 'musica') {
    const cantos = estado.musicas.filter(temMelodia).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    tela.innerHTML = `${api.abas()}${voltar}<h1>Melodia de um canto</h1><p>${cantos.length} cantos têm partitura, e o app tira dela as notas.</p>
      <label class="campo"><span>Procurar</span><input type="search" id="ml-busca" placeholder="Nome do canto"></label><div class="ap-lista" id="ml-achados"></div>`;
    const listar = q => {
      const n = normalizar(q), achados = cantos.filter(m => normalizar(m.nome).includes(n));
      tela.querySelector('#ml-achados').innerHTML = achados.slice(0, 30).map(m => `<a class="cartao ap-item" href="${base}:canto:${encodeURIComponent(m.chave)}"><span class="ap-n"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg></span><span><b>${esc(m.nome)}</b></span></a>`).join('')
        + (achados.length > 30 ? `<p class="pequeno suave">Mais ${achados.length - 30}: digite parte do nome.</p>` : achados.length ? '' : '<p class="vazio">Nenhum canto com partitura com esse nome.</p>');
    };
    tela.querySelector('#ml-busca').oninput = e => listar(e.target.value);
    listar('');
    return;
  }

  if (resto?.startsWith('canto:')) {
    const m = musica(resto.slice(6));
    tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="${base}:musica">← Outro canto</a></p><h1>${esc(m?.nome || 'Canto')}</h1><p data-tom class="suave"></p>${escolha}<section class="cartao"><div data-praticar><p>Lendo a partitura…</p></div></section>`;
    const box = tela.querySelector('[data-praticar]');
    ligarDigitacao(tela, redesenhar);
    if (!m || !temMelodia(m)) { box.innerHTML = '<p class="vazio">Este canto não tem partitura.</p>'; return; }
    xmlDoCanto(m).then(xml => {
      if (!box.isConnected) return;
      const originais = notasDaMelodia(xml).map(n => n.midi);
      if (!originais.length) { box.innerHTML = '<p class="vazio">Esta partitura não tem notas.</p>'; return; }
      const { midis, tom } = ajustarFaixa(originais, cfg.faixa);
      const original = m.tomPartitura || m.tom;
      tela.querySelector('[data-tom]').textContent = tom
        ? `Transposta ${Math.abs(tom)} ${Math.abs(tom) === 1 ? 'semitom' : 'semitons'} ${tom > 0 ? 'acima' : 'abaixo'} para caber no instrumento. Quem acompanha precisa usar o mesmo tom${original ? `: ${transporTom(original, tom)}` : ''}.`
        : original ? `No tom da partitura: ${original}.` : 'No tom da partitura.';
      praticar(box, inst, midis, api, () => registrar(`canto:${m.chave}`, 15));
    }).catch(() => { if (box.isConnected) box.innerHTML = '<p class="vazio">Não consegui abrir a partitura. Verifique a internet e tente de novo.</p>'; });
    return;
  }

  const licao = licoes.find(l => l.id === resto);
  if (!licao) {
    tela.innerHTML = `${api.abas()}${api.seletor(inst)}<h1>${cfg.titulo}</h1>
      ${escolha}${cartaoDeMetas()}${hoje(inst)}<p>Do zero, com o desenho de cada nota e o microfone conferindo. <span class="suave">${licoes.filter(l => feita(l.id)).length} de ${licoes.length} feitas.</span></p>
      <a class="cartao ap-item ap-ir-musica" href="${base}:musica"><span class="ap-n"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg></span><span><b>Melodia de um canto</b><br><span class="pequeno suave">Escolha um canto e toque a melodia, nota por nota.</span></span></a>
      <p class="barra ap-ferramentas"><a class="btn" href="${base}:treino">Treino</a><a class="btn" href="#/aprender/progresso">Meu progresso</a><a class="btn" href="#/aprender/metronomo">Metrônomo</a></p>
      <a class="cartao ap-item ap-ir-musica" href="#/aprender/partitura"><span class="ap-n"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg></span><span><b>Ler partitura</b><br><span class="pequeno suave">As aulas de notas, figuras e compasso valem para qualquer instrumento.</span></span></a>
      <div class="ap-lista">${licoes.map((l, i) => `${i === 0 || l.nivel !== licoes[i - 1].nivel ? `<h2 class="ap-nivel">${l.nivel || 'Básico'}</h2>` : ''}<a class="cartao ap-item ${feita(l.id) ? 'feita' : ''}" href="${base}:${l.id}"><span class="ap-n">${feita(l.id) ? '✓' : i + 1}</span><span><b>${l.titulo}</b><br><span class="pequeno suave">${l.resumo}</span></span></a>`).join('')}</div>`;
    ligarDigitacao(tela, redesenhar);
    return;
  }

  const n = licoes.indexOf(licao), prox = licoes[n + 1];
  tela.innerHTML = `${api.abas()}${voltar}<h1>${n + 1}. ${licao.titulo}</h1>${escolha}
    <div class="aprender"><section class="cartao">${licao.texto}</section>
    ${licao.notas ? `<section class="cartao"><h2>As notas</h2><p class="pequeno suave">Toque numa nota para ouvir.</p>${cartoesDeNota(inst, licao.notas, licao.mapa)}</section>` : ''}
    ${licao.frase ? '<section class="cartao"><h2>Pratique</h2><div data-praticar></div></section>' : ''}</div>
    <div class="barra ap-fim"><button class="btn ${feita(licao.id) ? '' : 'primario'}" id="ap-feita">${feita(licao.id) ? 'Lição feita' : 'Marcar como feita'}</button>
    ${prox ? `<a class="btn" href="${base}:${prox.id}">Próxima: ${prox.titulo}</a>` : `<a class="btn primario" href="${base}:musica">Tocar um canto →</a>`}</div>`;
  const botao = tela.querySelector('#ap-feita');
  const marcar = sim => { (p.feitas ||= {})[cfg.pre + licao.id] = sim; if (sim) (p.ultimaLicao ||= {})[inst] = Date.now(); salvarPrefs(); if (sim) registrar(`licao:${cfg.pre}${licao.id}`, 20, { umaVez: true }); botao.textContent = sim ? 'Lição feita' : 'Marcar como feita'; botao.classList.toggle('primario', !sim); };
  botao.onclick = () => marcar(!feita(licao.id));
  tela.querySelectorAll('[data-nota]').forEach(b => b.onclick = () => { pararMelodicos(); agendar([+b.dataset.nota], somDe(inst), contextoAudio().currentTime + 0.05, { dur: 1 }); });
  ligarDigitacao(tela, redesenhar);
  const box = tela.querySelector('[data-praticar]');
  if (box) praticar(box, inst, licao.frase, api, () => marcar(true), licao.mapa);
}
