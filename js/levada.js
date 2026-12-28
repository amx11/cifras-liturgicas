// Levada: um compasso (ou uma sequência de acordes) tocado em repetição, com o passo aceso e a velocidade ajustável.
// def = { bpm, porTempo (passos por tempo), passos: [{ r: rótulo, forte, toques: [{ notas, espalha, vol, dur, amortecer }] }],
//         instrumento, voltas: [nomes dos acordes], tocarEm(passo, volta) → toques (quando muda de acorde a cada compasso) }
import { agendar, clique, contextoAudio, pararSom } from './som-acorde.js';

let atual = null;   // { timer, atrasos, botao, acender }
export function pararLevada() {
  if (!atual) return;
  clearInterval(atual.timer);
  atual.atrasos.forEach(clearTimeout);
  atual.botao.textContent = 'Tocar';
  atual.acender(-1, -1);
  atual = null;
  pararSom();
}

export function htmlLevada(id, def) {
  return `<div class="levada" data-levada="${id}">
    ${def.voltas ? `<div class="lv-acordes">${def.voltas.map(v => `<span>${v}</span>`).join('')}</div>` : ''}
    <div class="lv-passos">${def.passos.map(p => `<span class="${p.forte ? 'forte' : ''}">${p.r}</span>`).join('')}</div>
    <div class="barra"><button class="btn primario lv-tocar">Tocar</button>
      <label class="lv-vel">Velocidade <input type="range" min="40" max="140" step="2" value="${def.bpm}"> <b>${def.bpm}</b></label>
      <label class="lv-clique"><input type="checkbox"> Metrônomo</label></div></div>`;
}

export function ligarLevadas(tela, defs) {
  tela.querySelectorAll('[data-levada]').forEach(box => {
    const def = defs[box.dataset.levada], botao = box.querySelector('.lv-tocar');
    const vel = box.querySelector('input[type=range]'), num = box.querySelector('.lv-vel b'), metro = box.querySelector('.lv-clique input');
    const passos = box.querySelectorAll('.lv-passos span'), acordes = box.querySelectorAll('.lv-acordes span');
    const acender = (p, v) => {
      passos.forEach((s, i) => s.classList.toggle('agora', i === p));
      acordes.forEach((s, i) => s.classList.toggle('agora', i === v));
    };
    vel.oninput = () => { num.textContent = vel.value; };
    botao.onclick = () => {
      if (atual?.botao === botao) return pararLevada();
      pararLevada();
      const ctx = contextoAudio();
      let passo = 0, volta = 0, quando = ctx.currentTime + 0.1;
      const eu = { botao, acender, atrasos: new Set() };
      const agendarAdiante = () => {
        if (!box.isConnected) return pararLevada();
        // aba escondida: o navegador atrasa o relógio; retoma do agora em vez de disparar tudo junto
        if (quando < ctx.currentTime) quando = ctx.currentTime + 0.05;
        while (quando < ctx.currentTime + 0.25) {
          for (const t of def.tocarEm ? def.tocarEm(passo, volta) : def.passos[passo].toques || []) agendar(t.notas, def.instrumento, quando + (t.atraso || 0), t);
          if (metro.checked && passo % def.porTempo === 0) clique(quando, passo === 0);
          const p = passo, v = def.voltas ? volta : -1;
          const id = setTimeout(() => { eu.atrasos.delete(id); acender(p, v); }, Math.max(0, (quando - ctx.currentTime) * 1000));
          eu.atrasos.add(id);
          quando += 60 / +vel.value / def.porTempo;
          passo = (passo + 1) % def.passos.length;
          if (!passo && def.voltas) volta = (volta + 1) % def.voltas.length;
        }
      };
      botao.textContent = 'Parar';
      atual = eu;
      eu.timer = setInterval(agendarAdiante, 60);
      agendarAdiante();
    };
  });
}
