// Arrastar um item para o lado e mostrar os botões que ficam atrás dele (lixeira, arquivar, favoritar...).
// Um único conjunto de ouvintes na `raiz` serve a todos os itens dentro dela (a lista de músicas tem mais de mil).
// Cada item é um `.desliza` cujo primeiro filho é o que desliza. `sentido` -1 = arrasta para a esquerda (botões na
// direita); +1 = arrasta para a direita (botões na esquerda). `data-largura` no item vence a largura padrão.
export function deslizarEm(raiz, { largura = 64, sentido = -1, seletor = '.desliza' } = {}) {
  const abertos = new Set();
  let caixa = null, x0 = 0, y0 = 0, base = 0, dx = 0, modo = null, id = null;
  const larg = c => +c.dataset.largura || largura;
  const posicao = (c, v) => { c.firstElementChild.style.transform = v ? `translateX(${v}px)` : ''; };
  const mostrar = (c, v) => c.classList.toggle('mostra', v);          // os botões só aparecem com o item aberto ou arrastando
  const fechar = c => {
    if (!c) return;
    posicao(c, 0); abertos.delete(c);
    setTimeout(() => { if (!abertos.has(c) && !(c === caixa && modo === 'arrasta')) mostrar(c, false); }, 220);
  };
  raiz.addEventListener('pointerdown', e => {
    const c = e.target.closest(seletor);
    if (!c || !raiz.contains(c)) return;
    if (e.target.closest('button, select, input, textarea, label') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    caixa = c; x0 = e.clientX; y0 = e.clientY; base = abertos.has(c) ? sentido * larg(c) : 0; dx = 0; modo = 'espera'; id = e.pointerId;
  });
  raiz.addEventListener('pointermove', e => {
    if (!modo || e.pointerId !== id || caixa._ordem) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (modo === 'espera') {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(my) > Math.abs(mx)) { modo = null; return; }      // rolagem vertical: não é arrasto
      modo = 'arrasta'; caixa.classList.add('arrastando'); mostrar(caixa, true);
      abertos.forEach(d => { if (d !== caixa) fechar(d); });
      try { caixa.setPointerCapture(id); } catch { /* nada */ }
    }
    const L = larg(caixa), v = base + mx;
    dx = sentido < 0 ? Math.max(-L, Math.min(0, v)) : Math.min(L, Math.max(0, v));
    posicao(caixa, dx);
  });
  const soltar = e => {
    if (!modo || (e && e.pointerId !== id)) return;
    const c = caixa, arrastou = modo === 'arrasta'; modo = null; c.classList.remove('arrastando');
    if (!arrastou) return;
    const L = larg(c);
    if (Math.abs(dx) > L / 2) { posicao(c, sentido * L); abertos.add(c); } else fechar(c);
    c._arrastou = true; setTimeout(() => { c._arrastou = false; }, 0);   // o toque que termina o arrasto não abre o item
  };
  raiz.addEventListener('pointerup', soltar); raiz.addEventListener('pointercancel', soltar);
  raiz.addEventListener('click', e => {
    const c = e.target.closest(seletor);
    if (!c || !raiz.contains(c) || !c.firstElementChild.contains(e.target)) return;
    if (c._arrastou) { e.preventDefault(); e.stopPropagation(); return; }
    if (abertos.has(c)) { e.preventDefault(); e.stopPropagation(); fechar(c); }   // item aberto: o toque só fecha
  }, true);
  return { fechar, abertos };
}
