// "Tocar junto": o canto inteiro com a letra, acorde por acorde. Ou o app toca no tempo, ou ele espera a pessoa acertar
// cada acorde no microfone. Quantos tempos dura cada acorde a pessoa ajusta tocando no nome dele (fica salvo)
import { estado, salvarPrefs, musica } from './dados.js';
import { esc } from './ui.js';
import { analisarAcorde, formaViolao, svgViolao } from './instrumentos.js';
import { parseChordPro, ehAcorde, transporChordPro, preferirBemol } from './cifra.js';
import { agendar, clique, contextoAudio, pararSom } from './som-acorde.js';
import { criarConferidor, avaliar } from './conferir-acorde.js';
import { avaliarNotas } from './conferir-notas.js';
import { teclado } from './licoes-teclado.js';
import { notasDaForma } from './aprender-comum.js';
import { tomDoCanto } from './licoes-musica.js';
import { acordesDaPartitura } from './melodia-tocar.js';
import { registrar } from './metas.js';
import { ouvirAtaques, pararEstudo } from './estudo.js';

// trechos (parágrafos) → linhas → segmentos { acorde, texto, ev }; eventos = os acordes na ordem de tocar
export function montarTrechos(chordpro) {
  const trechos = [], eventos = [];
  let atual = null;
  for (const l of parseChordPro(chordpro).linhas) {
    if (l.tipo === 'vazia') { atual = null; continue; }
    if (l.tipo !== 'letra' && l.tipo !== 'acordes') continue;
    atual ||= { refrao: false, linhas: [], de: eventos.length, ate: eventos.length };
    if (!atual.linhas.length) trechos.push(atual);
    if (l.refrao) atual.refrao = true;
    const segs = [];
    for (const s of l.segs) {
      const nomes = (s.acorde || '').split(/\s+/).map(t => t.replace(/^\(+|\)+$|[.,;:]+$/g, '')).filter(a => a && ehAcorde(a) && analisarAcorde(a));
      if (!nomes.length) { segs.push({ acorde: '', texto: s.texto }); continue; }
      nomes.forEach((a, k) => { segs.push({ acorde: a, texto: k === nomes.length - 1 ? s.texto : '', ev: eventos.length }); eventos.push({ acorde: a, trecho: trechos.length - 1 }); });
    }
    atual.linhas.push(segs);
    atual.ate = eventos.length;
  }
  return { trechos: trechos.filter(t => t.ate > t.de), eventos };
}

// casa os acordes da cifra com os da partitura (o tom pode ser outro) e devolve os tempos de cada um. A partitura
// costuma ter só a 1ª estrofe e o refrão, então cada trecho da cifra procura o pedaço dela que mais se parece;
// cortes = onde começa cada trecho. null onde menos de 85% do trecho casar (é outra versão ou outro pedaço)
function casar(cifra, partitura, t) {
  const n = cifra.length, m = partitura.length;
  const igual = (i, j) => (partitura[j].raiz + t) % 12 === cifra[i].raiz && partitura[j].menor === cifra[i].menor;
  const L = Array.from({ length: n + 1 }, () => new Int16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = igual(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const pares = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (igual(i, j) && L[i][j] === L[i + 1][j + 1] + 1) pares.push([i++, j++]);
    else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return pares;
}
export function temposDaPartitura(nomes, daPartitura, cortes = [0]) {
  const cifra = nomes.map(n => { const a = analisarAcorde(n); return { raiz: a.raiz, menor: a.notas[1] === 3 }; });
  const blocos = cortes.map((de, k) => [de, cortes[k + 1] ?? cifra.length]).filter(([a, b]) => b > a);
  let melhor = { total: -1 };
  for (let t = 0; t < 12; t++) {
    let total = 0;
    const achados = blocos.map(([de, ate]) => {
      const bloco = cifra.slice(de, ate), janela = Math.ceil(bloco.length * 1.2) + 1;
      let bom = [], inicio = 0;
      for (let j = 0; j <= Math.max(0, daPartitura.length - janela); j++) {
        const pares = casar(bloco, daPartitura.slice(j, j + janela), t);
        if (pares.length > bom.length) { bom = pares; inicio = j; }
      }
      if (bom.length < bloco.length * 0.85) return [];
      total += bom.length;
      return bom.map(([i, j]) => [de + i, inicio + j]);
    });
    if (total > melhor.total) melhor = { total, pares: achados.flat() };
  }
  const out = Array(cifra.length).fill(null);
  for (const [i, j] of melhor.pares) out[i] = TEMPOS.reduce((a, b) => (Math.abs(b - daPartitura[j].tempos) < Math.abs(a - daPartitura[j].tempos) ? b : a));
  return out;
}

// compara a hora em que cada acorde devia entrar com as batidas ouvidas (segundos)
export function avaliarTempo(esperados, ataques, folga = 0.22) {
  const r = { noTempo: 0, cedo: 0, tarde: 0, perdidos: 0, nota: 0 };
  for (const e of esperados) {
    const perto = ataques.map(a => a - e).filter(d => Math.abs(d) <= 0.6).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (perto === undefined) r.perdidos++;
    else if (Math.abs(perto) <= folga) r.noTempo++;
    else if (perto < 0) r.cedo++; else r.tarde++;
  }
  r.nota = esperados.length ? Math.round(100 * r.noTempo / esperados.length) : 0;
  return r;
}

let sessao = null;   // { timer, atrasos, parar() }
export function pararTocarJunto() {
  if (!sessao) return;
  const s = sessao;
  sessao = null;
  clearInterval(s.timer);
  s.atrasos.forEach(clearTimeout);
  s.parar?.();
  pararEstudo();
  pararSom();
}

const TEMPOS = [1, 2, 3, 4, 6, 8];
const notasTeclado = nome => { const a = analisarAcorde(nome); return a.notas.slice(0, 4).map(i => 60 + ((a.raiz + i) % 12)).sort((x, y) => x - y); };

function toquesDoTempo(nome, curso, tempo) {
  if (curso === 'teclado') {
    const a = analisarAcorde(nome), baixo = 48 + (a.baixo ?? a.raiz), md = notasTeclado(nome);
    return { notas: tempo === 0 ? [baixo, ...md] : md, op: { dur: 0.7, amortecer: tempo === 0 } };
  }
  const f = formaViolao(nome), notas = f ? notasDaForma(f) : [];
  return { notas: tempo % 2 ? notas.slice(-4) : notas, op: { espalha: 0.016, vol: tempo === 0 ? 0.26 : 0.16, amortecer: true } };
}

// api = { curso(), abas(), microfone(el) }
export function telaTocarJunto(tela, chave, api) {
  pararTocarJunto();
  const m = musica(chave);
  if (!m?.chordpro) { tela.innerHTML = `${api.abas()}<p class="vazio">Canto não encontrado. <a href="#/aprender/musica">Escolher um canto</a></p>`; return; }
  const curso = api.curso();
  const reg = (((estado.prefs.aprender ||= { feitas: {}, acordes: {} }).musicas ||= {})[chave] ||= { feitos: {}, trocas: {} });
  const { s, tom } = tomDoCanto(m, curso, reg);
  const { trechos, eventos } = montarTrechos(s ? transporChordPro(m.chordpro, s, preferirBemol(tom)) : m.chordpro);
  const cfg = (reg.junto ||= { bpm: 72, tempos: {}, som: true });
  let daPartitura = [];
  const temposDe = i => cfg.tempos[`${curso}:${i}`] || daPartitura[i] || 4;
  let trecho = -1, pos = 0;   // trecho -1 = o canto todo
  const faixa = () => (trecho < 0 ? [0, eventos.length] : [trechos[trecho].de, trechos[trecho].ate]);

  let nRefrao = 0, nEstrofe = 0;
  const nomes = trechos.map(t => (t.refrao ? `Refrão${nRefrao++ ? ` ${nRefrao}` : ''}` : `Trecho ${++nEstrofe}`));
  tela.innerHTML = `${api.abas()}<p class="pequeno"><a href="#/aprender/musica:${encodeURIComponent(chave)}">← Passos deste canto</a></p>
    <h1>${esc(m.nome)}</h1>
    <p class="suave">${curso === 'violao' ? 'Violão' : 'Teclado'}${tom ? ` · tom ${esc(tom)}` : ''}</p>
    ${eventos.length ? `
    <div class="tj-painel cartao"><div class="tj-agora" id="tj-agora"></div>
      <div class="tj-depois"><span class="pequeno suave">Depois</span><b id="tj-depois"></b><div id="tj-luzes" class="me-luzes"></div></div></div>
    <div class="tj-controles">
      <label class="pequeno">Parte <select id="tj-trecho"><option value="-1">O canto todo</option>${nomes.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></label>
      <label class="lv-vel">Velocidade <input type="range" id="tj-vel" min="40" max="140" step="2" value="${cfg.bpm}"> <b id="tj-num">${cfg.bpm}</b></label>
      <label class="lv-clique"><input type="checkbox" id="tj-som" ${cfg.som ? 'checked' : ''}> O app toca junto</label>
      <label class="lv-clique"><input type="checkbox" id="tj-repetir"> Repetir</label>
      <label class="lv-clique"><input type="checkbox" id="tj-conferir"> Conferir meu tempo</label>
      <div class="barra"><button type="button" class="btn primario" id="tj-tocar">Tocar no tempo</button>
        <button type="button" class="btn" id="tj-esperar"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Esperar por mim</button>
        <button type="button" class="btn" id="tj-pular" hidden>Pular</button></div>
      <p class="pequeno suave" id="tj-aviso" aria-live="polite">Cada acorde dura 4 tempos. Se no canto ele durar mais ou menos, toque no nome do acorde na letra para ajustar.</p></div>
    <div class="tj-letra">${trechos.map((t, i) => `<section class="tj-trecho ${t.refrao ? 'refrao' : ''}" data-trecho="${i}">${t.linhas.map(segs => `<p>${segs.map(g => `<span class="tj-seg">${g.acorde ? `<button type="button" class="tj-ac" data-ev="${g.ev}">${esc(g.acorde)}<small></small></button>` : '<span class="tj-ac vazio">&nbsp;</span>'}<span>${esc(g.texto) || '&nbsp;'}</span></span>`).join('')}</p>`).join('')}</section>`).join('')}</div>`
    : '<p class="vazio">Não encontrei acordes na cifra deste canto.</p>'}`;
  if (!eventos.length) return;

  const $ = sel => tela.querySelector(sel);
  const botoes = [...tela.querySelectorAll('button.tj-ac')];
  const rotular = () => botoes.forEach(b => { const n = temposDe(+b.dataset.ev); b.querySelector('small').textContent = n === 4 ? '' : n; });
  const desenho = a => (curso === 'teclado' ? teclado({ lo: 60, hi: 83, md: notasTeclado(a), toque: false }) : svgViolao(a, formaViolao(a)));
  const mostrar = (i, rolar = true) => {
    pos = i;
    const [de, ate] = faixa(), depois = i + 1 < ate ? i + 1 : $('#tj-repetir').checked ? de : null;
    $('#tj-agora').innerHTML = `<b>${esc(eventos[i].acorde)}</b>${desenho(eventos[i].acorde)}`;
    $('#tj-depois').textContent = depois == null ? 'fim' : eventos[depois].acorde;
    botoes.forEach(b => b.classList.toggle('agora', +b.dataset.ev === i));
    if (rolar) botoes[i]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const luzes = (n, k) => { $('#tj-luzes').innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i === k ? 'agora' : ''}"></span>`).join(''); };
  const parado = () => {
    pararTocarJunto();
    $('#tj-tocar').textContent = 'Tocar no tempo';
    $('#tj-esperar').lastChild.textContent = 'Esperar por mim';
    $('#tj-pular').hidden = true;
    $('#tj-luzes').innerHTML = '';
  };
  const terminou = semPular => {
    parado();
    if (trecho < 0 && semPular && !reg.feitos[5]) { reg.feitos[5] = true; salvarPrefs(); }
    $('#tj-aviso').textContent = trecho < 0 ? 'Chegou ao fim do canto!' : 'Fim do trecho.';
    mostrar(faixa()[0], false);
  };

  async function tocarNoTempo() {
    pararTocarJunto();
    // conferindo o tempo o app fica calado (só as luzes): o microfone ouviria o próprio som dele
    const conferir = $('#tj-conferir').checked, esperados = [], ataques = [];
    let mic = null;
    if (conferir) {
      $('#tj-aviso').textContent = 'Abrindo o microfone…';
      mic = await api.microfone($('.tj-controles'));
      if (!mic) { $('#tj-aviso').textContent = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
    }
    const ctx = contextoAudio(), [de, ate] = faixa();
    let i = pos >= de && pos < ate ? pos : de, t = -4, quando = ctx.currentTime + 0.15, acabando = false;   // 4 tempos de contagem
    const eu = sessao = { atrasos: new Set() };
    if (mic) ouvirAtaques(mic, seg => ataques.push(seg), () => !!$('#tj-tocar'));
    const relatorio = () => {
      const r = avaliarTempo(esperados, ataques);
      $('#tj-aviso').textContent = `No tempo: ${r.noTempo} de ${esperados.length} (nota ${r.nota}). Adiantadas: ${r.cedo}. Atrasadas: ${r.tarde}. Não ouvi: ${r.perdidos}.`;
    };
    const depoisDe = (fn, hora) => { const id = setTimeout(() => { eu.atrasos.delete(id); fn(); }, Math.max(0, (hora - ctx.currentTime) * 1000)); eu.atrasos.add(id); };
    const adiante = () => {
      if (!$('#tj-tocar')) return pararTocarJunto();
      if (quando < ctx.currentTime) quando = ctx.currentTime + 0.05;
      while (!acabando && quando < ctx.currentTime + 0.25) {
        if (t < 0) {
          const k = t + 4;
          clique(quando, k === 0);
          depoisDe(() => luzes(4, k), quando);
          if (conferir && k === 3) $('#tj-aviso').textContent = 'Agora sem som: siga as luzes e toque o acorde no primeiro tempo de cada um.';
          t++;
        } else {
          const n = temposDe(i), k = t, idx = i;
          if (!conferir) clique(quando, k === 0);
          else if (k === 0) esperados.push(performance.now() / 1000 + quando - ctx.currentTime);
          if (cfg.som && !conferir) { const q = toquesDoTempo(eventos[idx].acorde, curso, k); agendar(q.notas, curso, quando, q.op); }
          depoisDe(() => { if (k === 0) mostrar(idx); luzes(n, k); }, quando);
          if (++t >= n) {
            t = 0;
            if (++i >= ate) {
              if ($('#tj-repetir').checked) i = de;
              else { acabando = true; depoisDe(() => { terminou(false); if (conferir) relatorio(); if (trecho < 0) registrar(`canto:${chave}`, 15); }, quando + 60 / cfg.bpm); }
            }
          }
        }
        quando += 60 / cfg.bpm;
      }
    };
    mostrar(i);
    $('#tj-tocar').textContent = 'Parar';
    $('#tj-aviso').textContent = 'Quatro estalos de contagem, e entre junto.';
    eu.timer = setInterval(adiante, 60);
    adiante();
  }

  async function esperarPorMim() {
    pararTocarJunto();
    const aviso = $('#tj-aviso');
    aviso.textContent = 'Abrindo o microfone…';
    const mic = await api.microfone($('.tj-controles'));
    if (!mic) { aviso.textContent = 'Sem acesso ao microfone. Libere o microfone para este site nas configurações do navegador.'; return; }
    const conferidor = criarConferidor(mic.ctx, mic.fonte, { julgar: (e, pedido, surdo) => (curso === 'violao' ? avaliar(e, pedido, surdo) : avaliarNotas(e, pedido.pcs, pedido.baixo)) });
    const pedir = i => {
      const nome = eventos[i].acorde, a = analisarAcorde(nome);
      return curso === 'violao' ? formaViolao(nome)?.trastes : { pcs: a.pcs.slice(0, 4), baixo: a.baixo };
    };
    const [de, ate] = faixa();
    let i = pos >= de && pos < ate ? pos : de, pulou = i !== de, novoToque = false;
    const avancar = () => {
      conferidor.zerar();
      if (++i >= ate) { if ($('#tj-repetir').checked) i = de; else { terminou(!pulou); if (trecho < 0 && !pulou) registrar(`canto:${chave}`, 15); return; } }
      mostrar(i);
    };
    const eu = sessao = { atrasos: new Set(), parar: () => { try { mic.fonte.disconnect(conferidor.analisador); } catch { /* já fechado */ } } };
    mostrar(i);
    $('#tj-esperar').lastChild.textContent = 'Parar de ouvir';
    $('#tj-pular').hidden = false;
    $('#tj-pular').onclick = () => { pulou = true; avancar(); };
    aviso.textContent = 'Silêncio por 1 segundo: medindo o ruído do ambiente…';
    eu.timer = setInterval(() => {
      if (!$('#tj-tocar')) return pararTocarJunto();
      const pedido = pedir(i);
      if (!pedido) { aviso.textContent = `Não tenho o desenho de ${eventos[i].acorde}: toque em Pular.`; return; }
      const r = conferidor.ler(pedido);
      if (r.calibrando) return;
      if (aviso.textContent.startsWith('Silêncio')) aviso.textContent = `Toque o ${eventos[i].acorde}.`;
      // depois de um acerto só vale o próximo toque: o som que ficou soando não pode contar de novo
      if (novoToque) { if (r.ataque || !r.som) { novoToque = false; conferidor.zerar(); } return; }
      if (!r.pronto) return;
      if (r.ok) { novoToque = true; avancar(); if (sessao === eu) aviso.textContent = `Isso! Agora o ${eventos[i].acorde}.`; return; }
      aviso.textContent = `${eventos[i].acorde}: ${r.problema.texto}.`;
      conferidor.zerar();
    }, 100);
  }

  $('#tj-tocar').onclick = () => { const tocando = sessao && !sessao.parar; parado(); if (!tocando) tocarNoTempo(); };
  $('#tj-esperar').onclick = () => { const ouvindo = !!sessao?.parar; parado(); if (!ouvindo) esperarPorMim(); };
  $('#tj-vel').oninput = e => { cfg.bpm = +e.target.value; $('#tj-num').textContent = cfg.bpm; salvarPrefs(); };
  $('#tj-som').onchange = e => { cfg.som = e.target.checked; salvarPrefs(); };
  $('#tj-trecho').onchange = e => { parado(); trecho = +e.target.value; mostrar(faixa()[0]); };
  botoes.forEach(b => b.onclick = () => {
    const i = +b.dataset.ev;
    if (sessao) return;
    // primeiro toque escolhe de onde começar; tocar de novo no mesmo acorde muda quantos tempos ele dura
    if (i !== pos) return mostrar(i, false);
    cfg.tempos[`${curso}:${i}`] = TEMPOS[(TEMPOS.indexOf(temposDe(i)) + 1) % TEMPOS.length];
    salvarPrefs(); rotular();
    $('#tj-aviso').textContent = `Este ${eventos[i].acorde} agora dura ${temposDe(i)} ${temposDe(i) === 1 ? 'tempo' : 'tempos'}.`;
  });
  rotular();
  mostrar(0, false);
  if (m.musicxml || m.partituraEditor) {
    (async () => {
      const xml = m.partituraEditor ? (await import('./partitura-modelo.js')).modeloParaMusicXML(m.partituraEditor).xml
        : await (await import('./partitura-viva.js')).textoMusicXML(m.musicxml);
      if (!botoes[0]?.isConnected) return;
      daPartitura = temposDaPartitura(eventos.map(e => e.acorde), acordesDaPartitura(xml), trechos.map(t => t.de));
      const n = daPartitura.filter(Boolean).length;
      if (!n) return;
      rotular();
      if (!sessao) $('#tj-aviso').textContent = `A duração de ${n} dos ${eventos.length} acordes veio da partitura. Se algum estiver errado, toque no nome dele na letra para ajustar.`;
    })().catch(() => {});
  }
}
