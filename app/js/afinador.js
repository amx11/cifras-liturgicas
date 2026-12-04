// Afinador de instrumentos de corda (violão, cavaquinho, violino; microfone): nota, frequência e desvio em cents. A leitura (sensibilidade, estabilidade) fica no
// núcleo (criarLeitor), testado com violão simulado em tools/testes/afinador-sensibilidade.mjs; aqui só a tela.
import { estado, salvarPrefs } from './dados.js';
import { aviso } from './ui.js';
import { MARIA_HTML, giroDeCents, animarMaria } from './maria.js';
import { subAbas } from './aprender.js';
import { criarLeitor, aceitarCordas, aceitarCorda, direcaoCedo, notaDe, cordaDe, INSTRUMENTOS, cordasDoInstrumento, nomePt, midiDe, freqDoMidi, centsEntre, PRECISOES, FILTROS_ENTRADA } from './afinador-nucleo.js';

let sessao = null;
let ligando = false;   // pedido de microfone em andamento (o celular pode demorar mostrando a permissão)

export const afinadorLigado = () => !!sessao;

export function pararAfinador() {
  if (!sessao) return;
  clearInterval(sessao.quadro);
  sessao.trava?.release().catch(() => {});
  sessao.stream.getTracks().forEach(t => t.stop());
  sessao.ctx.close();
  sessao = null;
}

export function telaAfinador(tela) {
  pararAfinador();   // nunca herdar um microfone de uma tela anterior
  const prefs = estado.prefs;
  prefs.afinador ||= { la: 440, modo: 'auto' };
  const cfg = prefs.afinador;
  if (!INSTRUMENTOS[cfg.instrumento]) { cfg.instrumento = 'violao'; cfg.afinacao = 'padrao'; }
  if (!INSTRUMENTOS[cfg.instrumento].afinacoes[cfg.afinacao]) cfg.afinacao = Object.keys(INSTRUMENTOS[cfg.instrumento].afinacoes)[0];
  const cordas = () => cordasDoInstrumento(cfg.instrumento, cfg.afinacao);
  if (typeof cfg.modo === 'number' && cfg.modo >= cordas().length) cfg.modo = 'auto';
  if (!PRECISOES[cfg.precisao]) cfg.precisao = 'normal';      // como nos afinadores de referência: afinado até ±4 cents
  const tol = () => PRECISOES[cfg.precisao].tol;
  const fmtCents = c => { const v = cfg.precisao === 'normal' ? Math.round(c) : Math.round(c * 10) / 10; return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(cfg.precisao === 'normal' ? 0 : 1).replace('.', ','); };
  tela.innerHTML = `${subAbas('afinador')}
    <div class="cartao afinador${cfg.detalhes ? ' detalhes' : ''}">
      <button class="btn primario af-ligar" id="ligar"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Ligar microfone</button>
      <div class="cordas" id="cordas" role="group" aria-label="Corda"></div>
      <div class="maria" aria-hidden="true">${MARIA_HTML}</div>
      <div class="af-nota"><span id="nota">—</span><small id="oitava"></small></div>
      <div class="af-sub" id="sub">Toque uma corda solta.</div>
      <div class="af-escala" aria-hidden="true">
        <div class="af-faixa"></div><div class="af-alvo" id="alvo-faixa"></div><div class="af-centro"></div><div class="af-ponteiro" id="ponteiro"></div>
        <span class="num" style="left:0">−50</span><span class="num" style="left:25%">−25</span><span class="num" style="left:50%">0</span><span class="num" style="left:75%">+25</span><span class="num" style="left:100%">+50</span>
        <span class="pal ini" style="left:0">↑ Aperte</span><span class="pal" style="left:50%">Afinado</span><span class="pal fim" style="left:100%">Afrouxe ↓</span>
      </div>
      <div class="af-cents" id="cents" aria-live="polite">${cfg.detalhes ? '— cents' : '—'}</div>
      <div class="af-info"><span id="hz">— Hz</span> · alvo <span id="alvo">—</span> · <span id="estab">—</span></div>
      <div class="medidor" aria-hidden="true" title="Nível do som"><div id="nivel"></div></div>
      <details class="af-ajustes">
        <summary>Ajustes: <span id="af-resumo"></span></summary>
        <div class="af-ajustes-corpo">
          <label class="campo"><span>Instrumento</span><select id="instrumento">${Object.entries(INSTRUMENTOS).map(([k, v]) => `<option value="${k}" ${cfg.instrumento === k ? 'selected' : ''}>${v.nome}</option>`).join('')}</select></label>
          <label class="campo" id="campo-afinacao"><span>Afinação</span><select id="afinacao"></select></label>
          <label class="campo"><span>Precisão</span><select id="precisao">
            ${Object.entries(PRECISOES).map(([k, p]) => `<option value="${k}" ${cfg.precisao === k ? 'selected' : ''}>${p.nome}</option>`).join('')}</select></label>
          <label class="campo"><span>Referência (Lá)</span><span class="af-la"><input id="la" type="number" min="415" max="466" step="0.1" value="${cfg.la}"> Hz</span></label>
          <label class="af-check"><input type="checkbox" id="ruido" ${cfg.filtroRuido ? 'checked' : ''}><span>Filtro de ruído <small class="suave">(só aceita notas perto das cordas: ignora voz, conversa e ventilador)</small></span></label>
          <label class="af-check"><input type="checkbox" id="detalhes" ${cfg.detalhes ? 'checked' : ''}><span>Mostrar detalhes <small class="suave">(cents e Hz, para quem afina com precisão)</small></span></label>
        </div>
      </details>
      <p class="pequeno suave" id="dica"></p>
    </div>`;
  const $ = s => tela.querySelector(s);
  animarMaria($('.maria'));
  // leitor com a velocidade da precisão e, se o filtro de ruído estiver ligado, só aceitando alturas perto das cordas
  // (a corda escolhida, ou qualquer uma das 6 no Automático; no Cromático o filtro não se aplica)
  const novoLeitor = () => criarLeitor({ ...PRECISOES[cfg.precisao].leitor,
    aceitar: cfg.filtroRuido && cfg.modo !== 'cromatico' ? (typeof cfg.modo === 'number' ? aceitarCorda(cfg.modo, cfg.la, 150, cordas()) : aceitarCordas(cfg.la, 70, cordas())) : null });
  // botões das cordas e lista de afinações dependem do instrumento escolhido
  const desenharCordas = () => {
    $('#cordas').innerHTML = `<div class="af-modos"><button class="btn peq" data-modo="auto" title="Reconhece a corda sozinho">Automático</button><button class="btn peq" data-modo="cromatico" title="Qualquer nota">Cromático</button></div>`
      + `<div class="af-lista-cordas">${cordas().map((c, i) => `<button class="btn peq" data-modo="${i}" title="${c.corda}ª corda" aria-label="${c.corda}ª corda, ${c.nome}${c.oitava}"><b>${c.nome}${c.oitava}</b><small>${c.corda}ª</small></button>`).join('')}</div>`;
    const afs = INSTRUMENTOS[cfg.instrumento].afinacoes, ks = Object.keys(afs);
    $('#afinacao').innerHTML = ks.map(k => `<option value="${k}" ${cfg.afinacao === k ? 'selected' : ''}>${afs[k].nome}</option>`).join('');
    $('#campo-afinacao').hidden = ks.length < 2;
    $('#cordas').querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { cfg.modo = b.dataset.modo === 'auto' || b.dataset.modo === 'cromatico' ? b.dataset.modo : +b.dataset.modo; salvarPrefs(); marcarModo(); if (sessao) sessao.leitor = novoLeitor(); });
    marcarModo();
  };
  const trocouInstrumento = () => { cfg.modo = 'auto'; salvarPrefs(); desenharCordas(); marcarPrecisao(); if (sessao) sessao.leitor = novoLeitor(); };
  $('#instrumento').onchange = e => { cfg.instrumento = e.target.value; cfg.afinacao = Object.keys(INSTRUMENTOS[cfg.instrumento].afinacoes)[0]; trocouInstrumento(); };
  $('#afinacao').onchange = e => { cfg.afinacao = e.target.value; trocouInstrumento(); };
  const marcarModo = () => { tela.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('primario', String(cfg.modo) === b.dataset.modo)); marcarTocando(-1); };
  // no Automático, acende o botão da corda que o app reconheceu (i = posição na lista; −1 apaga)
  const marcarTocando = i => tela.querySelectorAll('.af-lista-cordas [data-modo]').forEach(b => b.classList.toggle('tocando', +b.dataset.modo === i));
  // faixa verde (afinado) na escala, resumo dos ajustes e textos que dependem da precisão
  const marcarPrecisao = () => {
    const t = tol();
    $('#alvo-faixa').style.cssText = `left:${50 - t}%;width:${Math.max(1, 2 * t)}%`;
    const afs = INSTRUMENTOS[cfg.instrumento].afinacoes;
    $('#af-resumo').textContent = [INSTRUMENTOS[cfg.instrumento].nome, Object.keys(afs).length > 1 ? afs[cfg.afinacao].nome.split(' (')[0] : null, PRECISOES[cfg.precisao].nome.split(' ')[0], cfg.la !== 440 ? `Lá ${String(cfg.la).replace('.', ',')}` : null].filter(Boolean).join(' · ');
    $('#dica').textContent = !cfg.detalhes ? `Toque uma corda solta de cada vez, com o aparelho perto do ${INSTRUMENTOS[cfg.instrumento].nome.toLowerCase()}, e deixe a nota soar. Gire a tarraxa até aparecer Afinado (a Maria fica verde) e passe para a próxima corda.` : `Afinado = até ${String(t).replace('.', ',')} cent${t > 1 ? 's' : ''} da nota (${PRECISOES[cfg.precisao].nome.split(' ')[0]}). Toque uma corda solta de cada vez, com o aparelho perto do ${INSTRUMENTOS[cfg.instrumento].nome.toLowerCase()}, e deixe a nota soar.`;
  };
  desenharCordas(); marcarPrecisao();
  $('#la').onchange = e => { const v = +e.target.value; if (v >= 415 && v <= 466) { cfg.la = v; salvarPrefs(); marcarPrecisao(); if (sessao) sessao.leitor = novoLeitor(); } else e.target.value = cfg.la; };
  $('#ruido').onchange = e => {
    cfg.filtroRuido = e.target.checked; salvarPrefs();
    if (sessao) sessao.leitor = novoLeitor();
  };
  $('#detalhes').onchange = e => {
    cfg.detalhes = e.target.checked; salvarPrefs();
    tela.querySelector('.afinador').classList.toggle('detalhes', cfg.detalhes);
    $('#cents').textContent = cfg.detalhes ? '— cents' : '—'; marcarPrecisao();
  };
  $('#precisao').onchange = e => {
    cfg.precisao = e.target.value; salvarPrefs(); marcarPrecisao();
    if (!sessao) return;
    // muda a velocidade da leitura na hora, sem desligar o microfone
    sessao.leitor = novoLeitor(); clearInterval(sessao.quadro); sessao.quadro = setInterval(laco, PRECISOES[cfg.precisao].quadro);
  };

  const botao = $('#ligar');
  botao.onclick = async () => {
    if (ligando) return;   // segundo toque enquanto o celular pede permissão: ignora (senão abriria dois microfones)
    if (sessao) {
      pararAfinador(); botao.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Ligar microfone';
      // limpa a última leitura: com o microfone desligado não deve parecer que ainda está ouvindo
      tela.querySelector('.afinador').dataset.estado = ''; tela.querySelector('.maria').style.setProperty('--giro', '0');
      $('#nota').textContent = '—'; $('#oitava').textContent = ''; $('#sub').textContent = 'Toque uma corda solta.';
      $('#cents').textContent = cfg.detalhes ? '— cents' : '—'; $('#ponteiro').style.left = '50%'; $('#nivel').style.width = '0'; marcarTocando(-1);
      return;
    }
    ligando = true; botao.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Ligando…';
    let stream = null, ctx = null;
    try {
      // sem processamento do navegador: cancelamento de eco/ruído e ganho automático distorcem a afinação
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') await ctx.resume();
      // saiu da tela enquanto o celular pedia permissão: fecha o microfone em vez de deixá-lo ligado escondido
      if (!botao.isConnected) { stream.getTracks().forEach(t => t.stop()); ctx.close(); return; }
      // entrada: passa-altas suave + notch de 50/60 Hz (zumbido da rede), os mesmos filtros do teste de sensibilidade
      let no = ctx.createMediaStreamSource(stream);
      for (const { tipo, f, q } of FILTROS_ENTRADA) { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; no.connect(b); no = b; }
      const an = ctx.createAnalyser(); an.fftSize = 16384; an.smoothingTimeConstant = 0;
      no.connect(an);
      sessao = { stream, ctx, an, buf: new Float32Array(an.fftSize), leitor: novoLeitor(), travado: false };
      botao.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-parar"/></svg>Desligar';
      // leitura a cada 35 ms (~28 por segundo) por relógio próprio: não depende da taxa de quadros da tela
      sessao.quadro = setInterval(laco, PRECISOES[cfg.precisao].quadro);
      // tela acesa enquanto afina: quem afina não toca na tela, e o celular apagaria (e o microfone desligaria) em ~30 s
      const s = sessao;
      navigator.wakeLock?.request('screen').then(t => { if (sessao === s) s.trava = t; else t.release(); }).catch(() => {});
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop()); ctx?.close();
      if (botao.isConnected) { botao.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Ligar microfone'; aviso('Não foi possível usar o microfone: ' + e.message); }
    } finally { ligando = false; }
  };

  function mostrar(f, incerteza = 0.3, completo = true, cedo = false) {
    let alvo, nome, oitava, cents, corda = null;
    if (cfg.modo === 'cromatico') { const n = notaDe(f, cfg.la); ({ alvo, nome, oitava, cents } = n); }
    else if (cfg.modo === 'auto') { const c = cordaDe(f, cfg.la, cordas()); corda = c; ({ alvo, nome, oitava, cents } = c); }
    else { const c = cordas()[cfg.modo]; corda = c; nome = c.nome; oitava = c.oitava; alvo = freqDoMidi(midiDe(c.nome, c.oitava), cfg.la); cents = centsEntre(f, alvo); }
    // zona morta honesta: desvio dentro da incerteza da própria medição não se distingue de zero → 0. Com histerese.
    const zm = Math.min(0.3, Math.max(0.1, incerteza));
    if (sessao) {
      if (sessao.travado ? Math.abs(cents) < zm * 1.5 : Math.abs(cents) < zm) { sessao.travado = true; cents = 0; }
      else sessao.travado = false;
    }
    $('#nota').textContent = nome; $('#oitava').textContent = oitava;
    if (cfg.modo === 'auto' && corda) marcarTocando(cordas().findIndex(c => c.corda === corda.corda));
    tela.querySelector('.maria').style.setProperty('--giro', giroDeCents(!completo && !cedo ? 0 : cents).toFixed(1));
    const qual = `${nomePt(nome)}${corda ? ` · ${corda.corda}ª corda` : ''}`;
    if (!completo) {
      // ainda não definido (o ataque da palhetada não acomodou): fica em cinza, com "~" no valor, e só diz para que lado
      // girar quando a corda está claramente fora da nota. A cor e o valor final só aparecem quando o som estabiliza.
      const dir = cedo ? direcaoCedo(cents, tol()) : null;
      if (cfg.detalhes) {
        $('#sub').textContent = `${qual} · ${dir === 'aperte' ? 'Aperte…' : dir === 'afrouxe' ? 'Afrouxe…' : 'medindo…'}`;
        $('#cents').textContent = cedo ? `~${fmtCents(cents)} cents` : '… cents';
      } else {
        // modo simples: só a ação (o músico não precisa saber de cents)
        $('#sub').textContent = qual;
        $('#cents').textContent = dir === 'aperte' ? 'Aperte ↑' : dir === 'afrouxe' ? 'Afrouxe ↓' : 'Ouvindo…';
      }
      tela.querySelector('.afinador').dataset.estado = 'medindo';
      if (cedo) { const c0 = Math.max(-50, Math.min(50, cents)); $('#ponteiro').style.left = (50 + c0) + '%'; $('#hz').textContent = f.toFixed(2).replace('.', ',') + ' Hz'; $('#alvo').textContent = alvo.toFixed(2).replace('.', ',') + ' Hz'; }
      return;
    }
    const t = tol(), afinada = Math.abs(cents) <= t;
    if (cfg.detalhes) $('#sub').textContent = `${qual} · ${afinada ? 'Afinado' : Math.abs(cents) > 50 ? (cents > 0 ? 'muito aguda: afrouxe' : 'muito grave: aperte') : cents > 0 ? 'Afrouxe' : 'Aperte'}`;
    else $('#sub').textContent = `${qual}${afinada ? '' : Math.abs(cents) > 50 ? (cents > 0 ? ' · muito aguda' : ' · muito grave') : Math.abs(cents) <= 3 * t ? ' · quase lá' : ''}`;
    const c = Math.max(-50, Math.min(50, cents));
    $('#ponteiro').style.left = (50 + c) + '%';
    // verde = afinado; amarelo = grave (aperte); vermelho = agudo (afrouxe)
    tela.querySelector('.afinador').dataset.estado = afinada ? (Math.abs(cents) <= t / 4 ? 'perfeito' : 'ok') : cents < 0 ? 'grave' : 'agudo';
    $('#cents').textContent = cfg.detalhes ? `${fmtCents(cents)} cents` : afinada ? 'Afinado' : cents > 0 ? 'Afrouxe ↓' : 'Aperte ↑';
    $('#hz').textContent = f.toFixed(2).replace('.', ',') + ' Hz';
    $('#alvo').textContent = alvo.toFixed(2).replace('.', ',') + ' Hz';
  }

  function laco() {
    if (!sessao) return;
    if (!botao.isConnected) { pararAfinador(); return; }   // a tela do afinador foi trocada: desliga o microfone
    const { an, buf, ctx, leitor } = sessao;
    an.getFloatTimeDomainData(buf);
    const r = leitor.processar(buf, ctx.sampleRate, performance.now());
    // nível em escala de decibéis (−60 a −10 dBFS): som baixo também aparece na barra
    $('#nivel').style.width = Math.max(0, Math.min(100, (20 * Math.log10(r.rms + 1e-9) + 60) * 2)) + '%';
    if (r.tipo === 'silencio') { marcarTocando(-1); tela.querySelector('.afinador').dataset.estado = ''; tela.querySelector('.maria').style.setProperty('--giro', '0'); $('#estab').textContent = 'aguardando som'; return; }
    if (r.tipo === 'mantida') {
      const fraco = `som fraco: aproxime o celular do ${INSTRUMENTOS[cfg.instrumento].nome.toLowerCase()}`;
      $('#estab').textContent = r.definida ? 'valor definido (som sumindo)' : fraco;
      if (!r.definida && !cfg.detalhes) $('#sub').textContent = fraco[0].toUpperCase() + fraco.slice(1);   // no modo simples a linha de detalhes fica escondida
      return;
    }
    if (r.tipo === 'medindo') {
      // toque forte no meio do ajuste: o leitor remede ~150-250 ms; nesse intervalo mantém o último valor ao vivo na tela
      // (a afinação da corda não mudou com a palhetada) em vez de piscar "… cents"; nos primeiros 160 ms o ataque da palhetada soa
      // mais agudo (+10 cents) e não deve mover a seta
      if (sessao.ultVivo && performance.now() - sessao.ultVivo < 1500 && (!r.estavelCedo || r.desde < 160)) {
        // se a tarraxa estava girando, continua na mesma velocidade em vez de ficar parado (vivoExtrap, limitado a ±4 cents)
        if (r.vivoExtrap) mostrar(r.vivoExtrap, 5, false, true);
        $('#estab').textContent = 'medindo…'; return;
      }
      mostrar(r.f, 5, false, r.estavelCedo); $('#estab').textContent = 'medindo…'; return;
    }
    // leitura: só mostra valor e cor quando o som estabilizou (definida); antes disso, cinza e "medindo…"
    // definido: valor fixo (r.f); senão a leitura ao vivo, que acompanha a tarraxa em tempo real
    sessao.ultVivo = performance.now();
    mostrar(r.definida ? r.f : r.vivo, r.desvio, r.definida || (r.provisoria && !r.movendo), true);
    $('#estab').textContent = r.definida ? 'definido' : r.movendo ? 'acompanhando a tarraxa…' : r.provisoria ? 'aproximado (ruído ou corda tremendo)' : 'medindo…';
  }
}
