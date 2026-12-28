// Montagem de missas: roteiro de cantos por parte da missa, troca de cantos e de tom
import { estado, musica, buscar, buscarFavoritas, versoes, rotuloVersao, salvarMissas, salvarPrefs, carregarRepertorios, lembrarTom } from './dados.js';
import { deslizarEm } from './deslizar.js';
import { esc, aviso, avisoDesfazer, modal, confirmar, irPara, ORDEM_TEMPOS, COR_TEMPO, nomeTempo, nomeParte, listaAlfabetica, listaFavoritas, itemMusica } from './ui.js';
import { painelCifra, telaEditar } from './app.js';
import { chordproNoTom } from './cifra.js';
import { exportarMissa, itemDaOracao } from './exportar.js';
import { listarFolhetos, folhetoDaData, arquivosDoFolheto, sincronizarFolhetos, removerFolheto, folhetosCompartilhados, QR_ARQUIDIOCESE } from './folheto.js';
import { desenharPDF } from './visualizar-pdf.js';
import { ORACOES, nomeOracao, urlOracao } from './oracoes.js';
import { textoDaOracao, htmlOracao } from './oracoes-texto.js';
import { conta, coordenador } from './nuvem.js';

// Roteiro da missa (Missal Romano, 3ª edição): cada momento é uma parte própria, na ordem da celebração.
// [rótulo, parte, opções] — opcional: pode ficar sem canto; resposta: o povo responde, 'rezada' (sem cifra) ou 'cantada'
// (com cifra do acervo), começa no modo indicado; sugerir: partes do acervo onde procurar o canto se a parte própria não tiver nenhum.
const OE_RESP = [23, 24, 20];
export const ROTEIRO = [
  ['Entrada', 4],
  ['Sinal da cruz', 21, { opcional: true, resposta: 'rezada', sugerir: [19] }],
  ['Saudação', 22, { resposta: 'rezada', sugerir: [19] }],
  ['Ato penitencial', 5, { resposta: 'cantada' }],
  ['Glória', 1, { opcional: true }],
  ['Oração do dia', 26, { resposta: 'rezada', sugerir: [19] }],
  ['Salmo responsorial', 6],
  ['Sequência', 27, { opcional: true, sugerir: [3] }],
  ['Aclamação ao Evangelho', 3],
  ['Creio', 28, { resposta: 'rezada', sugerir: [3] }],
  ['Oração dos fiéis', 29, { resposta: 'rezada', sugerir: [18, 3] }],
  ['Apresentação das oferendas', 10],
  ['Oração Eucarística', 20, { tipo: 'oe' }],
  ['Diálogo do prefácio', 30, { resposta: 'rezada', sugerir: OE_RESP }],
  ['Santo', 2],
  ['Aclamação: Enviai o vosso Espírito', 31, { resposta: 'rezada', sugerir: OE_RESP }],
  ['Mistério da fé: aclamação memorial', 23, { resposta: 'cantada' }],
  ['Aclamações das intercessões', 32, { resposta: 'rezada', sugerir: OE_RESP }],
  ['Doxologia e Amém', 24, { resposta: 'cantada' }],
  ['Pai-nosso', 33, { resposta: 'rezada', sugerir: [19] }],
  ['Canto da paz', 34, { opcional: true, sugerir: [18] }],
  ['Cordeiro de Deus', 15],
  ['Comunhão', 16],
  ['Ação de graças', 25, { opcional: true, sugerir: [16, 18] }],
  ['Canto a Maria', 90, { opcional: true }],
  ['Canto final', 18],
];
const DEF = new Map(ROTEIRO.map(([rotulo, parte, o = {}]) => [parte, { rotulo, parte, ...o }]));
export const defParte = p => DEF.get(p) || null;
const novoItem = ([rotulo, parte, o = {}]) => ({ rotulo, parte, chave: null, tom: null,
  ...(o.tipo ? { tipo: o.tipo, oe: null } : {}), ...(o.resposta ? { modo: o.resposta } : {}) });
export const roteiroVazio = () => ROTEIRO.map(novoItem);
// resposta do povo rezada (sem canto): não entra no Tocar, nas cifras, no PDF nem nos slides
export const rezada = it => it?.modo === 'rezada';
// parte para procurar o canto: a própria, ou (se o acervo ainda não tiver nenhum dela) a sugerida
export function parteParaBusca(it) {
  if (!it?.parte) return null;
  const tem = p => estado.musicas.some(m => m.partes?.includes(p));
  if (tem(it.parte)) return it.parte;
  return defParte(it.parte)?.sugerir?.find(tem) ?? null;
}

// Missas montadas antes (roteiro antigo, partes juntas): cada canto vai para a sua parte no roteiro novo;
// canto a mais da mesma parte ("Comunhão (2)") entra logo depois dela; parte sem lugar fica depois do canto anterior.
const semAcento = t => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function parteNova(it) {
  if (it.tipo === 'oe') return 20;
  const r = semAcento(it.rotulo);
  if (it.parte === 20 || /memorial|doxologia/.test(r)) return /doxologia|amem/.test(r) ? 24 : 23;
  if (it.parte === 18) return /acao de gracas/.test(r) ? 25 : /final|envio/.test(r) ? 18 : null;
  if (it.parte === 3 && /sequencia/.test(r)) return 27;
  return DEF.has(it.parte) && it.parte !== 20 ? it.parte : null;
}
export function encaixarNoRoteiro(velhos) {
  const novos = roteiroVazio();
  let depois = -1;
  for (const v of velhos) {
    const p = parteNova(v);
    const k = p != null ? novos.findIndex(n => n.parte === p && !n.chave && !n.oe) : -1;
    if (k >= 0 && (v.chave || v.oe)) {
      Object.assign(novos[k], { chave: v.chave ?? null, tom: v.tom ?? null }, v.tipo === 'oe' ? { oe: v.oe, sugerida: v.sugerida } : {});
      if (novos[k].modo && v.chave) novos[k].modo = 'cantada';
      depois = k; continue;
    }
    if (!v.chave) continue;            // parte vazia do roteiro antigo: o novo já tem a sua
    const ult = p != null ? novos.map(n => n.parte).lastIndexOf(p) : -1;
    const pos = (ult >= 0 ? ult : depois) + 1;
    novos.splice(pos, 0, { ...v, parte: p ?? v.parte, ...(defParte(p)?.resposta ? { modo: 'cantada' } : {}) });
    // canto extra de parte conhecida vai para junto da sua parte sem arrastar os seguintes; o sem parte segue o anterior
    if (p == null) depois = pos; else if (pos <= depois) depois++;
  }
  return novos;
}
// Oração Eucarística: a do folheto, ou sugerida pela data (domingo e solenidade: III; dia de semana: II) — o padre confirma
export const oracaoSugerida = x => { const d = x?.data ? new Date(x.data + 'T12:00') : null; return !d || d.getDay() === 0 || x.tempo === 7 ? 'III' : 'II'; };
export function garantirOracao(x) {
  const oe = x.itens.find(it => it.tipo === 'oe');
  if (!oe || oe.oe) return false;
  oe.oe = oracaoSugerida(x); oe.sugerida = true;
  return true;
}

const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const achar = id => estado.missas.find(x => x.id === id);
export const salvarMissa = () => {
  if (!salvarMissas()) aviso('Não foi possível salvar (armazenamento cheio?)');
  window.dispatchEvent(new Event('missa-mudou'));
};
const salvar = salvarMissa;

// ---------- Missa ativa (a que aparece no painel à esquerda) e foco numa parte ----------
export const missaAtiva = () => estado.missas.find(x => x.id === estado.prefs.missaAtiva) || null;
export const foco = { idx: null };

export function definirAtiva(id) {
  estado.prefs.missaAtiva = id || null;
  salvarPrefs();
  foco.idx = null;
  window.dispatchEvent(new Event('missa-mudou'));
}

export function definirFoco(i) {
  foco.idx = i;
  window.dispatchEvent(new Event('foco-mudou'));
}

const proximoVazio = (x, depoisDe) => {
  const i = x.itens.findIndex((it, n) => n > depoisDe && !it.chave && !it.tipo && !rezada(it));   // pula a oração e as partes rezadas
  return i < 0 ? null : i;
};

// Coloca um canto na missa: na parte em foco; senão na 1ª parte vazia que combina; senão cria uma parte nova
export function adicionarNaMissa(x, chave, tom) {
  const m = musica(chave);
  const t = tom && tom !== m.tom ? tom : (estado.tons[chave] && estado.tons[chave] !== m.tom ? estado.tons[chave] : null);
  const partes = m.partes || [];
  let idx = -1;
  if (foco.idx != null && x.itens[foco.idx]) {
    const f = x.itens[foco.idx];
    if (!f.chave) idx = foco.idx;
    else { x.itens.splice(foco.idx + 1, 0, { rotulo: f.rotulo, parte: f.parte, chave: null, tom: null }); idx = foco.idx + 1; }
    foco.idx = proximoVazio(x, idx);
  } else {
    idx = x.itens.findIndex(it => !it.chave && partes.includes(it.parte));
    if (idx < 0 && !partes.length) idx = x.itens.findIndex(it => !it.chave && !it.tipo && !rezada(it));
    if (idx < 0 && partes.length) {
      // todas as partes que combinam já têm canto: acrescenta outro logo depois da última delas
      let ult = -1; x.itens.forEach((it, n) => { if (partes.includes(it.parte)) ult = n; });
      const rotulo = ult >= 0 ? x.itens[ult].rotulo : nomeParte(partes[0]).split(' / ')[0];
      x.itens.splice(ult + 1 || x.itens.length, 0, { rotulo, parte: ult >= 0 ? x.itens[ult].parte : partes[0], chave: null, tom: null });
      idx = ult >= 0 ? ult + 1 : x.itens.length - 1;
    }
    if (idx < 0) { x.itens.push({ rotulo: 'Canto', parte: null, chave: null, tom: null }); idx = x.itens.length - 1; }
  }
  x.itens[idx].chave = chave;
  x.itens[idx].tom = t;
  if (x.itens[idx].modo) x.itens[idx].modo = 'cantada';   // pôs canto numa resposta: passa a ser cantada
  salvarMissa();
  return x.itens[idx];
}

export function adicionarComAviso(x, m, tom) {
  const it = adicionarNaMissa(x, m.chave, tom);
  aviso(`“${m.nome}” entrou em ${it.rotulo}`);
  return it;
}

// Mudar um canto de parte (painel da missa: segurar o canto e usar as setas). As partes ficam na ordem da missa;
// o canto vai para a parte vizinha que leva canto (pula a Oração Eucarística e as respostas rezadas) e, se ela já
// tiver um, os dois trocam de lugar. Devolve a posição nova, ou null se não há para onde ir.
export function vizinhoParaMover(x, i, dir) {
  for (let j = i + dir; j >= 0 && j < x.itens.length; j += dir) if (!x.itens[j].tipo && !rezada(x.itens[j])) return j;
  return null;
}
export function moverCanto(x, i, dir) {
  const j = x.itens[i]?.chave ? vizinhoParaMover(x, i, dir) : null;
  return j == null ? null : moverCantoPara(x, i, j);
}
// Levar o canto direto para qualquer parte (painel: segurar o canto e tocar na parte de destino). Só a Oração
// Eucarística não recebe canto; resposta rezada que recebe canto passa a ser cantada. Parte ocupada: os dois trocam.
export const podeReceberCanto = it => !!it && !it.tipo;
export function moverCantoPara(x, i, j) {
  const de = x.itens[i], para = x.itens[j];
  if (!de?.chave || i === j || !podeReceberCanto(para)) return null;
  [de.chave, para.chave] = [para.chave ?? null, de.chave];
  [de.tom, para.tom] = [para.tom ?? null, de.tom ?? null];
  if (para.modo) para.modo = 'cantada';
  if (de.modo && de.chave) de.modo = 'cantada';
  if (foco.idx === i) foco.idx = j; else if (foco.idx === j) foco.idx = i;
  salvarMissa();
  return j;
}

export function removerCanto(x, i) {
  const it = x.itens[i]; if (!it) return;
  it.chave = null; it.tom = null;
  salvarMissa();
}

// Abre o editor com a cifra no tom que está na missa; ao salvar, o canto da missa passa a ser a versão personalizada
export function personalizarItem(x, i, voltar = '#/missa/' + x.id) {
  const it = x.itens[i], m = it && musica(it.chave);
  if (!m) return;
  const tom = it.tom || estado.tons[m.chave] || m.tom;
  document.body.classList.remove('modo-tocar');
  window.scrollTo(0, 0);
  telaEditar(m.chave, { chordpro: chordproNoTom(m.chordpro, m.tom, tom) }, {
    voltar, tomAtual: tom,
    aposSalvar: nova => { it.chave = nova; it.tom = null; salvarMissa(); irPara(voltar); },
  });
}

// Tempo litúrgico aproximado pela data (para já sugerir o filtro certo)
export function tempoPorData(d) {
  const ano = d.getFullYear();
  const pascoa = (() => { // algoritmo de Meeus
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, dd = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(ano, mes - 1, dia);
  })();
  const dias = n => new Date(pascoa.getTime() + n * 864e5);
  const natal = new Date(ano, 11, 25);
  const advento = new Date(natal); advento.setDate(25 - ((natal.getDay() || 7)) - 21);
  if (d >= advento && d < natal) return 1;
  if (d >= natal || d < new Date(ano, 0, 13)) return 4;
  if (d >= dias(-46) && d < dias(-7)) return 2;
  if (d >= dias(-7) && d <= dias(0)) return 6;
  if (d > dias(0) && d <= dias(49)) return 3;
  return 5;
}
// Ano litúrgico A/B/C: começa no 1º domingo do Advento (ano que termina em N: N%3 = 1 → A, 2 → B, 0 → C)
function anoPorData(d) {
  let n = d.getFullYear();
  const natal = new Date(n, 11, 25);
  const advento = new Date(n, 11, 25 - (natal.getDay() || 7) - 21);
  if (d >= advento) n += 1;
  return [3, 1, 2][n % 3];
}

// ---------- Repertório proposto pela Arquidiocese ----------
// repertório do fim de semana de uma data: o de mesma data; senão o mais próximo entre 1 dia antes e 6 depois
// (sábado à noite → domingo; dia de semana → domingo seguinte)
export function repertorioDaData(reps, isoData) {
  if (!isoData) return null;
  const d = new Date(isoData + 'T12:00').getTime();
  let melhor = null, dist = Infinity;
  for (const r of reps) {
    if (!r.data) continue;
    const dias = Math.round((new Date(r.data + 'T12:00').getTime() - d) / 864e5);
    if (dias < -1 || dias > 6) continue;
    const peso = dias === 0 ? -1 : Math.abs(dias);
    if (peso < dist) { dist = peso; melhor = r; }
  }
  return melhor;
}

const NOTAS_PT = { do: 'C', re: 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' };
// "Lá maior", "Mi menor", "Fá# maior", "Si bemol maior" → tom no formato do app (A, Em, F#, Bb)
function tomDoTexto(t) {
  const m = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .match(/\b(do|re|mi|fa|sol|la|si)\s*(#|b\b|sustenido|bemol)?\s*(maior|menor)\b/);
  if (!m) return null;
  return NOTAS_PT[m[1]] + (m[2] ? (m[2] === '#' || m[2] === 'sustenido' ? '#' : 'b') : '') + (m[3] === 'menor' ? 'm' : '');
}

// parte da missa de cada canto do repertório: pelo texto do site (Entrada, Oferendas…) e, se não disser, pela classificação do canto
const CANTO_MARIANO = /\b(maria|nossa senhora|virgem|ave|magnificat|salve,? rainha|mae de deus|imaculada|aparecida)\b/;
const ROTULO_PARTE = { 4: 'Entrada', 5: 'Ato penitencial', 1: 'Glória', 6: 'Salmo responsorial', 3: 'Aclamação ao Evangelho',
  10: 'Apresentação das oferendas', 2: 'Santo', 20: 'Oração eucarística', 15: 'Cordeiro de Deus', 16: 'Comunhão', 90: 'Canto a Maria', 18: 'Outro canto', 19: 'Presidência e assembleia' };
function parteDoCanto(texto, m) {
  const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/aclamacao memorial|memorial|todas as vezes|anunciamos/.test(t)) return ['Oração eucarística: aclamação memorial', 20];
  if (/doxologia/.test(t)) return ['Oração eucarística: doxologia e Amém', 20];
  if (/\bentrada\b/.test(t)) return ['Entrada', 4];
  if (/oferend|ofertorio/.test(t)) return ['Apresentação das oferendas', 10];
  if (/comunhao/.test(t)) return ['Comunhão', 16];
  if (/acao de gracas/.test(t)) return ['Ação de graças', 18];
  if (CANTO_MARIANO.test(t) || m?.partes?.includes(90) && !/\b(final|envio)\b/.test(t)) return ['Canto a Maria', 90];
  if (/\b(final|envio)\b/.test(t)) return ['Final', 18];
  const p = m?.partes?.find(x => ROTULO_PARTE[x]);
  if (p) return [ROTULO_PARTE[p], p];
  if (/salmo/.test(t)) return ['Salmo responsorial', 6];
  if (/aleluia|aclamacao/.test(t)) return ['Aclamação ao Evangelho', 3];
  if (/cordeiro/.test(t)) return ['Cordeiro de Deus', 15];
  if (/\bsanto\b/.test(t)) return ['Santo', 2];
  if (/gloria/.test(t)) return ['Glória', 1];
  if (/senhor,? (que|tende)|kyrie|piedade/.test(t)) return ['Ato penitencial', 5];
  return ['Canto', null];
}

// itens da missa na ordem do repertório; a mesma parte repetida (opções ou mais de um canto) vira "Comunhão (2)"
export function itensDoRepertorio(rep) {
  const itens = [], cont = {};
  let fora = 0;
  for (const c of rep.musicas) {
    const m = c.id ? musica('a' + c.id) : null;
    if (!m) { fora++; continue; }
    const [rotulo, parte] = parteDoCanto(c.texto, m);
    cont[rotulo] = (cont[rotulo] || 0) + 1;
    const tom = tomDoTexto(c.texto);
    itens.push({ rotulo: cont[rotulo] > 1 ? `${rotulo} (${cont[rotulo]})` : rotulo, parte, chave: m.chave, tom: tom && tom !== m.tom ? tom : null });
  }
  return { itens: encaixarNoRoteiro(itens), fora };
}
// missas guardadas no aparelho com o roteiro antigo: passam uma vez para o roteiro com as partes separadas
// (as do ministério passam quando o coordenador abre a montagem — ver telaMissa)
{
  let migrou = false;
  for (const x of estado.missas) if (x.roteiro !== 2 && !x.grupo) { x.itens = encaixarNoRoteiro(x.itens || []); x.roteiro = 2; garantirOracao(x); migrou = true; }
  if (migrou) salvarMissas();
}
// a Oração Eucarística (texto) entra antes do Santo (ou das aclamações dela / do Cordeiro), se ainda não houver
export function comOracao(itens) {
  if (itens.some(it => it.tipo === 'oe')) return itens;
  let k = itens.findIndex(it => it.parte === 2);
  if (k < 0) k = itens.findIndex(it => it.parte === 20);
  if (k < 0) k = itens.findIndex(it => it.parte === 15 || it.parte === 16);
  itens.splice(k < 0 ? itens.length : k, 0, { rotulo: 'Oração Eucarística', parte: 20, tipo: 'oe', oe: null, chave: null, tom: null });
  return itens;
}

// ---------- Folheto "O Dia do Senhor" (guardado no aparelho) ----------
// canto do folheto pelo número (o mesmo das cifras da Arquidiocese)
const musicaDoNumero = num => estado.musicas.find(m => m.origem === 'arquipoa' && +m.numero === num && m.id < 100000)
  || estado.musicas.find(m => m.origem === 'arquipoa' && +m.numero === num) || null;
const parteDoFolheto = (c, m) => c.parte ?? m?.partes?.find(p => ROTULO_PARTE[p]) ?? null;
const baseRotulo = it => (it.rotulo || '').replace(/\s*\(\d+\)$/, '');
// cantos do folheto que estão (ou não) na missa
export function cantosDoFolhetoNaMissa(x, fol) {
  return fol.cantos.map(c => {
    const m = musicaDoNumero(c.num);
    const i = m ? x.itens.findIndex(it => it.chave && musica(it.chave)?.grupo === m.grupo) : -1;
    return { ...c, m, parte: parteDoFolheto(c, m), naMissa: i >= 0 };
  });
}
export const numerosDoFolheto = fol => new Set(fol.cantos.map(c => c.num));
export const ehDoFolheto = (m, nums) => !!m && versoes(m).some(v => v.origem === 'arquipoa' && nums.has(+v.numero));
// Põe os cantos do folheto na missa: o que já está vira a 1ª opção da sua parte; o que falta entra na parte vazia
// ou numa linha nova depois da mesma parte. Devolve quantos entraram.
export function aplicarFolheto(itens, fol) {
  const marcados = new Set();
  let novos = 0;
  if (fol.oe) { comOracao(itens); const oe = itens.find(it => it.tipo === 'oe'); if (oe && oe.oe !== fol.oe) { oe.oe = fol.oe; novos++; } }
  for (const c of fol.cantos) {
    const m = musicaDoNumero(c.num);
    if (!m) continue;
    const parte = parteDoFolheto(c, m);
    const i = itens.findIndex(it => it.chave && musica(it.chave)?.grupo === m.grupo);
    if (i >= 0) {
      const base = baseRotulo(itens[i]);
      const j = itens.findIndex(it => baseRotulo(it) === base && !marcados.has(it));
      if (j >= 0 && j < i) {
        const a = itens[i], b = itens[j];
        [a.chave, b.chave] = [b.chave, a.chave]; [a.tom, b.tom] = [b.tom, a.tom];
        marcados.add(b);
      } else marcados.add(itens[i]);
      continue;
    }
    const vazio = itens.find(it => !it.chave && it.parte === parte);
    if (vazio) { vazio.chave = m.chave; vazio.tom = null; marcados.add(vazio); novos++; continue; }
    const rot = ROTULO_PARTE[parte] || 'Canto';
    const k = itens.map(it => it.parte).lastIndexOf(parte);
    const fim = itens.findIndex(it => /^final/i.test(baseRotulo(it)));
    const n = itens.filter(it => baseRotulo(it) === rot).length;
    const novo = { rotulo: n ? `${rot} (${n + 1})` : rot, parte, chave: m.chave, tom: null };
    itens.splice(k >= 0 ? k + 1 : fim >= 0 ? fim : itens.length, 0, novo);
    marcados.add(novo); novos++;
  }
  return novos;
}
const dataCurta = d => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

// Botão "Folheto" (abre dentro do app, como o vídeo) e cantos do folheto; alvo = elemento onde desenhar
function cartaoFolheto(fol, x) {
  const cantos = x ? cantosDoFolhetoNaMissa(x, fol) : fol.cantos.map(c => { const m = musicaDoNumero(c.num); return { ...c, m, parte: parteDoFolheto(c, m) }; });
  const faltam = x ? cantos.filter(c => c.m && !c.naMissa).length + (fol.oe && !x.itens.some(it => it.tipo === 'oe' && it.oe === fol.oe) ? 1 : 0) : 0;
  return `<div class="cartao folheto-cartao" data-folheto="${esc(fol.data)}">
    <div class="barra" style="margin:0;justify-content:space-between;align-items:center">
      <div><b>Folheto O Dia do Senhor</b> · ${esc(fol.titulo)} <span class="pequeno suave">(${esc(dataCurta(fol.data))})</span></div>
      <div class="barra" style="margin:0">
        <button class="btn peq primario" data-folheto-acao="ver">Ver folheto</button>
        ${faltam ? `<button class="btn peq" data-folheto-acao="por">Pôr na missa os ${faltam} que faltam</button>` : ''}
        ${x ? '' : `<button class="btn peq" data-folheto-acao="missa">Montar a missa</button><button class="btn peq perigo" data-folheto-acao="remover" title="Tirar do aparelho"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button>`}
      </div></div>
    ${fol.oe ? `<div class="pequeno" style="margin-top:.4em"><b>${esc(nomeOracao(fol.oe))}</b>${x && !x.itens.some(it => it.tipo === 'oe' && it.oe === fol.oe) ? ' <span class="suave">(fora da missa)</span>' : x ? ' ✓' : ''}</div>` : ''}
    <div class="pequeno" style="margin-top:.4em">${cantos.length ? cantos.map(c => `<span class="folheto-canto${x && !c.naMissa ? ' falta' : ''}">nº ${c.num}${c.m ? ` ${c.m.chave ? `<a href="#/musica/${esc(c.m.chave)}">${esc(c.m.nome)}</a>` : ''}` : ' (não está no acervo)'}${c.parte && ROTULO_PARTE[c.parte] ? ` <span class="suave">· ${esc(ROTULO_PARTE[c.parte])}</span>` : ''}${x ? (c.naMissa ? ' ✓' : c.m ? ' <span class="suave">(fora da missa)</span>' : '') : ''}</span>`).join('') : '<span class="suave">Não achei cantos indicados neste folheto.</span>'}</div>
    <div class="folheto-paginas" hidden></div>
  </div>`;
}
function ligarFolheto(raiz, fol, { aoPor, aoRemover } = {}) {
  const c = raiz.querySelector(`[data-folheto="${CSS.escape(fol.data)}"]`);
  if (!c) return;
  const pags = c.querySelector('.folheto-paginas');
  c.addEventListener('click', async e => {
    const b = e.target.closest('[data-folheto-acao]'); if (!b) return;
    const acao = b.dataset.folhetoAcao;
    if (acao === 'ver') {
      pags.hidden = !pags.hidden;
      b.textContent = pags.hidden ? 'Ver folheto' : 'Fechar folheto';
      if (!pags.hidden && !pags.dataset.ok) {
        pags.dataset.ok = '1';
        const { pdf, paginas } = await arquivosDoFolheto(fol.data);
        if (pdf) desenharPDF(pdf, pags, 'o folheto');
        else if (paginas.length) pags.innerHTML = paginas.map((b, i) => `<img src="${URL.createObjectURL(b)}" alt="Página ${i + 1} do folheto (foto)">`).join('');
        else pags.innerHTML = '<p class="vazio">O arquivo deste folheto não está mais no aparelho. Sincronize de novo.</p>';
      }
    }
    if (acao === 'por') aoPor?.();
    if (acao === 'missa') {
      const ja = estado.missas.find(y => folhetoDaData([fol], y.data));
      if (ja) location.hash = '#/missa/' + ja.id; else novaMissa(null, { data: fol.data });
    }
    if (acao === 'remover' && await confirmar(`Tirar do aparelho o folheto “${fol.titulo}” (${dataCurta(fol.data)})?`, 'Tirar')) { await removerFolheto(fol.data); aoRemover?.(); }
  });
}

// ---------- Missa automática pela data ----------
// Ao abrir o app, olha a data de hoje: o repertório da Arquidiocese de hoje ou dos próximos dias (até o domingo;
// solenidade no meio da semana também) já vira a missa, montada com os cantos na ordem proposta e, se houver,
// com os cantos do folheto em primeiro. Monta uma vez por repertório (se você apagar, não volta).
const hojeIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
function repertorioDosProximosDias(reps, iso) {
  const d = new Date(iso + 'T12:00').getTime();
  let melhor = null, dist = Infinity;
  for (const r of reps) {
    if (!r.data || !r.musicas?.length) continue;
    const dias = Math.round((new Date(r.data + 'T12:00').getTime() - d) / 864e5);
    if (dias >= 0 && dias <= 6 && dias < dist) { dist = dias; melhor = r; }
  }
  return melhor;
}
// repertório que é desta data mesmo (a missa de sábado à noite usa o do domingo)
function repertorioDestaData(reps, iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T12:00');
  const vespera = d.getDay() === 6 ? new Date(d.getTime() + 864e5).toISOString().slice(0, 10) : null;
  return reps.find(r => r.data === iso && r.musicas?.length) || reps.find(r => r.data === vespera && r.musicas?.length) || null;
}
// Missa que já existia antes de a Arquidiocese publicar (ou de o app receber) o repertório da data: preenche só o
// que está vazio, uma vez. Canto escolhido pela pessoa não é trocado; missa "em branco" continua em branco.
function completarComRepertorio(x, r) {
  if (!r || x.repertorio === r.id || !x.itens?.length || (x.grupo && !coordenador())) return false;
  const novos = itensDoRepertorio(r).itens;
  if (!x.itens.some(it => it.chave)) {
    const oracao = x.itens.find(it => it.tipo === 'oe' && it.oe && !it.sugerida);
    if (oracao) Object.assign(novos.find(it => it.tipo === 'oe') || {}, { oe: oracao.oe });
    x.itens = novos; x.roteiro = 2;
  } else for (const n of novos) {
    const vaga = n.chave && x.itens.find(it => it.rotulo === n.rotulo && !it.chave);
    if (vaga) Object.assign(vaga, { chave: n.chave, tom: n.tom }, vaga.modo ? { modo: 'cantada' } : {});
  }
  x.repertorio = r.id;
  garantirOracao(x);
  return true;
}
// missa de uma data (QR code / foto do folheto): a que já existe, ou montada com o repertório e o folheto da data
export async function missaDaData(data) {
  const fs = await listarFolhetos();
  const fol = folhetoDaData(fs, data);
  let x = estado.missas.find(y => y.data === data) || (fol && estado.missas.find(y => y.data === fol.data));
  if (x) { completarComRepertorio(x, repertorioDestaData(await carregarRepertorios(), x.data)); if (fol) aplicarFolheto(x.itens, fol); salvar(); return x; }
  const reps = await carregarRepertorios();
  const r = repertorioDaData(reps, data);
  const d = new Date(data + 'T12:00');
  x = { id: novoId(), titulo: r?.nome || fol?.titulo || 'Missa', data: r?.data || data, tempo: tempoPorData(d), ano: anoPorData(d), repertorio: r?.id,
    roteiro: 2, itens: r ? itensDoRepertorio(r).itens : roteiroVazio() };
  if (fol) aplicarFolheto(x.itens, fol);
  garantirOracao(x);
  estado.missas.push(x);
  if (r) estado.prefs.missasAutomaticas = [...(estado.prefs.missasAutomaticas || []), r.id].slice(-60);
  estado.prefs.missaAtiva = x.id; foco.idx = null; salvarPrefs(); salvar();
  return x;
}

export async function missaAutomatica() {
  const reps = await carregarRepertorios();
  let completou = null;
  for (const x of estado.missas)
    if (!x.arquivada && x.data >= hojeIso() && completarComRepertorio(x, repertorioDestaData(reps, x.data))) completou = x;
  if (completou) salvar();
  const r = repertorioDosProximosDias(reps, hojeIso());
  if (!r) return completou;
  const feitas = estado.prefs.missasAutomaticas || [];
  const ja = estado.missas.find(y => y.repertorio === r.id || y.data === r.data);
  if (ja || feitas.includes(r.id)) return ja || null;
  const d = new Date(r.data + 'T12:00');
  const missa = { id: novoId(), titulo: r.nome, data: r.data, tempo: tempoPorData(d), ano: anoPorData(d), repertorio: r.id, automatica: true,
    itens: itensDoRepertorio(r).itens };
  const fol = folhetoDaData(await listarFolhetos(), r.data);
  if (fol) aplicarFolheto(missa.itens, fol);
  estado.missas.push(missa);
  estado.prefs.missasAutomaticas = [...feitas, r.id].slice(-60);
  // fica como a missa do painel se não houver outra de hoje em diante
  const ativa = missaAtiva();
  if (!ativa || (ativa.data && ativa.data < hojeIso())) { estado.prefs.missaAtiva = missa.id; foco.idx = null; }
  salvarPrefs(); salvar();
  aviso(`Missa de ${dataCurta(r.data)} pronta: ${r.nome} (repertório da Arquidiocese${fol ? ' e folheto' : ''})`, 4500);
  return missa;
}

// ---------- Lista de missas ----------
// Configurações da missa (nome, data, tempo e ano litúrgico) e cópia: usadas na tela da missa e na lixeira deslizante da lista
// Arquivar tira a missa da lista, do painel e do "Pôr na missa" sem apagar nada; dá para tirar do arquivo quando quiser.
function arquivarMissa(x, arquivar) {
  if (arquivar) { x.arquivada = true; if (estado.prefs.missaAtiva === x.id) { estado.prefs.missaAtiva = null; salvarPrefs(); } }
  else delete x.arquivada;
  salvar(); aviso(arquivar ? 'Missa arquivada' : 'Missa tirada do arquivo');
}
function duplicarMissa(x) {
  const copia = { ...structuredClone(x), id: novoId(), titulo: x.titulo + ' (cópia)' };
  delete copia.grupo; delete copia.dono;                     // a cópia é sempre sua (pessoal)
  estado.missas.push(copia); salvar(); aviso('Missa duplicada'); location.hash = '#/missa/' + copia.id;
}
function configurarMissa(x, aoSalvar) {
  const tx = estado.taxonomia;
  const { el, fechar } = modal(`<h2 style="margin-top:0">Configurações da missa</h2>
    <label class="campo"><span>Nome</span><input type="text" id="t" value="${esc(x.titulo)}"></label>
    <label class="campo"><span>Data</span><input type="date" id="d" value="${esc(x.data || '')}"></label>
    <label class="campo"><span>Tempo litúrgico</span><select id="tp"><option value="">—</option>${ORDEM_TEMPOS.filter(t => tx.tempos[t]).map(t => `<option value="${t}" ${x.tempo === t ? 'selected' : ''}>${esc(tx.tempos[t])}</option>`).join('')}</select></label>
    <label class="campo"><span>Ano litúrgico</span><select id="an"><option value="">—</option>${Object.entries(tx.anos).map(([k, v]) => `<option value="${k}" ${x.ano === +k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
    <div class="barra" style="justify-content:space-between"><button class="btn" id="dup">Duplicar</button>
      <span class="barra" style="margin:0"><button class="btn" data-fechar>Cancelar</button><button class="btn primario" id="ok">Salvar</button></span></div>`);
  el.querySelector('#d').onchange = e => {
    if (!e.target.value) return;
    const dt = new Date(e.target.value + 'T12:00');
    el.querySelector('#tp').value = tempoPorData(dt); el.querySelector('#an').value = anoPorData(dt);
  };
  el.querySelector('#dup').onclick = () => { fechar(); duplicarMissa(x); };
  el.querySelector('#ok').onclick = () => {
    x.titulo = el.querySelector('#t').value.trim() || x.titulo; x.data = el.querySelector('#d').value;
    x.tempo = +el.querySelector('#tp').value || null; x.ano = +el.querySelector('#an').value || null;
    salvar(); fechar(); aoSalvar?.();
  };
}
const itemMissaCru = x => `<a class="item" href="#/missa/${x.id}">
      <span class="info"><span class="nome">${esc(x.titulo)}${x.automatica ? ' <span class="selo folheto" title="Montada sozinha pela data, com o repertório da Arquidiocese">automática</span>' : ''}${x.grupo ? ` <span class="selo" title="Missa do ministério ${esc(conta.grupoNome)}">ministério</span>` : ''}</span>
        <div class="comp">${x.data ? new Date(x.data + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }) : ''} · ${x.itens.filter(i => i.chave).length} cantos</div>
        <div class="selos">${x.tempo ? `<span class="selo tempo" style="--cor:${COR_TEMPO[x.tempo]}">${esc(nomeTempo(x.tempo))}</span>` : ''}${x.ano ? `<span class="selo">${esc(estado.taxonomia.anos[x.ano] || '')}</span>` : ''}</div>
      </span></a>`;
// arrastar o item para a esquerda mostra a lixeira (só em missa que a pessoa pode excluir)
const itemMissa = x => (x.grupo && !coordenador()) ? itemMissaCru(x)
  : `<div class="desliza" data-id="${esc(x.id)}">${itemMissaCru(x)}<button type="button" class="desliza-config" title="Configurações da missa" aria-label="Configurações da missa ${esc(x.titulo)}"><svg class="ic" aria-hidden="true"><use href="#i-config-missa"/></svg></button><button type="button" class="desliza-arquivo" title="${x.arquivada ? 'Tirar do arquivo' : 'Arquivar a missa'}" aria-label="${x.arquivada ? 'Tirar do arquivo a missa' : 'Arquivar a missa'} ${esc(x.titulo)}"><svg class="ic" aria-hidden="true"><use href="#i-arquivar"/></svg></button><button type="button" class="desliza-lixo" title="Excluir a missa" aria-label="Excluir a missa ${esc(x.titulo)}"><svg class="ic" aria-hidden="true"><use href="#i-lixeira"/></svg></button></div>`;
// Segurar a parte (~0,45 s) e arrastar para cima ou para baixo: ela vai para qualquer posição da missa.
// `caixas` são os .desliza na ordem de x.itens; ao soltar chama aoMover(de, para).
function ordenar(corpo, caixas, aoMover) {
  const ESPERA = 450;
  caixas.forEach((caixa, i) => {
    let tempo = null, id = null, x0 = 0, y0 = 0, ativo = false, rects = [], j = i, yIni = 0, yAtual = 0, quadro = 0, margem = 0;
    const cancelar = () => { clearTimeout(tempo); tempo = null; };
    const aplicar = () => {
      const dy = yAtual + scrollY - yIni, meio = rects[i].top + rects[i].height / 2 + dy, h = rects[i].height + margem;
      j = 0; rects.forEach((r, m) => { if (m !== i && r.top + r.height / 2 < meio) j++; });
      caixas.forEach((c, m) => {
        if (m === i) return;
        c.style.transform = (i < j && m > i && m <= j) ? `translateY(${-h}px)` : (i > j && m >= j && m < i) ? `translateY(${h}px)` : '';
      });
      caixa.style.transform = `translateY(${dy}px)`;
    };
    const laco = () => {                                      // rola a página quando o dedo chega perto da borda
      if (!ativo) return;
      if (yAtual < 80) scrollBy(0, -14); else if (yAtual > innerHeight - 80) scrollBy(0, 14);
      aplicar(); quadro = requestAnimationFrame(laco);
    };
    caixa.addEventListener('pointerdown', e => {
      if (e.target.closest('button, select, input, textarea, label, .oe-texto') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      cancelar(); id = e.pointerId; x0 = e.clientX; y0 = yAtual = e.clientY;
      tempo = setTimeout(() => {
        tempo = null; ativo = true; caixa._ordem = true; j = i;
        rects = caixas.map(c => { const r = c.getBoundingClientRect(); return { top: r.top + scrollY, height: r.height }; });
        margem = parseFloat(getComputedStyle(caixa).marginBottom) || 0; yIni = y0 + scrollY;
        caixa.classList.add('ordenando'); corpo.classList.add('ordenando-corpo');
        try { caixa.setPointerCapture(id); } catch { /* nada */ }
        navigator.vibrate?.(15);
        quadro = requestAnimationFrame(laco);
      }, ESPERA);
    });
    caixa.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      yAtual = e.clientY;
      if (!ativo) { if (tempo && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) cancelar(); return; }
      aplicar();
    });
    const fim = (e, cancelado) => {
      if (e.pointerId !== id) return;
      cancelar();
      if (!ativo) return;
      ativo = false; cancelAnimationFrame(quadro);
      caixa.classList.remove('ordenando'); corpo.classList.remove('ordenando-corpo');
      caixas.forEach(c => { c.style.transform = ''; });
      caixa._arrastou = true; setTimeout(() => { caixa._arrastou = false; caixa._ordem = false; }, 0);
      if (!cancelado && j !== i) aoMover(i, j);
    };
    caixa.addEventListener('pointerup', e => fim(e, false)); caixa.addEventListener('pointercancel', e => fim(e, true));
  });
  // com a parte levantada o dedo não pode rolar a página, e o toque longo não abre o menu do navegador
  corpo.addEventListener('touchmove', e => { if (corpo.classList.contains('ordenando-corpo')) e.preventDefault(); }, { passive: false });
  corpo.addEventListener('contextmenu', e => { if (e.target.closest('.desliza')) e.preventDefault(); });
}

const envolverParte = (soLer, it, html) => soLer ? html
  : `<div class="desliza ordenavel">${html}<button type="button" class="desliza-lixo" title="Remover a parte" aria-label="Remover a parte ${esc(it.rotulo || nomeParte(it.parte) || 'Canto')}"><svg class="ic" aria-hidden="true"><use href="#i-lixeira"/></svg></button></div>`;
// Partes da missa (modo Montar): lixeira ao arrastar para o lado e reordenação segurando.
function ligarPartes(corpo, { remover, mover }) {
  const motor = deslizarEm(corpo, { largura: 64 });
  const caixas = [...corpo.querySelectorAll(':scope > .desliza')];
  caixas.forEach((caixa, i) => caixa.querySelector('.desliza-lixo').addEventListener('click', async () => { if (!(await remover(i))) motor.fechar(caixa); }));
  ordenar(corpo, caixas, mover);
}
// Leva o item da posição i para a j (os demais se ajustam). O painel acompanha o item em foco.
export function moverItem(x, i, j) {
  const [it] = x.itens.splice(i, 1); x.itens.splice(j, 0, it);
  const f = foco.idx;
  if (f != null) {
    if (f === i) foco.idx = j;
    else if (i < j && f > i && f <= j) foco.idx = f - 1;
    else if (i > j && f >= j && f < i) foco.idx = f + 1;
  }
}
function ligarDeslizar(raiz, tela) {
  const motor = deslizarEm(raiz, { largura: 192 });
  raiz.querySelectorAll('.desliza').forEach(caixa => {
    const achar = () => estado.missas.find(y => y.id === caixa.dataset.id);
    caixa.querySelector('.desliza-config').addEventListener('click', () => {
      const x = achar(); if (!x) return;
      motor.fechar(caixa); configurarMissa(x, () => telaMissas(tela));
    });
    caixa.querySelector('.desliza-arquivo').addEventListener('click', () => {
      const x = achar(); if (!x) return;
      arquivarMissa(x, !x.arquivada); telaMissas(tela);
    });
    caixa.querySelector('.desliza-lixo').addEventListener('click', async () => {
      const x = achar(); if (!x) return;
      if (!(await confirmar(`Excluir a missa “${x.titulo}”?`, 'Excluir'))) { motor.fechar(caixa); return; }
      excluirMissa(x, () => { if (location.hash === '#/missas') telaMissas(tela); });
    });
  });
}
// Excluir e remover com "Desfazer": o aviso fica uns 7 s na tela e devolve tudo no mesmo lugar
const naMissa = x => location.hash === '#/missa/' + x.id;
function excluirMissa(x, aoMudar) {
  const i = estado.missas.findIndex(y => y.id === x.id), eraAtiva = estado.prefs.missaAtiva === x.id;
  estado.missas = estado.missas.filter(y => y.id !== x.id);
  if (eraAtiva) { estado.prefs.missaAtiva = null; salvarPrefs(); }
  salvar(); aoMudar?.();
  avisoDesfazer('Missa excluída', () => {
    if (estado.missas.some(y => y.id === x.id)) return;
    estado.missas.splice(Math.min(i, estado.missas.length), 0, x);
    if (eraAtiva) { estado.prefs.missaAtiva = x.id; salvarPrefs(); }
    salvar(); aoMudar?.();
  });
}
function removerParte(x, i, redesenhar) {
  const [it] = x.itens.splice(i, 1);
  salvar(); redesenhar();
  avisoDesfazer('Parte removida', () => {
    x.itens.splice(Math.min(i, x.itens.length), 0, it);
    salvar(); if (naMissa(x)) redesenhar();
  });
}
export function telaMissas(tela) {
  const todas = estado.missas.slice().sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const missas = todas.filter(x => !x.arquivada), arquivadas = todas.filter(x => x.arquivada);
  const doMin = missas.filter(x => x.grupo), minhas = missas.filter(x => !x.grupo);
  tela.innerHTML = `
    <div class="barra" style="justify-content:space-between"><h1 style="margin:0">Missas</h1>
      <button class="btn primario" id="nova">Nova missa</button></div>
    <div id="missas-lista">
    ${doMin.length ? `<h2 style="margin:.8em 0 .3em">Ministério ${esc(conta.grupoNome || '')}</h2>${doMin.map(itemMissa).join('')}<h2 style="margin:1em 0 .3em">Minhas missas</h2>` : ''}
    ${minhas.length ? minhas.map(itemMissa).join('') : `<p class="vazio">${doMin.length ? 'Nenhuma missa sua ainda.' : arquivadas.length ? 'Nenhuma missa fora do arquivo.' : 'Nenhuma missa ainda. Crie uma e escolha os cantos de cada parte.'}</p>`}
    ${arquivadas.length ? `<details class="arquivadas"><summary>Arquivadas (${arquivadas.length})</summary>${arquivadas.map(itemMissa).join('')}</details>` : ''}
    </div>
    <h2 style="margin-top:1.4em">Folhetos “O Dia do Senhor”</h2>
    <p class="pequeno suave">Duas formas: <b>pôr o arquivo</b> (o PDF que chega no WhatsApp — ou no WhatsApp: Compartilhar → <b>Cifra Orante</b>) ou <b>ler o QR code</b> do folheto de papel com a câmera (fotografe a 1ª página inteira; pode fotografar as outras também). O app lê a data e os cantos e abre a missa daquele dia com o repertório da Arquidiocese. O folheto fica só neste aparelho.</p>
    <div class="barra"><button class="btn primario" id="sinc">Pôr o arquivo (PDF)</button><button class="btn primario" id="qr">Ler QR code do folheto</button>
      <input type="file" id="arq-folheto" accept="application/pdf,.pdf" multiple hidden><input type="file" id="foto-folheto" accept="image/*" capture="environment" multiple hidden></div>
    <div class="barra"><button class="btn primario" id="abrir-cal" aria-expanded="false" aria-controls="calendario">Calendário litúrgico</button></div>
    <div id="calendario" class="painel-cal" hidden></div>
    <div class="barra"><button class="btn primario" id="abrir-lit" aria-expanded="false" aria-controls="liturgia">Liturgia diária</button></div>
    <div id="liturgia" class="painel-cal" hidden></div>
    <p class="pequeno" id="sinc-status" aria-live="polite"></p>
    <div id="lista-folhetos"></div>`;
  tela.querySelector('#nova').onclick = () => novaMissa();
  ligarDeslizar(tela.querySelector('#missas-lista'), tela);
  // calendário litúrgico e liturgia diária: sempre fechados ao entrar; só montam (e baixam o módulo) quando o botão é
  // tocado; tocar de novo fecha, e abrir um fecha o outro
  const paineis = [['#abrir-cal', '#calendario', 'montarCalendario'], ['#abrir-lit', '#liturgia', 'montarLiturgiaDiaria']]
    .map(([b, c, f]) => ({ botao: tela.querySelector(b), caixa: tela.querySelector(c), f }));
  const fechar = p => { p.caixa.hidden = true; p.botao.setAttribute('aria-expanded', 'false'); };
  paineis.forEach(p => p.botao.onclick = async () => {
    if (!p.caixa.hidden) return fechar(p);
    paineis.forEach(fechar);
    p.caixa.hidden = false; p.botao.setAttribute('aria-expanded', 'true');
    if (!p.caixa.dataset.ok) {
      p.caixa.dataset.ok = '1';
      const c = await import('./calendario.js');
      c[p.f](p.caixa, { aoMontar: data => novaMissa(null, { data }) });
    }
    p.botao.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const lista = tela.querySelector('#lista-folhetos'), status = tela.querySelector('#sinc-status'), arq = tela.querySelector('#arq-folheto');
  const mostrar = async () => {
    const fs = await listarFolhetos();
    lista.innerHTML = fs.length ? fs.map(f => cartaoFolheto(f)).join('') : '<p class="vazio">Nenhum folheto no aparelho.</p>';
    fs.forEach(f => ligarFolheto(lista, f, { aoRemover: mostrar }));
  };
  mostrar();
  tela.querySelector('#sinc').onclick = () => arq.click();
  const reps = carregarRepertorios();
  const sincronizar = async arquivos => {
    if (!arquivos.length) return;
    const botoes = tela.querySelectorAll('#sinc, #qr'); botoes.forEach(b => { b.disabled = true; });
    const botao = { set disabled(v) { botoes.forEach(b => { b.disabled = v; }); } };
    tela.querySelector('#sinc').scrollIntoView({ block: 'center' });
    const lista = await reps;
    try {
      const r = await sincronizarFolhetos(arquivos, msg => { status.textContent = msg; }, {
        tituloDaData: d => repertorioDaData(lista, d)?.nome,
        perguntarData: async nome => { const v = prompt(`Não consegui ler a data${nome ? ` de “${nome}”` : ' na foto'}. Qual a data da missa? (dd/mm/aaaa)`); const m = v?.match(/(\d{1,2})\D(\d{1,2})\D(\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; },
      });
      if (r.qrs.length) status.dataset.qr = r.qrs.some(q => QR_ARQUIDIOCESE.test(q)) ? 'ok' : 'outro';
      // um folheto lido: já abre a missa daquele dia
      if (r.novos.length === 1 && !r.falhas.length) {
        const x = await missaDaData(r.novos[0].data);
        aviso(`${r.qrs.some(q => QR_ARQUIDIOCESE.test(q)) ? 'QR code da Arquidiocese lido. ' : ''}Folheto de ${dataCurta(r.novos[0].data)}: missa “${x.titulo}” pronta`, 4500);
        location.hash = '#/missa/' + x.id;
        return;
      }
      status.innerHTML = [r.novos.length ? `${r.novos.length} folheto(s) lido(s): ${r.novos.map(f => `${esc(f.titulo)} (${esc(dataCurta(f.data))}, ${f.cantos.length} cantos)`).join('; ')}` : '',
        r.pulados.length ? `${r.pulados.length} já estava(m) no aparelho` : '', ...r.falhas.map(f => `<span style="color:var(--perigo, #b00020)">${esc(f)}</span>`)].filter(Boolean).join('<br>');
    } finally { botao.disabled = false; }
    mostrar();
  };
  arq.onchange = () => { const arquivos = [...arq.files]; arq.value = ''; sincronizar(arquivos); };
  const foto = tela.querySelector('#foto-folheto');
  tela.querySelector('#qr').onclick = () => foto.click();
  foto.onchange = () => { const arquivos = [...foto.files]; foto.value = ''; sincronizar(arquivos); };
  // chegou pelo "Compartilhar" (WhatsApp → Cifra Orante): já lê
  folhetosCompartilhados().then(sincronizar);
}

export function novaMissa(aoCriar, { data: dataInicial } = {}) {
  const hoje = new Date();
  const domingo = new Date(hoje); domingo.setDate(hoje.getDate() + ((7 - hoje.getDay()) % 7));
  const iso = dataInicial || domingo.toISOString().slice(0, 10);
  const tx = estado.taxonomia;
  const { el, fechar } = modal(`<h2 style="margin-top:0">Nova missa</h2>
    <form id="nm">
      <label class="campo"><span>Nome</span><input type="text" name="titulo" required value="Missa de domingo"></label>
      <label class="campo"><span>Data</span><input type="date" name="data" value="${iso}"></label>
      <label class="campo"><span>Tempo litúrgico</span><select name="tempo">${ORDEM_TEMPOS.filter(t => tx.tempos[t]).map(t => `<option value="${t}">${esc(tx.tempos[t])}</option>`).join('')}</select></label>
      <label class="campo"><span>Ano litúrgico</span><select name="ano"><option value="">—</option>${Object.entries(tx.anos).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label class="campo"><span>Repertório proposto pela Arquidiocese</span><select name="rep"><option value="">carregando…</option></select></label>
      <p class="pequeno suave" id="rep-info" style="margin-top:-.4em"></p>
      <label id="rot"><input type="checkbox" name="roteiro" checked> Já criar as partes da missa (Entrada, Glória, Salmo...)</label>
      ${coordenador() ? `<label class="campo"><span>Guardar em</span><select name="onde"><option value="minha">Minhas missas</option><option value="ministerio">Ministério ${esc(conta.grupoNome)} (todos veem)</option></select></label>` : ''}
      <div class="barra" style="justify-content:flex-end"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primario">Criar</button></div>
    </form>`);
  const f = el.querySelector('#nm');
  const sugerir = () => {
    if (!f.data.value) return;
    const d = new Date(f.data.value + 'T12:00');
    f.tempo.value = tempoPorData(d);
    f.ano.value = anoPorData(d);
  };
  let reps = [], tituloMexido = false, folhetos = [];
  listarFolhetos().then(l => { folhetos = l; mostrarRep(); });
  const folhetoDoForm = () => folhetoDaData(folhetos, f.data.value);
  f.titulo.oninput = () => { tituloMexido = true; };
  const info = el.querySelector('#rep-info');
  const mostrarRep = () => {
    const r = reps.find(x => String(x.id) === f.rep.value);
    el.querySelector('#rot').hidden = !!r;
    const fol = folhetoDoForm();
    const txtFol = fol ? ` Folheto O Dia do Senhor (${fol.titulo}): os ${fol.cantos.length} cantos indicados vêm primeiro em cada parte.` : '';
    if (!r) { info.textContent = (reps.length ? 'Sem repertório: a missa começa vazia ou só com as partes.' : '') + txtFol; return; }
    const { itens, fora } = itensDoRepertorio(r);
    info.textContent = `${itens.length} cantos já entram na missa, na ordem proposta${fora ? ` (${fora} não estão no acervo)` : ''}. Depois é só trocar o que quiser.` + txtFol;
    if (!tituloMexido) f.titulo.value = r.nome;
  };
  const escolherPelaData = () => {
    if (!reps.length) return;
    const r = repertorioDaData(reps, f.data.value);
    f.rep.value = r ? String(r.id) : '';
    if (!r && !tituloMexido) f.titulo.value = 'Missa de domingo';
    mostrarRep();
  };
  f.data.onchange = () => { sugerir(); escolherPelaData(); }; sugerir();
  f.rep.onchange = mostrarRep;
  carregarRepertorios().then(lista => {
    reps = lista.filter(r => r.musicas?.length);
    const fmt = r => (r.data ? new Date(r.data + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' · ' : '') + r.nome;
    const datados = reps.filter(r => r.data).sort((a, b) => b.data.localeCompare(a.data)), outros = reps.filter(r => !r.data);
    f.rep.innerHTML = `<option value="">— não usar —</option>`
      + (datados.length ? `<optgroup label="Por data">${datados.map(r => `<option value="${r.id}">${esc(fmt(r))}</option>`).join('')}</optgroup>` : '')
      + (outros.length ? `<optgroup label="Outros (sem data)">${outros.map(r => `<option value="${r.id}">${esc(r.nome)}</option>`).join('')}</optgroup>` : '');
    if (!reps.length) { f.rep.innerHTML = '<option value="">indisponível (sem internet?)</option>'; f.rep.disabled = true; }
    escolherPelaData();
  });
  f.onsubmit = e => {
    e.preventDefault();
    const rep = reps.find(x => String(x.id) === f.rep.value);
    const missa = { id: novoId(), ...(coordenador() && f.onde?.value === 'ministerio' ? { grupo: conta.grupo } : {}), titulo: f.titulo.value.trim() || 'Missa', data: f.data.value, tempo: +f.tempo.value || null,
      ano: +f.ano.value || null, repertorio: rep ? rep.id : undefined,
      roteiro: 2, itens: rep ? itensDoRepertorio(rep).itens : f.roteiro.checked ? roteiroVazio() : [] };
    const fol = folhetoDoForm();
    if (fol) aplicarFolheto(missa.itens, fol);
    garantirOracao(missa);
    estado.missas.push(missa); estado.prefs.missaAtiva = missa.id; salvarPrefs(); foco.idx = null; salvar(); fechar();
    if (rep) aviso(`Missa montada com o repertório da Arquidiocese: ${rep.nome}`);
    if (aoCriar) aoCriar(missa); else if (rep) location.hash = '#/missa/' + missa.id; else if (location.hash === '#/musicas') window.dispatchEvent(new Event('missa-mudou')); else location.hash = '#/musicas';
  };
}

// ---------- Uma missa ----------
export function telaMissa(tela, id, modo) {
  const x = achar(id);
  if (!x) { tela.innerHTML = '<p class="vazio">Missa não encontrada.</p>'; return; }
  if (estado.prefs.missaAtiva !== id) definirAtiva(id);
  modo ||= sessionStorage.getItem('cl.modoMissa') === 'ler' ? 'ler' : 'montar';
  // missa do grupo: só o coordenador monta e edita; o músico vê, toca, apresenta e pode duplicar (cópia sua)
  const soLer = !!x.grupo && !coordenador();
  if (soLer) modo = 'ler';
  if (!soLer && x.roteiro !== 2) { x.itens = encaixarNoRoteiro(x.itens || []); x.roteiro = 2; garantirOracao(x); salvarMissas(); }
  const redesenhar = (novoModo = modo) => { const y = window.scrollY; telaMissa(tela, id, novoModo); window.scrollTo(0, y); };
  const tx = estado.taxonomia;

  tela.innerHTML = `
    <div class="nao-imprimir"><a href="#/missas" class="pequeno">‹ Missas</a></div>
    <h1>${esc(x.titulo)}</h1>
    <div class="pequeno suave">${x.data ? new Date(x.data + 'T12:00').toLocaleDateString('pt-BR', { dateStyle: 'full' }) : ''}${x.tempo ? ' · ' + esc(nomeTempo(x.tempo)) : ''}${x.ano ? ' · ' + esc(tx.anos[x.ano] || '') : ''}</div>
    ${x.arquivada ? '<p class="pequeno suave nao-imprimir" style="margin:.3em 0">Missa arquivada: não aparece na lista principal nem no painel.</p>' : ''}
    ${x.grupo ? `<p class="pequeno nao-imprimir" style="margin:.3em 0">Missa do ministério <b>${esc(conta.grupoNome || '')}</b>${soLer ? ' — só o coordenador muda. Para mexer, use Duplicar (fica uma cópia sua).' : ' — o que você mudar aparece para todos do ministério.'}</p>` : ''}
    <div class="barra nao-imprimir">
      ${soLer ? '' : `<button class="btn ${modo === 'montar' ? 'primario' : ''}" data-modo="montar">Montar</button>`}
      <button class="btn ${modo === 'ler' ? 'primario' : ''}" data-modo="ler">Ver cifras</button>
      <a class="btn" href="#/aprender/missa:${encodeURIComponent(x.id)}">Estudar os cantos</a>
      <a class="btn primario" href="#/tocar/${x.id}/0" style="background:var(--acorde);border-color:var(--acorde)"><svg class="ic" aria-hidden="true"><use href="#i-play"/></svg>Tocar</a>
      <button class="btn primario" id="pdf">Exportar PDF</button>
      <button class="btn primario" id="apresentacao" title="Só a letra, para o telão: apresentar, PowerPoint ou PDF">Apresentação</button>
      <button class="btn" id="imprimir">Imprimir</button>
      <button class="btn" id="compartilhar">Compartilhar lista</button>
      ${soLer ? '' : '<button class="btn" id="dados">Editar dados</button>'}
      <button class="btn" id="duplicar">Duplicar</button>
      ${soLer ? '' : `<button class="btn" id="arquivar">${x.arquivada ? 'Tirar do arquivo' : 'Arquivar'}</button>`}
      ${!x.grupo && coordenador() ? '<button class="btn primario" id="enviar-grupo" title="A missa passa a ser do ministério: todos os membros veem">Enviar para o ministério</button>' : ''}
      ${soLer ? '' : '<button class="btn perigo" id="excluir">Excluir</button>'}
    </div>
    <div id="folheto" class="nao-imprimir"></div>
    <div id="corpo"></div>`;
  const corpo = tela.querySelector('#corpo');
  // folheto da data (guardado no aparelho): botão para ver dentro do app e selo nos cantos indicados nele
  listarFolhetos().then(fs => {
    const fol = folhetoDaData(fs, x.data);
    const alvo = tela.querySelector('#folheto');
    if (!fol || !alvo) return;
    alvo.innerHTML = cartaoFolheto(fol, x);
    ligarFolheto(alvo, fol, { aoPor: () => { const n = aplicarFolheto(x.itens, fol); salvar(); aviso(`${n} canto(s) do folheto na missa`); redesenhar(); } });
    const nums = numerosDoFolheto(fol);
    tela.querySelectorAll('.missa-slot[data-i]').forEach(s => {
      const it = x.itens[+s.dataset.i];
      if (ehDoFolheto(it?.chave && musica(it.chave), nums)) s.querySelector('.parte')?.insertAdjacentHTML('beforeend', ' <span class="selo folheto" title="Canto indicado no folheto O Dia do Senhor">folheto</span>');
    });
  });

  if (modo === 'montar') {
    corpo.innerHTML = x.itens.map((it, i) => envolverParte(soLer, it, (() => {
      if (it.tipo === 'oe') return `<div class="cartao missa-slot" data-i="${i}">
        <div class="info" style="flex:1;min-width:0">
          <div class="parte">${esc(it.rotulo || 'Oração Eucarística')}</div>
          <select data-acao="oe" aria-label="Qual Oração Eucarística"><option value="">— escolher a oração —</option>${ORACOES.map(([k, v]) => `<option value="${k}" ${it.oe === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
          ${it.oe ? `<div class="pequeno" style="margin-top:.3em">${it.sugerida ? '<span class="selo" title="Escolhida pela data: domingo e solenidade III, dia de semana II">sugerida, confirme com o padre</span> ' : ''}<button class="link-versao" data-acao="ver-oe">Ver o texto</button></div>` : ''}
          <div class="oe-texto" hidden></div>
        </div>
        <div class="acoes">
          <button class="btn peq" data-acao="subir" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn peq" data-acao="descer" title="Descer" ${i === x.itens.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn peq perigo" data-acao="remover" title="Remover"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button>
        </div></div>`;
      const m = it.chave && musica(it.chave);
      const def = defParte(it.parte);
      const reza = rezada(it);
      const chaveModo = it.modo ? `<span class="modo-resposta" role="group" aria-label="Rezada ou cantada">
          <button type="button" class="chip" data-acao="modo" data-modo="rezada" aria-pressed="${reza}">Rezada</button>
          <button type="button" class="chip" data-acao="modo" data-modo="cantada" aria-pressed="${!reza}">Cantada</button></span>` : '';
      return `<div class="cartao missa-slot${reza ? ' slot-rezada' : ''}" data-i="${i}">
        <div class="info" style="flex:1;min-width:0">
          <div class="parte">${esc(it.rotulo || nomeParte(it.parte) || 'Canto')}${def?.opcional ? ' <span class="selo">opcional</span>' : ''}</div>
          ${chaveModo}
          ${reza ? '<div class="pequeno suave">Rezada: o povo responde falando, sem canto.</div>'
            : m ? `<a href="#/musica/${esc(m.chave)}" class="nome" style="font-weight:600">${esc(m.nome)}</a>${m.complemento ? `<div class="comp pequeno suave">${esc(m.complemento)}</div>` : ''}${m.totalVersoes > 1 ? `<div class="pequeno"><button class="link-versao" data-acao="versao">${esc(rotuloVersao(m).titulo)} de ${m.totalVersoes}</button></div>` : ''}`
            : it.chave ? '<span class="suave">Música não encontrada</span>' : `<span class="suave">— escolher canto${def?.opcional ? ' (ou deixar sem)' : ''} —</span>`}
        </div>
        ${m?.tom && !reza ? `<span class="tom" title="Tom">${esc(it.tom || estado.tons[m.chave] || m.tom)}</span>` : ''}
        <div class="acoes">
          ${reza ? '' : `<button class="btn peq primario" data-acao="trocar">${m ? 'Trocar' : 'Escolher'}</button>`}
          <button class="btn peq" data-acao="subir" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn peq" data-acao="descer" title="Descer" ${i === x.itens.length - 1 ? 'disabled' : ''}>↓</button>
          ${m && !reza ? '<button class="btn peq" data-acao="pers" title="Personalizar a cifra ou a letra (fica como versão personalizada)">Personalizar</button>' : ''}
          <button class="btn peq" data-acao="renomear" title="Renomear parte">Aa</button>
          <button class="btn peq perigo" data-acao="remover" title="Remover"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button>
        </div></div>`;
    })())).join('') + `<button class="btn" id="add-parte">Adicionar parte</button>`;

    corpo.addEventListener('change', e => {
      if (e.target.dataset.acao !== 'oe') return;
      const oe = x.itens[+e.target.closest('[data-i]').dataset.i];
      oe.oe = e.target.value || null; delete oe.sugerida;
      salvar(); redesenhar();
    });
    corpo.addEventListener('click', async e => {
      const b = e.target.closest('[data-acao]'); if (!b) return;
      const i = +b.closest('[data-i]').dataset.i;
      const it = x.itens[i];
      if (b.dataset.acao === 'oe') return;
      if (b.dataset.acao === 'modo') { it.modo = b.dataset.modo; salvar(); redesenhar(); return; }
      if (b.dataset.acao === 'ver-oe') return mostrarOracao(b, b.closest('.missa-slot').querySelector('.oe-texto'), it.oe, x);
      if (b.dataset.acao === 'trocar') return escolherCanto(x, it, () => { salvar(); redesenhar(); });
      if (b.dataset.acao === 'versao') {
        const { el, fechar } = modal(`<div class="barra" style="justify-content:space-between;margin-top:0"><b>${esc(musica(it.chave).nome)}</b><button class="btn peq" data-fechar>Fechar</button></div><div id="v"></div>`);
        listaVersoes(el.querySelector('#v'), musica(it.chave), ch => { trocarChave(it, ch); fechar(); salvar(); redesenhar(); });
        return;
      }
      if (b.dataset.acao === 'pers') return personalizarItem(x, i);
      if (b.dataset.acao === 'subir') [x.itens[i - 1], x.itens[i]] = [x.itens[i], x.itens[i - 1]];
      if (b.dataset.acao === 'descer') [x.itens[i + 1], x.itens[i]] = [x.itens[i], x.itens[i + 1]];
      if (b.dataset.acao === 'renomear') {
        const novo = prompt('Nome da parte', it.rotulo || nomeParte(it.parte));
        if (novo === null) return;
        it.rotulo = novo.trim();
      }
      if (b.dataset.acao === 'remover') {
        if (it.chave && !(await confirmar(`Remover “${it.rotulo}” da missa?`, 'Remover'))) return;
        return removerParte(x, i, redesenhar);
      }
      salvar(); redesenhar();
    });
    if (!soLer) ligarPartes(corpo, {
      remover: async i => {
        const it = x.itens[i];
        if (it.chave && !(await confirmar(`Remover “${it.rotulo || nomeParte(it.parte) || 'Canto'}” da missa?`, 'Remover'))) return false;
        removerParte(x, i, redesenhar); return true;
      },
      mover: (de, para) => { moverItem(x, de, para); salvar(); redesenhar(); },
    });
    corpo.querySelector('#add-parte').onclick = () => {
      const { el, fechar } = modal(`<h2 style="margin-top:0">Adicionar parte</h2>
        <label class="campo"><span>Nome</span><input type="text" id="rot" value="Canto"></label>
        <label class="campo"><span>Sugerir cantos de</span><select id="par"><option value="">Qualquer parte</option>
        ${Object.entries(tx.partes).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <div class="barra" style="justify-content:flex-end"><button class="btn" data-fechar>Cancelar</button><button class="btn primario" id="ok">Adicionar</button></div>`);
      el.querySelector('#par').onchange = e => { if (e.target.value) el.querySelector('#rot').value = tx.partes[e.target.value].split(' / ')[0]; };
      el.querySelector('#ok').onclick = () => {
        if (el.querySelector('#rot').value.trim().toLowerCase() === 'oração eucarística') { const oe = comOracao(x.itens).find(it => it.tipo === 'oe'); salvar(); fechar(); redesenhar(); return oe; }
        x.itens.push({ rotulo: el.querySelector('#rot').value.trim() || 'Canto', parte: +el.querySelector('#par').value || null, chave: null, tom: null });
        salvar(); fechar(); redesenhar();
      };
    };
  } else {
    // Modo leitura: todas as cifras em sequência, cada uma com seu tom
    corpo.innerHTML = '';
    corpo.classList.add('quebra-livre');
    const indice = document.createElement('div');
    indice.className = 'cartao nao-imprimir';
    indice.innerHTML = x.itens.filter(it => it.chave && musica(it.chave) && !rezada(it)).map((it, i) =>
      `<a href="#" data-ir="${i}" class="pequeno" style="display:inline-block;margin:2px 8px 2px 0">${esc(it.rotulo)}: ${esc(musica(it.chave).nome)}</a>`).join('') || 'Nenhum canto escolhido ainda.';
    corpo.append(indice);
    let n = 0;
    for (const it of x.itens) {
      if (it.tipo === 'oe' && it.oe) {
        const sec = document.createElement('section');
        const temTexto = !!textoDaOracao(it.oe);
        sec.className = 'missa-cancao' + (temTexto ? '' : ' nao-imprimir');
        sec.innerHTML = `<div class="parte pequeno suave" style="text-transform:uppercase;letter-spacing:.04em">${esc(it.rotulo || 'Oração Eucarística')}</div>
          <h2>${esc(nomeOracao(it.oe))}</h2><button class="btn peq nao-imprimir" data-ver-oe>Ver o texto</button><div class="oe-texto nao-imprimir" hidden></div><div class="oe-imprimir"></div>`;
        if (temTexto) { const alvo = sec.querySelector('.oe-imprimir'); alvo.encher = () => encherParaImprimir(alvo, it.oe, x, corpo); }
        sec.querySelector('[data-ver-oe]').onclick = e => mostrarOracao(e.currentTarget, sec.querySelector('.oe-texto'), it.oe, x);
        corpo.append(sec);
        continue;
      }
      const m = it.chave && musica(it.chave);
      if (!m || rezada(it)) continue;
      const sec = document.createElement('section');
      sec.className = 'missa-cancao';
      sec.id = 'canto-' + n++; sec.itemDaMissa = it;
      sec.innerHTML = `<div class="barra" style="justify-content:space-between;margin:0"><div class="parte pequeno suave" style="text-transform:uppercase;letter-spacing:.04em">${esc(it.rotulo)}</div>
        <button class="btn peq nao-imprimir" data-pers="${x.itens.indexOf(it)}">Personalizar</button></div><h2>${esc(m.nome)}</h2>`;
      sec.querySelector('[data-pers]').onclick = e => personalizarItem(x, +e.currentTarget.dataset.pers);
      sec.append(painelCifra(m, { tomAlvo: it.tom || estado.tons[m.chave] || m.tom, compacto: true,
        aoMudarTom: t => { it.tom = t; salvar(); lembrarTom(m, t); } }));
      corpo.append(sec);
    }
    indice.addEventListener('click', e => {
      const a = e.target.closest('[data-ir]'); if (!a) return;
      e.preventDefault();
      document.getElementById('canto-' + a.dataset.ir)?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  tela.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { sessionStorage.setItem('cl.modoMissa', b.dataset.modo); redesenhar(b.dataset.modo); window.scrollTo(0, 0); });
  tela.querySelector('#apresentacao').onclick = () => import('./apresentacao.js').then(a => a.apresentacaoMissa(x));
  tela.querySelector('#pdf').onclick = () => exportarMissa(x);
  tela.querySelector('#imprimir').onclick = () => {
    if (x.itens.some(it => it.tipo === 'oe' && it.oe && !textoDaOracao(it.oe))) aviso('A Oração Eucarística não sai impressa: traga o texto em Ajustes, Orações Eucarísticas', 6000);
    if (modo !== 'ler') { sessionStorage.setItem('cl.modoMissa', 'ler'); redesenhar('ler'); }
    setTimeout(() => { montarParaImprimir(); window.print(); }, 300);   // monta aqui também: no app Android a impressão passa pela ponte nativa
  };
  tela.querySelector('#compartilhar').onclick = async () => {
    const linhas = [`${x.titulo}${x.data ? ' — ' + new Date(x.data + 'T12:00').toLocaleDateString('pt-BR') : ''}`, ''];
    for (const it of x.itens) {
      const m = it.chave && musica(it.chave);
      if (rezada(it)) continue;
      if (m) linhas.push(`${it.rotulo}: ${m.nome}${(it.tom || estado.tons[m.chave] || m.tom) ? ` (${it.tom || estado.tons[m.chave] || m.tom})` : ''}`);
      else if (it.tipo === 'oe' && it.oe) linhas.push(`${it.rotulo || 'Oração Eucarística'}: ${nomeOracao(it.oe)}`);
    }
    const texto = linhas.join('\n');
    try {
      if (navigator.share) await navigator.share({ title: x.titulo, text: texto });
      else { await navigator.clipboard.writeText(texto); aviso('Lista copiada'); }
    } catch { /* cancelado */ }
  };
  tela.querySelector('#enviar-grupo')?.addEventListener('click', () => { x.grupo = conta.grupo; delete x.dono; salvar(); aviso('Missa enviada para o ministério'); redesenhar(); });
  if (tela.querySelector('#dados')) tela.querySelector('#dados').onclick = () => configurarMissa(x, redesenhar);
  tela.querySelector('#duplicar').onclick = () => duplicarMissa(x);
  tela.querySelector('#arquivar')?.addEventListener('click', () => { arquivarMissa(x, !x.arquivada); if (x.arquivada) location.hash = '#/missas'; else redesenhar(); });
  if (tela.querySelector('#excluir')) tela.querySelector('#excluir').onclick = async () => {
    if (!(await confirmar(`Excluir a missa “${x.titulo}”?`, 'Excluir'))) return;
    excluirMissa(x, () => { if (location.hash === '#/missas') telaMissas(tela); }); location.hash = '#/missas';
  };
}

// Texto da Oração Eucarística no nosso formato, com a cifra dos cantos desta missa no ponto em que são cantados.
// Enquanto a pessoa não trouxe o texto (Ajustes → Orações Eucarísticas), mostra a página num quadro, sem link.
function mostrarOracao(botao, alvo, id, x) {
  alvo.hidden = !alvo.hidden;
  botao.textContent = alvo.hidden ? 'Ver o texto' : 'Fechar o texto';
  if (alvo.hidden) return;
  const blocos = textoDaOracao(id);
  if (!blocos) {
    if (alvo.dataset.oe === id) return;
    alvo.dataset.oe = id;
    alvo.innerHTML = `<div class="barra"><span class="pequeno suave">Traga as orações uma vez e elas abrem aqui no nosso formato, também sem internet.</span><a class="btn peq primario" href="#/ajustes/oracoes">Trazer as orações</a></div>
      <iframe class="oe-quadro" src="${esc(urlOracao(id))}" title="${esc(nomeOracao(id))}" loading="lazy" referrerpolicy="no-referrer"></iframe>`;
    return;
  }
  const itemDa = c => itemDaOracao(x, c);
  alvo.innerHTML = htmlOracao(blocos, esc, c => { const it = itemDa(c); return it ? `<details class="o-canto" data-canto="${c}"><summary>Cifra: ${esc(musica(it.chave).nome)}</summary></details>` : ''; });
  alvo.querySelectorAll('[data-canto]').forEach(d => d.addEventListener('toggle', () => {
    d.querySelector('summary ~ *')?.remove();
    if (!d.open) return;
    const it = itemDa(d.dataset.canto), m = musica(it.chave);
    d.append(painelCifra(m, { tomAlvo: it.tom || estado.tons[m.chave] || m.tom, compacto: true, aoMudarTom: t => { it.tom = t; salvarMissas(); lembrarTom(m, t); } }));
  }));
}

// Impressão (botão Imprimir ou Ctrl+P): a oração sai inteira, com a cifra de cada canto dela no lugar em que é cantado;
// montada só na hora de imprimir, para sair no tom que está na tela
function encherParaImprimir(alvo, id, x, corpo) {
  const blocos = textoDaOracao(id); if (!blocos) return;
  corpo.querySelectorAll('.ja-na-oracao').forEach(s => s.classList.remove('ja-na-oracao'));
  alvo.innerHTML = htmlOracao(blocos, esc, c => (itemDaOracao(x, c) ? `<div class="o-canto" data-canto="${c}"></div>` : ''));
  alvo.querySelectorAll('[data-canto]').forEach(d => {
    const it = itemDaOracao(x, d.dataset.canto), m = musica(it.chave);
    const tom = it.tom || estado.tons[m.chave] || m.tom;
    d.innerHTML = `<b>${esc(it.rotulo)}: ${esc(m.nome)}${tom ? ` (tom: ${esc(tom)})` : ''}</b>`;
    d.append(painelCifra(m, { tomAlvo: tom, compacto: true }));
    corpo.querySelectorAll('.missa-cancao').forEach(s => { if (s.itemDaMissa === it) s.classList.add('ja-na-oracao'); });
  });
}
const montarParaImprimir = () => document.querySelectorAll('.oe-imprimir').forEach(a => a.encher?.());
window.addEventListener('beforeprint', montarParaImprimir);
window.addEventListener('afterprint', () => {
  document.querySelectorAll('.oe-imprimir').forEach(a => { a.innerHTML = ''; });
  document.querySelectorAll('.ja-na-oracao').forEach(s => s.classList.remove('ja-na-oracao'));
});

// Escolher o canto de uma parte: já filtra pelo tempo da missa e pela parte, em ordem alfabética
function escolherCanto(x, it, aoEscolher) {
  const parteDaVez = parteParaBusca(it);
  const f = { termo: '', tempo: x.tempo, parte: parteDaVez, fav: false };
  const tx = estado.taxonomia;
  const { el, fechar } = modal(`
    <div class="barra" style="justify-content:space-between;margin-top:0"><b>${esc(it.rotulo)}</b><button class="btn peq" data-fechar>Fechar</button></div>
    <input type="search" id="b" placeholder="Buscar título ou letra">
    <div class="filtros">
      <select id="t"><option value="">Todos os tempos</option>${ORDEM_TEMPOS.filter(t => tx.tempos[t]).map(t => `<option value="${t}" ${f.tempo === t ? 'selected' : ''}>${esc(tx.tempos[t])}</option>`).join('')}</select>
      <select id="p"><option value="">Todas as partes</option>${Object.entries(tx.partes).map(([k, v]) => `<option value="${k}" ${f.parte === +k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
    </div>
    <div class="barra" style="margin-top:8px">
      <button class="chip fav-chip" id="fav" aria-pressed="false" title="Mostrar só as músicas que você marcou no coração">Favoritas</button>
      <button class="btn peq primario" id="minha" title="Digitar ou colar uma cifra sua; ela entra nesta parte da missa">Colocar uma cifra minha</button>
      ${it.chave ? '<button class="btn peq perigo" id="limpar">Deixar sem canto</button>' : ''}
    </div>
    <p class="pequeno suave" id="n"></p><div id="r"></div>`);
  const desenhar = () => {
    const opcao = m => ({ href: '#', tom: estado.tons[m.chave] || m.tom });
    if (f.fav) {
      const fav = buscarFavoritas({ termo: f.termo, tempo: f.tempo ?? null, parte: f.parte ?? null });
      el.querySelector('#n').textContent = `${fav.total} ${fav.total === 1 ? 'favorita' : 'favoritas'}`;
      el.querySelector('#r').innerHTML = listaFavoritas(fav, opcao, { rotulo: [f.parte != null && (f.parte === parteDaVez ? it.rotulo : tx.partes[f.parte]), f.tempo != null && tx.tempos[f.tempo]].filter(Boolean).join(' · '), termo: f.termo });
      return;
    }
    const res = buscar({ termo: f.termo, tempo: f.tempo ?? null, parte: f.parte ?? null, agrupar: true });
    el.querySelector('#n').textContent = `${res.length} cantos`;
    el.querySelector('#r').innerHTML = f.termo ? res.slice(0, 200).map(m => itemMusica(m, opcao(m))).join('') || '<p class="vazio">Nada encontrado.</p>' : listaAlfabetica(res, opcao);
  };
  el.querySelector('#b').oninput = e => { f.termo = e.target.value; desenhar(); };
  el.querySelector('#t').onchange = e => { f.tempo = +e.target.value || null; desenhar(); };
  el.querySelector('#p').onchange = e => { f.parte = +e.target.value || null; desenhar(); };
  el.querySelector('#fav').onclick = e => { f.fav = !f.fav; e.currentTarget.setAttribute('aria-pressed', f.fav); desenhar(); };
  el.querySelector('#limpar')?.addEventListener('click', () => { it.chave = null; it.tom = null; fechar(); aoEscolher(); });
  el.querySelector('#minha').addEventListener('click', () => {
    fechar();
    const voltar = location.hash || '#/missa/' + x.id;
    telaEditar(null, { partes: it.parte ? [it.parte] : [], tempos: x.tempo ? [x.tempo] : [] }, {
      voltar, aposSalvar: ch => { trocarChave(it, ch); salvar(); aviso('Cifra salva e colocada nesta parte da missa'); irPara(voltar); } });
  });
  el.querySelector('#r').addEventListener('click', e => {
    const a = e.target.closest('[data-chave]'); if (!a) return;
    e.preventDefault();
    const m = musica(a.dataset.chave);
    const escolher = ch => { trocarChave(it, ch); fechar(); aoEscolher(); };
    if (f.fav || m.totalVersoes < 2) return escolher(m.chave);   // a favorita já é uma versão escolhida
    // Mais de uma melodia: escolher a versão
    const r = el.querySelector('#r');
    const rolagem = el.scrollTop;
    r.innerHTML = `<button class="btn peq" id="voltar">‹ Voltar à lista</button><h2>${esc(m.nome)}: qual versão?</h2><div id="v"></div>`;
    el.scrollTop = r.offsetTop - 10;
    listaVersoes(r.querySelector('#v'), m, escolher);
    r.querySelector('#voltar').onclick = ev => { ev.stopPropagation(); desenhar(); el.scrollTop = rolagem; };
  });
  desenhar();
  el.querySelector('#b').focus();
}

function trocarChave(it, chave) {
  it.chave = chave;
  it.tom = estado.tons[chave] || null;
  if (chave && it.modo) it.modo = 'cantada';
}

// Lista as versões de uma música com prévia das primeiras linhas, para comparar as melodias
export function listaVersoes(alvo, m, aoEscolher) {
  alvo.innerHTML = versoes(m).map(v => {
    const r = rotuloVersao(v);
    const previa = (v.chordpro || '').split('\n').filter(l => l.trim()).slice(0, 2).join('\n');
    return `<button class="item versao-item${v.chave === m.chave ? ' atual' : ''}" data-v="${esc(v.chave)}" style="width:100%;text-align:left;align-items:flex-start">
      <span class="tom">${esc(estado.tons[v.chave] || v.tom || '—')}</span>
      <span class="info"><span class="nome">${esc(r.titulo)}</span>${r.desc ? `<div class="comp">${esc(r.desc)}</div>` : ''}
        ${previa ? `<pre class="previa">${esc(previa.replace(/\[([^\]]*)\]/g, '[$1]'))}</pre>` : ''}</span></button>`;
  }).join('');
  alvo.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { e.stopPropagation(); aoEscolher(b.dataset.v); } };
}

// A partir da tela de uma música: colocar numa missa existente ou nova
export function escolherMissaPara(m, tom) {
  const colocar = x => {
    const { el, fechar } = modal(`<h2 style="margin-top:0">Em qual parte de “${esc(x.titulo)}”?</h2>
      ${x.itens.map((it, i) => `<button class="item" style="width:100%;text-align:left" data-i="${i}"><span class="info"><span class="nome">${esc(it.rotulo)}</span>
        <div class="comp">${it.chave && musica(it.chave) ? 'Substituir: ' + esc(musica(it.chave).nome) : 'vazio'}</div></span>
        ${(m.partes || []).includes(it.parte) ? '<span class="selo">sugerido</span>' : ''}</button>`).join('')}
      <button class="btn" id="nova-parte">Nova parte no fim</button>`);
    const pronto = () => { salvar(); fechar(); aviso(`Adicionada a “${x.titulo}”`); };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      Object.assign(x.itens[+b.dataset.i], { chave: m.chave, tom: tom && tom !== m.tom ? tom : null }, x.itens[+b.dataset.i].modo ? { modo: 'cantada' } : {});
      pronto();
    });
    el.querySelector('#nova-parte').onclick = () => {
      const parte = m.partes?.[0] || null;
      x.itens.push({ rotulo: parte ? nomeParte(parte).split(' / ')[0] : 'Canto', parte, chave: m.chave, tom: tom && tom !== m.tom ? tom : null });
      pronto();
    };
  };
  const missas = estado.missas.filter(x => !x.arquivada).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  const { el, fechar } = modal(`<h2 style="margin-top:0">Pôr “${esc(m.nome)}” na missa</h2>
    ${missas.map(x => `<button class="item" style="width:100%;text-align:left" data-id="${x.id}"><span class="info"><span class="nome">${esc(x.titulo)}</span>
      <div class="comp">${x.data ? new Date(x.data + 'T12:00').toLocaleDateString('pt-BR') : ''}</div></span></button>`).join('')}
    <div class="barra"><button class="btn primario" id="nova">Nova missa</button><button class="btn" data-fechar>Cancelar</button></div>`);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    fechar(); colocar(achar(b.dataset.id));
  });
  el.querySelector('#nova').onclick = () => { fechar(); novaMissa(colocar); };
}
