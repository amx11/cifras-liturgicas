// Gravações de áudio guardadas no aparelho (IndexedDB, banco "cl-gravacoes"): a voz/instrumento gravado em
// "Ouvir → Fazer partitura pela melodia" vai junto para o editor (chave "rascunho") e, ao salvar a partitura, fica
// guardada com a música (chave da música). Só neste aparelho: áudio é grande demais para a conta na nuvem.
const BANCO = 'cl-gravacoes', LOJA = 'gravacoes';
let aberto = null;
function banco() {
  aberto ??= new Promise((ok, falha) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
  aberto.catch(() => { aberto = null; });
  return aberto;
}
const pedir = (modo, fazer) => banco().then(db => new Promise((ok, falha) => {
  const t = db.transaction(LOJA, modo), r = fazer(t.objectStore(LOJA));
  t.oncomplete = () => ok(r?.result);
  t.onerror = () => falha(t.error);
}));

export const guardarGravacao = (chave, blob, nome = 'gravação') => pedir('readwrite', s => s.put({ blob, nome, data: new Date().toISOString() }, chave)).catch(() => null);
export const lerGravacao = chave => pedir('readonly', s => s.get(chave)).catch(() => null);
export const apagarGravacao = chave => pedir('readwrite', s => s.delete(chave)).catch(() => null);
export async function moverGravacao(de, para) {
  const g = await lerGravacao(de);
  if (!g) return;
  await guardarGravacao(para, g.blob, g.nome);
  await apagarGravacao(de);
}

// Player da gravação + botão para salvar o arquivo
export function playerGravacao(blob, nome = 'gravação') {
  const url = URL.createObjectURL(blob);
  const ext = /mp4|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : /wav/.test(blob.type) ? 'wav' : /mpeg/.test(blob.type) ? 'mp3' : 'webm';
  const el = document.createElement('div');
  el.className = 'gravacao';
  el.innerHTML = `<span class="pequeno"><b>🎧 Sua gravação</b></span>
    <audio controls preload="metadata" src="${url}"></audio>
    <a class="btn peq" download="${nome.replace(/[\\/:*?"<>|]+/g, '-')}.${ext}" href="${url}">Salvar o áudio</a>`;
  return el;
}
