// Progresso dos estudos (lições, treinos, pontos e conquistas): o que vai para a conta e para o backup, e como juntar o de
// dois aparelhos sem perder o que foi feito em cada um. Contas puras, sem tela.
const CAMPOS = ['aprender', 'treino', 'metas'];
const objeto = v => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const chaves = o => Object.keys(o).filter(k => k !== '__proto__');

// cópia só do progresso; 'ultimo' (a tela em que a pessoa estava) é de cada aparelho e não vai
export function extrairEstudo(prefs) {
  const r = {};
  for (const c of CAMPOS) if (objeto(prefs?.[c])) r[c] = JSON.parse(JSON.stringify(prefs[c]));
  delete r.aprender?.ultimo;
  return r;
}

// texto igual para dados iguais, seja qual for a ordem das chaves
const ordenar = v => Array.isArray(v) ? v.map(ordenar) : objeto(v) ? Object.fromEntries(chaves(v).sort().map(k => [k, ordenar(v[k])])) : v;
export const assinatura = estudo => JSON.stringify(ordenar(estudo));

// junta b em a. bNovo diz qual lado mudou por último: é ele que vale quando os dois discordam (marcar/desmarcar, meta…).
// O que só existe de um lado fica; pontos, recordes e datas de estudo ficam com o maior.
function juntar(a, b, bNovo, caminho) {
  if (a === undefined) return b;
  if (b === undefined) return a;
  const [campo, parte] = caminho, chave = caminho.at(-1);
  if (Array.isArray(a) && Array.isArray(b)) {
    if (campo !== 'treino' || parte !== 'sessoes') return bNovo ? b : a;
    const porData = new Map([...(bNovo ? a : b), ...(bNovo ? b : a)].map(s => [s.d, s]));
    return [...porData.values()].sort((x, y) => x.d - y.d).slice(-20);
  }
  if (objeto(a) && objeto(b)) {
    // nota de um item de treino: vale o registro mais recente inteiro, mas o recorde não se perde
    if (Array.isArray(a.hist) && Array.isArray(b.hist)) {
      const recente = (b.data || 0) > (a.data || 0) || ((b.data || 0) === (a.data || 0) && bNovo) ? b : a;
      return { ...recente, melhor: Math.max(a.melhor || 0, b.melhor || 0) };
    }
    return Object.fromEntries([...new Set([...chaves(a), ...chaves(b)])].map(k => [k, juntar(a[k], b[k], bNovo, [...caminho, k])]));
  }
  if (typeof a === 'number' && typeof b === 'number' && chave !== 'meta' && chave !== 'bpm' && !caminho.includes('tempos')) return Math.max(a, b);
  if (chave === 'cumprido') return a || b;
  if (campo === 'metas' && parte === 'conquistas') return a < b ? a : b;      // ganha na primeira data
  return bNovo ? b : a;
}
export function juntarEstudo(a, b, bNovo) {
  const r = {};
  for (const c of CAMPOS) {
    const v = juntar(a?.[c], b?.[c], bNovo, [c]);
    if (objeto(v)) r[c] = v;
  }
  if (r.metas?.dias) for (const antigo of Object.keys(r.metas.dias).sort().slice(0, -120)) delete r.metas.dias[antigo];
  return r;
}

// muda os objetos que já existem (as telas abertas guardam referências a eles), em vez de trocá-los
function copiar(destino, origem) {
  for (const k of chaves(destino)) if (!Object.hasOwn(origem, k)) delete destino[k];
  for (const k of chaves(origem)) {
    const v = origem[k];
    if (objeto(v) && objeto(destino[k])) copiar(destino[k], v);
    else if (Array.isArray(v) && Array.isArray(destino[k])) destino[k].splice(0, destino[k].length, ...v);
    else destino[k] = v;
  }
}
export function aplicarEstudo(prefs, estudo) {
  for (const c of CAMPOS) {
    if (!objeto(estudo[c])) continue;
    const ultimo = c === 'aprender' ? prefs.aprender?.ultimo : undefined;
    copiar(prefs[c] ||= {}, estudo[c]);
    if (ultimo !== undefined) prefs.aprender.ultimo = ultimo;
  }
}
export function apagarEstudo(prefs) {
  for (const c of CAMPOS) delete prefs[c];
  delete prefs.estudoEm; delete prefs.estudoDe;
}
