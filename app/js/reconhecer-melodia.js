// Que música do acervo é esta? Compara a melodia ouvida (js/melodia-audio.js) com as melodias das partituras do
// acervo (data/melodias.json, gerado por tools/gerar-melodias.mjs). Compara os INTERVALOS entre notas seguidas
// (não depende do tom em que foi tocada) num alinhamento local (Smith–Waterman): acha o trecho que bate mesmo com
// notas erradas, faltando ou sobrando, e com a música repetida várias vezes na gravação. Leve: roda no celular.
let indice = null;
async function carregar() {
  indice ??= fetch(new URL('../data/melodias.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('sem índice de melodias'); return r.json(); })
    .then(d => d.musicas.map(m => {
      const pc = Int8Array.from(m.n, x => ((x % 12) + 12) % 12), h = new Float32Array(12);
      for (const x of pc) h[x]++;
      return { c: m.c, n: m.n, pc, h };
    }));
  indice.catch(() => { indice = null; });
  return indice;
}

// alinhamento local por classe de altura (a partitura transposta "desloc" semitons); devolve pontos e pares
// (nota ouvida inventada ou que falta custa pouco: só um passo, e não dois intervalos estragados)
function alinhar(a, b, desloc, comPares = false) {
  const n = a.length, m = b.length;
  let ant = new Float32Array(m + 1), cur = new Float32Array(m + 1);
  const P = comPares ? Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)) : null;
  let mx = 0, mi = 0, mj = 0;
  for (let i = 1; i <= n; i++) {
    cur[0] = 0;
    const ai = (a[i - 1] + desloc) % 12;
    for (let j = 1; j <= m; j++) {
      // +2 nota igual; −2 nota diferente ou nota sobrando/faltando (medido em 4 vídeos do acervo: com −1 as
      // músicas longas ganhavam por acúmulo de coincidências ao acaso)
      const s = ai === b[j - 1] ? 2 : -2;
      let v = ant[j - 1] + s, k = 1;
      if (ant[j] - 2 > v) { v = ant[j] - 2; k = 2; }
      if (cur[j - 1] - 2 > v) { v = cur[j - 1] - 2; k = 3; }
      if (v <= 0) { v = 0; k = 0; }
      cur[j] = v;
      if (P) P[i][j] = k;
      if (v > mx) { mx = v; mi = i; mj = j; }
    }
    [ant, cur] = [cur, ant];
  }
  if (!P) return { pontos: mx };
  const pares = [];
  let i = mi, j = mj;
  while (i > 0 && j > 0 && P[i][j]) { const k = P[i][j]; if (k === 1) { pares.push([i - 1, j - 1]); i--; j--; } else if (k === 2) i--; else j--; }
  return { pontos: mx, pares: pares.reverse() };
}

// notas ouvidas [{ midi }] → [{ chave, pontos, cobertura (0–1 da melodia do acervo), semitons (ouvido − partitura) }]
// "certeza": 'alta' quando a 1ª está bem à frente da 2ª e cobriu boa parte da melodia
export async function reconhecerMelodia(notas, { max = 3 } = {}) {
  const alturas = [];
  for (const x of notas) { const a = Math.round(x.midi); if (alturas.at(-1) !== a) alturas.push(a); }
  if (alturas.length < 12) return [];
  const q = Int8Array.from(alturas.slice(0, 500), x => ((x % 12) + 12) % 12);
  const hq = new Float32Array(12); for (const x of q) hq[x]++;
  const lista = await carregar();
  // tons a testar: os 2 deslocamentos em que as notas mais usadas da partitura batem com as ouvidas
  const deslocamentos = m => {
    const c = Array.from({ length: 12 }, (_, s) => { let v = 0; for (let k = 0; k < 12; k++) v += m.h[k] * hq[(k + s) % 12]; return [s, v]; });
    return c.sort((x, y) => y[1] - x[1]).slice(0, 2).map(x => x[0]);
  };
  const r = lista.map(m => {
    let melhor = { pontos: 0, desloc: 0 };
    for (const d of deslocamentos(m)) { const { pontos } = alinhar(m.pc, q, d); if (pontos > melhor.pontos) melhor = { pontos, desloc: d }; }
    // música longa tem mais chance de coincidir ao acaso: compara pela pontuação ÷ √(tamanho da melodia)
    return { m, ...melhor, nota: melhor.pontos / Math.sqrt(m.pc.length) };
  });
  r.sort((a, b) => b.nota - a.nota);
  // melodias idênticas (a mesma música em duas versões do acervo) contam uma vez só
  const vistas = new Set(), top = [];
  for (const x of r) {
    const chaveMel = x.m.n.join(',');
    if (vistas.has(chaveMel)) continue;
    vistas.add(chaveMel);
    const { pares } = alinhar(x.m.pc, q, x.desloc, true);
    const cobertura = pares.length ? (pares.at(-1)[0] - pares[0][0] + 1) / x.m.pc.length : 0;
    top.push({ chave: x.m.c, pontos: x.pontos, nota: x.nota, cobertura, semitons: x.desloc });
    if (top.length >= max) break;
  }
  if (top.length) {
    const [a, b] = top;
    // 'alta' só quando a 1ª está bem à frente; senão a tela mostra as candidatas para a pessoa escolher
    a.certeza = a.cobertura >= 0.5 && (!b || a.nota >= b.nota * 1.25) ? 'alta' : 'baixa';
  }
  return top;
}
