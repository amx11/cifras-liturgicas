// Ouvir pelo microfone: acorde ao vivo, gravar e cifrar, reconhecer a música pelo trecho cantado
import { estado, reconhecerPorLetra, salvarTons, salvarPrefs, musica, lembrarTom } from './dados.js';
import { transporTom } from './cifra.js';
import { esc, aviso, confirmar } from './ui.js';
import { criarDetectorAoVivo, analisarAudio, montarChordPro } from './acordes-audio.js';
import { telaEditar } from './app.js';

let sessao = null;

export function pararOuvir() {
  if (!sessao) return;
  cancelAnimationFrame(sessao.quadro);
  sessao.gravador?.state === 'recording' && sessao.gravador.stop();
  sessao.stream.getTracks().forEach(t => t.stop());
  sessao.ctx.close();
  sessao = null;
}

export function telaOuvir(tela) {
  tela.innerHTML = `
    <h1>Ouvir</h1>
    <div class="cartao">
      <div class="barra" style="justify-content:space-between;margin-top:0">
        <button class="btn primario" id="ligar"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Ligar microfone</button>
        <span class="pequeno suave">Tom provável: <b id="tom">—</b></span>
      </div>
      <div class="acorde-grande" id="acorde" aria-live="polite"></div>
      <div class="medidor" aria-hidden="true"><div id="nivel"></div></div>
      <h2>Acordes ouvidos</h2>
      <div class="historico" id="hist"><span class="suave pequeno" style="font-weight:400">Toque ou cante perto do aparelho.</span></div>
      <div class="barra"><button class="btn peq" id="limpar">Limpar</button></div>
    </div>
    <div class="cartao">
      <h2 style="margin-top:0">Gravar e cifrar</h2>
      <p class="pequeno suave">Grave a música inteira (ou um trecho). Os acordes são reconhecidos aqui no aparelho; a letra é transcrita se o servidor com Whisper estiver ligado.</p>
      <div class="barra"><button class="btn" id="gravar" disabled><svg class="ic" aria-hidden="true"><use href="#i-gravar"/></svg>Gravar</button><span id="tempo" class="pequeno suave"></span></div>
      <h2>Que música é esta?</h2>
      <p class="pequeno suave">Grava ~15 segundos e procura no acervo pela melodia — aqui no aparelho, sem internet. Com o servidor do computador ligado, procura também pela letra.</p>
      <button class="btn" id="reconhecer" disabled>Reconhecer pelo canto</button>
      <div id="prog" class="progresso"></div>
      <div id="achadas"></div>
    </div>
    <div class="cartao" id="partitura-audio">
      <h2 style="margin-top:0">Fazer partitura pela melodia</h2>
      <p class="pequeno suave">Toque a melodia nota por nota (violão, flauta, teclado) ou cante sozinho. O app escreve as notas e o ritmo; no editor você cola a letra e ela se encaixa nas notas. Funciona aqui no aparelho, sem internet.</p>
      <div class="editor-cabecalho">
        <label class="campo"><span>Gravado em</span><select id="pa-inst">
          <option value="12">Violão (soa uma oitava abaixo)</option><option value="0">Voz feminina ou de criança</option>
          <option value="12">Voz masculina (soa uma oitava abaixo)</option><option value="0">Flauta, teclado ou outro</option></select></label>
        <label class="campo"><span>Andamento</span><input type="number" id="pa-bpm" min="40" max="200" value="${estado.prefs.paBpm || 80}"></label>
        <label class="campo"><span>Compasso</span><select id="pa-compasso">${['4/4', '3/4', '2/4', '6/8'].map(c => `<option ${c === (estado.prefs.paCompasso || '4/4') ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      </div>
      <div class="barra">
        <button class="btn primario" id="pa-gravar"><svg class="ic" aria-hidden="true"><use href="#i-gravar"/></svg>Gravar com metrônomo</button>
        <label class="btn">Arquivo de áudio<input type="file" id="pa-arquivo" accept="audio/*,video/*" hidden></label>
        ${navigator.mediaDevices?.getDisplayMedia ? '<button class="btn" id="pa-aba" title="Grava o som de outra aba do navegador (por exemplo, um vídeo do YouTube)">Som de uma aba (YouTube)</button>' : ''}
      </div>
      <label class="pequeno"><input type="checkbox" id="pa-clique"> Metrônomo tocando durante a gravação (use fone de ouvido; sem fone, só a contagem inicial toca)</label>
      <details class="pequeno"><summary>Link do YouTube (com o servidor do computador ligado)</summary>
        <div class="barra"><input type="url" id="pa-yt" placeholder="https://www.youtube.com/watch?v=..." style="flex:1"><button class="btn peq" id="pa-yt-ir">Buscar e escrever</button></div>
        <p class="suave">Sem o servidor, abra o vídeo noutra aba e use “Som de uma aba”. Gravação com banda (voz, teclado, bateria) sai menos certa que voz ou instrumento sozinho.</p>
      </details>
      <div class="barra" style="margin:4px 0"><span class="pulso" id="pa-pulso" aria-hidden="true"></span><span id="pa-tempo" class="pequeno suave" aria-live="polite"></span></div>
      <div id="pa-grav"></div>
      <div id="pa-prog" class="pequeno" aria-live="polite"></div>
      <div id="pa-res"></div>
    </div>`;

  const $ = s => tela.querySelector(s);
  const hist = [];
  const prog = $('#prog');
  const log = t => { prog.textContent += t + '\n'; };

  const desenharHist = () => {
    $('#hist').innerHTML = hist.length ? hist.slice(-40).map(esc).join(' <span class="suave">·</span> ') : '<span class="suave pequeno" style="font-weight:400">Nenhum acorde ainda.</span>';
  };

  $('#ligar').onclick = async () => {
    if (sessao) { pararOuvir(); $('#ligar').innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg>Ligar microfone'; $('#gravar').disabled = $('#reconhecer').disabled = true; return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const fonte = ctx.createMediaStreamSource(stream);
      const det = criarDetectorAoVivo(ctx, fonte);
      sessao = { stream, ctx, det };
      $('#ligar').innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-parar"/></svg>Desligar';
      $('#gravar').disabled = $('#reconhecer').disabled = false;
      let ultimo = 0;
      const passo = agora => {
        if (!sessao) return;
        if (agora - ultimo > 90) {
          ultimo = agora;
          const r = det.ler();
          $('#nivel').style.width = Math.round(r.nivel * 100) + '%';
          $('#acorde').textContent = r.acorde;
          if (r.tom) $('#tom').textContent = r.tom;
          if (r.trocou && r.acorde && hist.at(-1) !== r.acorde) { hist.push(r.acorde); desenharHist(); }
        }
        sessao.quadro = requestAnimationFrame(passo);
      };
      sessao.quadro = requestAnimationFrame(passo);
    } catch (err) {
      aviso(err.name === 'NotAllowedError' ? 'Permita o uso do microfone no navegador' : 'Microfone indisponível: ' + err.message, 4000);
    }
  };
  $('#limpar').onclick = () => { hist.length = 0; sessao?.det.zerar(); $('#tom').textContent = '—'; desenharHist(); };

  // Grava do mesmo microfone; devolve Blob
  const gravar = (limiteSeg, aoTick) => new Promise((ok, falha) => {
    const g = new MediaRecorder(sessao.stream);
    const partes = [];
    g.ondataavailable = e => partes.push(e.data);
    g.onstop = () => { clearInterval(tick); ok(new Blob(partes, { type: g.mimeType })); };
    g.onerror = e => falha(e.error);
    sessao.gravador = g;
    const ini = Date.now();
    const tick = setInterval(() => {
      const s = (Date.now() - ini) / 1000;
      aoTick?.(s);
      if (limiteSeg && s >= limiteSeg) g.stop();
    }, 250);
    g.start();
  });

  async function transcrever(blob) {
    const srv = estado.prefs.servidor;
    const st = await (await fetch(srv + '/api/status')).json();
    if (!st.whisper) throw new Error('o servidor não tem o Whisper instalado');
    const r = await fetch(srv + '/api/transcrever', { method: 'POST', body: blob });
    if (!r.ok) throw new Error('falha na transcrição');
    return (await r.json()).palavras || [];
  }

  $('#gravar').onclick = async () => {
    if (sessao?.gravador?.state === 'recording') { sessao.gravador.stop(); return; }
    prog.textContent = '';
    $('#gravar').innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-parar"/></svg>Parar e cifrar';
    const blob = await gravar(0, s => { $('#tempo').textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; });
    $('#gravar').innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-gravar"/></svg>Gravar';
    try {
      log('Reconhecendo acordes...');
      const ctx = new AudioContext();
      const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
      ctx.close();
      const { acordes, tom } = await analisarAudio(buffer);
      log(`Tom provável: ${tom}`);
      let palavras = null;
      try { log('Transcrevendo a letra...'); palavras = await transcrever(blob); } catch (e) { log(`Sem letra: ${e.message}.`); }
      telaEditar(null, { nome: 'Gravação ' + new Date().toLocaleString('pt-BR'), complemento: 'Cifrada pelo microfone — revisar', chordpro: montarChordPro(acordes, palavras) });
    } catch (err) { log('Erro: ' + err.message); }
  };

  // Que música é esta? Pela MELODIA, aqui no aparelho (CREPE + partituras do acervo: js/reconhecer-melodia.js);
  // com o servidor do computador ligado, também pela letra (Whisper). Sem o servidor, funciona do mesmo jeito.
  $('#reconhecer').onclick = async () => {
    prog.textContent = '';
    $('#achadas').innerHTML = '';
    $('#reconhecer').disabled = true;
    log('Ouvindo por 15 segundos... cante ou toque a melodia');
    const blob = await gravar(15);
    import('./gravacoes.js').then(g => {
      tela.querySelectorAll('.gravacao.do-canto').forEach(el => el.remove());   // só a última gravação
      const el = g.playerGravacao(blob, 'trecho cantado');
      el.classList.add('do-canto');
      $('#achadas').before(el);
    }).catch(() => {});
    const porChave = new Map();   // chave → { m, tom (tom ouvido, quando veio da melodia) }
    try {
      log('Procurando no acervo pela melodia...');
      const ctx = new AudioContext();
      const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
      ctx.close();
      const [{ medirAlturas, separarNotas }, { reconhecerMelodia }] = await Promise.all([import('./melodia-audio.js'), import('./reconhecer-melodia.js')]);
      const notas = separarNotas(await medirAlturas(buffer));
      if (notas.length < 12) log('Ouvi poucas notas: cante ou toque mais perto do aparelho, por mais tempo.');
      for (const a of await reconhecerMelodia(notas)) {
        const m = musica(a.chave);
        if (m) porChave.set(m.chave, { m, tom: m.tomPartitura ? transporTom(m.tomPartitura, a.semitons) : null });
      }
    } catch (err) { log('Não consegui ouvir a melodia: ' + err.message); }
    // reforço pela letra, só se o servidor do computador estiver ligado (sem ele, sem erro)
    try {
      const st = await (await fetch(estado.prefs.servidor + '/api/status', { signal: AbortSignal.timeout(2500) })).json();
      if (st.whisper) {
        log('Servidor do computador ligado: procurando também pela letra...');
        const texto = (await transcrever(blob)).map(p => p.texto).join(' ');
        log(`Ouvi: “${texto.trim()}”`);
        for (const { m } of reconhecerPorLetra(texto, 3)) if (!porChave.has(m.chave)) porChave.set(m.chave, { m, tom: null });
      }
    } catch { /* sem servidor: fica só a melodia */ }
    const achadas = [...porChave.values()];
    const tomAoVivo = $('#tom').textContent;
    $('#achadas').innerHTML = achadas.length
      ? '<h2>Pode ser:</h2>' + achadas.map(({ m, tom }) => `<a class="item" href="#/musica/${esc(m.chave)}" data-chave="${esc(m.chave)}"><span class="tom">${esc(tom || m.tom || '')}</span><span class="info"><span class="nome">${esc(m.nome)}</span>${m.complemento ? `<div class="comp">${esc(m.complemento)}</div>` : ''}</span></a>`).join('')
        + '<p class="pequeno suave">Ao abrir, a cifra e a partitura já vêm no tom em que você cantou ou tocou.</p>'
      : '<p class="vazio">Não encontrei no acervo. Tente um trecho mais longo (refrão), mais perto do aparelho.</p>';
    $('#achadas').onclick = e => {
      const a = e.target.closest('[data-chave]'); if (!a) return;
      const x = porChave.get(a.dataset.chave); if (!x) return;
      const tom = x.tom || (tomAoVivo && tomAoVivo !== '—' && x.m.tom?.endsWith('m') === tomAoVivo.endsWith('m') ? tomAoVivo : null);
      if (tom && x.m.tom) lembrarTom(x.m, tom);
    };
    $('#reconhecer').disabled = !sessao;
  };

  cartaoPartituraAudio(tela);
}

// ---------- Fazer partitura pela melodia (js/melodia-audio.js: CREPE + separação das notas + ritmo) ----------
let gravacaoPa = null;
function cartaoPartituraAudio(tela) {
  const $ = s => tela.querySelector(s);
  const prog = $('#pa-prog'), res = $('#pa-res'), botao = $('#pa-gravar');
  const opcoes = () => {
    const [n, d] = $('#pa-compasso').value.split('/').map(Number);
    estado.prefs.paBpm = Math.min(200, Math.max(40, +$('#pa-bpm').value || 80));
    estado.prefs.paCompasso = $('#pa-compasso').value;
    salvarPrefs();
    return { bpm: estado.prefs.paBpm, compasso: [n, d], oitava: +$('#pa-inst').value };
  };
  let ultimo = null;   // { notas, opcoes, origem } para refazer com outro andamento sem ouvir de novo

  const mostrar = async (r, op, origem) => {
    if (!r.modelo) { prog.textContent = 'Não ouvi nenhuma nota com altura definida. Grave mais perto do aparelho, com menos barulho em volta.'; return; }
    ultimo = { ...(ultimo || {}), notas: r.notas, op, origem, escala: r.escala, comAcompanhamento: r.comAcompanhamento ?? ultimo?.comAcompanhamento };
    const m = r.modelo, duvidas = m.eventos.filter(e => e.duvida).length, notas = m.eventos.filter(e => e.a).length;
    const { modeloParaMusicXML } = await import('./partitura-modelo.js');
    const { ESCALAS, infoEscala } = await import('./escalas.js');
    const esc0 = r.escala, limpar = op.limpar || 'duvidosas';
    prog.innerHTML = `<b>${notas}</b> notas · escala <b>${esc(esc0.nome)}</b> · andamento <b>${m.andamento}</b>${m.limpas ? ` · <b>${m.limpas}</b> ${m.limpas === 1 ? 'nota ajustada' : 'notas ajustadas'} à escala` : ''}${duvidas ? ` · <b>${duvidas}</b> ${duvidas === 1 ? 'nota duvidosa' : 'notas duvidosas'} (ficam em amarelo no editor)` : ''}`
      + (ultimo.comAcompanhamento ? '<br>Esta gravação tem acompanhamento (instrumentos, coro ou banda): o app ouve a voz misturada com eles e erra bastante as notas e o ritmo. Para uma partitura boa, grave a melodia sozinha — voz ou violão dedilhado, nota por nota.' : '');
    const NOMES_T = ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'];
    res.innerHTML = `<div id="pa-previa" class="partitura-viva"></div>
      <div class="editor-cabecalho pa-ajustes">
        <label class="campo"><span>Escala</span><select id="pa-tonica">${NOMES_T.map((n, i) => `<option value="${i}" ${i === esc0.tonica ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="campo"><span>&nbsp;</span><select id="pa-tipo">${Object.entries(ESCALAS).map(([k, e]) => `<option value="${k}" ${k === esc0.tipo ? 'selected' : ''}>${e.nome}</option>`).join('')}</select></label>
        <label class="campo"><span>Limpar notas fora da escala</span><select id="pa-limpar">
          <option value="duvidosas" ${limpar === 'duvidosas' ? 'selected' : ''}>Só as que parecem desafinadas</option>
          <option value="todas" ${limpar === 'todas' ? 'selected' : ''}>Todas (força a escala)</option>
          <option value="nao" ${limpar === 'nao' ? 'selected' : ''}>Não limpar</option></select></label>
        <label class="campo"><span>Andamento</span><input type="number" id="pa-bpm2" min="40" max="200" value="${m.andamento}"></label>
      </div>
      <p class="pequeno suave">“Só as desafinadas” corrige a nota fora da escala quando o canto ficou perto de uma nota da escala; nota cromática cantada afinada (de propósito) fica. Mudou algo? A partitura é refeita na hora.</p>
      <div class="barra"><button class="btn primario" id="pa-abrir">Abrir no editor</button></div>`;
    if (!r.notasParaReconhecer && ultimo.caixaAcervo) res.prepend(ultimo.caixaAcervo);
    import('./partitura-viva.js').then(p => p.desenharPartitura($('#pa-previa'), { xml: modeloParaMusicXML(m).xml })).catch(() => {});
    // refaz com outra escala, limpeza ou andamento, sem ouvir de novo
    const refazer = async () => {
      const { notasParaModelo, acharAndamento } = await import('./melodia-audio.js');
      const bpm = Math.min(200, Math.max(40, +$('#pa-bpm2').value || m.andamento));
      const t0 = bpm === m.andamento && ultimo.op.t0 != null ? ultimo.op.t0 : (ultimo.op.t0 ?? acharAndamento(ultimo.notas, { min: bpm, max: bpm }).t0);
      const escala = infoEscala(+$('#pa-tonica').value, $('#pa-tipo').value);
      const op2 = { ...ultimo.op, bpm, t0, limpar: $('#pa-limpar').value };
      mostrar({ modelo: notasParaModelo(ultimo.notas, { bpm, t0, compasso: op2.compasso, oitava: op2.oitava, escala, limpar: op2.limpar }), notas: ultimo.notas, escala }, op2, origem);
    };
    ['#pa-tonica', '#pa-tipo', '#pa-limpar', '#pa-bpm2'].forEach(s => { $(s).onchange = refazer; });
    // é uma música do acervo? então a partitura exata (com letra e acordes) no tom em que foi tocada
    if (r.notasParaReconhecer?.length) {
      import('./reconhecer-melodia.js').then(({ reconhecerMelodia }) => reconhecerMelodia(r.notasParaReconhecer)).then(achadas => {
        const opcoes = achadas.map(a => ({ ...a, m: musica(a.chave) })).filter(a => a.m?.musicxml);
        if (!opcoes.length || !document.body.contains(res)) return;
        const tomDe = a => a.m.tomPartitura ? transporTom(a.m.tomPartitura, a.semitons) : '';
        const certa = opcoes[0].certeza === 'alta';
        const caixa = document.createElement('div');
        caixa.className = 'cartao pa-acervo';
        caixa.innerHTML = `<b>${certa ? 'Parece ser esta música do acervo:' : 'Pode ser uma destas músicas do acervo:'}</b>
          ${(certa ? opcoes.slice(0, 1) : opcoes).map(a => `<div class="barra" style="justify-content:space-between"><span><b>${esc(a.m.nome)}</b>${a.m.complemento ? ` <span class="pequeno suave">${esc(a.m.complemento)}</span>` : ''}</span>
            <button class="btn peq primario" data-acervo="${esc(a.chave)}" data-tom="${esc(tomDe(a))}">Abrir a partitura${tomDe(a) ? ` em ${esc(tomDe(a))}` : ''}</button></div>`).join('')}
          <p class="pequeno suave">A partitura do acervo vem exata, com letra e acordes, no tom em que foi tocada. Se não for nenhuma destas, use a partitura ouvida abaixo.</p>`;
        res.prepend(caixa);
        ultimo.caixaAcervo = caixa;   // continua aparecendo se a pessoa refizer com outra escala/andamento
        caixa.onclick = e => {
          const b = e.target.closest('[data-acervo]'); if (!b) return;
          const mm = musica(b.dataset.acervo);
          // tomPartitura está no mesmo modo (maior/menor) do tom da cifra (tools/ligar-partituras.mjs): vale direto
          if (b.dataset.tom && mm?.tom) lembrarTom(mm, b.dataset.tom);
          try { sessionStorage.setItem('cl.abrirPartitura', mm.chave); } catch { /* nada */ }
          location.hash = '#/musica/' + encodeURIComponent(mm.chave);
        };
      }).catch(() => {});
    }
    $('#pa-abrir').onclick = async () => {
      const chave = 'cl.rascunhoPartitura.nova';
      let antigo = null; try { antigo = JSON.parse(localStorage.getItem(chave)); } catch { /* nada */ }
      if (antigo?.eventos?.length && !(await confirmar('Já existe uma partitura começada no editor. Trocar pela que foi ouvida agora?', 'Trocar'))) return;
      try { localStorage.setItem(chave, JSON.stringify({ ...m, titulo: m.titulo || (origem ? `Partitura de ${origem}` : 'Partitura pela melodia') })); } catch { aviso('Sem espaço para guardar'); return; }
      // a gravação vai junto, para ouvir no editor enquanto corrige
      const g = await import('./gravacoes.js');
      if (gravacaoAtual) await g.guardarGravacao('rascunho', gravacaoAtual.blob, gravacaoAtual.nome); else await g.apagarGravacao('rascunho');
      location.hash = '#/partitura/nova';
    };
  };
  // a gravação (ou o arquivo) que está sendo ouvida: player para a pessoa se ouvir; vai junto para o editor
  let gravacaoAtual = null;
  const ouvirBlob = async (blob, op, origem) => {
    gravacaoAtual = { blob, nome: origem || 'gravação' };
    const { playerGravacao } = await import('./gravacoes.js');
    $('#pa-grav').replaceChildren(playerGravacao(blob, gravacaoAtual.nome));
    await analisar(await decodificar(await blob.arrayBuffer()), op, origem);
  };
  // AudioBuffer → partitura; bpm/t0 só quando houve metrônomo
  const analisar = async (buffer, op, origem) => {
    ultimo = null;   // gravação nova: nada da anterior (escala, música do acervo) fica valendo
    res.innerHTML = '';
    prog.textContent = 'Carregando o ouvido musical (CREPE)...';
    try {
      const { audioParaPartitura } = await import('./melodia-audio.js');
      if (buffer.duration > 420) aviso('Áudio longo: vou ouvir só os 7 primeiros minutos', 4000);
      const r = await audioParaPartitura(buffer, { ...op, ate: Math.min(buffer.duration, 420), aoProgresso: f => { prog.textContent = `Ouvindo as notas... ${Math.round(f * 100)}%`; } });
      await mostrar(r, op, origem);
    } catch (e) { prog.textContent = 'Não consegui analisar: ' + (e.message || e); }
  };
  const decodificar = async dados => { const ctx = new AudioContext(); try { return await ctx.decodeAudioData(dados); } finally { ctx.close(); } };

  // gravação com contagem (1 compasso) e pulso na tela
  botao.onclick = async () => {
    if (gravacaoPa) { gravacaoPa.parar(); return; }
    const op = opcoes();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (err) { aviso(err.name === 'NotAllowedError' ? 'Permita o uso do microfone no navegador' : 'Microfone indisponível: ' + err.message, 4000); return; }
    const ctx = new AudioContext();
    const batida = 60 / op.bpm * (op.compasso[1] === 8 ? 1.5 : 1), tempos = op.compasso[1] === 8 ? op.compasso[0] / 3 : op.compasso[0];
    const contagem = batida * tempos;
    const clique = (t, forte) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = forte ? 1500 : 1000;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.07);
    };
    const gravador = new MediaRecorder(stream);
    const partes = [];
    gravador.ondataavailable = e => partes.push(e.data);
    const inicio = ctx.currentTime + 0.15;
    for (let k = 0; k < tempos; k++) clique(inicio + k * batida, k === 0);
    let proximoClique = inicio + contagem;
    const comClique = $('#pa-clique').checked;
    const pulso = $('#pa-pulso');
    const relogio = setInterval(() => {
      const agora = ctx.currentTime, s = agora - inicio;
      if (s < contagem) $('#pa-tempo').textContent = `Prepare-se: ${tempos - Math.floor(s / batida)}`;
      else { const g = s - contagem; $('#pa-tempo').textContent = `Gravando ${Math.floor(g / 60)}:${String(Math.floor(g % 60)).padStart(2, '0')} — toque em Parar e escrever para terminar`; }
      const fase = (s % batida) / batida;
      pulso.classList.toggle('aceso', s >= 0 && fase < 0.18);
      while (comClique && proximoClique < agora + 0.2) { clique(proximoClique, Math.round((proximoClique - inicio) / batida) % tempos === 0); proximoClique += batida; }
    }, 40);
    // o gravador começa junto da contagem: o 1º tempo da música fica em "contagem" segundos do começo do áudio
    setTimeout(() => gravador.start(), Math.max(0, (inicio - ctx.currentTime) * 1000));
    botao.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-parar"/></svg>Parar e escrever';
    res.innerHTML = ''; prog.textContent = '';
    gravacaoPa = {
      parar: () => {
        clearInterval(relogio);
        gravador.onstop = async () => {
          stream.getTracks().forEach(t => t.stop()); ctx.close();
          pulso.classList.remove('aceso'); $('#pa-tempo').textContent = '';
          const blob = new Blob(partes, { type: gravador.mimeType });
          try { await ouvirBlob(blob, { ...op, t0: contagem }, 'gravação ' + new Date().toLocaleString('pt-BR').replace(/[/:]/g, '-')); }
          catch (e) { prog.textContent = 'Não consegui ler a gravação: ' + e.message; }
        };
        if (gravador.state === 'recording') gravador.stop(); else gravador.onstop();
        gravacaoPa = null; botao.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-gravar"/></svg>Gravar com metrônomo';
      },
    };
  };

  $('#pa-arquivo').onchange = async e => {
    const arq = e.target.files[0]; e.target.value = '';
    if (!arq) return;
    const op = opcoes();
    prog.textContent = 'Lendo o arquivo...';
    try { await ouvirBlob(arq, { compasso: op.compasso, oitava: op.oitava }, arq.name.replace(/\.[^.]+$/, '')); }
    catch (err) { prog.textContent = 'Não consegui ler este arquivo de áudio: ' + err.message; }
  };

  $('#pa-aba')?.addEventListener('click', async e => {
    const b = e.currentTarget;
    if (b.parar) { b.parar(); return; }
    const op = opcoes();
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); }
    catch { return; }
    const audio = stream.getAudioTracks();
    if (!audio.length) { stream.getTracks().forEach(t => t.stop()); aviso('Marque “Compartilhar áudio da guia” ao escolher a aba', 5000); return; }
    stream.getVideoTracks().forEach(t => t.stop());
    const gravador = new MediaRecorder(new MediaStream(audio));
    const partes = [];
    gravador.ondataavailable = ev => partes.push(ev.data);
    const ini = Date.now();
    const relogio = setInterval(() => { const s = (Date.now() - ini) / 1000; $('#pa-tempo').textContent = `Gravando o som da aba ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')} — dê play no vídeo; toque em Parar e escrever para terminar`; }, 250);
    gravador.onstop = async () => {
      clearInterval(relogio); audio.forEach(t => t.stop()); $('#pa-tempo').textContent = '';
      b.textContent = 'Som de uma aba (YouTube)'; b.parar = null;
      try { await ouvirBlob(new Blob(partes, { type: gravador.mimeType }), { compasso: op.compasso, oitava: op.oitava }, 'som da aba'); }
      catch (err) { prog.textContent = 'Não consegui ler o som gravado: ' + err.message; }
    };
    audio[0].addEventListener('ended', () => gravador.state === 'recording' && gravador.stop());
    b.parar = () => gravador.state === 'recording' && gravador.stop();
    b.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-parar"/></svg>Parar e escrever';
    res.innerHTML = ''; prog.textContent = '';
    gravador.start();
  });

  $('#pa-yt-ir').onclick = async () => {
    const id = ($('#pa-yt').value.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1];
    if (!id) { aviso('Link do YouTube inválido'); return; }
    const op = opcoes(), srv = estado.prefs.servidor;
    res.innerHTML = '';
    try {
      prog.textContent = 'Conectando ao servidor do computador...';
      const st = await (await fetch(srv + '/api/status', { signal: AbortSignal.timeout(4000) })).json();
      if (!st.ytdlp) { prog.textContent = 'O servidor precisa do yt-dlp para baixar do YouTube. Use “Som de uma aba”.'; return; }
      prog.textContent = 'Baixando o áudio do YouTube...';
      const r = await fetch(`${srv}/api/youtube?id=${id}&letra=0`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erro || 'falha no servidor');
      const info = await r.json();
      const resp = await fetch(srv + info.audio);
      await ouvirBlob(new Blob([await resp.arrayBuffer()], { type: resp.headers.get('content-type') || 'audio/mp4' }), { compasso: op.compasso, oitava: op.oitava }, info.titulo || 'YouTube');
    } catch (err) {
      prog.textContent = `Sem o servidor do computador (${err.message}). Abra o vídeo noutra aba e use “Som de uma aba”.`;
    }
  };
}
