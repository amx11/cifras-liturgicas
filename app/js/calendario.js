// Tela do calendário litúrgico (em Missas): um mês por vez, cada dia com a celebração, o grau, a cor litúrgica,
// os santos do dia e, ao tocar, o repertório da Arquidiocese (se houver) e o botão para montar a missa daquele dia.
import { estado, carregarRepertorios, salvarPrefs } from './dados.js';
import { esc } from './ui.js';
import { mesLiturgico, diaLiturgico, iso } from './calendario-liturgico.js';

const hoje = () => iso(new Date());
const nomeMes = (ano, mes) => { const s = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };

export function montarCalendario(el, { aoMontar } = {}) {
  const agora = new Date();
  let ano = agora.getFullYear(), mes = agora.getMonth() + 1;
  let reps = [];
  carregarRepertorios().then(l => { reps = l || []; desenhar(); }).catch(() => {});

  el.innerHTML = `<div class="cal">
    <div class="cal-nav">
      <button class="btn peq" data-mes="-1" aria-label="Mês anterior">‹</button>
      <h3 class="cal-titulo" aria-live="polite"></h3>
      <button class="btn peq" data-mes="1" aria-label="Próximo mês">›</button>
      <button class="btn peq" data-hoje>Hoje</button>
    </div>
    <p class="pequeno suave cal-ano"></p>
    <div class="cal-lista"></div>
  </div>`;
  const lista = el.querySelector('.cal-lista');

  const linha = d => {
    const [, , dd] = d.data.split('-');
    const forte = d.domingo || d.principal.grau === 'S' || d.principal.grau === 'F';
    const grau = d.principal.nomeGrau && d.principal.grau !== 'D' ? d.principal.nomeGrau : '';
    const sub = [grau, d.outras.length ? `e mais ${d.outras.length} ${d.outras.length > 1 ? 'santos' : 'santo'}` : ''].filter(Boolean).join(', ');
    return `<details class="cal-dia${d.domingo ? ' dom' : ''}${d.data === hoje() ? ' hoje' : ''}" data-dia="${d.data}"${d.data === hoje() ? ' open' : ''}>
      <summary><span class="cal-num"><b>${dd}</b><small>${d.diaSemana.slice(0, 3)}</small></span>
        <span class="cal-cor" style="background:${d.cssCor}" title="Cor litúrgica: ${esc(d.nomeCor)}"></span>
        <span class="cal-txt">${forte ? `<b>${esc(d.principal.nome)}</b>` : esc(d.principal.nome)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></summary>
      <div class="cal-corpo"></div>
    </details>`;
  };

  const corpo = d => {
    const rep = reps.find(r => r.data === d.data && r.musicas?.length);
    const missa = estado.missas.find(x => x.data === d.data);
    return [
      d.principal.nota ? `<p class="pequeno">${esc(d.principal.nota)}</p>` : '',
      d.diaDoTempo ? `<p class="pequeno suave">Dia do tempo: ${esc(d.diaDoTempo)}</p>` : '',
      d.outras.length ? `<ul class="cal-outras">${d.outras.map(o => `<li>${esc(o.nome)} <span class="suave">(${esc(o.nomeGrau.toLowerCase())})</span></li>`).join('')}</ul>` : '',
      `<p class="pequeno">Cor litúrgica: <b>${esc(d.nomeCor)}</b>. ${esc(d.nomeTempo)}, ano ${d.anoDominical} nos domingos e ano ${d.anoFerial} nos dias de semana.</p>`,
      rep ? `<p class="pequeno">Repertório da Arquidiocese: <b>${esc(rep.nome)}</b></p>` : '',
      missa ? `<a class="btn peq primario" href="#/missa/${esc(missa.id)}">Abrir a missa deste dia</a>`
        : `<button class="btn peq primario" data-montar="${d.data}">Montar a missa deste dia</button>`,
    ].join('');
  };

  function desenhar(rolarHoje = false) {
    const dias = mesLiturgico(ano, mes);
    el.querySelector('.cal-titulo').textContent = nomeMes(ano, mes);
    const a = dias[0], z = dias[dias.length - 1];
    el.querySelector('.cal-ano').textContent = a.anoDominical === z.anoDominical
      ? `Ano litúrgico: domingos ano ${a.anoDominical}, dias de semana ano ${a.anoFerial}.`
      : `Muda o ano litúrgico no 1º domingo do Advento: domingos ano ${a.anoDominical} → ${z.anoDominical}, dias de semana ano ${a.anoFerial} → ${z.anoFerial}.`;
    lista.innerHTML = dias.map(linha).join('');
    const porData = new Map(dias.map(d => [d.data, d]));
    lista.querySelectorAll('details.cal-dia').forEach(det => {
      const preencher = () => { if (det.open && !det.dataset.ok) { det.dataset.ok = '1'; det.querySelector('.cal-corpo').innerHTML = corpo(porData.get(det.dataset.dia)); } };
      det.addEventListener('toggle', preencher); preencher();
    });
    if (rolarHoje) lista.querySelector('.hoje')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  el.querySelectorAll('[data-mes]').forEach(b => b.onclick = () => {
    mes += +b.dataset.mes;
    if (mes < 1) { mes = 12; ano--; } else if (mes > 12) { mes = 1; ano++; }
    desenhar();
  });
  el.querySelector('[data-hoje]').onclick = () => { const n = new Date(); ano = n.getFullYear(); mes = n.getMonth() + 1; desenhar(true); };
  lista.addEventListener('click', e => { const b = e.target.closest('[data-montar]'); if (b) aoMontar?.(b.dataset.montar); });
  desenhar();
}

// Liturgia diária: escolhe o dia (‹ ›) e a opção (1 ou 2); mostra a celebração do dia (grau, cor, tempo, santos, anos do
// ciclo) e as leituras em abas (1ª leitura, salmo, 2ª leitura, evangelho) no visual do app. O texto não fica no app:
// vem na hora do /api/leituras.php do cifraorante.com (entrada/api/leituras.php), e o aparelho guarda os dias já abertos
// para ler sem internet. Opção 1: qualquer dia; opção 2: só os dias do mês atual.
const API_LEITURAS = /(^|\.)cifraorante\.com$|^localhost$|^127\./.test(location.hostname) ? '/api/leituras.php' : 'https://cifraorante.com/api/leituras.php';
const GUARDA = 'cl-leituras', MAX_GUARDADAS = 60;
const dataLonga = x => x.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const lerGuarda = () => { try { return JSON.parse(localStorage.getItem(GUARDA)) || {}; } catch { return {}; } };
function guardar(chave, dados) {
  try {
    const g = lerGuarda(); g[chave] = { ...dados, guardado: Date.now() };
    const ks = Object.keys(g).sort((a, b) => g[b].guardado - g[a].guardado);
    ks.slice(MAX_GUARDADAS).forEach(k => delete g[k]);
    localStorage.setItem(GUARDA, JSON.stringify(g));
  } catch { /* sem espaço ou bloqueado: só não guarda */ }
}
async function buscarLeituras(fonte, data) {
  const chave = `${fonte}-${data}`, g = lerGuarda()[chave];
  if (g && (data < iso(new Date()) || Date.now() - g.guardado < 6 * 36e5)) return g;
  try {
    const r = await fetch(`${API_LEITURAS}?fonte=${fonte}&data=${data}`, { signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    if (!r.ok || j.erro) { if (g) return g; throw new Error(j.erro || 'Não foi possível buscar as leituras agora.'); }
    guardar(chave, j);
    return j;
  } catch (e) {
    if (g) return g;
    throw new Error(e.name === 'TypeError' || e.name === 'TimeoutError' ? 'Sem internet: as leituras deste dia ainda não foram abertas neste aparelho.' : e.message);
  }
}
// número de versículo: "1Consolai" ou "1 Naquele dia" → número pequeno
const versos = s => esc(s).replace(/(^|[\s.;:!?»”"(])(\d{1,3})(?![ªº°])(?=[\p{L}«“"]|\s[\p{Lu}«“"])/gu, '$1<sup class="lit-v">$2</sup>');
const linhaHtml = l => l.r ? `<p class="lit-refrao">R. ${esc(l.t)}</p>` : l.f ? `<p><b>${versos(l.t)}</b></p>` : `<p>${versos(l.t)}</p>`;

export function montarLiturgiaDiaria(el, { aoMontar } = {}) {
  const agora = new Date();
  let dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  let fonte = ['1', '2'].includes(estado.prefs.fonteLeituras) ? estado.prefs.fonteLeituras : '1';
  let aba = '1ª Leitura', pedido = 0;
  // próximo domingo (se hoje é domingo, o da semana que vem)
  const dom = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 7 - agora.getDay());
  const ds = diaLiturgico(dom);
  const missa = estado.missas.find(x => x.data === ds.data);
  el.innerHTML = `<div class="lit">
    <div class="cal-nav">
      <button class="btn peq" data-dia="-1" aria-label="Dia anterior">‹</button>
      <h3 class="cal-titulo lit-dia" aria-live="polite"></h3>
      <button class="btn peq" data-dia="1" aria-label="Próximo dia">›</button>
      <button class="btn peq" data-hoje>Hoje</button>
    </div>
    <div class="lit-info"></div>
    <h3 class="lit-tit">Leituras</h3>
    <div class="barra lit-fontes" role="group" aria-label="Opção das leituras"><button class="btn peq" data-fonte="1">Opção 1</button><button class="btn peq" data-fonte="2">Opção 2</button></div>
    <div class="lit-leituras" aria-live="polite"></div>
    <h3 class="lit-tit">Próximo domingo</h3>
    <p class="lit-nome"><span class="cal-cor" style="background:${ds.cssCor}"></span><span><b>${esc(ds.principal.nome)}</b><small class="suave">${esc(dataLonga(dom))}</small></span></p>
    <p class="pequeno lit-rep"></p>
    ${missa ? `<a class="btn peq primario" href="#/missa/${esc(missa.id)}">Abrir a missa do domingo</a>`
      : `<button class="btn peq primario" data-montar="${ds.data}">Montar a missa do domingo</button>`}
  </div>`;
  const caixa = el.querySelector('.lit-leituras');

  const info = () => {
    const d = diaLiturgico(dia);
    el.querySelector('.lit-dia').textContent = (d.data === iso(new Date()) ? 'Hoje, ' : '') + dataLonga(dia);
    el.querySelector('.lit-info').innerHTML = `
      <p class="lit-nome"><span class="cal-cor" style="background:${d.cssCor}"></span><b>${esc(d.principal.nome)}</b></p>
      ${d.principal.nomeGrau && d.principal.grau !== 'D' ? `<p class="pequeno">${esc(d.principal.nomeGrau)}</p>` : ''}
      ${d.principal.nota ? `<p class="pequeno">${esc(d.principal.nota)}</p>` : ''}
      ${d.diaDoTempo ? `<p class="pequeno suave">Dia do tempo: ${esc(d.diaDoTempo)}</p>` : ''}
      ${d.outras.length ? `<ul class="cal-outras">${d.outras.map(o => `<li>${esc(o.nome)} <span class="suave">(${esc(o.nomeGrau.toLowerCase())})</span></li>`).join('')}</ul>` : ''}
      <p class="pequeno">Cor litúrgica: <b>${esc(d.nomeCor)}</b>. ${esc(d.nomeTempo)}, ano ${d.anoDominical} nos domingos e ano ${d.anoFerial} nos dias de semana.</p>`;
    leituras();
  };
  const leituras = async () => {
    el.querySelectorAll('[data-fonte]').forEach(b => {
      const ativo = b.dataset.fonte === fonte;
      b.classList.toggle('primario', ativo); b.setAttribute('aria-pressed', String(ativo));
    });
    const meu = ++pedido;
    caixa.innerHTML = '<p class="pequeno suave">Buscando as leituras…</p>';
    let r;
    try { r = await buscarLeituras(fonte, iso(dia)); } catch (e) {
      if (meu !== pedido) return;
      caixa.innerHTML = `<p class="pequeno">${esc(e.message)}</p><button class="btn peq" data-repetir>Tentar de novo</button>`;
      return;
    }
    if (meu !== pedido) return;   // trocou de dia ou de opção enquanto buscava
    const ls = r.leituras || [];
    if (!ls.some(l => l.tipo === aba)) aba = ls[0]?.tipo;
    caixa.innerHTML = `<div class="lit-abas" role="tablist">${ls.map(l => `<button class="btn peq" role="tab" data-aba="${esc(l.tipo)}">${esc(l.tipo)}</button>`).join('')}</div>
      <div class="lit-texto" role="tabpanel"></div>`;
    const mostrar = () => {
      caixa.querySelectorAll('[data-aba]').forEach(b => { const a = b.dataset.aba === aba; b.classList.toggle('primario', a); b.setAttribute('aria-selected', String(a)); });
      const l = ls.find(x => x.tipo === aba);
      caixa.querySelector('.lit-texto').innerHTML = l ? `${l.ref ? `<p class="lit-ref">${esc(l.ref)}</p>` : ''}${l.linhas.map(linhaHtml).join('')}` : '';
    };
    caixa.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; mostrar(); });
    mostrar();
  };

  el.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => { dia = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + +b.dataset.dia); info(); });
  el.querySelector('[data-hoje]').onclick = () => { const n = new Date(); dia = new Date(n.getFullYear(), n.getMonth(), n.getDate()); info(); };
  el.querySelectorAll('[data-fonte]').forEach(b => b.onclick = () => { fonte = b.dataset.fonte; estado.prefs.fonteLeituras = fonte; salvarPrefs(); leituras(); });
  caixa.addEventListener('click', e => { if (e.target.closest('[data-repetir]')) leituras(); });
  carregarRepertorios().then(l => {
    const rep = (l || []).find(r => r.data === ds.data && r.musicas?.length);
    if (rep) el.querySelector('.lit-rep').innerHTML = `Repertório da Arquidiocese: <b>${esc(rep.nome)}</b>`;
  }).catch(() => {});
  el.addEventListener('click', e => { const b = e.target.closest('[data-montar]'); if (b) aoMontar?.(b.dataset.montar); });
  info();
}
