// Acervo offline: guarda no aparelho todos os arquivos do app (cifras, partituras, PDFs, bibliotecas), listados
// em data/acervo.json (caminho, tamanho, hash) por tools/gerar-acervo.mjs. Ficam no cache "cl-acervo", que o
// service worker não apaga ao atualizar a versão. Num novo download, só vai o que falta ou mudou (hash diferente).
const CACHE = 'cl-acervo';
const CHAVE = 'cl.acervo';            // localStorage: { caminho: hash } do que está guardado
const RAIZ = new URL('../', import.meta.url);
const SIMULTANEOS = 6;

const lerGuardados = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } };
const gravarGuardados = g => { try { localStorage.setItem(CHAVE, JSON.stringify(g)); } catch { /* sem espaço: o cache continua valendo */ } };
export const disponivel = () => 'caches' in window && 'serviceWorker' in navigator;

async function lista() {
  const r = await fetch(new URL('data/acervo.json', RAIZ), { cache: 'no-cache' });
  if (!r.ok) throw new Error('Não consegui ler a lista do acervo (sem internet?)');
  return r.json();
}

// O que está guardado e o que falta. Confere o cache de verdade: o navegador pode ter apagado arquivos.
export async function situacao() {
  const { arquivos, bytes } = await lista();
  const cache = await caches.open(CACHE);
  const noCache = new Set((await cache.keys()).map(r => new URL(r.url).pathname));
  const guardados = lerGuardados();
  const faltam = arquivos.filter(([c, , h]) => guardados[c] !== h || !noCache.has(new URL(c, RAIZ).pathname));
  const espaco = await navigator.storage?.estimate?.().catch(() => null);
  return { total: arquivos.length, bytes, faltam, bytesFaltam: faltam.reduce((s, a) => s + a[1], 0), espaco };
}

// Baixa o que falta. aoProgresso({ feitos, total, bytes, bytesTotal, falhas }); sinal: AbortSignal para cancelar.
export async function baixar({ aoProgresso, sinal } = {}) {
  navigator.storage?.persist?.().catch(() => {});   // pede ao navegador para não apagar o acervo quando faltar espaço
  const { faltam, bytesFaltam } = await situacao();
  const cache = await caches.open(CACHE);
  const guardados = lerGuardados();
  let feitos = 0, bytes = 0, falhas = 0, i = 0;
  const avisar = () => aoProgresso?.({ feitos, total: faltam.length, bytes, bytesTotal: bytesFaltam, falhas });
  avisar();
  let ultimaGravacao = Date.now();
  const trabalhador = async () => {
    while (i < faltam.length && !sinal?.aborted) {
      const [caminho, tamanho, hash] = faltam[i++];
      const url = new URL(caminho, RAIZ).href;
      try {
        // cache "reload": o service worker vai à rede (não devolve a cópia antiga guardada)
        const r = await fetch(url, { cache: 'reload', signal: sinal });
        if (!r.ok) throw new Error(r.status);
        await cache.put(url, r);
        guardados[caminho] = hash;
      } catch {
        if (sinal?.aborted) break;
        falhas++;
      }
      feitos++; bytes += tamanho; avisar();
      if (Date.now() - ultimaGravacao > 2000) { gravarGuardados(guardados); ultimaGravacao = Date.now(); }
    }
  };
  await Promise.all(Array.from({ length: SIMULTANEOS }, trabalhador));
  gravarGuardados(guardados);
  return { feitos, falhas, cancelado: !!sinal?.aborted };
}

// Quem já baixou o acervo: ao abrir o app com internet (e sem economia de dados), baixa sozinho o que mudou.
export async function atualizarEmSilencio() {
  if (!disponivel() || !navigator.onLine || navigator.connection?.saveData || !Object.keys(lerGuardados()).length) return;
  try { const s = await situacao(); if (s.faltam.length && s.bytesFaltam < 60 * 1048576) await baixar(); } catch { /* tenta de novo na próxima vez */ }
}

export const mb = b => (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: b < 10485760 ? 1 : 0 }) + ' MB';
