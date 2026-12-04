// Sumário: todas as músicas numeradas, separadas por tempo litúrgico e, dentro dele, por parte da missa;
// no fim, as sugestões de repertório da Arquidiocese (uma por data, como na escolha do repertório da missa)
import { estado, musica, carregarRepertorios } from './dados.js';
import { esc, aviso, ORDEM_TEMPOS, ORDEM_PARTES, COR_TEMPO, nomeTempo, nomeParte } from './ui.js';
import { itensDoRepertorio, missaDaData, tempoPorData } from './missas.js';

const COR_REPERTORIO = '#2468b0';
const hojeIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const dataLonga = iso => new Date(iso + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).replace('.', '');

export function telaSumario(tela) {
  // uma entrada por música (as versões compartilham o número); tempos e partes somados de todas as versões
  const entradas = [...estado.grupos.values()].map(vs => {
    const tempos = new Set(), partes = new Set();
    vs.forEach(m => { (m.tempos || []).forEach(t => tempos.add(t)); (m.partes || []).forEach(p => partes.add(p)); });
    const principal = vs.find(m => m.origem === 'arquipoa') || vs[0];
    return { num: principal.num, nome: principal.nome, chave: principal.chave, versoes: vs.length, tempos, partes };
  }).sort((a, b) => a.num - b.num);
  const secoes = [...ORDEM_TEMPOS.filter(t => estado.taxonomia.tempos[t]).map(t => ({ id: 't' + t, titulo: nomeTempo(t), cor: COR_TEMPO[t], itens: entradas.filter(e => e.tempos.has(t)) })),
    { id: 'sem', titulo: 'Uso geral (sem tempo próprio)', cor: 'var(--suave, #888)', itens: entradas.filter(e => !e.tempos.size) }].filter(s => s.itens.length);
  const linha = e => `<a class="sum-item" href="#/musica/${esc(e.chave)}"><span class="num">${e.num}</span><span class="sum-nome">${esc(e.nome)}</span>${e.versoes > 1 ? `<span class="pequeno suave">${e.versoes} versões</span>` : ''}</a>`;
  const porParte = itens => {
    const blocos = [];
    const usados = new Set();
    for (const p of [...ORDEM_PARTES, ...Object.keys(estado.taxonomia.partes).map(Number).filter(p => !ORDEM_PARTES.includes(p))]) {
      const lista = itens.filter(e => !usados.has(e) && e.partes.has(p));
      if (!lista.length) continue;
      lista.forEach(e => usados.add(e));
      blocos.push(`<h3 class="sum-parte">${esc(nomeParte(p))} <span class="pequeno suave">(${lista.length})</span></h3>${lista.map(linha).join('')}`);
    }
    const resto = itens.filter(e => !usados.has(e));
    if (resto.length) blocos.push(`<h3 class="sum-parte">Outros cantos <span class="pequeno suave">(${resto.length})</span></h3>${resto.map(linha).join('')}`);
    return blocos.join('');
  };
  tela.innerHTML = `
    <h1>Sumário</h1>
    <p class="pequeno suave">${entradas.length} músicas numeradas em ordem alfabética. Toque num tempo para abrir; cada música aparece em todos os tempos em que é usada. Para ir direto a um número, digite-o na busca de Músicas.</p>
    <div class="sum-indice nao-imprimir">${secoes.map(s => `<button class="btn peq" data-ir="${s.id}" style="border-color:${s.cor}">${esc(s.titulo)} <span class="suave">${s.itens.length}</span></button>`).join('')}<button class="btn peq" data-ir="rep" style="border-color:${COR_REPERTORIO}" hidden>Sugestões de repertório <span class="suave"></span></button></div>
    ${secoes.map(s => `<details class="sum-tempo" id="sum-${s.id}" style="--cor:${s.cor}"><summary><b>${esc(s.titulo)}</b> <span class="pequeno suave">${s.itens.length} músicas</span></summary>${porParte(s.itens)}</details>`).join('')}
    <details class="sum-tempo nao-imprimir" id="sum-rep" style="--cor:${COR_REPERTORIO}" hidden><summary><b>Sugestões de repertório</b> <span class="pequeno suave"></span></summary><div class="sum-reps"></div></details>`;
  tela.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => {
    const d = tela.querySelector('#sum-' + b.dataset.ir);
    d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  mostrarRepertorios(tela);
}

// Repertórios: os de hoje em diante primeiro (o mais próximo no alto), depois os anteriores e os sem data.
// Cada um abre como os tempos: cantos por parte da missa, com número e nome; os cantos só são montados ao abrir.
async function mostrarRepertorios(tela) {
  const reps = (await carregarRepertorios()).filter(r => r.musicas?.length);
  const secao = tela.querySelector('#sum-rep');
  if (!secao?.isConnected || !reps.length) return;
  const ontem = new Date(Date.now() - 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const datados = reps.filter(r => r.data);
  const proximos = datados.filter(r => r.data >= ontem).sort((a, b) => a.data.localeCompare(b.data));
  const anteriores = datados.filter(r => r.data < ontem).sort((a, b) => b.data.localeCompare(a.data));
  const semData = reps.filter(r => !r.data);
  const cabecalho = r => {
    if (!r.data) return `<b>${esc(r.nome)}</b>`;
    // a missa da noite de 24/12 já é do Natal, embora a data caia no Advento
    const t = /natal/i.test(r.nome) ? 4 : tempoPorData(new Date(r.data + 'T12:00'));
    return `<span class="sum-rep-data">${esc(dataLonga(r.data))}</span> · <b>${esc(r.nome)}</b>`
      + (t ? ` <span class="sum-rep-tempo" style="--cor:${COR_TEMPO[t] || 'var(--suave)'}">${esc(nomeTempo(t))}</span>` : '');
  };
  const item = r => `<details class="sum-rep" data-id="${esc(r.id)}"><summary>${cabecalho(r)}</summary></details>`;
  const grupo = (titulo, lista) => lista.length ? `<h3 class="sum-parte">${titulo} <span class="pequeno suave">(${lista.length})</span></h3>${lista.map(item).join('')}` : '';
  secao.querySelector('.sum-reps').innerHTML = grupo('Próximas celebrações', proximos) + grupo('Anteriores', anteriores) + grupo('Sem data', semData);
  secao.querySelector('summary .suave').textContent = `${reps.length} repertórios`;
  const botao = tela.querySelector('[data-ir="rep"]');
  botao.querySelector('.suave').textContent = reps.length;
  botao.hidden = secao.hidden = false;

  const porId = new Map(reps.map(r => [String(r.id), r]));
  secao.querySelectorAll('details.sum-rep').forEach(d => d.addEventListener('toggle', () => {
    if (!d.open || d.dataset.montado) return;
    d.dataset.montado = '1';
    const r = porId.get(d.dataset.id);
    const blocos = [];
    for (const it of itensDoRepertorio(r).itens) {
      const m = it.chave && musica(it.chave);
      if (!m) continue;
      blocos.push(`<h3 class="sum-parte">${esc(it.rotulo)}${it.tom ? ` <span class="pequeno suave">(tom ${esc(it.tom)})</span>` : ''}</h3>`
        + `<a class="sum-item" href="#/musica/${esc(m.chave)}"><span class="num">${m.num ?? ''}</span><span class="sum-nome">${esc(m.nome)}</span></a>`);
    }
    const temMissa = r.data && estado.missas.some(x => x.data === r.data);
    d.insertAdjacentHTML('beforeend', `<div class="sum-rep-corpo">${blocos.join('') || '<p class="pequeno suave">Nenhum canto deste repertório está no acervo.</p>'}`
      + (r.data ? `<button class="btn peq primario sum-rep-usar">${temMissa ? 'Abrir a missa deste dia' : 'Montar a missa com estes cantos'}</button>` : '') + '</div>');
    const b = d.querySelector('.sum-rep-usar');
    if (b) b.onclick = async () => {
      b.disabled = true;
      try { const x = await missaDaData(r.data); aviso(`Missa “${x.titulo}” pronta`); location.hash = '#/missa/' + x.id; }
      finally { b.disabled = false; }
    };
  }));
  // o fim de semana mais próximo já vem aberto
  const primeiro = secao.querySelector('details.sum-rep');
  if (proximos.length && primeiro) primeiro.open = true;
}
