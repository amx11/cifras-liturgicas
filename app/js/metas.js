// Metas e recompensas do estudo: meta do dia, dias seguidos, pontos com níveis e conquistas. Fica em estado.prefs.metas
import { estado, salvarPrefs } from './dados.js';
import { aviso } from './ui.js';

export const METAS = [[1, 'Leve'], [2, 'Normal'], [3, 'Forte']];
export const NIVEIS_PONTOS = [[0, 'Iniciante'], [100, 'Aprendiz'], [300, 'Músico'], [700, 'Instrumentista'], [1500, 'Ministro de música']];
const tipo = (m, t) => m.tipos?.[t] || 0;
export const CONQUISTAS = [
  { id: 'primeiro', nome: 'Primeiro passo', como: 'Fazer a primeira atividade', vale: m => m.pontos > 0 },
  { id: 'seq3', nome: 'Três dias seguidos', como: 'Cumprir a meta 3 dias seguidos', vale: m => m.melhor >= 3 },
  { id: 'seq7', nome: 'Uma semana inteira', como: 'Cumprir a meta 7 dias seguidos', vale: m => m.melhor >= 7 },
  { id: 'seq30', nome: 'Um mês de fidelidade', como: 'Cumprir a meta 30 dias seguidos', vale: m => m.melhor >= 30 },
  { id: 'licao5', nome: 'Aluno aplicado', como: 'Concluir 5 lições', vale: m => tipo(m, 'licao') >= 5 },
  { id: 'licao20', nome: 'Estudioso', como: 'Concluir 20 lições', vale: m => tipo(m, 'licao') >= 20 },
  { id: 'excelente', nome: 'Nota excelente', como: 'Tirar 85 ou mais num treino', vale: m => tipo(m, 'excelente') >= 1 },
  { id: 'treino25', nome: 'Treino constante', como: 'Fazer 25 treinos', vale: m => tipo(m, 'treino') >= 25 },
  { id: 'canto1', nome: 'Primeiro canto', como: 'Tocar um canto do começo ao fim', vale: m => tipo(m, 'canto') >= 1 },
  { id: 'canto10', nome: 'Repertório', como: 'Tocar cantos até o fim 10 vezes', vale: m => tipo(m, 'canto') >= 10 },
  { id: 'pontos500', nome: '500 pontos', como: 'Juntar 500 pontos', vale: m => m.pontos >= 500 },
];

const doisDigitos = n => String(n).padStart(2, '0');
export const chaveDoDia = (quando = Date.now()) => { const d = new Date(quando); return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`; };
const diaAntes = (quando, n) => { const d = new Date(quando); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };

export const novasMetas = () => ({ meta: 2, pontos: 0, tipos: {}, dias: {}, premiados: {}, conquistas: {}, melhor: 0 });
export const feitasNoDia = (m, quando) => Object.keys(m.dias[chaveDoDia(quando)]?.feitas || {}).length;
const cumprido = (m, quando) => !!m.dias[chaveDoDia(quando)]?.cumprido;
// dias seguidos com a meta cumprida; o dia de hoje ainda por cumprir não quebra a sequência
export function sequencia(m, agora = Date.now()) {
  let n = 0, i = cumprido(m, agora) ? 0 : 1;
  while (cumprido(m, diaAntes(agora, i))) { n++; i++; }
  return n;
}
export const semana = (m, agora = Date.now()) => Array.from({ length: 7 }, (_, k) => { const t = diaAntes(agora, 6 - k); return { dia: 'DSTQQSS'[new Date(t).getDay()], cumprido: cumprido(m, t), hoje: k === 6 }; });
export function nivel(pontos) {
  const i = NIVEIS_PONTOS.findLastIndex(([p]) => pontos >= p), prox = NIVEIS_PONTOS[i + 1];
  return { nome: NIVEIS_PONTOS[i][1], falta: prox ? prox[0] - pontos : 0, proximo: prox?.[1] || null };
}

// anota uma atividade em `m`. A chave começa pelo tipo ('licao:…', 'treino:…', 'passo:…', 'canto:…'). A mesma atividade
// conta uma vez por dia (umaVez: uma vez só, como concluir uma lição).
// Devolve { contou, cumpriu (a meta de hoje fechou agora), novas: conquistas ganhas agora }
export function anotar(m, chave, pontos, { umaVez = false, excelente = false } = {}, agora = Date.now()) {
  const dia = chaveDoDia(agora), reg = (m.dias[dia] ||= { feitas: {} });
  if (reg.feitas[chave] || (umaVez && m.premiados[chave])) return { contou: false, cumpriu: false, novas: [] };
  reg.feitas[chave] = 1;
  if (umaVez) m.premiados[chave] = 1;
  m.pontos += pontos;
  const t = chave.split(':')[0];
  m.tipos[t] = (m.tipos[t] || 0) + 1;
  if (excelente) m.tipos.excelente = (m.tipos.excelente || 0) + 1;
  const cumpriu = !reg.cumprido && Object.keys(reg.feitas).length >= m.meta;
  if (cumpriu) reg.cumprido = true;
  m.melhor = Math.max(m.melhor, sequencia(m, agora));
  const novas = CONQUISTAS.filter(c => !m.conquistas[c.id] && c.vale(m));
  for (const c of novas) m.conquistas[c.id] = dia;
  for (const antigo of Object.keys(m.dias).sort().slice(0, -120)) delete m.dias[antigo];
  return { contou: true, cumpriu, novas };
}

export const metas = () => (estado.prefs.metas ||= novasMetas());
export function registrar(chave, pontos, opcoes) {
  const m = metas(), r = anotar(m, chave, pontos, opcoes);
  if (!r.contou) return r;
  salvarPrefs();
  const recados = [];
  if (r.cumpriu) { const s = sequencia(m); recados.push(`Meta de hoje cumprida! ${s} ${s === 1 ? 'dia' : 'dias seguidos'}.`); }
  if (r.novas.length) recados.push(`Conquista: ${r.novas.map(c => c.nome).join(', ')}.`);
  aviso(recados.join(' ') || `+${pontos} pontos`, recados.length ? 5000 : 1800);
  return r;
}

const barra = (v, t) => `<div class="pr-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${t}" aria-valuenow="${v}"><div style="width:${t ? Math.min(100, Math.round(100 * v / t)) : 0}%"></div></div>`;

export function cartaoDeMetas() {
  const m = metas(), hoje = Math.min(feitasNoDia(m), m.meta), s = sequencia(m), n = nivel(m.pontos);
  return `<a class="cartao mt" href="#/aprender/metas"><div class="mt-topo"><b>Meta de hoje: ${hoje} de ${m.meta}</b><span>${s} ${s === 1 ? 'dia seguido' : 'dias seguidos'}</span></div>
    ${barra(hoje, m.meta)}<div class="mt-topo pequeno suave"><span>${n.nome} · ${m.pontos} pontos</span><span>Ver conquistas</span></div></a>`;
}

export function telaMetas(tela, api) {
  const m = metas(), hoje = feitasNoDia(m), s = sequencia(m), n = nivel(m.pontos);
  tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="#/aprender">← Lições</a></p><h1>Metas e conquistas</h1>
    <section class="cartao"><h2>Hoje</h2><p>${Math.min(hoje, m.meta)} de ${m.meta} ${m.meta === 1 ? 'atividade' : 'atividades'}${hoje >= m.meta ? '. <b>Meta cumprida!</b>' : ''}</p>${barra(hoje, m.meta)}
      <p class="pequeno suave">Vale: concluir uma lição, fazer um treino, avançar um passo de um canto ou tocar um canto até o fim.</p>
      <div class="ap-cursos" role="group" aria-label="Meta diária">${METAS.map(([k, nome]) => `<button type="button" class="btn peq ${k === m.meta ? 'primario' : ''}" data-meta="${k}" aria-pressed="${k === m.meta}">${nome}: ${k} por dia</button>`).join('')}</div></section>
    <section class="cartao"><h2>${s} ${s === 1 ? 'dia seguido' : 'dias seguidos'}</h2><p class="pequeno suave">Sua melhor sequência: ${m.melhor}.</p>
      <div class="mt-semana">${semana(m).map(d => `<span class="${d.cumprido ? 'feito' : ''} ${d.hoje ? 'hoje' : ''}">${d.cumprido ? '✓' : d.dia}</span>`).join('')}</div></section>
    <section class="cartao"><h2>${n.nome}</h2><p>${m.pontos} pontos${n.proximo ? `. Faltam ${n.falta} para <b>${n.proximo}</b>.` : '. Você chegou ao último nível.'}</p></section>
    <section class="cartao"><h2>Conquistas</h2><p class="pequeno suave">${CONQUISTAS.filter(c => m.conquistas[c.id]).length} de ${CONQUISTAS.length}</p>
      <ul class="mt-lista">${CONQUISTAS.map(c => `<li class="${m.conquistas[c.id] ? 'ganha' : ''}"><span class="ap-n">${m.conquistas[c.id] ? '✓' : ''}</span><span><b>${c.nome}</b><br><span class="pequeno suave">${c.como}${m.conquistas[c.id] ? ` · ganha em ${m.conquistas[c.id].split('-').reverse().join('/')}` : ''}</span></span></li>`).join('')}</ul></section>`;
  tela.querySelectorAll('[data-meta]').forEach(b => b.onclick = () => {
    m.meta = +b.dataset.meta;
    // baixar a meta depois de já ter feito o bastante fecha o dia
    const reg = m.dias[chaveDoDia()];
    if (reg && Object.keys(reg.feitas).length >= m.meta) { reg.cumprido = true; m.melhor = Math.max(m.melhor, sequencia(m)); }
    salvarPrefs(); telaMetas(tela, api);
  });
}
